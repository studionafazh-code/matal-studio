-- Matal Menu, ordering. Adds only: no table that is there changes and no row in it changes. Safe to run twice. 02_orders_back.sql goes back.
-- 1. One record for a shop (public.shops) that ties its menu to its loyalty card. Who owns it is always asked from the restaurant, so there is one answer.
-- 2. Orders. The prices and the total are made here from the menu, never taken from the customer's phone.
-- 3. get_menu says whether the shop takes orders. Until an owner turns it on, every menu is exactly as it was.

create table if not exists public.shops(
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null unique, -- not a foreign key: an owner can delete a restaurant and bring it back with the same id within a week
  card_shop_id uuid,                  -- the loyalty card's shop. Several branches may share one card
  orders_on boolean not null default false,
  orders_wa boolean not null default true, -- offer the customer to send a copy on WhatsApp
  created_at timestamptz not null default now());

create table if not exists public.orders(
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops(id),
  day date not null, no int not null, -- the number that is called out. It starts again every day at 4 in the morning
  key_hash text not null unique,      -- sha256 of the customer's own key: it opens this order only, and the same key sent twice is one order
  way text not null check (way in ('dine','pickup')),
  table_no text not null default '' check (length(table_no)<=10),
  name text not null default '' check (length(name)<=30),
  note text not null default '' check (length(note)<=140),
  items jsonb not null, total numeric(12,3) not null, currency text not null,
  status text not null default 'new' check (status in ('new','accepted','ready','done','rejected','cancelled')),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  unique(shop_id,day,no));
create index if not exists orders_open on public.orders(shop_id,created_at) where status in ('new','accepted','ready');
create index if not exists orders_words on public.orders(created_at) where name<>'' or note<>'';
alter table public.shops enable row level security; alter table public.orders enable row level security;
revoke all on public.shops, public.orders from public, anon, authenticated;

create or replace function private.order_day() returns date language sql stable set search_path='' as $$ select ((now() at time zone 'Asia/Riyadh')-interval '4 hours')::date $$;
-- how this place can take an order from the menu. Delivery is not one of them yet. Nothing written means both
create or replace function private.order_ways(r public.restaurants) returns jsonb language sql immutable set search_path='' as $$
  select coalesce(jsonb_agg(w),'[]') from unnest(array['dine','pickup']) w where not r.cloud and (cardinality(r.service)=0 or w=any(r.service)) $$;
create or replace function private.order_flag(r public.restaurants) returns jsonb language sql stable set search_path='' as $$
  select jsonb_build_object('ways',private.order_ways(r),'wa',s.orders_wa) from public.shops s where s.restaurant_id=r.id and s.orders_on and private.order_ways(r)<>'[]' $$;

-- the same function as before, and 'orders' at its end
create or replace function public.get_menu(p_slug text) returns jsonb language sql stable security definer set search_path='' as $$
  select case when status<>'active' or exists(select 1 from private.blocks b where b.canonical_email=r.canonical_email) then jsonb_build_object('state','off')
    when item_count<private.cfg('min_items_to_publish') then jsonb_build_object('state','draft','name',name)
    else jsonb_build_object('state','live','slug',slug,'name',name,'tagline',tagline,'place',place,'currency',currency,'menu',menu,'zone',zone,'zone_group',zone_group,'map_url',map_url,'cloud',cloud,'radius',radius_km,'contact',order_contact,
      'kefak',private.cfg('pick_enabled')=1,'kefak_here',private.cfg('pick_enabled')=1 and listed and private.has_main(menu))
      || coalesce((select jsonb_build_object('orders',f) from private.order_flag(r) f where f is not null),'{}') end
  from public.restaurants r where slug=lower(p_slug) $$;

create or replace function private.order_json(o public.orders) returns jsonb language sql stable set search_path='' as $$
  select jsonb_build_object('no',o.no,'status',o.status,'way',o.way,'table',o.table_no,'name',o.name,'note',o.note,'items',o.items,'total',o.total,'currency',o.currency,'at',o.created_at,'moved',o.updated_at) $$;

/* ---------- the customer ---------- */
-- p_total is what the customer saw. If the menu says another number now, nothing is ordered and the page shows the new prices
create or replace function public.order_place(p_gate text,p_visitor text,p_slug text,p_key text,p_way text,p_table text,p_name text,p_note text,p_items jsonb,p_total numeric) returns jsonb language plpgsql security definer set search_path='' as $$
declare r public.restaurants; s public.shops; o public.orders; h text; lines jsonb; gone jsonb; t numeric; v_table text; v_name text; v_note text; begin
  if not private.gate_ok(p_gate) then raise exception 'forbidden'; end if;
  if coalesce(p_key,'') !~ '^[0-9a-f]{32}$' then raise exception 'bad_request'; end if;
  h := encode(extensions.digest(p_key,'sha256'),'hex');
  perform pg_advisory_xact_lock(hashtextextended('order:'||h,0));
  select * into o from public.orders where key_hash=h; if found then return private.order_json(o); end if; -- the answer was lost on the way and the phone asked again
  select * into r from public.restaurants where slug=lower(p_slug) for share;
  if r.id is null or public.get_menu(p_slug)->'orders' is null then return jsonb_build_object('error','closed'); end if;
  select * into s from public.shops where restaurant_id=r.id;
  if not private.order_ways(r) ? coalesce(p_way,'') then raise exception 'bad_way'; end if;
  v_table := case when p_way='dine' then private.clean(p_table) else '' end; v_name := private.clean(p_name); v_note := private.clean(p_note);
  if p_way='dine' and length(v_table) not between 1 and 10 then raise exception 'bad_table'; end if;
  if length(v_name)>30 or p_way='pickup' and length(v_name)<2 then raise exception 'bad_name'; end if;
  if length(v_note)>140 then raise exception 'bad_note'; end if;
  if jsonb_typeof(p_items) is distinct from 'array' or jsonb_array_length(p_items) not between 1 and 40 then raise exception 'bad_request'; end if;
  if exists(select 1 from jsonb_array_elements(p_items) i where jsonb_typeof(i)<>'object' or coalesce(i->>'id','')='' or coalesce(i->>'qty','') !~ '^([1-9]|[1-4][0-9]|50)$') then raise exception 'bad_request'; end if;
  if (select count(distinct i->>'id') from jsonb_array_elements(p_items) i)<>jsonb_array_length(p_items) then raise exception 'bad_request'; end if;
  with m as (select i from jsonb_array_elements(r.menu) c, jsonb_array_elements(c->'items') i where coalesce(i->>'available','true')<>'false'),
    w as (select p->>'id' id,(p->>'qty')::int qty,n from jsonb_array_elements(p_items) with ordinality x(p,n))
  select jsonb_agg(jsonb_build_object('id',w.id,'name',m.i->>'name','price',(m.i->>'price')::numeric,'qty',w.qty) order by w.n) filter(where m.i is not null),
    jsonb_agg(w.id) filter(where m.i is null), sum((m.i->>'price')::numeric*w.qty) into lines,gone,t from w left join m on m.i->>'id'=w.id;
  if gone is not null then return jsonb_build_object('error','gone','items',gone); end if;
  if t is distinct from p_total then return jsonb_build_object('error','price'); end if;
  -- everybody on the shop's wifi shares one address, so one visitor's limit is wide. A shop with 60 unanswered orders is not answering
  perform pg_advisory_xact_lock(hashtextextended('orders:'||s.id,0));
  if (select count(*) from private.pick_hits where visitor=p_visitor and kind='order:'||s.id and at>now()-interval '10 minutes')>=20 then return jsonb_build_object('error','too_many'); end if;
  if (select count(*) from public.orders where shop_id=s.id and status='new' and created_at>now()-interval '12 hours')>=60 then return jsonb_build_object('error','full'); end if;
  insert into private.pick_hits(visitor,kind) values(p_visitor,'order:'||s.id);
  insert into public.orders(shop_id,day,no,key_hash,way,table_no,name,note,items,total,currency)
    values(s.id,private.order_day(),(select coalesce(max(no),0)+1 from public.orders where shop_id=s.id and day=private.order_day()),h,p_way,v_table,v_name,v_note,lines,t,r.currency) returning * into o;
  -- names and notes are for serving the order. After 30 days only the food and the money stay
  update public.orders set name='',note='' where (name<>'' or note<>'') and created_at<now()-interval '30 days';
  return private.order_json(o); end $$;

create or replace function public.order_state(p_gate text,p_key text) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare o public.orders; begin
  if not private.gate_ok(p_gate) then raise exception 'forbidden'; end if;
  select * into o from public.orders where key_hash=encode(extensions.digest(coalesce(p_key,''),'sha256'),'hex');
  if not found then return jsonb_build_object('error','no_order'); end if; return private.order_json(o); end $$;
-- only while nobody in the shop has taken it. Whoever comes second, the customer or the shop, is told
create or replace function public.order_cancel(p_gate text,p_key text) returns jsonb language plpgsql security definer set search_path='' as $$ begin
  if not private.gate_ok(p_gate) then raise exception 'forbidden'; end if;
  update public.orders set status='cancelled',updated_at=now() where key_hash=encode(extensions.digest(coalesce(p_key,''),'sha256'),'hex') and status='new';
  return public.order_state(p_gate,p_key); end $$;

/* ---------- the shop ---------- */
create or replace function private.my_restaurant(p_id uuid) returns public.restaurants language plpgsql stable set search_path='' as $$
declare r public.restaurants; begin
  perform private.me(); select * into r from public.restaurants where id=p_id and owner_id=auth.uid();
  if not found then raise exception 'not_yours'; end if; return r; end $$;

create or replace function public.orders_board(p_id uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare r public.restaurants := private.my_restaurant(p_id); s public.shops; begin
  select * into s from public.shops where restaurant_id=r.id;
  return jsonb_build_object('on',coalesce(s.orders_on,false),'wa',coalesce(s.orders_wa,true),'ways',private.order_ways(r),'card',s.card_shop_id,
    'cards',coalesce((select jsonb_agg(jsonb_build_object('id',c.id,'name',c.name) order by c.created_at) from public.card_shops c where c.owner_id=auth.uid()),'[]'),
    'open',coalesce((select jsonb_agg(private.order_json(o)||jsonb_build_object('id',o.id) order by o.created_at) from (select * from public.orders where shop_id=s.id and status in ('new','accepted','ready') order by created_at limit 200) o),'[]'),
    'past',coalesce((select jsonb_agg(private.order_json(o)||jsonb_build_object('id',o.id) order by o.updated_at desc) from (select * from public.orders where shop_id=s.id and day=private.order_day() and status in ('done','rejected','cancelled') order by updated_at desc limit 50) o),'[]'),
    'day',(select jsonb_build_object('n',count(*),'total',coalesce(sum(total),0)) from public.orders where shop_id=s.id and day=private.order_day() and status='done')); end $$;

-- p_from is what the screen showed. Two people on two screens: the first one moves the order, the second is told it moved
create or replace function public.order_move(p_order uuid,p_from text,p_to text) returns jsonb language plpgsql security definer set search_path='' as $$
declare o public.orders; begin
  perform private.me();
  if p_from||'>'||p_to <> all(array['new>accepted','new>rejected','accepted>ready','accepted>rejected','ready>done','ready>accepted','done>ready']) then raise exception 'bad_request'; end if;
  update public.orders x set status=p_to,updated_at=now() from public.shops s join public.restaurants r on r.id=s.restaurant_id
    where x.id=p_order and x.status=p_from and s.id=x.shop_id and r.owner_id=auth.uid() returning x.* into o;
  if o.id is null then return jsonb_build_object('error','changed'); end if;
  return private.order_json(o)||jsonb_build_object('id',o.id); end $$;

-- turning it on the first time makes the shop's record. With one restaurant and one card, they are tied by themselves
create or replace function public.orders_set(p_id uuid,p_on boolean,p_wa boolean,p_card uuid) returns void language plpgsql security definer set search_path='' as $$
declare r public.restaurants := private.my_restaurant(p_id); c uuid := p_card; begin
  if p_on and private.order_ways(r)='[]' then raise exception 'no_way'; end if;
  if c is not null and not exists(select 1 from public.card_shops where id=c and owner_id=auth.uid()) then raise exception 'not_yours'; end if;
  if c is null and not exists(select 1 from public.shops where restaurant_id=p_id) and (select count(*) from public.restaurants where owner_id=auth.uid())=1 and (select count(*) from public.card_shops where owner_id=auth.uid())=1 then
    select id into c from public.card_shops where owner_id=auth.uid(); end if;
  insert into public.shops(restaurant_id,card_shop_id,orders_on,orders_wa) values(p_id,c,coalesce(p_on,false),coalesce(p_wa,true))
    on conflict(restaurant_id) do update set card_shop_id=excluded.card_shop_id,orders_on=excluded.orders_on,orders_wa=excluded.orders_wa; end $$;

-- Supabase gives every new function to visitors by itself, so each one is taken back by name
revoke all on function public.order_place(text,text,text,text,text,text,text,text,jsonb,numeric), public.order_state(text,text), public.order_cancel(text,text), public.orders_board(uuid), public.order_move(uuid,text,text), public.orders_set(uuid,boolean,boolean,uuid) from public, anon, authenticated;
grant execute on function public.order_place(text,text,text,text,text,text,text,text,jsonb,numeric), public.order_state(text,text), public.order_cancel(text,text) to anon;
grant execute on function public.orders_board(uuid), public.order_move(uuid,text,text), public.orders_set(uuid,boolean,boolean,uuid) to authenticated;
revoke all on function private.order_day(), private.order_ways(public.restaurants), private.order_flag(public.restaurants), private.order_json(public.orders), private.my_restaurant(uuid) from public, anon, authenticated;
