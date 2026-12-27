-- The card inside Apple Wallet and Google Wallet. Additive only: three new tables, new functions, and the daily copy learns the new tables.
-- A wallet card belongs to the customer (shop + seed), never to one row of cards: after every gift a new row starts, and the same wallet card goes back to zero.
create table if not exists public.card_wallets (
 id uuid primary key default gen_random_uuid(), -- the card's number inside the wallet. Never changes
 shop_id uuid not null references public.card_shops(id) on delete cascade, seed uuid not null,
 kind text not null check (kind in ('apple','google')),
 qr_hash text not null unique, -- sha256 of the fixed picture. It finds the customer, like their 4 digits, and gives nothing
 status text not null default 'new' check (status in ('new','on','off')), -- on: at least one phone holds it
 tag bigint not null default 0, notes timestamptz[] not null default '{}', -- when Google was asked to show a notification, for its daily limit
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(), unique(shop_id,seed,kind));
create table if not exists public.card_wallet_devices (
 wallet_id uuid not null references public.card_wallets(id) on delete cascade, device text not null check (length(device) between 1 and 100), push_token text not null check (push_token ~ '^[0-9A-Za-z]{16,200}$'),
 created_at timestamptz not null default now(), primary key(wallet_id,device));
create index if not exists card_wallet_devices_device on public.card_wallet_devices(device);
create index if not exists card_wallet_devices_token on public.card_wallet_devices(push_token);
-- one line for each wallet card, so many stamps in a row are one update with the last number
create table if not exists public.card_wallet_jobs (
 wallet_id uuid primary key references public.card_wallets(id) on delete cascade, ver int not null default 1, tries int not null default 0,
 due_at timestamptz not null default now(), created_at timestamptz not null default now());
create index if not exists card_wallet_jobs_due on public.card_wallet_jobs(due_at);
create sequence if not exists card_private.wallet_tag;
do $$ declare t text; begin
 foreach t in array array['public.card_wallets','public.card_wallet_devices','public.card_wallet_jobs'] loop
  execute format('alter table %s enable row level security', t); execute format('revoke all on %s from anon, authenticated', t);
 end loop; revoke all on sequence card_private.wallet_tag from public; end $$;

-- what changed is only written down here, in the same step as the stamp. Sending it is the server's work, later. If this fails, the stamp still counts
create or replace function card_private.wallet_queue(p_shop uuid, p_seed uuid) returns void language plpgsql set search_path='' as $$ begin
 -- everywhere in this file: wallets first, in the order of their numbers, then their jobs. So two at the same moment never lock each other out
 perform 1 from public.card_wallets where shop_id=p_shop and (p_seed is null or seed=p_seed) and status<>'off' order by id for update;
 with w as (update public.card_wallets set updated_at=clock_timestamp() where shop_id=p_shop and (p_seed is null or seed=p_seed) and status<>'off' returning id)
 insert into public.card_wallet_jobs(wallet_id) select id from w order by id
  on conflict (wallet_id) do update set ver=public.card_wallet_jobs.ver+1, tries=0, due_at=now();
exception when others then null; end $$;
create or replace function card_private.wallet_card() returns trigger language plpgsql security definer set search_path='' as $$ begin
 if new.seed is not null then perform card_private.wallet_queue(new.shop_id,new.seed); end if; return null; end $$;
create or replace function card_private.wallet_shop() returns trigger language plpgsql security definer set search_path='' as $$ begin
 perform card_private.wallet_queue(new.id,null); return null; end $$;
-- they run last, when the stamp already holds everything it needs. Earlier than that, a stamp and a change of the shop's colour could lock each other out
drop trigger if exists wallet_card_new on public.cards;
create constraint trigger wallet_card_new after insert on public.cards deferrable initially deferred for each row when (new.round>1) execute function card_private.wallet_card();
drop trigger if exists wallet_card on public.cards;
create constraint trigger wallet_card after update on public.cards deferrable initially deferred for each row
 when ((old.stamps,old.status,old.name,old.program_id) is distinct from (new.stamps,new.status,new.name,new.program_id)) execute function card_private.wallet_card();
drop trigger if exists wallet_shop on public.card_shops;
create constraint trigger wallet_shop after update on public.card_shops deferrable initially deferred for each row
 when ((old.name,old.kind,old.color,old.stamp,old.logo,old.status) is distinct from (new.name,new.kind,new.color,new.stamp,new.logo,new.status)) execute function card_private.wallet_shop();

create or replace function card_private.wallet_json(w public.card_wallets) returns jsonb language sql stable set search_path='' as $$
 select jsonb_build_object('id',w.id,'kind',w.kind,'updated',w.updated_at,'shop',card_private.shop_json(s)||jsonb_build_object('id',s.id),'open',s.status='active','card',card_private.card_json(c),'_seed',w.seed)
 from public.card_shops s join public.cards c on c.shop_id=s.id and c.seed=w.seed and c.status<>'redeemed' where s.id=w.shop_id $$;

-- the customer, from their own page. The same customer always gets the same wallet card back, with the same number
create or replace function public.card_wallet_add(p_gate text, p_hash text, p_kind text, p_id uuid, p_qr_hash text) returns jsonb language plpgsql security definer set search_path='' as $$
declare c public.cards; w public.card_wallets; begin
 perform card_private.gate(p_gate);
 select * into c from public.cards where recovery_hash=p_hash; if c.id is null then return jsonb_build_object('error','no_card'); end if;
 if not exists(select 1 from public.card_shops where id=c.shop_id and status='active') then return jsonb_build_object('error','no_shop'); end if;
 if c.seed is null then return jsonb_build_object('error','no_card'); end if;
 if not card_private.hit('wallet:'||c.shop_id||':'||c.code,20,'10 minutes') then return jsonb_build_object('error','too_many'); end if;
 insert into public.card_wallets(id,shop_id,seed,kind,qr_hash) values(p_id,c.shop_id,c.seed,p_kind,p_qr_hash) on conflict (shop_id,seed,kind) do update set status=case when public.card_wallets.status='off' then 'new' else public.card_wallets.status end returning * into w;
 return card_private.wallet_json(w); end $$;
create or replace function public.card_wallet_data(p_gate text, p_id uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare w public.card_wallets; begin perform card_private.gate(p_gate); select * into w from public.card_wallets where id=p_id; if w.id is null then return jsonb_build_object('error','no_card'); end if; return card_private.wallet_json(w); end $$;
-- a shop's or a customer's picture for Google, which has to be at an open address: only what the wallet card already shows
create or replace function public.card_wallet_logo(p_gate text, p_shop uuid) returns text language plpgsql security definer set search_path='' as $$ begin
 perform card_private.gate(p_gate); return (select logo from public.card_shops where id=p_shop); end $$;

-- a phone that holds the card. Five phones at most: the oldest one leaves
create or replace function public.card_wallet_on(p_gate text, p_id uuid, p_device text, p_push text) returns jsonb language plpgsql security definer set search_path='' as $$
declare w public.card_wallets; n int; begin
 perform card_private.gate(p_gate); select * into w from public.card_wallets where id=p_id for update; if w.id is null then return jsonb_build_object('error','no_card'); end if;
 begin
  insert into public.card_wallet_devices(wallet_id,device,push_token) values(w.id,p_device,p_push) on conflict (wallet_id,device) do nothing; get diagnostics n = row_count;
  if n=0 then update public.card_wallet_devices set push_token=p_push where wallet_id=w.id and device=p_device and push_token<>p_push; end if;
 exception when check_violation then raise exception 'bad_request'; end;
 delete from public.card_wallet_devices where wallet_id=w.id and device in (select device from public.card_wallet_devices where wallet_id=w.id order by created_at desc offset 5);
 update public.card_wallets set status='on' where id=w.id;
 -- stamped between the download and this moment: this phone has the older number
 if n=1 and (w.status='off' or w.updated_at>now()-interval '1 hour' and w.updated_at>w.created_at) then insert into public.card_wallet_jobs(wallet_id) values(w.id) on conflict do nothing; end if;
 return jsonb_build_object('new',n=1); end $$;
create or replace function public.card_wallet_off(p_gate text, p_id uuid, p_device text) returns jsonb language plpgsql security definer set search_path='' as $$ begin
 perform card_private.gate(p_gate); delete from public.card_wallet_devices where wallet_id=p_id and device=p_device;
 update public.card_wallets w set status='off' where id=p_id and not exists(select 1 from public.card_wallet_devices d where d.wallet_id=w.id);
 delete from public.card_wallet_jobs where wallet_id=p_id and exists(select 1 from public.card_wallets where id=p_id and status='off'); return '{"ok":true}'; end $$;
create or replace function public.card_wallet_list(p_gate text, p_device text, p_since bigint) returns jsonb language plpgsql security definer set search_path='' as $$ begin
 perform card_private.gate(p_gate);
 return (select jsonb_build_object('ids',coalesce(jsonb_agg(w.id),'[]'),'tag',max(w.tag)) from public.card_wallets w join public.card_wallet_devices d on d.wallet_id=w.id where d.device=p_device and w.tag>coalesce(p_since,-1)); end $$;

-- the queue. Taking hides a job for a minute, so a server that dies half way gives it back. Tags are handed out one batch at a time, so no phone can skip one
create or replace function public.card_wallet_take(p_gate text, p_n int) returns jsonb language plpgsql security definer set search_path='' as $$
declare r jsonb; ids uuid[]; begin
 perform card_private.gate(p_gate); perform pg_advisory_xact_lock(hashtext('card:wallet:take'));
 select array_agg(wallet_id) into ids from (select wallet_id from public.card_wallet_jobs where due_at<=now() order by due_at limit least(p_n,20)) j;
 perform 1 from public.card_wallets where id=any(ids) order by id for update;
 with t as (update public.card_wallet_jobs set tries=tries+1, due_at=now()+interval '1 minute' where wallet_id=any(ids) returning wallet_id,ver,tries),
  w as (update public.card_wallets x set tag=nextval('card_private.wallet_tag') from t where x.id=t.wallet_id returning x.*)
 select coalesce(jsonb_agg(card_private.wallet_json(w)||jsonb_build_object('ver',t.ver,'tries',t.tries,'loud',(select count(*) from unnest(w.notes) n where n>now()-interval '24 hours')<3,
  'push',(select coalesce(jsonb_agg(d.push_token),'[]') from public.card_wallet_devices d where d.wallet_id=w.id))),'[]') into r from w join t on t.wallet_id=w.id; return r; end $$;
-- p_all: [{id, ver, ok, code, dead: [push tokens], loud}]. Fifth failure: written in the studio's list, then tried every six hours for a week
create or replace function public.card_wallet_done(p_gate text, p_all jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare x jsonb; j public.card_wallet_jobs; begin
 perform card_private.gate(p_gate);
 for x in select e from jsonb_array_elements(p_all) e order by e->>'id' loop
  perform 1 from public.card_wallets where id=(x->>'id')::uuid for update;
  delete from public.card_wallet_devices where wallet_id=(x->>'id')::uuid and push_token in (select jsonb_array_elements_text(coalesce(x->'dead','[]')));
  if (x->>'loud')::boolean then update public.card_wallets set notes=(select coalesce(array_agg(n),'{}') from unnest(notes) n where n>now()-interval '24 hours')||now() where id=(x->>'id')::uuid; end if;
  select * into j from public.card_wallet_jobs where wallet_id=(x->>'id')::uuid for update; if j.wallet_id is null then continue; end if;
  if (x->>'ok')::boolean then
   if j.ver=(x->>'ver')::int then delete from public.card_wallet_jobs where wallet_id=j.wallet_id; else update public.card_wallet_jobs set due_at=now(), tries=0 where wallet_id=j.wallet_id; end if;
  elsif j.ver=(x->>'ver')::int then
   if j.tries=5 then perform public.card_log(p_gate,'wallet',coalesce(x->>'code','fail')); end if;
   if j.tries>=33 then delete from public.card_wallet_jobs where wallet_id=j.wallet_id;
   else update public.card_wallet_jobs set due_at=now()+(array['1 minute','5 minutes','30 minutes','2 hours'])[j.tries]::interval where wallet_id=j.wallet_id and j.tries<5;
    update public.card_wallet_jobs set due_at=now()+interval '6 hours' where wallet_id=j.wallet_id and j.tries>=5; end if;
  end if;
 end loop;
 return jsonb_build_object('next',(select greatest(0,ceil(extract(epoch from min(due_at)-now())))::int from public.card_wallet_jobs)); end $$;

-- the fixed picture at the counter: exactly what the 4 digits do. It finds the customer in this shop only, and never opens a gift
create or replace function card_private.wallet_code(p_shop uuid, p_qr_hash text) returns text language plpgsql stable set search_path='' as $$
declare w public.card_wallets; begin
 select * into w from public.card_wallets where qr_hash=p_qr_hash; if w.id is null then return 'code_old'; end if; if w.shop_id<>p_shop then return 'other_shop'; end if;
 return (select code from public.cards where shop_id=w.shop_id and seed=w.seed and status<>'redeemed'); end $$;
create or replace function public.card_till_wallet(p_gate text, p_session text, p_qr_hash text) returns jsonb language plpgsql security definer set search_path='' as $$
declare f public.card_staff; k text; begin
 perform card_private.gate(p_gate); f := card_private.staff(p_session);
 if card_private.full('scan:'||f.id,12,'5 minutes') then return jsonb_build_object('error','too_many'); end if;
 k := card_private.wallet_code(f.shop_id,p_qr_hash);
 if k='code_old' then insert into public.card_limits(key) values('scan:'||f.id); end if;
 if k in ('code_old','other_shop') then return jsonb_build_object('error',k); end if;
 return public.card_till_person(p_gate,p_session,k)||'{"wallet":true}'; end $$;
create or replace function public.card_owner_wallet(p_gate text, p_shop uuid, p_qr_hash text) returns jsonb language plpgsql security definer set search_path='' as $$
declare s public.card_shops; c public.cards; k text; begin
 perform card_private.gate(p_gate); s := card_private.open_mine(p_shop);
 if not card_private.hit('find:o:'||s.id,600,'10 minutes') then return jsonb_build_object('error','too_many'); end if;
 k := card_private.wallet_code(s.id,p_qr_hash); if k in ('code_old','other_shop') then return jsonb_build_object('error',k); end if;
 select * into c from public.cards where shop_id=s.id and code=k and status<>'redeemed'; if c.id is null then return jsonb_build_object('error','no_card'); end if;
 return jsonb_build_object('card',card_private.card_json(c),'wait',card_private.wait(c,s),'_seed',c.seed,'wallet',true); end $$;

create or replace function public.card_backup(p_gate text) returns jsonb language plpgsql security definer set search_path='' as $$ begin
 perform card_private.gate(p_gate);
 return jsonb_build_object('at',now(),'card_shops',(select coalesce(jsonb_agg(t),'[]') from public.card_shops t),'card_programs',(select coalesce(jsonb_agg(t),'[]') from public.card_programs t),
  'card_staff',(select coalesce(jsonb_agg(t),'[]') from public.card_staff t),'cards',(select coalesce(jsonb_agg(t),'[]') from public.cards t),'card_events',(select coalesce(jsonb_agg(t order by t.id),'[]') from public.card_events t),
  'card_wallets',(select coalesce(jsonb_agg(t),'[]') from public.card_wallets t),'card_wallet_devices',(select coalesce(jsonb_agg(t),'[]') from public.card_wallet_devices t),'card_wallet_jobs',(select coalesce(jsonb_agg(t),'[]') from public.card_wallet_jobs t)); end $$;

do $$ declare f record; begin
 for f in select p.oid::regprocedure n, s.nspname from pg_proc p join pg_namespace s on s.oid=p.pronamespace where s.nspname='card_private' or (s.nspname='public' and p.proname ~ '^card_') loop
  execute format('revoke all on function %s from public, anon, authenticated', f.n);
  if f.nspname='public' then execute format('grant execute on function %s to anon, authenticated', f.n); end if;
 end loop; end $$;
