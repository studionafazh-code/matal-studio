// Puts a daily copy back. Usage: PGURL=postgres://... node restore.mjs copy.json   (into tables that are empty; everything or nothing)
import { readFileSync } from 'node:fs'; import pg from 'pg';
const d = JSON.parse(readFileSync(process.argv[2], 'utf8')), c = new pg.Client(process.env.PGURL); await c.connect();
try {
  await c.query('begin');
  const T = ['card_shops', 'card_programs', 'card_staff', 'cards', 'card_events', 'card_wallets', 'card_wallet_devices', 'card_wallet_jobs'];
  for (const t of T) { if ((await c.query(`select 1 from public.${t} limit 1`)).rowCount) throw new Error(t + ' is not empty'); await c.query(`insert into public.${t} ${t === 'card_events' ? 'overriding system value ' : ''}select * from jsonb_populate_recordset(null::public.${t},$1)`, [JSON.stringify(d[t] || [])]); }
  if (d.clients?.length) await c.query('insert into card_private.clients select * from jsonb_populate_recordset(null::card_private.clients,$1)', [JSON.stringify(d.clients)]);
  // phones ask for "everything after number X", so the numbers go on from the highest one
  await c.query("select setval('card_private.wallet_tag',(select greatest(1,max(tag)) from public.card_wallets))");
  await c.query("select setval(pg_get_serial_sequence('public.card_events','id'),coalesce((select max(id) from public.card_events),1))"); await c.query('commit');
  for (const t of T) console.log(t, (await c.query(`select count(*)::int n from public.${t}`)).rows[0].n, 'of', (d[t] || []).length);
} catch (e) { await c.query('rollback'); console.error('nothing changed:', e.message); process.exitCode = 1; } finally { await c.end(); }
