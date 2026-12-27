-- Stand-in for Supabase and for the menu's side, for the local test database and the trial project only.
create schema if not exists private; revoke all on schema private from public;
create table private.config(key text primary key, value text);
insert into private.config values('daily_email_cap','30'),('daily_new_email_cap','20'),('mail_user','studio@example.com');
create table private.blocks(canonical_email text primary key, reason text, created_at timestamptz default now());
create table private.otp_requests(id bigint generated always as identity, canonical_email text, ip text, created_at timestamptz default now(), kind text);
create table public.restaurants(id uuid primary key default gen_random_uuid(), canonical_email text, owner_id uuid, name text, created_at timestamptz default now());
alter table private.config enable row level security; alter table private.blocks enable row level security; alter table private.otp_requests enable row level security; alter table public.restaurants enable row level security;
create function private.cfg(k text) returns int language sql stable set search_path='' as $$ select value::int from private.config where key=k $$;
create function private.canon(e text) returns text language plpgsql immutable set search_path='' as $$
declare l text; d text; begin e := lower(trim(e)); l := split_part(split_part(e,'@',1),'+',1); d := split_part(e,'@',2);
 if d in ('gmail.com','googlemail.com') then l := replace(l,'.',''); d := 'gmail.com'; end if; return l||'@'||d; end $$;
