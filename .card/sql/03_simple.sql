-- The scan is the stamp. Additive only: one empty column and new functions. The pages from before keep working, so going back needs no change here.
alter table public.card_codes add column if not exists stamp_event bigint;

-- what the stamping page shows after anything it does. more: this visit still has room. event: the stamp "undo" would take back
create or replace function card_private.shown(c public.cards, s public.card_shops, p_did text, p_staff uuid, p_ticket uuid default null) returns jsonb language sql stable set search_path='' as $$
 select jsonb_build_object('did',p_did,'card',card_private.card_json(c),'wait',w,'more',c.status='active' and w=0,'ticket',p_ticket,'_room',c.recovery_hash,
  'ago',extract(epoch from now()-c.last_stamp_at)::int,
  'event',(select max(e.id) from public.card_events e where e.card_id=c.id and e.kind='stamp' and e.undone_at is null and e.staff_id is not distinct from p_staff and e.at>now()-make_interval(mins=>card_private.cfg('undo_minutes'))))
 from (select card_private.wait(c,s) w) x $$;

-- p_staff empty = the owner. One step: the card is locked first, so two tills, two codes of one card, or the same picture read again give one stamp.
-- A phone still in front of the camera shows a new picture a second later: it is the same visit, so it stamps nothing. More in one visit is a press, never a scan
create or replace function card_private.scan_stamp(s public.card_shops, p_staff uuid, p_who text, p_qr_hash text) returns jsonb language plpgsql set search_path='' as $$
declare k public.card_codes; c public.cards; me text := coalesce(p_staff::text,'o:'||s.id); fresh boolean; e bigint; begin
 if card_private.full('scan:'||me,12,'5 minutes') or card_private.full('scan:'||s.id,80,'10 minutes') then return jsonb_build_object('error','too_many'); end if;
 select * into k from public.card_codes where qr_hash=p_qr_hash;
 if k.shop_id<>s.id then return jsonb_build_object('error','other_shop'); end if;
 if k.id is not null then
  select * into c from public.cards where id=k.card_id for update;
  select * into k from public.card_codes where id=k.id; -- as it is now that the card is ours
 end if;
 fresh := c.last_stamp_at>now()-make_interval(mins=>greatest(s.cooldown_minutes,1));
 if k.id is null or c.status='redeemed' or (k.used_at is null and k.expires_at<=now()) or (k.used_at is not null and c.status<>'complete' and fresh is not true) then
  insert into public.card_limits(key) values('scan:'||me),('scan:'||s.id); return jsonb_build_object('error','code_old'); end if;
 if k.used_at is not null then return card_private.shown(c,s,case when c.status='complete' then 'full' else 'again' end,p_staff,case when k.used_by is not distinct from p_staff and k.spent_at is null then k.id end); end if;
 if c.status='active' and fresh then return card_private.shown(c,s,'again',p_staff); end if;
 if c.status='active' and card_private.wait(c,s)>0 then return card_private.shown(c,s,'wait',p_staff); end if;
 update public.card_codes set used_at=now(), used_by=p_staff where id=k.id; delete from public.card_codes where card_id=c.id and used_at is null;
 perform card_private.ticket(k,c,s);
 if c.status='complete' then return card_private.shown(c,s,'full',p_staff,k.id); end if;
 c := card_private.change(s,c,'add',p_who,p_staff);
 select max(id) into e from public.card_events where card_id=c.id and kind='stamp'; update public.card_events set via='live' where id=e; update public.card_codes set stamp_event=e where id=k.id;
 return card_private.shown(c,s,'stamp',p_staff,k.id); end $$;

-- one stamp by a press: "one more", or a customer found by name or number. p_had is the number on the screen, so a press sent twice counts once
create or replace function card_private.press(s public.card_shops, p_staff uuid, p_who text, p_code text, p_had int) returns jsonb language plpgsql set search_path='' as $$
declare c public.cards; begin
 if not card_private.hit('set:'||coalesce(p_staff::text,'o:'||s.id),300,'10 minutes') then return jsonb_build_object('error','too_many'); end if;
 select * into c from public.cards where shop_id=s.id and code=p_code and status<>'redeemed' for update;
 if c.id is null then return jsonb_build_object('error','no_card'); end if;
 if c.stamps is distinct from p_had then return card_private.shown(c,s,'changed',p_staff); end if;
 if c.status='active' and card_private.wait(c,s)>0 then raise exception 'cooldown'; end if;
 c := card_private.change(s,c,'add',p_who,p_staff); -- a step of its own, so what follows can see the new stamp
 return card_private.shown(c,s,'stamp',p_staff); end $$;

-- the cashier
create or replace function card_private.till(p_session text, out s public.card_shops, out f uuid, out w text) language plpgsql stable set search_path='' as $$
declare x public.card_staff; begin x := card_private.staff(p_session); f := x.id; w := card_private.who(p_session); select * into s from public.card_shops where id=x.shop_id; end $$;
create or replace function public.card_till_stamp(p_gate text, p_session text, p_qr_hash text) returns jsonb language plpgsql security definer set search_path='' as $$
declare t record; begin perform card_private.gate(p_gate); select * into t from card_private.till(p_session); return card_private.scan_stamp(t.s,t.f,t.w,p_qr_hash); end $$;
create or replace function public.card_till_press(p_gate text, p_session text, p_code text, p_had int) returns jsonb language plpgsql security definer set search_path='' as $$
declare t record; begin perform card_private.gate(p_gate); select * into t from card_private.till(p_session); return card_private.press(t.s,t.f,t.w,p_code,p_had); end $$;
create or replace function public.card_till_undo(p_gate text, p_session text, p_event bigint) returns jsonb language plpgsql security definer set search_path='' as $$
declare t record; s public.card_shops; begin perform card_private.gate(p_gate); select * into t from card_private.till(p_session); s := t.s; return card_private.undo(p_event,s.id,t.f,t.w); end $$;

-- the owner, on their own phone, without the cashier's number
create or replace function public.card_owner_stamp(p_gate text, p_shop uuid, p_qr_hash text) returns jsonb language plpgsql security definer set search_path='' as $$ begin
 perform card_private.gate(p_gate); return card_private.scan_stamp(card_private.open_mine(p_shop),null,'صاحب المحل',p_qr_hash); end $$;
create or replace function public.card_owner_press(p_gate text, p_shop uuid, p_code text, p_had int) returns jsonb language plpgsql security definer set search_path='' as $$ begin
 perform card_private.gate(p_gate); return card_private.press(card_private.open_mine(p_shop),null,'صاحب المحل',p_code,p_had); end $$;
create or replace function card_private.open_mine(p_shop uuid) returns public.card_shops language plpgsql stable set search_path='' as $$
declare s public.card_shops; begin s := card_private.mine(p_shop); if s.status<>'active' then raise exception 'paused'; end if; return s; end $$;
-- the changing number typed by hand: finds the customer and opens a ticket for the gift. It stamps nothing by itself
create or replace function public.card_owner_look(p_gate text, p_shop uuid, p_num text) returns jsonb language plpgsql security definer set search_path='' as $$
declare s public.card_shops; k public.card_codes; c public.cards; me text; begin
 perform card_private.gate(p_gate); s := card_private.open_mine(p_shop); me := 'scan:o:'||s.id;
 if card_private.full(me,12,'5 minutes') or card_private.full('scan:'||s.id,80,'10 minutes') then return jsonb_build_object('error','too_many'); end if;
 select * into k from public.card_codes where shop_id=s.id and num=p_num and used_at is null;
 if k.id is not null then select * into c from public.cards where id=k.card_id for update;
  update public.card_codes set used_at=now() where id=k.id and used_at is null and expires_at>now() returning * into k; end if;
 if k.id is null then insert into public.card_limits(key) values(me),('scan:'||s.id); return jsonb_build_object('error','code_old'); end if;
 delete from public.card_codes where card_id=c.id and used_at is null; return card_private.ticket(k,c,s); end $$;
-- the gift, once, and only with the ticket that came from the customer's own phone
create or replace function public.card_owner_redeem(p_gate text, p_shop uuid, p_ticket uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare s public.card_shops; k public.card_codes; c public.cards; n public.cards; g text; r jsonb; begin
 perform card_private.gate(p_gate); s := card_private.open_mine(p_shop);
 select * into k from public.card_codes where id=p_ticket and shop_id=s.id and used_by is null and used_at is not null and live;
 if k.id is null then raise exception 'ticket_old'; end if;
 select * into c from public.cards where id=k.card_id for update; select * into k from public.card_codes where id=k.id;
 if k.result is not null then return k.result; end if; -- the same press sent again
 if k.spent_at is not null or k.used_at<now()-make_interval(secs=>card_private.cfg('ticket_seconds')) then raise exception 'ticket_old'; end if;
 if c.status<>'complete' then raise exception 'not_complete'; end if;
 select reward into g from public.card_programs where id=c.program_id;
 update public.cards set status='redeemed', redeemed_at=now(), recovery_hash=null where id=c.id; perform card_private.note(s.id,'reward','صاحب المحل',null,c.id,g);
 n := card_private.add_card(s,c.recovery_hash,c.name,c);
 r := jsonb_build_object('reward',g,'card',card_private.card_json(n),'wait',card_private.wait(n,s),'_room',c.recovery_hash);
 update public.card_codes set spent_at=now(), result=r where id=k.id; return r; end $$;
-- someone with a menu here already told us the name of their place
create or replace function public.card_menu_name(p_gate text) returns text language plpgsql security definer set search_path='' as $$
declare u uuid; n text; begin perform card_private.gate(p_gate); u := card_private.me();
 if to_regclass('public.restaurants') is null then return null; end if;
 execute 'select left(name,40) from public.restaurants where owner_id=$1 order by created_at limit 1' into n using u; return n; exception when undefined_column then return null; end $$;

do $$ declare f record; begin
 for f in select p.oid::regprocedure n, s.nspname from pg_proc p join pg_namespace s on s.oid=p.pronamespace where s.nspname='card_private' or (s.nspname='public' and p.proname ~ '^card_') loop
  execute format('revoke all on function %s from public, anon, authenticated', f.n);
  if f.nspname='public' then execute format('grant execute on function %s to anon, authenticated', f.n); end if;
 end loop; end $$;
