-- The studio's own panel. Additive only: one small table, one empty column, one trigger that names the studio in the log, and functions.
-- The pages and the server from before keep working, so going back needs no change here. Nothing is ever erased: a removed shop is put aside and can return.
create table if not exists card_private.clients (
 owner_id uuid primary key references auth.users(id) on delete cascade,
 max_shops int check (max_shops between 0 and 50), -- empty: the same number as everybody
 blocked_at timestamptz, held jsonb not null default '{}'); -- held: what each shop was before its owner was stopped
alter table card_private.clients enable row level security; revoke all on card_private.clients from public, anon, authenticated;
-- signing in is not enough for the panel: it also asks for the studio's own code, every time the page is opened. A row here is one open page
create table if not exists card_private.admin_keys (key_hash text primary key, user_id uuid not null references auth.users(id) on delete cascade, expires_at timestamptz not null);
alter table card_private.admin_keys enable row level security; revoke all on card_private.admin_keys from public, anon, authenticated;
alter table public.card_shops add column if not exists gone jsonb; -- {at, was}: put aside by the studio

create or replace function card_private.max_shops(p_owner uuid) returns int language sql stable set search_path='' as $$
 select coalesce((select max_shops from card_private.clients where owner_id=p_owner),card_private.cfg('max_shops')) $$;
create or replace function card_private.me() returns uuid language plpgsql stable security definer set search_path='' as $$
declare e text; b boolean := false; begin
 select email into e from auth.users where id=auth.uid() and email_confirmed_at is not null and (banned_until is null or banned_until<now());
 if e is null then raise exception 'not_signed_in'; end if;
 if to_regclass('private.blocks') is not null then execute 'select exists(select 1 from private.blocks where canonical_email=private.canon($1))' into b using e; end if;
 if b or exists(select 1 from card_private.clients where owner_id=auth.uid() and blocked_at is not null) then raise exception 'banned'; end if;
 return auth.uid(); end $$;
-- the page's key comes in a header set by our server only. No key, or no code set at all: closed
create or replace function card_private.unlocked() returns boolean language sql stable security definer set search_path='' as $$
 select card_private.is_admin() and exists(select 1 from card_private.admin_keys where user_id=auth.uid() and expires_at>now() and key_hash=nullif(current_setting('request.headers',true),'')::json->>'x-admin-key') $$;
create or replace function card_private.admin(p_gate text) returns uuid language plpgsql stable set search_path='' as $$
declare u uuid; begin perform card_private.gate(p_gate); u := card_private.me(); if not card_private.is_admin() then raise exception 'forbidden'; end if;
 if not card_private.unlocked() then raise exception 'locked'; end if; return u; end $$;
-- every tool of a shop asks here first. Its owner, or the studio
create or replace function card_private.mine(p_shop uuid) returns public.card_shops language plpgsql stable set search_path='' as $$
declare s public.card_shops; u uuid := card_private.me(); begin
 select * into s from public.card_shops where id=p_shop and gone is null and (owner_id=u or card_private.unlocked());
 if s.id is null then raise exception '%',case when card_private.is_admin() and not card_private.unlocked() then 'locked' else 'not_yours' end; end if; return s; end $$;
-- what the studio does inside somebody's shop is written under the studio's name, never the owner's
create or replace function card_private.signed() returns trigger language plpgsql security definer set search_path='' as $$ begin
 if auth.uid() is not null and not exists(select 1 from public.card_shops where id=new.shop_id and owner_id=auth.uid()) then new.who := 'مطل ستوديو'; end if; return new; end $$;
drop trigger if exists signed on public.card_events;
create trigger signed before insert on public.card_events for each row when (new.staff_id is null and new.who='صاحب المحل') execute function card_private.signed();

create or replace function public.card_owner(p_gate text) returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid; begin perform card_private.gate(p_gate); u := card_private.me();
 return jsonb_build_object('email',(select lower(email) from auth.users where id=u),'admin',card_private.is_admin(),'max',card_private.max_shops(u),
  'can_create',(select count(*) from public.card_shops where owner_id=u and gone is null)<card_private.max_shops(u),
  'shops',coalesce((select jsonb_agg(card_private.shop_full(s,p_gate) order by s.created_at) from public.card_shops s where owner_id=u and gone is null),'[]')); end $$;
create or replace function public.card_create(p_gate text, d jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid; s public.card_shops; p public.card_programs; n text := card_private.clean(d->>'name'); r text := card_private.clean(d->>'reward'); begin
 perform card_private.gate(p_gate); u := card_private.me();
 perform pg_advisory_xact_lock(hashtextextended('card:create:'||u,0));
 if (select count(*) from public.card_shops where owner_id=u and gone is null)>=card_private.max_shops(u) then raise exception 'shops_full'; end if;
 if length(n) not between 2 and 40 then raise exception 'bad_name'; end if;
 if length(r) not between 2 and 50 then raise exception 'bad_reward'; end if;
 if not public.card_slug_free(p_gate,d->>'slug') then raise exception 'slug_taken'; end if;
 begin
  insert into public.card_shops(owner_id,slug,name,kind,color,stamp,logo,tz) values(u,d->>'slug',n,d->>'kind',lower(d->>'color'),d->>'stamp',coalesce(d->>'logo',''),
   coalesce((select name from pg_timezone_names where name=d->>'tz'),'Africa/Cairo')) returning * into s;
  insert into public.card_programs(shop_id,version,goal,reward) values(s.id,1,(d->>'goal')::int,r) returning * into p;
 exception when unique_violation then raise exception 'slug_taken'; when check_violation or not_null_violation or invalid_text_representation then raise exception 'bad_request'; end;
 update public.card_shops set program_id=p.id where id=s.id returning * into s;
 perform card_private.add_staff(s.id,p_gate); perform card_private.note(s.id,'shop','صاحب المحل');
 return jsonb_build_object('shop',card_private.shop_full(s,p_gate)); end $$;

-- ===== the panel =====
-- five tries in a quarter of an hour, twenty in a day. The code itself is kept only as a bcrypt hash
create or replace function public.card_admin_unlock(p_gate text, p_code text, p_key text) returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid; h text; begin
 perform card_private.gate(p_gate); u := card_private.me(); if not card_private.is_admin() then raise exception 'forbidden'; end if;
 if coalesce(p_key,'') !~ '^[0-9a-f]{64}$' then raise exception 'bad_request'; end if;
 if not card_private.hit('admin:'||u,5,'15 minutes') or not card_private.hit('admin-day:'||u,20,'1 day') then return jsonb_build_object('error','too_many'); end if;
 select value into h from card_private.config where key='admin_code';
 if h is null or coalesce(p_code,'')='' or extensions.crypt(p_code,h)<>h then insert into public.card_errors(place,code) values('admin','wrong code'); return jsonb_build_object('error','bad_admin'); end if;
 delete from public.card_limits where key in ('admin:'||u,'admin-day:'||u); delete from card_private.admin_keys where expires_at<now();
 insert into card_private.admin_keys values(p_key,u,now()+interval '12 hours'); return '{"ok":true}'; end $$;
create or replace function public.card_admin_check(p_gate text) returns void language plpgsql security definer set search_path='' as $$ begin perform card_private.admin(p_gate); end $$;
-- a new code closes every other open page
create or replace function public.card_admin_code(p_gate text, p_code text) returns jsonb language plpgsql security definer set search_path='' as $$ begin
 perform card_private.admin(p_gate); if coalesce(p_code,'') !~ '^[0-9]{6,12}$' then raise exception 'bad_request'; end if;
 insert into card_private.config values('admin_code',extensions.crypt(p_code,extensions.gen_salt('bf',10))) on conflict (key) do update set value=excluded.value;
 delete from card_private.admin_keys where key_hash<>current_setting('request.headers',true)::json->>'x-admin-key'; return '{"ok":true}'; end $$;
create or replace function public.card_admin_panel(p_gate text) returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid := card_private.admin(p_gate); r jsonb; bad text[] := '{}'; begin
 if to_regclass('private.blocks') is not null then execute 'select coalesce(array_agg(canonical_email),''{}'') from private.blocks' into bad; end if;
 with c as (select shop_id,count(*) n from public.cards where status<>'redeemed' group by 1),
  e as (select shop_id,max(at) at,count(*) filter (where kind='reward') gifts,coalesce(sum(count) filter (where kind='stamp' and undone_at is null and at>=date_trunc('day',now() at time zone 'Africa/Cairo') at time zone 'Africa/Cairo'),0) today from public.card_events group by 1),
  s as (select x.*,coalesce(c.n,0) cards,e.at last,coalesce(e.gifts,0) gifts,coalesce(e.today,0) today,lower(a.email) email from public.card_shops x join auth.users a on a.id=x.owner_id left join c on c.shop_id=x.id left join e on e.shop_id=x.id)
 select jsonb_build_object(
  'totals',(select jsonb_build_object('shops',count(*) filter (where status='active'),'cards',coalesce(sum(cards),0),'today',coalesce(sum(today),0)) from s where gone is null),
  'shops',coalesce((select jsonb_agg(jsonb_build_object('id',id,'slug',slug,'name',name,'status',status,'gone',gone->>'at','created_at',created_at,'owner',owner_id,'email',email,'mine',owner_id=u,'cards',cards,'gifts',gifts,'last',last) order by created_at desc) from s),'[]'),
  'clients',coalesce((select jsonb_agg(jsonb_build_object('id',a.id,'email',lower(a.email),'mine',a.id=u,'admin',exists(select 1 from card_private.admins d where d.email=lower(a.email)),
    'shops',(select count(*) from s where owner_id=a.id and gone is null),'cards',(select coalesce(sum(cards),0) from s where owner_id=a.id and gone is null),'max',card_private.max_shops(a.id),
    'blocked',k.blocked_at,'menu_blocked',private.canon(a.email)=any(bad),'created_at',a.created_at,'last',a.last_sign_in_at) order by a.created_at desc)
   from auth.users a left join card_private.clients k on k.owner_id=a.id where k.owner_id is not null or exists(select 1 from s where owner_id=a.id)),'[]'),
  'errors',coalesce((select jsonb_agg(x) from (select place,code,count(*) n,max(at) at from public.card_errors where at>now()-interval '30 days' group by 1,2 order by 4 desc limit 50) x),'[]')) into r;
 return r; end $$;
create or replace function public.card_admin_shop(p_gate text, p_shop uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare s public.card_shops; begin perform card_private.admin(p_gate); s := card_private.mine(p_shop);
 return jsonb_build_object('email',(select lower(email) from auth.users where id=s.owner_id),'shop',card_private.shop_full(s,p_gate)); end $$;
-- customers of every shop: by name or by number, newest first
create or replace function public.card_admin_people(p_gate text, p_q text) returns jsonb language plpgsql security definer set search_path='' as $$
declare k text := card_private.key(left(p_q,30)); begin perform card_private.admin(p_gate);
 return jsonb_build_object('total',(select count(*) from public.cards c join public.card_shops s on s.id=c.shop_id where c.status<>'redeemed' and s.gone is null),'list',coalesce((select jsonb_agg(x.j) from (
  select card_private.card_json(c)||jsonb_build_object('shop',s.id,'shop_name',s.name,'color',s.color,'stamp',s.stamp) j from public.cards c join public.card_shops s on s.id=c.shop_id
  where c.status<>'redeemed' and s.gone is null and case when k ~ '^[0-9]+$' then c.code=k else k='' or position(k in card_private.key(c.name))>0 end
  order by coalesce(c.last_stamp_at,c.created_at) desc limit 60) x),'[]')); end $$;
create or replace function public.card_admin_log(p_gate text, p_before bigint) returns jsonb language plpgsql security definer set search_path='' as $$ begin perform card_private.admin(p_gate);
 return jsonb_build_object('events',coalesce((select jsonb_agg(card_private.event_json(e)||jsonb_build_object('shop',s.id,'shop_name',s.name,'can_back',false) order by e.id desc) from (select * from public.card_events where p_before is null or id<p_before order by id desc limit 40) e join public.card_shops s on s.id=e.shop_id),'[]')); end $$;

-- stop, start, remove or bring back a shop
create or replace function public.card_admin_do(p_gate text, p_shop uuid, p_do text, p_why text) returns jsonb language plpgsql security definer set search_path='' as $$
declare s public.card_shops; w text := left(card_private.clean(p_why),200); begin
 perform card_private.admin(p_gate); select * into s from public.card_shops where id=p_shop for update; if s.id is null then raise exception 'no_shop'; end if;
 if p_do in ('start','back') and exists(select 1 from card_private.clients where owner_id=s.owner_id and blocked_at is not null) then raise exception 'owner_blocked'; end if;
 if p_do='stop' and s.gone is null and s.status<>'suspended' then update public.card_shops set status='suspended',updated_at=now() where id=s.id; perform card_private.note(s.id,'pause','مطل ستوديو',null,null,w);
 elsif p_do='start' and s.gone is null and s.status='suspended' then update public.card_shops set status='active',updated_at=now() where id=s.id; perform card_private.note(s.id,'resume','مطل ستوديو');
 elsif p_do='remove' and s.gone is null then update public.card_shops set gone=jsonb_build_object('at',now(),'was',s.status),status='suspended',updated_at=now() where id=s.id; perform card_private.note(s.id,'pause','مطل ستوديو',null,null,'المحل اتمسح');
 elsif p_do='back' and s.gone is not null then update public.card_shops set status=s.gone->>'was',gone=null,updated_at=now() where id=s.id; perform card_private.note(s.id,'resume','مطل ستوديو',null,null,'المحل رجع بعد المسح');
 elsif p_do is null or p_do not in ('stop','start','remove','back') then raise exception 'bad_request'; end if;
 return '{"ok":true}'; end $$;
-- stop a client: they cannot come in, and every shop of theirs is closed until the studio opens the account again. Or change how many shops they may have
create or replace function public.card_admin_client(p_gate text, p_owner uuid, p_do text, p_max int) returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid := card_private.admin(p_gate); k card_private.clients; s public.card_shops; h jsonb := '{}'; begin
 if not exists(select 1 from public.card_shops where owner_id=p_owner) and not exists(select 1 from card_private.clients where owner_id=p_owner) then raise exception 'no_client'; end if;
 insert into card_private.clients(owner_id) values(p_owner) on conflict do nothing; select * into k from card_private.clients where owner_id=p_owner for update;
 if p_do='limit' and p_max between 0 and 50 then update card_private.clients set max_shops=p_max where owner_id=p_owner;
 elsif p_do='stop' then
  if p_owner=u or exists(select 1 from card_private.admins a join auth.users x on lower(x.email)=a.email where x.id=p_owner) then raise exception 'admin_ban'; end if;
  if k.blocked_at is null then
   for s in select * from public.card_shops where owner_id=p_owner order by id for update loop
    if s.gone is not null then h := h||jsonb_build_object(s.id,s.gone->>'was'); update public.card_shops set gone=jsonb_set(gone,'{was}','"suspended"') where id=s.id;
    elsif s.status<>'suspended' then h := h||jsonb_build_object(s.id,s.status); update public.card_shops set status='suspended',updated_at=now() where id=s.id; perform card_private.note(s.id,'pause','مطل ستوديو'); end if;
   end loop;
   update card_private.clients set blocked_at=now(),held=h where owner_id=p_owner;
  end if;
 elsif p_do='start' then
  if k.blocked_at is not null then
   update card_private.clients set blocked_at=null,held='{}' where owner_id=p_owner;
   for s in select * from public.card_shops where owner_id=p_owner and k.held ? (id::text) order by id for update loop
    if s.gone is not null then update public.card_shops set gone=jsonb_set(gone,'{was}',k.held->(s.id::text)) where id=s.id;
    elsif s.status='suspended' then update public.card_shops set status=k.held->>(s.id::text),updated_at=now() where id=s.id; perform card_private.note(s.id,'resume','مطل ستوديو'); end if;
   end loop;
  end if;
 else raise exception 'bad_request'; end if;
 return '{"ok":true}'; end $$;

-- the daily copy also carries who is stopped and how many shops each may have
create or replace function public.card_backup(p_gate text) returns jsonb language plpgsql security definer set search_path='' as $$ begin
 perform card_private.gate(p_gate);
 return jsonb_build_object('at',now(),'card_shops',(select coalesce(jsonb_agg(t),'[]') from public.card_shops t),'card_programs',(select coalesce(jsonb_agg(t),'[]') from public.card_programs t),
  'card_staff',(select coalesce(jsonb_agg(t),'[]') from public.card_staff t),'cards',(select coalesce(jsonb_agg(t),'[]') from public.cards t),'card_events',(select coalesce(jsonb_agg(t order by t.id),'[]') from public.card_events t),
  'card_wallets',(select coalesce(jsonb_agg(t),'[]') from public.card_wallets t),'card_wallet_devices',(select coalesce(jsonb_agg(t),'[]') from public.card_wallet_devices t),'card_wallet_jobs',(select coalesce(jsonb_agg(t),'[]') from public.card_wallet_jobs t),
  'clients',(select coalesce(jsonb_agg(t),'[]') from card_private.clients t)); end $$;

do $$ declare f record; begin
 for f in select p.oid::regprocedure n, s.nspname from pg_proc p join pg_namespace s on s.oid=p.pronamespace where s.nspname='card_private' or (s.nspname='public' and p.proname in ('card_owner','card_create','card_backup','card_admin_unlock','card_admin_check','card_admin_code','card_admin_panel','card_admin_shop','card_admin_people','card_admin_log','card_admin_do','card_admin_client')) loop
  execute format('revoke all on function %s from public, anon, authenticated', f.n);
  if f.nspname='public' then execute format('grant execute on function %s to anon, authenticated', f.n); end if;
 end loop; end $$;
