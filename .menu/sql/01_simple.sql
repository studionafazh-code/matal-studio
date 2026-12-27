-- Matal Menu, simpler start. Adds only: nothing is dropped and no restaurant row changes. Safe to run twice.
-- 1. A restaurant can be made from its name alone. The studio's phone, the zone and the service are asked for later, and only for being recommended.
-- 2. The address can still change after publishing until the code is first printed or shared (new restaurants only).
-- 3. Reading photos of a paper menu has a daily limit for each account and one for the whole site.

alter table public.restaurants add column if not exists slug_open boolean not null default false;

create table if not exists private.photo_use(day date not null, who text not null, n int not null default 0, primary key(day,who));
alter table private.photo_use enable row level security;
insert into private.config(key,value) values('photo_per_day','12'),('photo_daily_cap','150') on conflict(key) do nothing;

-- one step: both limits are checked and counted together, so two photos at once cannot pass the last place
create or replace function public.photo_start(p_gate text) returns text language plpgsql security definer set search_path='' as $$
declare c text := private.canon(private.me()); mine int; total int; begin
  if not private.gate_ok(p_gate) then raise exception 'forbidden'; end if;
  perform pg_advisory_xact_lock(hashtext('photo'));
  delete from private.photo_use where day<current_date-2;
  select coalesce(max(n) filter(where who=c),0),coalesce(max(n) filter(where who='*'),0) into mine,total from private.photo_use where day=current_date and who in(c,'*');
  if mine>=private.cfg('photo_per_day') then return 'limited'; end if;
  if total>=private.cfg('photo_daily_cap') then return 'full'; end if;
  insert into private.photo_use(day,who,n) values(current_date,c,1),(current_date,'*',1) on conflict(day,who) do update set n=private.photo_use.n+1;
  if total+1=private.cfg('photo_daily_cap') then perform private.warn('photo','قراية صور المنيو وصلت لحد النهارده','اتقرا '||(total+1)||' صورة. لحد بكرة أصحاب المطاعم هيلزقوا المنيو أو يكتبوه.'); end if;
  return 'ok';
end $$;
revoke all on function public.photo_start(text) from public,anon; grant execute on function public.photo_start(text) to authenticated;

create or replace function public.create_restaurant(p_name text,p_phone text,p_slug text,p_place text,p_currency text) returns uuid language plpgsql security definer set search_path='' as $$
declare c text := private.canon(private.me()); v_ip text; v_id uuid; v_phone text := case when trim(coalesce(p_phone,''))='' then null else private.clean_phone(p_phone) end; begin
  v_ip := nullif(current_setting('request.headers',true),'')::jsonb->>'cf-connecting-ip';
  perform pg_advisory_xact_lock(hashtext('create'));
  if (select count(*) from public.restaurants where canonical_email=c)>=private.quota(c) then raise exception 'quota'; end if;
  if v_ip is not null and not private.is_admin() and (select count(*) from private.creations where ip=v_ip and created_at>now()-interval '1 day')>=6 then raise exception 'too_many'; end if;
  if v_phone is not null and exists(select 1 from public.restaurants where phone=v_phone and canonical_email is distinct from c) then raise exception 'phone_taken'; end if;
  if not public.slug_free(p_slug) then raise exception 'slug_taken'; end if;
  insert into public.restaurants(owner_id,canonical_email,slug,name,phone,place,currency)
    values(auth.uid(),c,p_slug,private.clean(p_name),v_phone,private.clean_place(p_place),p_currency) returning id into v_id;
  insert into private.creations(canonical_email,ip) values(c,v_ip);
  return v_id;
end $$;

create or replace function public.create_restaurant_at(p_gate text,p_ip text,p_name text,p_phone text,p_slug text,p_place text,p_currency text,p_extra jsonb) returns uuid language plpgsql security definer set search_path='' as $$
declare v_id uuid; begin
  if not private.gate_ok(p_gate) then raise exception 'forbidden'; end if;
  perform set_config('request.headers',(coalesce(nullif(current_setting('request.headers',true),''),'{}')::jsonb||jsonb_build_object('cf-connecting-ip',p_ip))::text,true);
  v_id := public.create_restaurant(p_name,p_phone,p_slug,p_place,p_currency,p_extra);
  if p_extra->>'slug_open'='true' then update public.restaurants set slug_open=true where id=v_id; end if;
  return v_id;
end $$;

-- an empty phone leaves the one that is there
create or replace function public.update_restaurant(p_id uuid,p_name text,p_tagline text,p_phone text,p_place text,p_currency text) returns void language plpgsql security definer set search_path='' as $$
declare c text := private.canon(private.me()); v_phone text := case when trim(coalesce(p_phone,''))='' then null else private.clean_phone(p_phone) end; begin
  perform pg_advisory_xact_lock(hashtext('create'));
  if v_phone is not null and exists(select 1 from public.restaurants where phone=v_phone and id<>p_id and canonical_email is distinct from c) then raise exception 'phone_taken'; end if;
  update public.restaurants set name=private.clean(p_name),tagline=private.clean(p_tagline),phone=coalesce(v_phone,phone),place=private.clean_place(p_place),currency=p_currency,updated_at=now()
    where id=p_id and owner_id=auth.uid();
  if not found then raise exception 'not_yours'; end if;
end $$;

create or replace function public.change_slug(p_id uuid,p_slug text) returns text language plpgsql security definer set search_path='' as $$
declare r public.restaurants; begin
  perform private.me();
  perform pg_advisory_xact_lock(hashtext('create'));
  select * into r from public.restaurants where id=p_id and owner_id=auth.uid() for update;
  if not found then raise exception 'not_yours'; end if;
  if r.slug=p_slug then return r.slug; end if;
  if r.published_at is not null and not r.slug_open then raise exception 'slug_locked'; end if;
  if not public.slug_free(p_slug) then raise exception 'slug_taken'; end if;
  update public.restaurants set slug=p_slug, updated_at=now() where id=p_id;
  return p_slug;
end $$;

-- the code was printed, copied or sent: from now on the address never moves
create or replace function public.lock_slug(p_id uuid) returns void language plpgsql security definer set search_path='' as $$
begin
  perform private.me();
  update public.restaurants set slug_open=false where id=p_id and owner_id=auth.uid();
end $$;
revoke all on function public.lock_slug(uuid) from public,anon; grant execute on function public.lock_slug(uuid) to authenticated;
