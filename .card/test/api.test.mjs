// Doors that must stay shut, seen from outside, and the daily copy with its way back. Needs test/up.sh running.
import test from 'node:test'; import assert from 'node:assert/strict'; import { execFileSync } from 'node:child_process'; import { writeFileSync, mkdtempSync, rmSync } from 'node:fs'; import { createHash } from 'node:crypto'; import { tmpdir } from 'node:os';
const B = 'http://127.0.0.1:8899', F = 'http://127.0.0.1:54999';
const post = (p, b, auth, origin = B) => fetch(B + '/api/' + p, { method: 'POST', headers: { 'content-type': 'application/json', ...origin && { origin }, ...auth && { authorization: auth } }, body: JSON.stringify(b) });
const sql = (q, a = []) => fetch(F + '/test/sql', { method: 'POST', body: JSON.stringify({ q, a }) }).then(r => r.json());
async function signIn(email) { await sql('delete from public.card_limits'); const c = await (await fetch(B + '/api/challenge')).json(); let n = 0; while (createHash('sha256').update(`${c.ts}:${email}:${n}`).digest().readUInt32BE(0) >>> (32 - c.bits)) n++; await new Promise(r => setTimeout(r, 1300)); const r = await (await post('send-code', { email, website: '', ts: c.ts, sig: c.sig, nonce: n })).json(); assert.equal(r.ok, true, JSON.stringify(r));
  const { code } = await (await fetch(F + '/test/code?email=' + email)).json(); return 'Bearer ' + (await (await fetch(F + '/auth/v1/verify', { method: 'POST', body: JSON.stringify({ email, token: code }) })).json()).access_token; }
test('من غير دخول أو من موقع تاني: مرفوض', async () => {
  assert.equal((await post('c/open', { slug: 'x-x' }, null, 'https://evil.example')).status, 403); assert.equal((await post('c/open', { slug: 'x-x' }, null, null)).status, 403);
  for (const p of ['s/me', 's/scan', 's/find', 's/pick', 's/new', 's/who', 's/stamp', 's/redeem', 's/undo']) assert.equal((await post(p, {})).status, 401, p); for (const p of ['o/me', 'o/history', 'o/people', 'o/person', 'o/add', 'o/set', 'o/save', 'o/staff', 'a/info', 'a/copy', 'a/copy-now']) assert.equal((await post(p, {})).status, 401, p);
  assert.equal((await post('s/stamp', { ticket: crypto.randomUUID(), count: 1 }, 'Card ' + 'a'.repeat(43))).status, 401); assert.equal((await post('constructor', {})).status, 404); assert.equal((await fetch(B + '/api/live')).status, 403);
  assert.equal((await post('send-code', { email: 'a@b.com', ts: Date.now() - 5000, sig: 'x', nonce: 1 })).status, 400);
});
test('صاحب محل عادي مايدخلش الإدارة ولا ينزّل نسخة', async () => { const a = await signIn('plain@x.com'); for (const p of ['a/info', 'a/copy-now', 'a/suspend']) assert.equal((await post(p, {}, a)).status, 403, p); });
test('السجل فيه مكان الخطأ بس، من غير بيانات زبون', async () => { await post('oops', { place: 'customer', code: 'boom <a@b.com> +20 100' }); const r = await sql("select place,code from public.card_errors where place='page:customer' order by id desc limit 1"); assert.equal(r[0].code, 'boom ab.com 20 100'); });
test('نسخة احتياطية تتعمل وترجع كلها لقاعدة فاضية', async () => {
  await sql("insert into card_private.admins values('boss@x.com') on conflict do nothing"); const a = await signIn('boss@x.com'), { day } = await (await post('a/copy-now', {}, a)).json(); assert.match(day, /^\d{4}-/);
  const r = await post('a/copy', { day }, a), copy = await r.json(); assert.equal(r.status, 200); const dir = mkdtempSync(tmpdir() + '/card-'), env = { ...process.env, PGPASSWORD: 'x', PGHOST: '127.0.0.1', PGUSER: 'postgres' }; writeFileSync(dir + '/c.json', JSON.stringify(copy));
  const pq = (db, ...x) => execFileSync('psql', ['-qAt', '-v', 'ON_ERROR_STOP=1', '-d', db, ...x], { env }).toString().trim(); pq('postgres', '-c', 'drop database if exists card_back'); pq('postgres', '-c', 'create database card_back');
  const auth = execFileSync('sh', ['-c', "grep -v '^create role' test/local-auth.sql > " + dir + '/auth.sql; echo ' + dir + '/auth.sql']).toString().trim(); pq('card_back', '-f', auth, '-f', 'test/stub.sql', '-f', 'sql/01_schema.sql', '-f', 'sql/02_functions.sql');
  pq('card_back', '-c', `insert into auth.users(id,email) select id,email from json_populate_recordset(null::auth.users,$j$${JSON.stringify(await sql('select * from auth.users'))}$j$)`);
  const out = execFileSync('node', ['test/restore.mjs', dir + '/c.json'], { env: { ...env, PGURL: 'postgres://postgres:x@127.0.0.1/card_back' } }).toString(); console.log('# ' + out.trim().replace(/\n/g, ', ')); assert.ok(copy.cards.length > 3);
  for (const t of ['card_shops', 'card_programs', 'card_staff', 'cards', 'card_events']) { const q = `select md5(coalesce(string_agg(t::text,'|' order by t::text),'')) from public.${t} t`; assert.equal(pq('card_back', '-c', q), (await sql(q))[0].md5, t); } rmSync(dir, { recursive: true });
});
