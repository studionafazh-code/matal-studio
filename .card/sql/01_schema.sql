-- Matal loyalty card: tables. Additive only: nothing here touches the menu's tables.
create schema if not exists card_private;
revoke all on schema card_private from public;

create table card_private.config (key text primary key, value text not null);
insert into card_private.config values
 ('max_shops','3'),('code_seconds','60'),('code_grace','60'),('ticket_seconds','180'),('undo_minutes','5'),('staff_hours','12'),('mail_per_day','10'),('mail_all_day','300');
create table card_private.admins (email text primary key);

create table public.card_shops (
 id uuid primary key default gen_random_uuid(),
 owner_id uuid not null references auth.users(id),
 slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and length(slug) between 3 and 32),
 name text not null check (length(name) between 2 and 40),
 kind text not null check (kind in ('cafe','restaurant','laundry','barber','carwash','other')),
 color text not null check (color ~ '^#[0-9a-f]{6}$'),
 stamp text not null check (stamp in ('cup','shirt','scissors','plate','car','star')),
 logo text not null default '' check (logo = '' or (length(logo) <= 90000 and logo ~ '^data:image/(png|webp|jpeg);base64,[A-Za-z0-9+/]+=*$')),
 status text not null default 'active' check (status in ('active','paused','suspended')),
 cooldown_minutes int not null default 120 check (cooldown_minutes between 0 and 1440),
 max_per_visit int not null default 3 check (max_per_visit between 1 and 12),
 tz text not null default 'Africa/Cairo',
 program_id uuid,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now());
create index on public.card_shops(owner_id);

create table public.card_programs (
 id uuid primary key default gen_random_uuid(),
 shop_id uuid not null references public.card_shops(id) on delete cascade,
 version int not null, goal int not null check (goal between 4 and 12),
 reward text not null check (length(reward) between 2 and 50),
 created_at timestamptz not null default now(), unique(shop_id, version));
alter table public.card_shops add foreign key (program_id) references public.card_programs(id) deferrable initially deferred;

create table public.card_staff (
 id uuid primary key default gen_random_uuid(),
 shop_id uuid not null references public.card_shops(id) on delete cascade,
 name text not null check (length(name) between 2 and 20), name_key text not null,
 pin_hash text not null, status text not null default 'active' check (status in ('active','stopped')),
 pin_seed uuid, -- the owner can always see the number: it is made from this and the server's own secret, never kept as it is
 created_at timestamptz not null default now(), unique(shop_id, name_key));

create table public.cards (
 id uuid primary key default gen_random_uuid(),
 shop_id uuid not null references public.card_shops(id) on delete cascade,
 program_id uuid not null references public.card_programs(id),
 recovery_hash text unique, -- sha256 of the customer's private link. Moves to the next card after the gift
 seed uuid, -- the server makes the private link from this and its own secret, so the owner can show it again
 code text not null check (code ~ '^[0-9]{4,5}$'), -- the customer's own number in this shop. It finds the card, it never gives the gift
 name text not null default '' check (length(name) <= 30),
 stamps int not null default 0 check (stamps between 0 and 12),
 status text not null default 'active' check (status in ('active','complete','redeemed')),
 round int not null default 1, last_stamp_at timestamptz,
 created_at timestamptz not null default now(), redeemed_at timestamptz,
 check ((status = 'redeemed') = (recovery_hash is null)));
create index on public.cards(shop_id, status);
create index on public.cards(program_id);
create unique index cards_code on public.cards(shop_id, code) where status <> 'redeemed';

create table public.card_events (
 id bigint generated always as identity primary key,
 shop_id uuid not null references public.card_shops(id) on delete cascade,
 card_id uuid references public.cards(id) on delete cascade, -- empty for what is not about one card
 staff_id uuid references public.card_staff(id), -- empty when it was not done from the cashier's page
 who text not null default '', -- the name the cashier wrote, or the owner, the customer, the studio
 kind text not null check (kind in ('stamp','undo','reward','new','in','out','shop','edit','code','stop','start','pause','resume','take','zero')),
 note text not null default '',
 count int not null default 1, ref bigint references public.card_events(id),
 via text not null default 'live' check (via in ('live','code')), -- live: from the customer's phone. code: the cashier looked the card up
 prev_stamp_at timestamptz, at timestamptz not null default now(), undone_at timestamptz);
create index on public.card_events(shop_id, at desc);
create index on public.card_events(shop_id, id desc);
create index on public.card_events(card_id);
create index on public.card_events(staff_id);
create unique index on public.card_events(ref) where kind = 'undo';

create table public.card_codes (
 id uuid primary key default gen_random_uuid(),
 shop_id uuid not null references public.card_shops(id) on delete cascade,
 card_id uuid not null references public.cards(id) on delete cascade,
 qr_hash text not null unique, num text not null, live boolean not null default true, -- false: opened by the cashier from the list, so it can stamp but not hand over the gift
 created_at timestamptz not null default now(), expires_at timestamptz not null,
 used_at timestamptz, used_by uuid references public.card_staff(id) on delete cascade, spent_at timestamptz, result jsonb);
create unique index card_codes_num on public.card_codes(shop_id, num) where used_at is null;
create index on public.card_codes(card_id);
create index on public.card_codes(used_by);

create table public.card_sessions (
 token_hash text primary key, staff_id uuid not null references public.card_staff(id) on delete cascade,
 who text not null default '',
 created_at timestamptz not null default now(), expires_at timestamptz not null);
create index on public.card_sessions(staff_id);

create table public.card_limits (id bigint generated always as identity primary key, key text not null, at timestamptz not null default now());
create index on public.card_limits(key, at);

create table public.card_errors (id bigint generated always as identity primary key, at timestamptz not null default now(), place text not null, code text not null);
create index on public.card_errors(at);

do $$ declare t text; begin
 foreach t in array array['public.card_shops','public.card_programs','public.card_staff','public.cards','public.card_events','public.card_codes','public.card_sessions','public.card_limits','public.card_errors','card_private.config','card_private.admins'] loop
  execute format('alter table %s enable row level security', t);
  execute format('revoke all on %s from anon, authenticated', t);
 end loop; end $$;
