// One file for the trial project's SQL editor: the card's new rules, the wallet, the menu and its simpler start. Everything or nothing.
// MENU_SCHEMA is the menu's schema, which is not in this public repo. GATE_SHA is the sha256 of the menu trial's GATE_SECRET.
//   MENU_SCHEMA=... GATE_SHA=... node build-trial-sql.mjs out.sql
import { readFileSync, writeFileSync } from 'node:fs'; import { dirname, join } from 'node:path'; import { fileURLToPath } from 'node:url';
const here = dirname(fileURLToPath(import.meta.url)), read = f => readFileSync(join(here, f), 'utf8'), { MENU_SCHEMA, GATE_SHA } = process.env;
if (!/^[0-9a-f]{64}$/.test(GATE_SHA || '')) throw new Error('GATE_SHA');
let menu = readFileSync(MENU_SCHEMA, 'utf8'); const cut = (re, to = '') => { if (!re.test(menu)) throw new Error('missing ' + re); menu = menu.replace(re, to); };
// the trial has these already, with the card's settings in them
cut(/^create table private\.config .*\n/m); cut(/^alter table private\.config add constraint config_pkey .*\n/m); cut(/__GATE__/, GATE_SHA);
menu = menu.replace(/^(insert into private\.config values\([^\n]*\));$/gm, '$1 on conflict(key) do nothing;');
// Supabase gives every new function to visitors by itself, so taking it from "public" is not enough
menu = menu.replaceAll("' from public'", "' from public, anon, authenticated'");
writeFileSync(process.argv[2], `-- قاعدة التجربة بس: matal-card-test (invrtamzdcpkwswqrknt). مايتشغلش على matal-menu.
begin;
-- a wrong project stops here: the real one has menus in it, or no card trial
do $$ begin
 if to_regclass('public.card_shops') is null or exists(select 1 from information_schema.columns where table_schema='public' and table_name='restaurants' and column_name='slug') then raise exception 'ده مش مشروع التجربة، أو الملف اتشغل قبل كده. مفيش حاجة اتغيرت.'; end if;
 if exists(select 1 from public.restaurants) then raise exception 'restaurants مش فاضي. مفيش حاجة اتغيرت.'; end if; end $$;
-- the small stand-ins the card trial used until now. Kept aside, not deleted
create schema trial_old; revoke all on schema trial_old from public;
alter table public.restaurants set schema trial_old; alter table private.blocks set schema trial_old; alter table private.otp_requests set schema trial_old;

-- ===== the menu =====
${menu}
revoke all on public.restaurants from anon, authenticated; grant select on public.restaurants to authenticated;
create policy "owner reads own" on public.restaurants for select to authenticated using (owner_id=(select auth.uid()));
insert into private.admins(email) select email from card_private.admins on conflict do nothing;
${read('sql/01_simple.sql')}
-- the trial's own small limits for the paid reader, for the whole day and everybody together
update private.config set value='20' where key in ('photo_daily_cap','ai_daily_cap');

-- ===== the card =====
${read('../.card/sql/03_simple.sql')}
${read('../.card/sql/04_wallet.sql')}
commit;
select 'تمام، قاعدة التجربة جاهزة' as "النتيجة";
`);
