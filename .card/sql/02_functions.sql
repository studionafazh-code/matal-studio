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
 select jsonb_build_object('no',left(c.id::text,8),'code',c.code,'stamps',c.stamps,'goal',p.goal,'reward',p.reward,'status',c.status,'round',c.round,'name',c.name)
 from public.card_programs p where p.id=c.program_id $$;

-- one line in the shop's own log
create or replace function card_private.note(p_shop uuid, p_kind text, p_who text, p_staff uuid default null, p_card uuid default null, p_note text default '') returns void language sql set search_path='' as $$
 insert into public.card_events(shop_id,kind,who,staff_id,card_id,note) values(p_shop,p_kind,p_who,p_staff,p_card,p_note) $$;
-- a cashier's own name, never one that would pass for somebody else in the log
create or replace function card_private.person(t text) returns text language plpgsql stable set search_path='' as $$
declare n text := card_private.clean(t); begin
 if length(n) not between 2 and 20 or card_private.key(n) in (card_private.key('صاحب المحل'),card_private.key('الزبون'),card_private.key('مطل ستوديو')) then raise exception 'bad_staff'; end if; return n; end $$;

-- a new card with a number nobody else holds in this shop. The next round keeps the number
create or replace function card_private.add_card(s public.card_shops, p_hash text, p_name text, p_from public.cards default null, p_seed uuid default null) returns public.cards language plpgsql set search_path='' as $$
declare c public.cards; d int := 4; k text; w text; begin
 if (select count(*) from public.cards where shop_id=s.id and status<>'redeemed')>5000 then d := 5; end if;
 for i in 1..60 loop
  k := coalesce(p_from.code, right(card_private.digits6(),d));
  begin
   insert into public.cards(shop_id,program_id,recovery_hash,name,seed,code,round,last_stamp_at) values(s.id,s.program_id,p_hash,p_name,coalesce(p_from.seed,p_seed),k,coalesce(p_from.round,0)+1,p_from.last_stamp_at) returning * into c; return c;
  exception when unique_violation then get stacked diagnostics w = constraint_name; if w<>'cards_code' or p_from.code is not null then raise; end if; end;
 end loop;
 raise exception 'busy'; end $$;

-- ===== customer =====
create or replace function public.card_open(p_gate text, p_ip text, p_slug text, p_hash text, p_name text, p_seed uuid default null) returns jsonb language plpgsql security definer set search_path='' as $$
declare s public.card_shops; c public.cards; begin
 perform card_private.gate(p_gate);
 select * into s from public.card_shops where slug=p_slug and status='active';
 if s.id is null then return jsonb_build_object('error','no_shop'); end if;
 if p_hash !~ '^[0-9a-f]{64}$' then raise exception 'bad_request'; end if;
 -- everyone on the shop's wifi shares one address, so the limit is per shop and wide
 if not card_private.hit('open:'||p_ip||':'||s.id,40,'10 minutes') or not card_private.hit('open:'||s.id,1000,'1 day') then return jsonb_build_object('error','too_many'); end if;
 c := card_private.add_card(s,p_hash,left(card_private.clean(p_name),30),null,p_seed); perform card_private.note(s.id,'new','الزبون',null,c.id);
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
 update public.cards set name=left(card_private.clean(p_name),30) where recovery_hash=p_hash returning * into c;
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

-- one secret number for the shop's till, and the name of whoever is standing at it
create or replace function public.card_staff_login(p_gate text, p_ip text, p_slug text, p_pin text, p_session text, p_who text) returns jsonb language plpgsql security definer set search_path='' as $$
declare s public.card_shops; f public.card_staff; a text; b text; n text; begin
 perform card_private.gate(p_gate); n := card_private.person(p_who);
 select * into s from public.card_shops where slug=p_slug and status='active';
 if s.id is null then return jsonb_build_object('error','no_shop'); end if;
 if p_session !~ '^[0-9a-f]{64}$' then raise exception 'bad_request'; end if;
 a := 'pin:'||s.id; b := a||':'||p_ip;
 perform pg_advisory_xact_lock(hashtextextended('card:'||a,0));
 -- few tries from one place, more in total: guessing a million numbers would take years
 if card_private.full(b,6,'10 minutes') or card_private.full(a,60,'1 hour') then return jsonb_build_object('error','too_many'); end if;
 select * into f from public.card_staff where shop_id=s.id and pin_hash=extensions.crypt(coalesce(p_pin,''),pin_hash) order by status limit 1;
 if f.id is null then insert into public.card_limits(key) values(a),(b); return jsonb_build_object('error','bad_pin'); end if;
 if f.status<>'active' then return jsonb_build_object('error','stopped'); end if;
 delete from public.card_limits where key=b;
 delete from public.card_sessions where expires_at<now();
 insert into public.card_sessions(token_hash,staff_id,who,expires_at) values(p_session,f.id,n,now()+make_interval(hours=>card_private.cfg('staff_hours')));
 perform card_private.note(s.id,'in',n,f.id);
 return jsonb_build_object('shop',card_private.shop_json(s),'who',n); end $$;

-- the signed-in cashier, checked on every call: a stopped cashier or a paused shop ends here
create or replace function card_private.staff(p_session text) returns public.card_staff language plpgsql stable set search_path='' as $$
declare f public.card_staff; begin
 select t.* into f from public.card_sessions x join public.card_staff t on t.id=x.staff_id where x.token_hash=p_session and x.expires_at>now() and t.status='active';
 if f.id is null then raise exception 'session'; end if;
 if not exists(select 1 from public.card_shops where id=f.shop_id and status='active') then raise exception 'no_shop'; end if;
 return f; end $$;

-- nothing is stamped, undone, handed over or started without a name to put next to it
create or replace function card_private.who(p_session text) returns text language plpgsql stable set search_path='' as $$
declare n text; begin select who into n from public.card_sessions where token_hash=p_session; if coalesce(n,'')='' then raise exception 'need_who'; end if; return n; end $$;
create or replace function public.card_staff_who(p_gate text, p_session text, p_who text) returns jsonb language plpgsql security definer set search_path='' as $$
declare f public.card_staff; n text; begin
 perform card_private.gate(p_gate); f := card_private.staff(p_session); n := card_private.person(p_who);
 if not card_private.hit('who:'||f.id,60,'10 minutes') then return jsonb_build_object('error','too_many'); end if;
 if (select who from public.card_sessions where token_hash=p_session) is distinct from n then
  update public.card_sessions set who=n where token_hash=p_session; perform card_private.note(f.shop_id,'in',n,f.id); end if;
 return jsonb_build_object('who',n); end $$;
create or replace function public.card_staff_me(p_gate text, p_session text) returns jsonb language plpgsql security definer set search_path='' as $$
declare f public.card_staff; s public.card_shops; begin
 perform card_private.gate(p_gate); f := card_private.staff(p_session);
 select * into s from public.card_shops where id=f.shop_id;
 return jsonb_build_object('shop',card_private.shop_json(s),'who',(select who from public.card_sessions where token_hash=p_session),'_staff',f.id); end $$;
create or replace function public.card_staff_logout(p_gate text, p_session text) returns jsonb language plpgsql security definer set search_path='' as $$ begin
 perform card_private.gate(p_gate);
 perform card_private.note(f.shop_id,'out',x.who,f.id) from public.card_sessions x join public.card_staff f on f.id=x.staff_id where x.token_hash=p_session and x.who<>'';
 delete from public.card_sessions where token_hash=p_session; return '{"ok":true}'; end $$;

-- one open ticket for a card: a newer one, here or at another till, ends it
create or replace function card_private.ticket(k public.card_codes, c public.cards, s public.card_shops) returns jsonb language plpgsql set search_path='' as $$ begin
 update public.card_codes set spent_at=now() where card_id=c.id and id<>k.id and used_at is not null and spent_at is null;
 return jsonb_build_object('ticket',k.id,'live',k.live,'card',card_private.card_json(c),'max',least(s.max_per_visit,(select goal from public.card_programs where id=c.program_id)-c.stamps),'_room',c.recovery_hash,
  'wait',case when c.status='active' and c.last_stamp_at is not null then greatest(0,ceil(extract(epoch from c.last_stamp_at+make_interval(mins=>s.cooldown_minutes)-now())))::int else 0 end); end $$;

-- the scan burns the code. Whoever burns it holds the only ticket for one action on this card
create or replace function public.card_scan(p_gate text, p_session text, p_qr_hash text, p_num text) returns jsonb language plpgsql security definer set search_path='' as $$
declare f public.card_staff; s public.card_shops; c public.cards; k public.card_codes; begin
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
 return card_private.ticket(k,c,s); end $$;

-- the cashier's list: by the customer's number or by name, this shop's cards only
create or replace function public.card_find(p_gate text, p_session text, p_q text) returns jsonb language plpgsql security definer set search_path='' as $$
declare f public.card_staff; k text := card_private.key(left(p_q,30)); begin
 perform card_private.gate(p_gate); f := card_private.staff(p_session);
 if not card_private.hit('find:'||f.id,300,'10 minutes') then return jsonb_build_object('error','too_many'); end if;
 if length(k)=1 then return '{"list":[]}'; end if;
 return jsonb_build_object('list',coalesce((select jsonb_agg(card_private.card_json(x)) from (
  select c.* from public.cards c where c.shop_id=f.shop_id and c.status<>'redeemed' and case when k ~ '^[0-9]+$' then c.code=k else position(k in card_private.key(c.name))>0 end
  order by position(k in card_private.key(c.name)), coalesce(c.last_stamp_at,c.created_at) desc limit case when k='' then 20 else 8 end) x),'[]')); end $$;
-- opens a card from the list. Good for a stamp. The gift still needs the customer's phone
create or replace function public.card_pick(p_gate text, p_session text, p_code text) returns jsonb language plpgsql security definer set search_path='' as $$
declare f public.card_staff; s public.card_shops; c public.cards; k public.card_codes; begin
 perform card_private.gate(p_gate); f := card_private.staff(p_session);
 if not card_private.hit('find:'||f.id,300,'10 minutes') then return jsonb_build_object('error','too_many'); end if;
 select * into s from public.card_shops where id=f.shop_id;
 select * into c from public.cards where shop_id=f.shop_id and code=p_code and status<>'redeemed' for update;
 if c.id is null then return jsonb_build_object('error','no_card'); end if;
 insert into public.card_codes(shop_id,card_id,qr_hash,num,live,expires_at,used_at,used_by) values(c.shop_id,c.id,encode(extensions.gen_random_bytes(32),'hex'),'',false,now(),now(),f.id) returning * into k;
 return card_private.ticket(k,c,s); end $$;
-- the cashier starts a card for a customer by name, then hands over its private link
create or replace function public.card_new(p_gate text, p_session text, p_hash text, p_name text, p_seed uuid default null) returns jsonb language plpgsql security definer set search_path='' as $$
declare f public.card_staff; s public.card_shops; c public.cards; w text; n text := left(card_private.clean(p_name),30); begin
 perform card_private.gate(p_gate); f := card_private.staff(p_session); w := card_private.who(p_session);
 if length(n)<2 then raise exception 'bad_who'; end if; if p_hash !~ '^[0-9a-f]{64}$' then raise exception 'bad_request'; end if;
 select * into s from public.card_shops where id=f.shop_id;
 if not card_private.hit('new:'||f.id,60,'10 minutes') or not card_private.hit('open:'||s.id,1000,'1 day') then return jsonb_build_object('error','too_many'); end if;
 c := card_private.add_card(s,p_hash,n,null,p_seed); perform card_private.note(s.id,'new',w,f.id,c.id);
 return jsonb_build_object('card',card_private.card_json(c)); end $$;

create or replace function card_private.spend(p_staff uuid, p_ticket uuid, out card uuid, out done jsonb) language plpgsql set search_path='' as $$ begin
 update public.card_codes set spent_at=now() where id=p_ticket and used_by=p_staff and spent_at is null and used_at>now()-make_interval(secs=>card_private.cfg('ticket_seconds')) returning card_id into card;
 if card is null then select result into done from public.card_codes where id=p_ticket and used_by=p_staff; -- the same tap sent again after a dropped connection
  if done is null then raise exception 'ticket_old'; end if; end if; end $$;

create or replace function public.card_stamp(p_gate text, p_session text, p_ticket uuid, p_count int) returns jsonb language plpgsql security definer set search_path='' as $$
declare f public.card_staff; s public.card_shops; c public.cards; was timestamptz; cid uuid; r jsonb; e bigint; w text; begin
 perform card_private.gate(p_gate); f := card_private.staff(p_session); w := card_private.who(p_session);
 select * into s from public.card_shops where card_shops.id=f.shop_id;
 if p_count is null or p_count<1 or p_count>s.max_per_visit then raise exception 'too_much'; end if;
 select x.card,x.done into cid,r from card_private.spend(f.id,p_ticket) x; if r is not null then return r; end if;
 select last_stamp_at into was from public.cards where cards.id=cid and shop_id=f.shop_id for update;
 update public.cards t set stamps=t.stamps+p_count, last_stamp_at=now(), status=case when t.stamps+p_count=p.goal then 'complete' else 'active' end
  from public.card_programs p where t.id=cid and t.shop_id=f.shop_id and p.id=t.program_id and t.status='active' and t.stamps+p_count<=p.goal
  and (t.last_stamp_at is null or t.last_stamp_at<=now()-make_interval(mins=>s.cooldown_minutes)) returning t.* into c;
 if c.id is null then select * into c from public.cards where cards.id=cid;
  raise exception '%', case when c.status<>'active' then 'complete' when c.last_stamp_at>now()-make_interval(mins=>s.cooldown_minutes) then 'cooldown' else 'too_much' end; end if;
 insert into public.card_events(shop_id,card_id,staff_id,who,kind,count,via,prev_stamp_at) values(f.shop_id,c.id,f.id,w,'stamp',p_count,case when (select live from public.card_codes where card_codes.id=p_ticket) then 'live' else 'code' end,was) returning card_events.id into e;
 r := jsonb_build_object('event',e,'card',card_private.card_json(c),'undo_seconds',card_private.cfg('undo_minutes')*60,'_room',c.recovery_hash);
 update public.card_codes set result=r where card_codes.id=p_ticket; return r; end $$;

create or replace function public.card_redeem(p_gate text, p_session text, p_ticket uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare f public.card_staff; s public.card_shops; c public.cards; n public.cards; h text; cid uuid; r jsonb; w text; begin
 perform card_private.gate(p_gate); f := card_private.staff(p_session); w := card_private.who(p_session);
 -- a number or a name can be overheard, so neither is enough to take somebody's gift
 if exists(select 1 from public.card_codes where card_codes.id=p_ticket and not live) then raise exception 'need_live'; end if;
 select x.card,x.done into cid,r from card_private.spend(f.id,p_ticket) x; if r is not null then return r; end if;
 select recovery_hash into h from public.cards where cards.id=cid for update;
 update public.cards set status='redeemed', redeemed_at=now(), recovery_hash=null where cards.id=cid and shop_id=f.shop_id and status='complete' returning * into c;
 if c.id is null then raise exception 'not_complete'; end if;
 perform card_private.note(f.shop_id,'reward',w,f.id,c.id,(select reward from public.card_programs where card_programs.id=c.program_id));
 -- the next card starts by itself, on today's terms, under the same private link
 select * into s from public.card_shops where card_shops.id=c.shop_id; n := card_private.add_card(s,h,c.name,c);
 r := jsonb_build_object('reward',(select reward from public.card_programs where card_programs.id=c.program_id),'card',card_private.card_json(n),'_room',h);
 update public.card_codes set result=r where card_codes.id=p_ticket; return r; end $$;

create or replace function card_private.undo(p_event bigint, p_shop uuid, p_staff uuid, p_who text) returns jsonb language plpgsql set search_path='' as $$
declare e public.card_events; c public.cards; begin -- p_staff empty = the owner, who has no time limit
 update public.card_events set undone_at=now() where id=p_event and shop_id=p_shop and kind='stamp' and undone_at is null
  and (p_staff is null or (staff_id=p_staff and at>now()-make_interval(mins=>card_private.cfg('undo_minutes')))) returning * into e;
 if e.id is null then raise exception 'undo_late'; end if;
 update public.cards set stamps=stamps-e.count, status='active', last_stamp_at=case when last_stamp_at=e.at then e.prev_stamp_at else last_stamp_at end
  where id=e.card_id and status<>'redeemed' and stamps>=e.count returning * into c;
 if c.id is null then raise exception 'undo_gift'; end if;
 insert into public.card_events(shop_id,card_id,staff_id,who,kind,count,ref) values(p_shop,c.id,p_staff,p_who,'undo',e.count,e.id);
 return jsonb_build_object('card',card_private.card_json(c),'_room',c.recovery_hash); end $$;
create or replace function public.card_undo(p_gate text, p_session text, p_event bigint) returns jsonb language plpgsql security definer set search_path='' as $$
declare f public.card_staff; begin perform card_private.gate(p_gate); f := card_private.staff(p_session); return card_private.undo(p_event,f.shop_id,f.id,card_private.who(p_session)); end $$;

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

create or replace function card_private.event_json(e public.card_events) returns jsonb language sql stable set search_path='' as $$
 select jsonb_build_object('id',e.id,'kind',e.kind,'count',e.count,'at',e.at,'who',e.who,'till',e.staff_id is not null,'via',e.via,'note',e.note,'undone',e.undone_at is not null,'customer',coalesce(c.name,''),'card',coalesce(c.code,''),
  'can_undo',e.kind='stamp' and e.undone_at is null and c.status<>'redeemed' and c.stamps>=e.count) from (select 1) o left join public.cards c on c.id=e.card_id $$;
create or replace function card_private.board(s public.card_shops) returns jsonb language sql stable set search_path='' as $$
 select jsonb_build_object(
  'today',(select coalesce(sum(count),0) from public.card_events e where e.shop_id=s.id and kind='stamp' and undone_at is null and at>=date_trunc('day',now() at time zone s.tz) at time zone s.tz),
  'customers',(select count(*) from public.cards c where c.shop_id=s.id and c.status<>'redeemed' and (c.stamps>0 or c.round>1)),
  'gifts',(select count(*) from public.card_events e where e.shop_id=s.id and kind='reward'),
  'near',(select count(*) from public.cards c join public.card_programs p on p.id=c.program_id where c.shop_id=s.id and c.status='active' and c.stamps=p.goal-1),
  'ready',(select count(*) from public.cards c where c.shop_id=s.id and c.status='complete'),
  'events',coalesce((select jsonb_agg(card_private.event_json(e) order by e.id desc) from (select * from public.card_events where shop_id=s.id and kind in ('stamp','undo','reward') order by id desc limit 10) e),'[]')) $$;
create or replace function card_private.shop_full(s public.card_shops) returns jsonb language sql stable set search_path='' as $$
 select card_private.shop_json(s)||jsonb_build_object('id',s.id,'status',s.status,'cooldown',s.cooldown_minutes,'max',s.max_per_visit,'goal',p.goal,'reward',p.reward,'board',card_private.board(s),
  'staff',coalesce((select jsonb_agg(jsonb_build_object('id',f.id,'status',f.status) order by f.created_at) from public.card_staff f where f.shop_id=s.id),'[]'))
 from public.card_programs p where p.id=s.program_id $$;

create or replace function public.card_owner(p_gate text) returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid; begin perform card_private.gate(p_gate); u := card_private.me();
 return jsonb_build_object('email',(select lower(email) from auth.users where id=u),'admin',card_private.is_admin(),
  'can_create',(select count(*) from public.card_shops where owner_id=u)<card_private.cfg('max_shops'),
  'shops',coalesce((select jsonb_agg(card_private.shop_full(s) order by s.created_at) from public.card_shops s where owner_id=u),'[]')); end $$;
-- the owner's own list of customers, and one customer at a time
create or replace function public.card_people(p_gate text, p_shop uuid, p_q text) returns jsonb language plpgsql security definer set search_path='' as $$
declare s public.card_shops; k text := card_private.key(left(p_q,30)); begin
 perform card_private.gate(p_gate); s := card_private.mine(p_shop);
 return jsonb_build_object('total',(select count(*) from public.cards where shop_id=s.id and status<>'redeemed'),'list',coalesce((select jsonb_agg(card_private.card_json(x)) from (
  select c.* from public.cards c where c.shop_id=s.id and c.status<>'redeemed' and case when k ~ '^[0-9]+$' then c.code=k else k='' or position(k in card_private.key(c.name))>0 end
  order by coalesce(c.last_stamp_at,c.created_at) desc limit 100) x),'[]')); end $$;
create or replace function public.card_person(p_gate text, p_shop uuid, p_code text) returns jsonb language plpgsql security definer set search_path='' as $$
declare s public.card_shops; c public.cards; begin
 perform card_private.gate(p_gate); s := card_private.mine(p_shop);
 select * into c from public.cards where shop_id=s.id and code=p_code and status<>'redeemed';
 if c.id is null then return jsonb_build_object('error','no_card'); end if;
 return jsonb_build_object('card',card_private.card_json(c),'_seed',c.seed); end $$;
create or replace function public.card_person_new(p_gate text, p_shop uuid, p_hash text, p_seed uuid, p_name text) returns jsonb language plpgsql security definer set search_path='' as $$
declare s public.card_shops; c public.cards; n text := left(card_private.clean(p_name),30); begin
 perform card_private.gate(p_gate); s := card_private.mine(p_shop);
 if length(n)<2 then raise exception 'bad_who'; end if; if p_hash !~ '^[0-9a-f]{64}$' or p_seed is null then raise exception 'bad_request'; end if;
 if not card_private.hit('open:'||s.id,1000,'1 day') then return jsonb_build_object('error','too_many'); end if;
 c := card_private.add_card(s,p_hash,n,null,p_seed); perform card_private.note(s.id,'new','صاحب المحل',null,c.id);
 return jsonb_build_object('card',card_private.card_json(c),'_seed',c.seed); end $$;
-- add: one stamp more. take: one less. fresh: back to nothing, and a full card counts as a gift handed over
create or replace function public.card_person_set(p_gate text, p_shop uuid, p_code text, p_do text) returns jsonb language plpgsql security definer set search_path='' as $$
declare s public.card_shops; c public.cards; p public.card_programs; was timestamptz; h text; o text := 'صاحب المحل'; begin
 perform card_private.gate(p_gate); s := card_private.mine(p_shop);
 select * into c from public.cards where shop_id=s.id and code=p_code and status<>'redeemed' for update;
 if c.id is null then return jsonb_build_object('error','no_card'); end if;
 select * into p from public.card_programs where id=c.program_id; was := c.last_stamp_at; h := c.recovery_hash;
 if p_do='add' then
  if c.status<>'active' then raise exception 'complete'; end if;
  update public.cards set stamps=stamps+1, last_stamp_at=now(), status=case when stamps+1=p.goal then 'complete' else 'active' end where id=c.id returning * into c;
  insert into public.card_events(shop_id,card_id,who,kind,via,prev_stamp_at) values(s.id,c.id,o,'stamp','code',was);
 elsif p_do='take' then
  if c.stamps=0 then raise exception 'bad_request'; end if;
  update public.cards set stamps=stamps-1, last_stamp_at=null, status='active' where id=c.id returning * into c; perform card_private.note(s.id,'take',o,null,c.id);
 elsif p_do='fresh' and c.status='complete' then
  update public.cards set status='redeemed', redeemed_at=now(), recovery_hash=null where id=c.id; perform card_private.note(s.id,'reward',o,null,c.id,p.reward);
  c.last_stamp_at := null; c := card_private.add_card(s,h,c.name,c);
 elsif p_do='fresh' then
  update public.cards set stamps=0, last_stamp_at=null, program_id=s.program_id where id=c.id returning * into c; perform card_private.note(s.id,'zero',o,null,c.id);
 else raise exception 'bad_request'; end if;
 return jsonb_build_object('card',card_private.card_json(c),'_seed',c.seed,'_room',c.recovery_hash); end $$;

-- the whole log of one shop, for its owner only. Forty lines at a time, newest first
create or replace function public.card_history(p_gate text, p_shop uuid, p_before bigint, p_who text) returns jsonb language plpgsql security definer set search_path='' as $$
declare s public.card_shops; k text := card_private.key(p_who); begin
 perform card_private.gate(p_gate); s := card_private.mine(p_shop);
 return jsonb_build_object('events',coalesce((select jsonb_agg(card_private.event_json(e) order by e.id desc) from (select * from public.card_events x where x.shop_id=s.id and (p_before is null or x.id<p_before) and (coalesce(k,'')='' or card_private.key(x.who)=k) order by x.id desc limit 40) e),'[]'),
  'people',coalesce((select jsonb_agg(n) from (select min(who) n from public.card_events where shop_id=s.id and who<>'' group by card_private.key(who) order by max(id) desc limit 60) p),'[]')); end $$;
create or replace function public.card_board(p_gate text, p_shop uuid) returns jsonb language plpgsql security definer set search_path='' as $$ begin
 perform card_private.gate(p_gate); return card_private.board(card_private.mine(p_shop)); end $$;
create or replace function public.card_slug_free(p_gate text, p_slug text) returns boolean language plpgsql security definer set search_path='' as $$ begin
 perform card_private.gate(p_gate); perform card_private.me();
 return p_slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and length(p_slug) between 3 and 32 and p_slug <> all(array['demo','admin','app','api','card','cards','menu','matal','matal-studio','login','www','test','support','help'])
  and not exists(select 1 from public.card_shops where slug=p_slug); end $$;

create or replace function card_private.add_staff(p_shop uuid) returns jsonb language plpgsql set search_path='' as $$
declare f public.card_staff; pin text := card_private.digits6(); begin
 insert into public.card_staff(shop_id,name,name_key,pin_hash) values(p_shop,'الكاشير',card_private.key('الكاشير'),extensions.crypt(pin,extensions.gen_salt('bf',8))) returning * into f;
 return jsonb_build_object('id',f.id,'status',f.status,'pin',pin); end $$; -- the number is shown once and never stored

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
 f := card_private.add_staff(s.id); perform card_private.note(s.id,'shop','صاحب المحل');
 return jsonb_build_object('shop',card_private.shop_full(s),'staff',f); end $$;

create or replace function public.card_save(p_gate text, p_shop uuid, d jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare s public.card_shops; o public.card_shops; p public.card_programs; x text[] := '{}'; n text := card_private.clean(d->>'name'); r text := card_private.clean(d->>'reward'); begin
 perform card_private.gate(p_gate); s := card_private.mine(p_shop);
 select * into o from public.card_shops where id=s.id for update;
 if length(n) not between 2 and 40 then raise exception 'bad_name'; end if;
 if length(r) not between 2 and 50 then raise exception 'bad_reward'; end if;
 begin
  update public.card_shops set name=n,kind=d->>'kind',color=lower(d->>'color'),stamp=d->>'stamp',logo=coalesce(d->>'logo',''),cooldown_minutes=(d->>'cooldown')::int,max_per_visit=(d->>'max')::int,updated_at=now() where id=s.id returning * into s;
  select * into p from public.card_programs where id=s.program_id;
  if p.goal<>(d->>'goal')::int then x := x||('الكارت بقى يكمل بعد '||(d->>'goal')||' أختام')::text; end if; if p.reward<>r then x := x||('الهدية بقت '||r)::text; end if;
  if p.goal<>(d->>'goal')::int or p.reward<>r then -- open cards keep the version they started on
   insert into public.card_programs(shop_id,version,goal,reward) select s.id,max(version)+1,(d->>'goal')::int,r from public.card_programs where shop_id=s.id returning * into p;
   update public.card_shops set program_id=p.id where id=s.id returning * into s;
  end if;
 exception when check_violation or not_null_violation or invalid_text_representation then raise exception 'bad_request'; end;
 if o.name<>s.name then x := x||('الاسم بقى '||s.name)::text; end if;
 if (o.kind,o.color,o.stamp,o.logo) is distinct from (s.kind,s.color,s.stamp,s.logo) then x := x||'شكل الكارت'::text; end if;
 if o.cooldown_minutes<>s.cooldown_minutes then x := x||('الوقت بين الختمين بقى '||s.cooldown_minutes||' دقيقة')::text; end if;
 if o.max_per_visit<>s.max_per_visit then x := x||('أقصى أختام في المرة بقى '||s.max_per_visit)::text; end if;
 if x<>'{}' then perform card_private.note(s.id,'edit','صاحب المحل',null,null,array_to_string(x,'، ')); end if;
 return jsonb_build_object('shop',card_private.shop_full(s)); end $$;

create or replace function public.card_pause(p_gate text, p_shop uuid, p_on boolean) returns jsonb language plpgsql security definer set search_path='' as $$
declare s public.card_shops; begin perform card_private.gate(p_gate); s := card_private.mine(p_shop);
 update public.card_shops set status=case when p_on then 'paused' else 'active' end, updated_at=now() where id=s.id and status<>'suspended' returning * into s;
 if s.id is null then raise exception 'suspended'; end if;
 perform card_private.note(s.id,case when p_on then 'pause' else 'resume' end,'صاحب المحل');
 return jsonb_build_object('shop',card_private.shop_full(s)); end $$;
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
 perform card_private.note(s.id,case p_do when 'pin' then 'code' else p_do end,'صاحب المحل');
 if p_do='pin' then delete from public.card_limits where key like 'pin:'||s.id||'%'; end if;
 return jsonb_build_object('staff',jsonb_strip_nulls(jsonb_build_object('id',f.id,'status',f.status,'pin',pin)),'_out',case when p_do<>'start' then f.id end); end $$;
create or replace function public.card_owner_undo(p_gate text, p_shop uuid, p_event bigint) returns jsonb language plpgsql security definer set search_path='' as $$
declare s public.card_shops; begin perform card_private.gate(p_gate); s := card_private.mine(p_shop); return card_private.undo(p_event,s.id,null,'صاحب المحل')||jsonb_build_object('board',card_private.board(s)); end $$;

-- ===== studio =====
create or replace function public.card_admin(p_gate text) returns jsonb language plpgsql security definer set search_path='' as $$ begin
 perform card_private.gate(p_gate); if not card_private.is_admin() then raise exception 'forbidden'; end if;
 return jsonb_build_object('errors',coalesce((select jsonb_agg(x) from (select place,code,count(*) n,max(at) at from public.card_errors where at>now()-interval '30 days' group by 1,2 order by 4 desc limit 50) x),'[]'),
  'shops',coalesce((select jsonb_agg(x) from (select s.slug,s.name,s.status,s.created_at,(select count(*) from public.cards c where c.shop_id=s.id and c.status<>'redeemed') cards from public.card_shops s order by s.created_at desc limit 200) x),'[]')); end $$;
create or replace function public.card_admin_suspend(p_gate text, p_slug text, p_on boolean) returns jsonb language plpgsql security definer set search_path='' as $$ begin
 perform card_private.gate(p_gate); if not card_private.is_admin() then raise exception 'forbidden'; end if;
 update public.card_shops set status=case when p_on then 'suspended' else 'active' end where slug=p_slug and (status='suspended')<>p_on;
 if found then perform card_private.note(id,case when p_on then 'pause' else 'resume' end,'مطل ستوديو') from public.card_shops where slug=p_slug; end if; return '{"ok":true}'; end $$;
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

-- sign-in codes: ten a day for each email, no limit for the studio's own. Counted apart from the menu's, so neither side uses up the other's
create or replace function public.card_otp_gate(p_gate text, p_email text, p_ip text) returns jsonb language plpgsql security definer set search_path='' as $$
declare c text := private.canon(p_email); k text := 'mail:'||private.canon(p_email); last timestamptz; begin
 perform card_private.gate(p_gate);
 if exists(select 1 from private.blocks where canonical_email=c) then return jsonb_build_object('error','banned'); end if;
 if exists(select 1 from card_private.admins where private.canon(email)=c) then return jsonb_build_object('ok',true,'sender',(select value from private.config where key='mail_user')); end if;
 perform pg_advisory_xact_lock(hashtext('card:mail'));
 select max(at) into last from public.card_limits where key=k;
 if last>now()-interval '60 seconds' then return jsonb_build_object('error','wait','seconds',ceil(60-extract(epoch from now()-last))); end if;
 if card_private.full(k,card_private.cfg('mail_per_day'),'1 day') then return jsonb_build_object('error','day_full'); end if;
 if card_private.full('mailip:'||p_ip,30,'1 hour') then return jsonb_build_object('error','too_many'); end if;
 if card_private.full('mail',card_private.cfg('mail_all_day'),'1 day') then return jsonb_build_object('error','no_codes'); end if;
 insert into public.card_limits(key) values(k),('mailip:'||p_ip),('mail');
 return jsonb_build_object('ok',true,'sender',(select value from private.config where key='mail_user')); end $$;

-- nobody runs anything by default; the server's role runs the public ones, and each asks for the gate
do $$ declare f record; begin
 for f in select p.oid::regprocedure n, s.nspname from pg_proc p join pg_namespace s on s.oid=p.pronamespace where s.nspname='card_private' or (s.nspname='public' and p.proname ~ '^card_') loop
  execute format('revoke all on function %s from public, anon, authenticated', f.n);
  if f.nspname='public' then execute format('grant execute on function %s to anon, authenticated', f.n); end if;
 end loop; end $$;
