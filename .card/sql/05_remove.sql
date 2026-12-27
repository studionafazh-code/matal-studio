-- A customer can be removed from the shop, and brought back by the owner. Additive only: one empty column, two more words for the log, new functions.
-- The pages from before keep working, so going back needs no change here. Nothing is erased: the card is put aside with all it needs to return.
alter table public.cards add column if not exists gone jsonb;
alter table public.card_events drop constraint if exists card_events_kind_check;
alter table public.card_events add constraint card_events_kind_check check (kind in ('stamp','undo','reward','new','in','out','shop','edit','code','stop','start','pause','resume','take','zero','gone','back'));

-- put aside, a card is like one whose gift was handed over: no search, scan, press or link finds it any more
create or replace function card_private.remove(p_shop uuid, p_code text, p_who text, p_staff uuid) returns jsonb language plpgsql set search_path='' as $$
declare c public.cards; begin
 select * into c from public.cards where shop_id=p_shop and code=p_code and status<>'redeemed' for update;
 if c.id is null then return jsonb_build_object('error','no_card'); end if;
 update public.cards set gone=jsonb_build_object('hash',c.recovery_hash,'status',c.status,'at',now()), status='redeemed', recovery_hash=null where id=c.id;
 -- a wallet card has nothing to show now, so nothing is sent to it until the card is back
 perform 1 from public.card_wallets where shop_id=p_shop and seed=c.seed order by id for update;
 delete from public.card_wallet_jobs j using public.card_wallets w where w.id=j.wallet_id and w.shop_id=p_shop and w.seed=c.seed;
 update public.cards x set gone=x.gone||jsonb_build_object('wallets',(select coalesce(jsonb_object_agg(id,status),'{}') from public.card_wallets where shop_id=p_shop and seed=c.seed)) where id=c.id;
 update public.card_wallets set status='off' where shop_id=p_shop and seed=c.seed;
 delete from public.card_codes where card_id=c.id; -- a picture or a number still open on the phone dies with it. They live a minute or two
 perform card_private.note(p_shop,'gone',p_who,p_staff,c.id);
 return jsonb_build_object('ok',true,'_room',c.recovery_hash); end $$;
create or replace function public.card_till_remove(p_gate text, p_session text, p_code text) returns jsonb language plpgsql security definer set search_path='' as $$
declare f public.card_staff; begin
 perform card_private.gate(p_gate); f := card_private.staff(p_session);
 if not card_private.hit('gone:'||f.id,60,'10 minutes') then return jsonb_build_object('error','too_many'); end if;
 return card_private.remove(f.shop_id,p_code,card_private.who(p_session),f.id); end $$;
create or replace function public.card_person_remove(p_gate text, p_shop uuid, p_code text) returns jsonb language plpgsql security definer set search_path='' as $$
declare s public.card_shops; begin perform card_private.gate(p_gate); s := card_private.mine(p_shop); return card_private.remove(s.id,p_code,'صاحب المحل',null); end $$;
-- the owner only, from the line in the log. Same stamps, same link, and the same number unless somebody new has it by now
create or replace function public.card_person_back(p_gate text, p_shop uuid, p_event bigint) returns jsonb language plpgsql security definer set search_path='' as $$
declare s public.card_shops; c public.cards; k text; w text; begin
 perform card_private.gate(p_gate); s := card_private.mine(p_shop);
 select x.* into c from public.cards x join public.card_events e on e.card_id=x.id where e.id=p_event and e.shop_id=s.id and e.kind='gone' and x.shop_id=s.id for update of x;
 if c.id is null or c.gone is null then return jsonb_build_object('error','no_card'); end if; k := c.code;
 for i in 1..60 loop
  begin
   update public.card_wallets w set status=c.gone->'wallets'->>(w.id::text) where w.shop_id=s.id and w.seed=c.seed and w.status='off' and c.gone->'wallets' ? (w.id::text);
   update public.cards set status=c.gone->>'status', recovery_hash=c.gone->>'hash', gone=null, code=k where id=c.id returning * into c;
   perform card_private.note(s.id,'back','صاحب المحل',null,c.id); return jsonb_build_object('card',card_private.card_json(c));
  exception when unique_violation then get stacked diagnostics w = constraint_name; if w<>'cards_code' then raise; end if; k := right(card_private.digits6(),length(c.code)); end;
 end loop; raise exception 'busy'; end $$;
create or replace function card_private.event_json(e public.card_events) returns jsonb language sql stable set search_path='' as $$
 select jsonb_build_object('id',e.id,'kind',e.kind,'count',e.count,'at',e.at,'who',e.who,'till',e.staff_id is not null,'via',e.via,'note',e.note,'undone',e.undone_at is not null,'customer',coalesce(c.name,''),'card',coalesce(c.code,''),
  'can_undo',e.kind='stamp' and e.undone_at is null and c.status<>'redeemed' and c.stamps>=e.count,'can_back',e.kind='gone' and c.gone is not null) from (select 1) o left join public.cards c on c.id=e.card_id $$;

do $$ declare f record; begin
 for f in select p.oid::regprocedure n, s.nspname from pg_proc p join pg_namespace s on s.oid=p.pronamespace where (s.nspname='card_private' and p.proname in ('remove','event_json')) or (s.nspname='public' and p.proname in ('card_till_remove','card_person_remove','card_person_back')) loop
  execute format('revoke all on function %s from public, anon, authenticated', f.n);
  if f.nspname='public' then execute format('grant execute on function %s to anon, authenticated', f.n); end if;
 end loop; end $$;
