-- Matal loyalty card: rules. Every public function needs p_gate, which only the server knows (the database keeps its sha256).
-- raise = roll everything back; a returned {error} = keep what was counted (failed tries).
create or replace function card_private.cfg(k text) returns int language sql stable set search_path='' as $$ select value::int from card_private.config where key=k $$;
create or replace function card_private.gate(p text) returns void language plpgsql stable set search_path='' as $$ begin
 if coalesce(encode(extensions.digest(coalesce(p,''),'sha256'),'hex') <> (select value from card_private.config where key='gate_sha256'), true) then raise exception 'forbidden'; end if; end $$;
create or replace function card_private.clean(t text) returns text language sql immutable set search_path='' as $$
 select trim(regexp_replace(regexp_replace(coalesce(t,''),'[\x01-\x1f\x7f<>\u200e\u200f\u202a-\u202e\u2066-\u2069]',' ','g'),'\s+',' ','g')) $$;
create or replace function card_private.key(t text) returns text language sql immutable set search_path='' as $$
 select translate(lower(card_private.clean(t)),'أإآةى','اااهي') $$;
create or replace function card_private.digits6() returns text language sql volatile set search_path='' as $$
 select lpad(((('x'||encode(extensions.gen_random_bytes(6),'hex'))::bit(48)::bigint) % 1000000)::text,6,'0') $$;
-- counted tries. full(): already at the limit? hit(): count this one, false when over the limit
create or replace function card_private.full(k text, n int, w interval) returns boolean language sql stable set search_path='' as $$
 select count(*)>=n from public.card_limits where key=k and at>now()-w $$;
create or replace function card_private.hit(k text, n int, w interval) returns boolean language plpgsql set search_path='' as $$ begin
 perform pg_advisory_xact_lock(hashtextextended('card:'||k,0));
 if card_private.full(k,n,w) then return false; end if;
 insert into public.card_limits(key) values(k); return true; end $$;

-- what each side is allowed to see
create or replace function card_private.shop_json(s public.card_shops) returns jsonb language sql stable set search_path='' as $$
 select jsonb_build_object('slug',s.slug,'name',s.name,'kind',s.kind,'color',s.color,'stamp',s.stamp,'logo',s.logo) $$;
create or replace function card_private.card_json(c public.cards) returns jsonb language sql stable set search_path='' as $$
 select jsonb_build_object('no',left(c.id::text,8),'stamps',c.stamps,'goal',p.goal,'reward',p.reward,'status',c.status,'round',c.round,'name',c.name)
 from public.card_programs p where p.id=c.program_id $$;

-- ===== customer =====
create or replace function public.card_open(p_gate text, p_ip text, p_slug text, p_hash text) returns jsonb language plpgsql security definer set search_path='' as $$
declare s public.card_shops; c public.cards; begin
 perform card_private.gate(p_gate);
 select * into s from public.card_shops where slug=p_slug and status='active';
 if s.id is null then return jsonb_build_object('error','no_shop'); end if;
 if p_hash !~ '^[0-9a-f]{64}$' then raise exception 'bad_request'; end if;
 -- everyone on the shop's wifi shares one address, so the limit is per shop and wide
 if not card_private.hit('open:'||p_ip||':'||s.id,40,'10 minutes') or not card_private.hit('open:'||s.id,1000,'1 day') then return jsonb_build_object('error','too_many'); end if;
 insert into public.cards(shop_id,program_id,recovery_hash) values(s.id,s.program_id,p_hash) returning * into c;
 return jsonb_build_object('shop',card_private.shop_json(s),'card',card_private.card_json(c)); end $$;

create or replace function public.card_state(p_gate text, p_hash text) returns jsonb language plpgsql security definer set search_path='' as $$
declare s public.card_shops; c public.cards; begin
 perform card_private.gate(p_gate);
 select * into c from public.cards where recovery_hash=p_hash;
 if c.id is null then return jsonb_build_object('error','no_card'); end if;
 select * into s from public.card_shops where id=c.shop_id;
 if s.status<>'active' then return jsonb_build_object('error','no_shop'); end if;
 return jsonb_build_object('shop',card_private.shop_json(s),'card',card_private.card_json(c)); end $$;

create or replace function public.card_name(p_gate text, p_hash text, p_name text) returns jsonb language plpgsql security definer set search_path='' as $$
declare c public.cards; begin
 perform card_private.gate(p_gate);
 update public.cards set name=left(card_private.clean(p_name),20) where recovery_hash=p_hash returning * into c;
 if c.id is null then return jsonb_build_object('error','no_card'); end if;
 return jsonb_build_object('card',card_private.card_json(c)); end $$;

-- a fresh code. The one before it stays good until its own time runs out, so a slow scan still works
create or replace function public.card_code(p_gate text, p_hash text) returns jsonb language plpgsql security definer set search_path='' as $$
declare c public.cards; s public.card_shops; q text; n text; begin
 perform card_private.gate(p_gate);
 select * into c from public.cards where recovery_hash=p_hash for update;
 if c.id is null then return jsonb_build_object('error','no_card'); end if;
 select * into s from public.card_shops where id=c.shop_id;
 if s.status<>'active' then return jsonb_build_object('error','no_shop'); end if;
 if not card_private.hit('code:'||c.id,15,'1 minute') then return jsonb_build_object('error','too_many'); end if;
 delete from public.card_codes where shop_id=c.shop_id and used_at is null and expires_at<now();
 q := translate(encode(extensions.gen_random_bytes(18),'base64'),'+/','-_');
 for i in 1..20 loop
  n := card_private.digits6();
  begin
   insert into public.card_codes(shop_id,card_id,qr_hash,num,expires_at) values(c.shop_id,c.id,encode(extensions.digest(q,'sha256'),'hex'),n,
    now()+make_interval(secs=>card_private.cfg('code_seconds')+card_private.cfg('code_grace')));
   return jsonb_build_object('qr','MATAL1.'||q,'num',n,'seconds',card_private.cfg('code_seconds'));
  exception when unique_violation then null; end;
 end loop;
 raise exception 'busy'; end $$;

-- ===== cashier =====
create or replace function public.card_shop(p_gate text, p_slug text) returns jsonb language plpgsql security definer set search_path='' as $$
declare s public.card_shops; begin
 perform card_private.gate(p_gate);
 select * into s from public.card_shops where slug=p_slug and status='active';
 if s.id is null then return jsonb_build_object('error','no_shop'); end if;
 return jsonb_build_object('shop',card_private.shop_json(s)); end $$;

create or replace function public.card_staff_login(p_gate text, p_ip text, p_slug text, p_name text, p_pin text, p_session text) returns jsonb language plpgsql security definer set search_path='' as $$
declare s public.card_shops; f public.card_staff; k text; a text; b text; ok boolean; begin
 perform card_private.gate(p_gate);
 select * into s from public.card_shops where slug=p_slug and status='active';
 if s.id is null then return jsonb_build_object('error','no_shop'); end if;
 if p_session !~ '^[0-9a-f]{64}$' then raise exception 'bad_request'; end if;
 k := card_private.key(p_name); a := 'pin:'||s.id||':'||k; b := a||':'||p_ip;
 perform pg_advisory_xact_lock(hashtextextended('card:'||a,0));
 -- few tries from one place, more in total: a stranger cannot lock the real cashier out by guessing
 if card_private.full(b,6,'10 minutes') or card_private.full(a,40,'1 hour') or card_private.full('pinip:'||p_ip||':'||s.id,30,'10 minutes') then return jsonb_build_object('error','too_many'); end if;
 select * into f from public.card_staff where shop_id=s.id and name_key=k;
 ok := extensions.crypt(coalesce(p_pin,''),coalesce(f.pin_hash,'$2a$08$abcdefghijklmnopqrstuuW0eIbeEpGBTYyBRyAKpNRKMqyoXBVzy'))=coalesce(f.pin_hash,'');
 if not ok then insert into public.card_limits(key) values(a),(b),('pinip:'||p_ip||':'||s.id); return jsonb_build_object('error','bad_pin'); end if;
 if f.status<>'active' then return jsonb_build_object('error','stopped'); end if;
 delete from public.card_limits where key=b;
 delete from public.card_sessions where expires_at<now();
 insert into public.card_sessions(token_hash,staff_id,expires_at) values(p_session,f.id,now()+make_interval(hours=>card_private.cfg('staff_hours')));
 return jsonb_build_object('shop',card_private.shop_json(s),'staff',f.name); end $$;

-- the signed-in cashier, checked on every call: a stopped cashier or a paused shop ends here
create or replace function card_private.staff(p_session text) returns public.card_staff language plpgsql stable set search_path='' as $$
declare f public.card_staff; begin
 select t.* into f from public.card_sessions x join public.card_staff t on t.id=x.staff_id where x.token_hash=p_session and x.expires_at>now() and t.status='active';
 if f.id is null then raise exception 'session'; end if;
 if not exists(select 1 from public.card_shops where id=f.shop_id and status='active') then raise exception 'no_shop'; end if;
 return f; end $$;

create or replace function public.card_staff_me(p_gate text, p_session text) returns jsonb language plpgsql security definer set search_path='' as $$
declare f public.card_staff; s public.card_shops; begin
 perform card_private.gate(p_gate); f := card_private.staff(p_session);
 select * into s from public.card_shops where id=f.shop_id;
 return jsonb_build_object('shop',card_private.shop_json(s),'staff',f.name,'_staff',f.id); end $$;
create or replace function public.card_staff_logout(p_gate text, p_session text) returns jsonb language plpgsql security definer set search_path='' as $$ begin
 perform card_private.gate(p_gate); delete from public.card_sessions where token_hash=p_session; return '{"ok":true}'; end $$;

-- the scan burns the code. Whoever burns it holds the only ticket for one action on this card
create or replace function public.card_scan(p_gate text, p_session text, p_qr_hash text, p_num text) returns jsonb language plpgsql security definer set search_path='' as $$
declare f public.card_staff; s public.card_shops; c public.cards; k public.card_codes; g int; begin
 perform card_private.gate(p_gate); f := card_private.staff(p_session);
 select * into s from public.card_shops where id=f.shop_id;
 if card_private.full('scan:'||f.id,12,'5 minutes') or card_private.full('scan:'||s.id,80,'10 minutes') then return jsonb_build_object('error','too_many'); end if;
 if p_qr_hash is not null then select * into k from public.card_codes where qr_hash=p_qr_hash;
  if k.id is not null and k.shop_id<>f.shop_id then return jsonb_build_object('error','other_shop'); end if;
 else select * into k from public.card_codes where shop_id=f.shop_id and num=p_num order by (used_at is null) desc, created_at desc limit 1; end if;
 if k.id is not null then
  select * into c from public.cards where id=k.card_id for update; -- one scan at a time for a card, even with two live codes
  update public.card_codes set used_at=now(), used_by=f.id where id=k.id and used_at is null and expires_at>now() returning * into k;
 end if;
 if k.id is null or k.used_by is distinct from f.id then
  insert into public.card_limits(key) values('scan:'||f.id),('scan:'||s.id); return jsonb_build_object('error','code_old'); end if;
 delete from public.card_codes where card_id=c.id and used_at is null; -- any other picture of this card dies with it
 select goal into g from public.card_programs where id=c.program_id;
 return jsonb_build_object('ticket',k.id,'card',card_private.card_json(c),'max',least(s.max_per_visit,g-c.stamps),'_room',c.recovery_hash,
  'wait',case when c.status='active' and c.last_stamp_at is not null then greatest(0,ceil(extract(epoch from c.last_stamp_at+make_interval(mins=>s.cooldown_minutes)-now())))::int else 0 end); end $$;

create or replace function card_private.spend(p_staff uuid, p_ticket uuid, out card uuid, out done jsonb) language plpgsql set search_path='' as $$ begin
 update public.card_codes set spent_at=now() where id=p_ticket and used_by=p_staff and spent_at is null and used_at>now()-make_interval(secs=>card_private.cfg('ticket_seconds')) returning card_id into card;
 if card is null then select result into done from public.card_codes where id=p_ticket and used_by=p_staff; -- the same tap sent again after a dropped connection
  if done is null then raise exception 'ticket_old'; end if; end if; end $$;

create or replace function public.card_stamp(p_gate text, p_session text, p_ticket uuid, p_count int) returns jsonb language plpgsql security definer set search_path='' as $$
declare f public.card_staff; s public.card_shops; c public.cards; was timestamptz; cid uuid; r jsonb; e bigint; begin
 perform card_private.gate(p_gate); f := card_private.staff(p_session);
 select * into s from public.card_shops where card_shops.id=f.shop_id;
 if p_count is null or p_count<1 or p_count>s.max_per_visit then raise exception 'too_much'; end if;
 select x.card,x.done into cid,r from card_private.spend(f.id,p_ticket) x; if r is not null then return r; end if;
 select last_stamp_at into was from public.cards where cards.id=cid and shop_id=f.shop_id for update;
 update public.cards t set stamps=t.stamps+p_count, last_stamp_at=now(), status=case when t.stamps+p_count=p.goal then 'complete' else 'active' end
  from public.card_programs p where t.id=cid and t.shop_id=f.shop_id and p.id=t.program_id and t.status='active' and t.stamps+p_count<=p.goal
  and (t.last_stamp_at is null or t.last_stamp_at<=now()-make_interval(mins=>s.cooldown_minutes)) returning t.* into c;
 if c.id is null then select * into c from public.cards where cards.id=cid;
  raise exception '%', case when c.status<>'active' then 'complete' when c.last_stamp_at>now()-make_interval(mins=>s.cooldown_minutes) then 'cooldown' else 'too_much' end; end if;
 insert into public.card_events(shop_id,card_id,staff_id,kind,count,prev_stamp_at) values(f.shop_id,c.id,f.id,'stamp',p_count,was) returning card_events.id into e;
 r := jsonb_build_object('event',e,'card',card_private.card_json(c),'undo_seconds',card_private.cfg('undo_minutes')*60,'_room',c.recovery_hash);
 update public.card_codes set result=r where card_codes.id=p_ticket; return r; end $$;

create or replace function public.card_redeem(p_gate text, p_session text, p_ticket uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare f public.card_staff; c public.cards; n public.cards; h text; cid uuid; r jsonb; begin
 perform card_private.gate(p_gate); f := card_private.staff(p_session);
 select x.card,x.done into cid,r from card_private.spend(f.id,p_ticket) x; if r is not null then return r; end if;
 select recovery_hash into h from public.cards where cards.id=cid for update;
 update public.cards set status='redeemed', redeemed_at=now(), recovery_hash=null where cards.id=cid and shop_id=f.shop_id and status='complete' returning * into c;
 if c.id is null then raise exception 'not_complete'; end if;
 insert into public.card_events(shop_id,card_id,staff_id,kind) values(f.shop_id,c.id,f.id,'reward');
 -- the next card starts by itself, on today's terms, under the same private link
 insert into public.cards(shop_id,program_id,recovery_hash,name,round,last_stamp_at) select c.shop_id,s.program_id,h,c.name,c.round+1,c.last_stamp_at from public.card_shops s where s.id=c.shop_id returning * into n;
 r := jsonb_build_object('reward',(select reward from public.card_programs where card_programs.id=c.program_id),'card',card_private.card_json(n),'_room',h);
 update public.card_codes set result=r where card_codes.id=p_ticket; return r; end $$;

create or replace function card_private.undo(p_event bigint, p_shop uuid, p_staff uuid) returns jsonb language plpgsql set search_path='' as $$
declare e public.card_events; c public.cards; begin -- p_staff empty = the owner, who has no time limit
 update public.card_events set undone_at=now() where id=p_event and shop_id=p_shop and kind='stamp' and undone_at is null
  and (p_staff is null or (staff_id=p_staff and at>now()-make_interval(mins=>card_private.cfg('undo_minutes')))) returning * into e;
 if e.id is null then raise exception 'undo_late'; end if;
 update public.cards set stamps=stamps-e.count, status='active', last_stamp_at=case when last_stamp_at=e.at then e.prev_stamp_at else last_stamp_at end
  where id=e.card_id and status<>'redeemed' and stamps>=e.count returning * into c;
 if c.id is null then raise exception 'undo_gift'; end if;
 insert into public.card_events(shop_id,card_id,staff_id,kind,count,ref) values(p_shop,c.id,p_staff,'undo',e.count,e.id);
 return jsonb_build_object('card',card_private.card_json(c),'_room',c.recovery_hash); end $$;
create or replace function public.card_undo(p_gate text, p_session text, p_event bigint) returns jsonb language plpgsql security definer set search_path='' as $$
declare f public.card_staff; begin perform card_private.gate(p_gate); f := card_private.staff(p_session); return card_private.undo(p_event,f.shop_id,f.id); end $$;

-- ===== owner =====
create or replace function card_private.me() returns uuid language plpgsql stable security definer set search_path='' as $$
declare e text; b boolean := false; begin
 select email into e from auth.users where id=auth.uid() and email_confirmed_at is not null and (banned_until is null or banned_until<now());
 if e is null then raise exception 'not_signed_in'; end if;
 if to_regclass('private.blocks') is not null then execute 'select exists(select 1 from private.blocks where canonical_email=private.canon($1))' into b using e; end if;
 if b then raise exception 'banned'; end if;
 return auth.uid(); end $$;
create or replace function card_private.is_admin() returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from card_private.admins a join auth.users u on lower(u.email)=a.email where u.id=auth.uid() and u.email_confirmed_at is not null) $$;
create or replace function card_private.mine(p_shop uuid) returns public.card_shops language plpgsql stable set search_path='' as $$
declare s public.card_shops; begin select * into s from public.card_shops where id=p_shop and owner_id=card_private.me(); if s.id is null then raise exception 'not_yours'; end if; return s; end $$;

create or replace function card_private.board(s public.card_shops) returns jsonb language sql stable set search_path='' as $$
 select jsonb_build_object(
  'today',(select coalesce(sum(count),0) from public.card_events e where e.shop_id=s.id and kind='stamp' and undone_at is null and at>=date_trunc('day',now() at time zone s.tz) at time zone s.tz),
  'customers',(select count(*) from public.cards c where c.shop_id=s.id and c.status<>'redeemed' and (c.stamps>0 or c.round>1)),
  'gifts',(select count(*) from public.card_events e where e.shop_id=s.id and kind='reward'),
  'near',(select count(*) from public.cards c join public.card_programs p on p.id=c.program_id where c.shop_id=s.id and c.status='active' and c.stamps=p.goal-1),
  'ready',(select count(*) from public.cards c where c.shop_id=s.id and c.status='complete'),
  'events',coalesce((select jsonb_agg(x order by x.id desc) from (select e.id,e.kind,e.count,e.at,coalesce(f.name,'') staff,c.name customer,left(c.id::text,4) card,e.undone_at is not null undone,
     e.kind='stamp' and e.undone_at is null and c.status<>'redeemed' and c.stamps>=e.count can_undo
    from public.card_events e join public.cards c on c.id=e.card_id left join public.card_staff f on f.id=e.staff_id where e.shop_id=s.id order by e.id desc limit 30) x),'[]')) $$;
create or replace function card_private.shop_full(s public.card_shops) returns jsonb language sql stable set search_path='' as $$
 select card_private.shop_json(s)||jsonb_build_object('id',s.id,'status',s.status,'cooldown',s.cooldown_minutes,'max',s.max_per_visit,'goal',p.goal,'reward',p.reward,'board',card_private.board(s),
  'staff',coalesce((select jsonb_agg(jsonb_build_object('id',f.id,'name',f.name,'status',f.status) order by f.created_at) from public.card_staff f where f.shop_id=s.id),'[]'))
 from public.card_programs p where p.id=s.program_id $$;

create or replace function public.card_owner(p_gate text) returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid; begin perform card_private.gate(p_gate); u := card_private.me();
 return jsonb_build_object('email',(select lower(email) from auth.users where id=u),'admin',card_private.is_admin(),
  'can_create',(select count(*) from public.card_shops where owner_id=u)<card_private.cfg('max_shops'),
  'shops',coalesce((select jsonb_agg(card_private.shop_full(s) order by s.created_at) from public.card_shops s where owner_id=u),'[]')); end $$;
create or replace function public.card_board(p_gate text, p_shop uuid) returns jsonb language plpgsql security definer set search_path='' as $$ begin
 perform card_private.gate(p_gate); return card_private.board(card_private.mine(p_shop)); end $$;
create or replace function public.card_slug_free(p_gate text, p_slug text) returns boolean language plpgsql security definer set search_path='' as $$ begin
 perform card_private.gate(p_gate); perform card_private.me();
 return p_slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and length(p_slug) between 3 and 32 and p_slug <> all(array['demo','admin','app','api','card','cards','menu','matal','matal-studio','login','www','test','support','help'])
  and not exists(select 1 from public.card_shops where slug=p_slug); end $$;

create or replace function card_private.add_staff(p_shop uuid, p_name text) returns jsonb language plpgsql set search_path='' as $$
declare f public.card_staff; pin text := card_private.digits6(); n text := card_private.clean(p_name); begin
 if length(n) not between 2 and 20 then raise exception 'bad_staff'; end if;
 perform 1 from public.card_shops where id=p_shop for update;
 if (select count(*) from public.card_staff where shop_id=p_shop)>=card_private.cfg('max_staff') then raise exception 'staff_full'; end if;
 begin insert into public.card_staff(shop_id,name,name_key,pin_hash) values(p_shop,n,card_private.key(n),extensions.crypt(pin,extensions.gen_salt('bf',8))) returning * into f;
 exception when unique_violation then raise exception 'staff_taken'; end;
 return jsonb_build_object('id',f.id,'name',f.name,'status',f.status,'pin',pin); end $$; -- the number is shown once and never stored

create or replace function public.card_create(p_gate text, d jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid; s public.card_shops; p public.card_programs; f jsonb; n text := card_private.clean(d->>'name'); r text := card_private.clean(d->>'reward'); begin
 perform card_private.gate(p_gate); u := card_private.me();
 perform pg_advisory_xact_lock(hashtextextended('card:create:'||u,0));
 if (select count(*) from public.card_shops where owner_id=u)>=card_private.cfg('max_shops') then raise exception 'shops_full'; end if;
 if length(n) not between 2 and 40 then raise exception 'bad_name'; end if;
 if length(r) not between 2 and 50 then raise exception 'bad_reward'; end if;
 if not public.card_slug_free(p_gate,d->>'slug') then raise exception 'slug_taken'; end if;
 begin
  insert into public.card_shops(owner_id,slug,name,kind,color,stamp,logo,tz) values(u,d->>'slug',n,d->>'kind',lower(d->>'color'),d->>'stamp',coalesce(d->>'logo',''),
   coalesce((select name from pg_timezone_names where name=d->>'tz'),'Africa/Cairo')) returning * into s;
  insert into public.card_programs(shop_id,version,goal,reward) values(s.id,1,(d->>'goal')::int,r) returning * into p;
 exception when unique_violation then raise exception 'slug_taken'; when check_violation or not_null_violation or invalid_text_representation then raise exception 'bad_request'; end;
 update public.card_shops set program_id=p.id where id=s.id returning * into s;
 f := card_private.add_staff(s.id,d->>'staff');
 return jsonb_build_object('shop',card_private.shop_full(s),'staff',f); end $$;

create or replace function public.card_save(p_gate text, p_shop uuid, d jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare s public.card_shops; p public.card_programs; n text := card_private.clean(d->>'name'); r text := card_private.clean(d->>'reward'); begin
 perform card_private.gate(p_gate); s := card_private.mine(p_shop);
 perform 1 from public.card_shops where id=s.id for update;
 if length(n) not between 2 and 40 then raise exception 'bad_name'; end if;
 if length(r) not between 2 and 50 then raise exception 'bad_reward'; end if;
 begin
  update public.card_shops set name=n,kind=d->>'kind',color=lower(d->>'color'),stamp=d->>'stamp',logo=coalesce(d->>'logo',''),cooldown_minutes=(d->>'cooldown')::int,max_per_visit=(d->>'max')::int,updated_at=now() where id=s.id returning * into s;
  select * into p from public.card_programs where id=s.program_id;
  if p.goal<>(d->>'goal')::int or p.reward<>r then -- open cards keep the version they started on
   insert into public.card_programs(shop_id,version,goal,reward) select s.id,max(version)+1,(d->>'goal')::int,r from public.card_programs where shop_id=s.id returning * into p;
   update public.card_shops set program_id=p.id where id=s.id returning * into s;
  end if;
 exception when check_violation or not_null_violation or invalid_text_representation then raise exception 'bad_request'; end;
 return jsonb_build_object('shop',card_private.shop_full(s)); end $$;

create or replace function public.card_pause(p_gate text, p_shop uuid, p_on boolean) returns jsonb language plpgsql security definer set search_path='' as $$
declare s public.card_shops; begin perform card_private.gate(p_gate); s := card_private.mine(p_shop);
 update public.card_shops set status=case when p_on then 'paused' else 'active' end, updated_at=now() where id=s.id and status<>'suspended' returning * into s;
 if s.id is null then raise exception 'suspended'; end if;
 return jsonb_build_object('shop',card_private.shop_full(s)); end $$;
create or replace function public.card_staff_add(p_gate text, p_shop uuid, p_name text) returns jsonb language plpgsql security definer set search_path='' as $$
declare s public.card_shops; begin perform card_private.gate(p_gate); s := card_private.mine(p_shop); return jsonb_build_object('staff',card_private.add_staff(s.id,p_name)); end $$;
-- stop, start again, or give a new number. All three end the open sessions
create or replace function public.card_staff_set(p_gate text, p_shop uuid, p_staff uuid, p_do text) returns jsonb language plpgsql security definer set search_path='' as $$
declare s public.card_shops; f public.card_staff; pin text; begin
 perform card_private.gate(p_gate); s := card_private.mine(p_shop);
 if p_do not in ('stop','start','pin') then raise exception 'bad_request'; end if;
 if p_do='pin' then pin := card_private.digits6(); end if;
 update public.card_staff set status=case p_do when 'stop' then 'stopped' when 'start' then 'active' else status end,
  pin_hash=case when pin is null then pin_hash else extensions.crypt(pin,extensions.gen_salt('bf',8)) end where id=p_staff and shop_id=s.id returning * into f;
 if f.id is null then raise exception 'not_yours'; end if;
 if p_do<>'start' then delete from public.card_sessions where staff_id=f.id; end if;
 if p_do='pin' then delete from public.card_limits where key like 'pin:'||s.id||':'||f.name_key||'%'; end if;
 return jsonb_build_object('staff',jsonb_strip_nulls(jsonb_build_object('id',f.id,'name',f.name,'status',f.status,'pin',pin)),'_out',case when p_do<>'start' then f.id end); end $$;
create or replace function public.card_owner_undo(p_gate text, p_shop uuid, p_event bigint) returns jsonb language plpgsql security definer set search_path='' as $$
declare s public.card_shops; begin perform card_private.gate(p_gate); s := card_private.mine(p_shop); return card_private.undo(p_event,s.id,null)||jsonb_build_object('board',card_private.board(s)); end $$;

-- ===== studio =====
create or replace function public.card_admin(p_gate text) returns jsonb language plpgsql security definer set search_path='' as $$ begin
 perform card_private.gate(p_gate); if not card_private.is_admin() then raise exception 'forbidden'; end if;
 return jsonb_build_object('errors',coalesce((select jsonb_agg(x) from (select place,code,count(*) n,max(at) at from public.card_errors where at>now()-interval '30 days' group by 1,2 order by 4 desc limit 50) x),'[]'),
  'shops',coalesce((select jsonb_agg(x) from (select s.slug,s.name,s.status,s.created_at,(select count(*) from public.cards c where c.shop_id=s.id and c.status<>'redeemed') cards from public.card_shops s order by s.created_at desc limit 200) x),'[]')); end $$;
create or replace function public.card_admin_suspend(p_gate text, p_slug text, p_on boolean) returns jsonb language plpgsql security definer set search_path='' as $$ begin
 perform card_private.gate(p_gate); if not card_private.is_admin() then raise exception 'forbidden'; end if;
 update public.card_shops set status=case when p_on then 'suspended' else 'active' end where slug=p_slug; return jsonb_build_object('ok',found); end $$;
create or replace function public.card_log(p_gate text, p_place text, p_code text) returns void language plpgsql security definer set search_path='' as $$ begin
 perform card_private.gate(p_gate);
 if (select count(*) from public.card_errors where at>now()-interval '1 hour')<200 then insert into public.card_errors(place,code) values(left(p_place,40),left(p_code,80)); end if; end $$;
create or replace function public.card_slugs(p_gate text) returns jsonb language plpgsql security definer set search_path='' as $$ begin
 perform card_private.gate(p_gate); return coalesce((select jsonb_agg(jsonb_build_object('slug',slug,'name',name) order by slug) from public.card_shops where status='active'),'[]'); end $$;
create or replace function public.card_clean(p_gate text) returns void language plpgsql security definer set search_path='' as $$ begin
 perform card_private.gate(p_gate);
 delete from public.card_limits where at<now()-interval '2 days'; delete from public.card_errors where at<now()-interval '30 days';
 delete from public.card_sessions where expires_at<now(); delete from public.card_codes where created_at<now()-interval '1 day'; end $$;
create or replace function public.card_backup(p_gate text) returns jsonb language plpgsql security definer set search_path='' as $$ begin
 perform card_private.gate(p_gate);
 return jsonb_build_object('at',now(),'card_shops',(select coalesce(jsonb_agg(t),'[]') from public.card_shops t),'card_programs',(select coalesce(jsonb_agg(t),'[]') from public.card_programs t),
  'card_staff',(select coalesce(jsonb_agg(t),'[]') from public.card_staff t),'cards',(select coalesce(jsonb_agg(t),'[]') from public.cards t),'card_events',(select coalesce(jsonb_agg(t order by t.id),'[]') from public.card_events t)); end $$;

-- sign-in codes. Counted together with the menu's, because the same mailbox sends both
create or replace function public.card_otp_gate(p_gate text, p_email text, p_ip text) returns jsonb language plpgsql security definer set search_path='' as $$
declare c text := private.canon(p_email); last timestamptz; known boolean; total int; news int; begin
 perform card_private.gate(p_gate);
 if exists(select 1 from private.blocks where canonical_email=c) then return jsonb_build_object('error','banned'); end if;
 perform pg_advisory_xact_lock(hashtext('otp')); -- the menu takes the same lock
 known := exists(select 1 from public.restaurants where canonical_email=c) or exists(select 1 from public.card_shops s join auth.users u on u.id=s.owner_id where private.canon(u.email)=c)
  or exists(select 1 from card_private.admins where email=lower(trim(p_email)));
 select max(created_at) into last from private.otp_requests where canonical_email=c and kind<>'note';
 if last>now()-interval '60 seconds' then return jsonb_build_object('error','wait','seconds',ceil(60-extract(epoch from now()-last))); end if;
 if (select count(*) from private.otp_requests where canonical_email=c and kind<>'note' and created_at>now()-interval '1 hour')>=5
 or (select count(*) from private.otp_requests where ip=p_ip and created_at>now()-interval '1 hour')>=15 then return jsonb_build_object('error','too_many'); end if;
 select count(*),count(*) filter (where kind='fresh') into total,news from private.otp_requests where created_at>now()-interval '1 day';
 if total>=private.cfg('daily_email_cap') or (not known and news>=private.cfg('daily_new_email_cap')) then return jsonb_build_object('error','busy'); end if;
 insert into private.otp_requests(canonical_email,ip,kind) values(c,p_ip,case when known then 'known' else 'fresh' end);
 return jsonb_build_object('ok',true,'sender',(select value from private.config where key='mail_user')); end $$;

-- nobody runs anything by default; the server's role runs the public ones, and each asks for the gate
do $$ declare f record; begin
 for f in select p.oid::regprocedure n, s.nspname from pg_proc p join pg_namespace s on s.oid=p.pronamespace where s.nspname='card_private' or (s.nspname='public' and p.proname ~ '^card_') loop
  execute format('revoke all on function %s from public, anon, authenticated', f.n);
  if f.nspname='public' then execute format('grant execute on function %s to anon, authenticated', f.n); end if;
 end loop; end $$;
