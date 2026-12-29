// The rules, against a real Postgres with many connections at once.
import test from 'node:test'; import assert from 'node:assert/strict'; import { createHash, randomBytes, randomUUID } from 'node:crypto'; import pg from 'pg';
const pool = new pg.Pool({ host: '127.0.0.1', user: 'postgres', password: 'x', database: process.env.DB || 'card_test', max: 30 });
const G = 'test-gate', sha = s => createHash('sha256').update(s).digest('hex'), rnd = () => sha(randomBytes(16));
const q = async (s, a = []) => (await pool.query(s, a)).rows;
const keys = {}; // the open admin page of each person
const call = async (fn, args = [], uid) => { const c = await pool.connect(); try { await c.query('begin'); if (uid) await c.query("select set_config('test.uid',$1,true), set_config('request.headers',$2,true)", [uid, JSON.stringify({ 'x-admin-key': keys[uid] })]); const r = await c.query(`select public.${fn}(${args.map((_, i) => '$' + (i + 1)).join(',')}) r`, args); await c.query('commit'); return r.rows[0].r; } catch (e) { await c.query('rollback'); throw e; } finally { c.release(); } };
let n = 0;
async function shop(over = {}) {
  const uid = (await q('insert into auth.users(email) values($1) returning id', [`o${++n}@x.com`]))[0].id, slug = 'shop-' + n;
  const r = await call('card_create', [G, { name: 'محل ' + n, slug, kind: 'cafe', color: '#7a3b2e', stamp: 'cup', goal: 6, reward: 'قهوة مجانًا', ...over }], uid);
  const s = { uid, slug, id: r.shop.id, pin: r.shop.staff[0].pin, staffId: r.shop.staff[0].id, ...r.shop }; s.ses = await login(s); return s;
}
const login = async (s, pin = s.pin, who = 'أحمد') => { const t = rnd(), r = await call('card_staff_login', [G, 'ip', s.slug, pin, t, who]); if (r.error) throw new Error(r.error); return t; };
const card = async (s, name = '') => { const h = rnd(), r = await call('card_open', [G, 'ip' + n, s.slug, h, name]); assert.ok(r.card, JSON.stringify(r)); return h; };
const scan = async (s, h, ses = s.ses) => call('card_scan', [G, ses, null, (await call('card_code', [G, h])).num]);
const now = async h => (await call('card_state', [G, h])).card, press = (ses, c, what = 'add', had = c.stamps) => call('card_till_set', [G, ses, c.code, what, had]);
const stamp = async (s, h, k = 1, ses = s.ses) => { let r; for (let i = 0; i < k; i++) r = await press(ses, await now(h)); return r; };
const cool = h => q("update public.card_events set at=at-interval '3 hours' where card_id in (select k.id from public.cards c join public.cards k on k.shop_id=c.shop_id and k.code=c.code where c.recovery_hash=$1)", [h]);
const fill = async (s, h) => { let r; for (let i = 0; i < 2; i++) { r = await stamp(s, h, 3); await cool(h); } assert.equal(r.card.status, 'complete'); return r; };
const err = (p, m) => assert.rejects(p, e => (assert.match(e.message, new RegExp(m)), true));
test.after(() => pool.end());

test('كاشيرين مسحوا نفس الكود في نفس اللحظة: ختم واحد (20 مرة)', async () => {
  const s = await shop(), sb = await login(s);
  await call('card_save', [G, s.id, { ...s, goal: 12, cooldown: 0, max: 3 }], s.uid);
  for (let i = 0; i < 20; i++) {
    const h = await card(s), c = await call('card_code', [G, h]);
    const got = await Promise.all([s.ses, sb, s.ses, sb].map(x => call('card_scan', [G, x, null, c.num]).then(r => r.ticket ? press(x, r.card).then(() => 1) : 0)));
    assert.equal(got.reduce((a, b) => a + b), 1); assert.equal((await call('card_state', [G, h])).card.stamps, 1);
    await q('delete from public.card_limits');
  }
});
test('كودين شغالين لنفس الكارت في نفس اللحظة: ختم واحد', async () => {
  const s = await shop(); await call('card_save', [G, s.id, { ...s, cooldown: 0, max: 3 }], s.uid);
  for (let i = 0; i < 10; i++) { const h = await card(s), a = await call('card_code', [G, h]), b = await call('card_code', [G, h]);
    const r = await Promise.all([a, b].map(c => call('card_scan', [G, s.ses, sha(c.qr.slice(7)), null]))); assert.equal(r.filter(x => x.ticket).length, 1); await q('delete from public.card_limits'); }
});
test('الهدية تتسلم مرة واحدة، وكارت جديد يبدأ بنفس اللينك', async () => {
  const s = await shop(), h = await card(s); await fill(s, h); await err(stamp(s, h), 'complete'); await err(press(s.ses, await now(h), 'fresh'), 'need_live');
  const t = await scan(s, h), r = await Promise.allSettled(Array.from({ length: 6 }, () => call('card_redeem', [G, s.ses, t.ticket])));
  assert.ok(r.every(x => x.status === 'fulfilled')); assert.equal((await q("select count(*)::int n from public.card_events where shop_id=$1 and kind='reward'", [s.id]))[0].n, 1);
  const c = (await call('card_state', [G, h])).card; assert.deepEqual([c.stamps, c.status, c.round], [0, 'active', 2]);
  const t2 = await scan(s, h); await err(call('card_redeem', [G, s.ses, t2.ticket]), 'not_complete');
});
test('الكود القديم مايشتغلش، والكود المستعمل مايشتغلش تاني', async () => {
  const s = await shop(), h = await card(s), c = await call('card_code', [G, h]);
  await q("update public.card_codes set expires_at=now()-interval '1 second' where num=$1", [c.num]);
  assert.equal((await call('card_scan', [G, s.ses, null, c.num])).error, 'code_old'); assert.equal((await call('card_scan', [G, s.ses, sha(c.qr.slice(7)), null])).error, 'code_old');
  const d = await call('card_code', [G, h]); assert.ok((await call('card_scan', [G, s.ses, null, d.num])).ticket); assert.equal((await call('card_scan', [G, s.ses, null, d.num])).error, 'code_old');
  const [{ secs }] = await q("select extract(epoch from expires_at-created_at)::int secs from public.card_codes where num=$1", [(await call('card_code', [G, h])).num]); assert.equal(secs, 120);
});
test('كاشير محل أ مايشوفش ولا يختم كارت محل ب', async () => {
  const a = await shop(), b = await shop(), h = await card(b), c = await call('card_code', [G, h]);
  const byNum = await call('card_scan', [G, a.ses, null, c.num]); assert.deepEqual(byNum, { error: 'code_old' });
  const byQr = await call('card_scan', [G, a.ses, sha(c.qr.slice(7)), null]); assert.deepEqual(byQr, { error: 'other_shop' });
  const t = await call('card_scan', [G, b.ses, null, c.num]); assert.ok(t.ticket);
  await err(call('card_redeem', [G, a.ses, t.ticket]), 'ticket_old'); const own = (await call('card_till_people', [G, a.ses, ''])); assert.deepEqual(own, { list: [], total: 0 });
  for (const what of ['add', 'take', 'fresh']) assert.equal((await press(a.ses, t.card, what)).error, 'no_card'); assert.equal((await call('card_till_person', [G, a.ses, t.card.code])).error, 'no_card');
  await press(b.ses, t.card); const e = { event: (await q("select max(id)::int id from public.card_events where shop_id=$1 and kind='stamp'", [b.id]))[0].id };
  assert.equal((await call('card_state', [G, h])).card.stamps, 1);
  for (const [fn, args] of [['card_board', [G, b.id]], ['card_history', [G, b.id, null, '']], ['card_owner_undo', [G, b.id, e.event]], ['card_pause', [G, b.id, true]], ['card_staff_set', [G, b.id, b.staffId, 'pin']], ['card_save', [G, b.id, { ...b, cooldown: 0, max: 1 }]]]) await err(call(fn, args, a.uid), 'not_yours');
  await err(call('card_staff_set', [G, a.id, b.staffId, 'pin'], a.uid), 'not_yours'); await err(call('card_owner_undo', [G, a.id, e.event], a.uid), 'undo_late');
});
test('الزيارة ليها حد أختام، وبعدها يستنى، حتى لو بدأ كارت جديد، والمحل يقدر يغيرها', async () => {
  const s = await shop(), h = await card(s); assert.equal((await stamp(s, h, 2)).wait, 0); const r = await stamp(s, h); assert.equal(r.card.stamps, 3); assert.ok(r.wait > 7000 && r.wait <= 7200, String(r.wait)); await err(stamp(s, h), 'cooldown');
  assert.equal((await call('card_till_person', [G, s.ses, r.card.code])).wait > 7000, true); await press(s.ses, await now(h), 'take'); assert.equal((await stamp(s, h)).card.stamps, 3); await err(stamp(s, h), 'cooldown'); // a mistake put right is not a stamp
  await cool(h); await stamp(s, h, 3); const t = await scan(s, h), g = await call('card_redeem', [G, s.ses, t.ticket]); assert.deepEqual([g.card.stamps, g.wait > 7000], [0, true]); await err(stamp(s, h), 'cooldown');
  await call('card_save', [G, s.id, { ...s, cooldown: 0, max: 2 }], s.uid); assert.equal((await stamp(s, h, 5)).card.stamps, 5); assert.equal((await stamp(s, h)).card.status, 'complete');
  await call('card_person_set', [G, s.id, g.card.code, 'fresh'], s.uid); await call('card_save', [G, s.id, { ...s, cooldown: 120, max: 1 }], s.uid); await cool(h); for (let i = 0; i < 3; i++) await call('card_person_set', [G, s.id, g.card.code, 'add'], s.uid); // the owner has no limit
});
test('تغيير الشروط مابيأثرش على كارت بدأ قبلها', async () => {
  const s = await shop(), old = await card(s); await call('card_save', [G, s.id, { ...s, goal: 10, reward: 'كيكة هدية', cooldown: 120, max: 3 }], s.uid);
  const a = (await call('card_state', [G, old])).card, b = (await call('card_state', [G, await card(s)])).card;
  assert.deepEqual([a.goal, a.reward, b.goal, b.reward], [6, 'قهوة مجانًا', 10, 'كيكة هدية']);
  await fill(s, old); const t = await scan(s, old); const r = await call('card_redeem', [G, s.ses, t.ticket]); assert.deepEqual([r.reward, r.card.goal], ['قهوة مجانًا', 10]);
});
test('الكاشير يشيل ختم ويبدأ من الأول باسمه، والمحل يلغي من السجل، ومش بعد الهدية', async () => {
  const s = await shop(), h = await card(s), id = async () => (await q("select max(id)::int id from public.card_events where shop_id=$1 and kind='stamp'", [s.id]))[0].id;
  await stamp(s, h, 2); assert.equal((await press(s.ses, await now(h), 'take')).card.stamps, 1); assert.equal((await press(s.ses, await now(h), 'fresh')).card.stamps, 0); await err(press(s.ses, await now(h), 'take'), 'bad_request'); await err(press(s.ses, await now(h), 'gift'), 'bad_request');
  assert.deepEqual((await q("select kind,who,staff_id from public.card_events where shop_id=$1 and kind in ('take','zero') order by id", [s.id])), [{ kind: 'take', who: 'أحمد', staff_id: s.staffId }, { kind: 'zero', who: 'أحمد', staff_id: s.staffId }]);
  await cool(h); await stamp(s, h); const e = await id(); assert.equal((await call('card_owner_undo', [G, s.id, e], s.uid)).card.stamps, 0); await err(call('card_owner_undo', [G, s.id, e], s.uid), 'undo_late');
  await cool(h); await fill(s, h); const l = await id(), t = await scan(s, h); await call('card_redeem', [G, s.ses, t.ticket]); await err(call('card_owner_undo', [G, s.id, l], s.uid), 'undo_gift');
});
test('إيقاف كاشير أو تغيير رقمه يخرّجه فورًا، حتى لو ماسك مسح', async () => {
  const s = await shop(), h = await card(s), t = await scan(s, h); await call('card_staff_set', [G, s.id, s.staffId, 'stop'], s.uid);
  await err(press(s.ses, t.card), 'session'); await err(call('card_redeem', [G, s.ses, t.ticket]), 'session'); await err(call('card_till_people', [G, s.ses, '']), 'session'); await err(login(s), 'stopped');
  await call('card_staff_set', [G, s.id, s.staffId, 'start'], s.uid); const ses = await login(s); const p = (await call('card_staff_set', [G, s.id, s.staffId, 'pin'], s.uid)).staff.pin;
  await err(call('card_staff_me', [G, ses]), 'session'); await err(login(s), 'bad_pin'); await login(s, p);
});
test('وقف المحل: الكارت والكاشير يقفلوا، ويرجعوا زي ما كانوا', async () => {
  const s = await shop(), h = await card(s); await stamp(s, h); await call('card_pause', [G, s.id, true], s.uid);
  for (const x of [call('card_state', [G, h]), call('card_shop', [G, s.slug]), call('card_open', [G, 'i', s.slug, rnd(), '']), call('card_code', [G, h])]) assert.equal((await x).error, 'no_shop');
  await err(call('card_staff_me', [G, s.ses]), 'no_shop'); await call('card_pause', [G, s.id, false], s.uid); assert.equal((await call('card_state', [G, h])).card.stamps, 1); await call('card_staff_me', [G, s.ses]);
});
test('حد المحاولات: دخول الكاشير، والرقم، وفتح الكروت، وكود الإيميل', async () => {
  const s = await shop(); for (let i = 0; i < 6; i++) await err(login(s, '000000x'), 'bad_pin'); await err(login(s), 'too_many');
  const other = rnd(); assert.ok((await call('card_staff_login', [G, 'another-ip', s.slug, s.pin, other, 'منى'])).shop); // the real cashier elsewhere is not locked out
  const got = []; for (let i = 0; i < 13; i++) got.push((await call('card_scan', [G, s.ses, null, 'x'])).error); assert.deepEqual([got[11], got[12]], ['code_old', 'too_many']);
  const o = []; for (let i = 0; i < 41; i++) o.push((await call('card_open', [G, 'wifi', s.slug, rnd(), ''])).error); assert.deepEqual([o[39], o[40]], [undefined, 'too_many']);
  assert.equal((await call('card_otp_gate', [G, 'a@b.com', 'z'])).ok, true); assert.equal((await call('card_otp_gate', [G, 'a@b.com', 'z'])).error, 'wait');
const old = () => q("update public.card_limits set at=at-interval '2 minutes' where key like 'mail%'");
  for (let i = 0; i < 9; i++) { await old(); assert.equal((await call('card_otp_gate', [G, 'a@b.com', 'z'])).ok, true, String(i)); } await old(); assert.equal((await call('card_otp_gate', [G, 'a@b.com', 'z'])).error, 'day_full'); assert.equal((await call('card_otp_gate', [G, 'other@b.com', 'z'])).ok, true);
  await q("insert into card_private.admins values('boss@gmail.com') on conflict do nothing"); for (let i = 0; i < 60; i++) assert.equal((await call('card_otp_gate', [G, 'boss@gmail.com', 'z'])).ok, true);
});
test('إعادة إرسال نفس الدوسة بعد قطع النت ماتختمش مرتين', async () => {
  const s = await shop(), h = await card(s), c = await now(h), r = await Promise.all([1, 2, 3].map(() => press(s.ses, c)));
  assert.equal(r.filter(x => x.changed).length, 2); assert.ok(r.every(x => x.card.stamps === 1)); assert.equal((await now(h)).stamps, 1); assert.equal((await press(s.ses, c, 'fresh')).changed, true); assert.equal((await press(s.ses, c, 'add', null)).changed, true); assert.equal((await now(h)).stamps, 1);
});
test('كود الكاشير: صاحب المحل شايفه دايمًا، ومحدش غيره، ومش متخزن مكشوف', async () => {
  const s = await shop(), z = await shop(), h = await card(s, 'هاني'), mine = async () => (await call('card_owner', [G], s.uid)).shops[0].staff[0];
  assert.match(s.pin, /^\d{6}$/); assert.equal((await mine()).pin, s.pin); assert.equal((await call('card_save', [G, s.id, { ...s, cooldown: 0, max: 3 }], s.uid)).shop.staff[0].pin, s.pin); assert.ok(!JSON.stringify(await call('card_owner', [G], z.uid)).includes(s.pin));
  for (const x of [await call('card_staff_me', [G, s.ses]), await call('card_staff_login', [G, 'ip', s.slug, s.pin, rnd(), 'منى']), await call('card_till_people', [G, s.ses, '']), await call('card_till_person', [G, s.ses, (await now(h)).code]), await stamp(s, h), await call('card_shop', [G, s.slug]), await call('card_state', [G, h]), (await call('card_history', [G, s.id, null, ''], s.uid)), await call('card_backup', [G])]) assert.ok(!JSON.stringify(x).includes('"' + s.pin + '"') && !JSON.stringify(x).includes('"pin"'), JSON.stringify(x).slice(0, 200));
  const p = (await call('card_staff_set', [G, s.id, s.staffId, 'pin'], s.uid)).staff.pin; assert.notEqual(p, s.pin); assert.equal((await mine()).pin, p); await login(s, p); assert.equal((await call('card_staff_set', [G, s.id, s.staffId, 'stop'], s.uid)).staff.pin, p);
  await q('update public.card_staff set pin_seed=null where id=$1', [s.staffId]); assert.equal((await mine()).pin, null); // a shop from before this: hidden until its owner makes a new one
});
test('من غير مفتاح السيرفر مفيش حاجة تشتغل، والجداول مقفولة، والأسرار hash بس', async () => {
  const s = await shop(), h = await card(s); await err(call('card_state', ['wrong', h]), 'forbidden'); await err(call('card_backup', [null]), 'forbidden');
  const c = await pool.connect(); await c.query('set role anon'); for (const t of ['card_shops', 'cards', 'card_staff', 'card_codes', 'card_events', 'card_sessions', 'card_programs', 'card_limits', 'card_errors']) await assert.rejects(c.query('select * from public.' + t), /permission denied/);
  await assert.rejects(c.query("select card_private.undo(1,null,null)"), /permission denied/); await c.query('reset role'); c.release();
  assert.equal((await q("select count(*)::int n from pg_class c join pg_namespace n on n.oid=c.relnamespace where relkind='r' and nspname in ('public','card_private') and relname ~ 'card|config|admins' and not relrowsecurity"))[0].n, 0);
  const [f] = await q('select pin_hash from public.card_staff where id=$1', [s.staffId]); assert.match(f.pin_hash, /^\$2a\$08\$/); assert.ok(!JSON.stringify(await q('select * from public.card_staff')).includes('"' + s.pin + '"'));
});
test('كل زبون ليه كود ثابت مايتكررش في المحل، ويفضل معاه في الكارت الجديد', async () => {
  const s = await shop(), all = []; for (let i = 0; i < 38; i++) all.push((await call('card_state', [G, await card(s)])).card.code); assert.equal(new Set(all).size, 38); assert.ok(all.every(x => /^\d{4}$/.test(x)));
  await q('delete from public.card_limits'); const h = await card(s), code = (await call('card_state', [G, h])).card.code; await fill(s, h); const t = await scan(s, h), r = await call('card_redeem', [G, s.ses, t.ticket]); assert.equal(r.card.code, code);
});
test('الكاشير يلاقي الزبون بالكود أو بالاسم، ويعمل كارت جديد بالاسم، ومحله بس', async () => {
  const s = await shop(), z = await shop(), h = await card(s, 'أحمد سمير'), code = (await call('card_state', [G, h])).card.code; await card(s, 'منى'); await card(z, 'أحمد الغريب');
  const find = async (ses, x) => (await call('card_till_people', [G, ses, x])).list; assert.deepEqual((await find(s.ses, 'احمد')).map(c => c.name), ['أحمد سمير']); assert.deepEqual((await find(s.ses, 'سمير')).map(c => c.code), [code]); assert.deepEqual((await find(s.ses, code)).map(c => c.name), ['أحمد سمير']);
  assert.deepEqual(await find(s.ses, '%%'), []); assert.equal((await call('card_till_people', [G, s.ses, ''])).total, 2); assert.ok(!JSON.stringify(await find(s.ses, 'احمد')).match(/[0-9a-f]{64}/));
  assert.equal((await press(s.ses, { code, stamps: 0 })).card.stamps, 1); if (!(await find(z.ses, code)).length) assert.equal((await press(z.ses, { code, stamps: 1 })).error, 'no_card');
  const nh = rnd(), n = await call('card_new', [G, s.ses, nh, ' سارة  علي ']); assert.equal(n.card.name, 'سارة علي'); assert.equal((await call('card_state', [G, nh])).card.code, n.card.code); await err(call('card_new', [G, s.ses, rnd(), ' ']), 'bad_who'); await err(call('card_new', [G, rnd(), rnd(), 'حد']), 'session');
});
test('الهدية ماتتسلمش بالكود الثابت ولا بالاسم، لازم موبايل الزبون', async () => {
  const s = await shop(), h = await card(s); const r = await fill(s, h); await err(press(s.ses, r.card, 'fresh'), 'need_live');
  assert.equal((await call('card_scan', [G, s.ses, null, r.card.code])).error, 'code_old'); const ok = await scan(s, h); assert.equal((await call('card_redeem', [G, s.ses, ok.ticket])).card.round, 2);
});
test('نفس الزبون مفتوح عند كاشيرين بالكود: ختم واحد حتى من غير وقت انتظار', async () => {
  const s = await shop(), b = await login(s); await call('card_save', [G, s.id, { ...s, cooldown: 0, max: 1 }], s.uid);
  for (let i = 0; i < 10; i++) { const h = await card(s), c = await now(h), r = await Promise.all([s.ses, b].map(x => press(x, c))); assert.equal(r.filter(x => !x.changed).length, 1); assert.equal((await now(h)).stamps, 1); await q('delete from public.card_limits'); }
});
test('السجل: مين عمل إيه، ولكل محل سجله بس، ومفيش ختم من غير اسم', async () => {
  const s = await shop(), z = await shop(), m = await login(s, s.pin, 'منى'), h = await card(s, 'هاني'), log = async (x, who = '', before = null) => (await call('card_history', [G, x.id, before, who], x.uid));
  await stamp(s, h); await press(m, await now(h), 'take'); await call('card_new', [G, m, rnd(), 'سارة']); await call('card_save', [G, s.id, { ...s, reward: 'كيكة هدية', cooldown: 0, max: 3 }], s.uid); await call('card_save', [G, s.id, { ...s, reward: 'كيكة هدية', cooldown: 0, max: 3 }], s.uid);
  const all = (await log(s)).events.map(x => [x.who, x.kind, x.customer]).reverse();
  assert.deepEqual(all, [['صاحب المحل', 'shop', ''], ['أحمد', 'in', ''], ['منى', 'in', ''], ['الزبون', 'new', 'هاني'], ['أحمد', 'stamp', 'هاني'], ['منى', 'take', 'هاني'], ['منى', 'new', 'سارة'], ['صاحب المحل', 'edit', '']]);
  const l = await log(s, 'احمد'); assert.deepEqual(l.events.map(x => x.kind), ['stamp', 'in']); assert.deepEqual(new Set(l.people), new Set(['أحمد', 'منى', 'الزبون', 'صاحب المحل'])); assert.match((await log(s)).events[0].note, /الهدية بقت كيكة هدية، الوقت بين الختمين بقى 0/);
  assert.equal((await log(s, '', (await log(s)).events[5].id)).events.length, 2); assert.ok(!JSON.stringify(await log(z)).includes('هاني')); await err(call('card_history', [G, s.id, null, ''], z.uid), 'not_yours');
  for (const bad of ['', 'ا', 'صاحب المحل', 'الزبون']) { await err(login(s, s.pin, bad), 'bad_staff'); await err(call('card_staff_who', [G, m, bad]), 'bad_staff'); }
  await call('card_staff_who', [G, m, 'كريم']); await stamp(s, h, 1, m); assert.equal((await log(s)).events[0].who, 'كريم');
  await q("update public.card_sessions set who='' where token_hash=$1", [m]); for (const what of ['add', 'take', 'fresh']) await err(press(m, await now(h), what), 'need_who'); await err(call('card_new', [G, m, rnd(), 'حد']), 'need_who');
});
test('صاحب المحل بس يفتح زباينه ويزوّد ويشيل', async () => {
  const s = await shop(), z = await shop(), sd = randomUUID(), k = (await call('card_person_new', [G, s.id, rnd(), sd, 'سلمى'], s.uid)).card.code, set = (d, u = s.uid, i = s.id) => call('card_person_set', [G, i, k, d], u);
  assert.equal((await call('card_people', [G, s.id, 'سلمي'], s.uid)).list.length, 1); assert.equal((await call('card_person', [G, s.id, k], s.uid))._seed, sd); await err(set('add', z.uid), 'not_yours'); await err(call('card_people', [G, s.id, ''], z.uid), 'not_yours'); await err(call('card_person', [G, s.id, k], z.uid), 'not_yours'); assert.equal((await set('add', z.uid, z.id)).error, 'no_card');
  await err(set('take'), 'bad_request'); for (let i = 0; i < 6; i++) await set('add'); await err(set('add'), 'complete'); const f = await set('fresh'); assert.deepEqual([f.card.stamps, f.card.code, f.card.round, f._seed], [0, k, 2, sd]);
});
test('أسماء غريبة: تتنضف', async () => {
  const s = await shop({ name: '<b>كافيه</b>\u202e  الركن' }); assert.equal(s.name, 'b كافيه /b الركن');
  await err(shop({ slug: 'demo' }), 'slug_taken'); await err(shop({ logo: 'data:image/svg+xml;base64,AAAA' }), 'bad_request'); await err(shop({ goal: 13 }), 'bad_request');
});

// ===== the scan is the stamp =====
const pic = async h => sha((await call('card_code', [G, h])).qr.slice(7)), hit = (s, q, ses = s.ses) => call('card_till_stamp', [G, ses, q]), mineHit = (s, q) => call('card_owner_stamp', [G, s.id, q], s.uid);
test('المسح يختم على طول، ونفس الكود مرة تانية أو كود جديد في نفس الزيارة مايختمش', async () => {
  const s = await shop(), h = await card(s, 'أحمد'), a = await pic(h), r = await hit(s, a); assert.deepEqual([r.did, r.card.stamps, r.more, typeof r.event, typeof r.ticket], ['stamp', 1, true, 'number', 'string']);
  const b = await hit(s, a); assert.deepEqual([b.did, b.card.stamps, b.event], ['again', 1, r.event]); const c = await hit(s, await pic(h)); assert.deepEqual([c.did, c.card.stamps, c.event], ['again', 1, r.event]); assert.equal((await now(h)).stamps, 1);
  await cool(h); await q("update public.cards set last_stamp_at=last_stamp_at-interval '3 hours' where recovery_hash=$1", [h]); assert.equal((await hit(s, a)).error, 'code_old'); const d = await hit(s, await pic(h)); assert.deepEqual([d.did, d.card.stamps], ['stamp', 2]);
  assert.deepEqual((await q("select via,who from public.card_events where shop_id=$1 and kind='stamp' order by id", [s.id])), [{ via: 'live', who: 'أحمد' }, { via: 'live', who: 'أحمد' }]);
});
test('كاشيرين وصاحب المحل على نفس الكود في نفس اللحظة: ختم واحد (20 مرة، حتى من غير وقت بين الزيارات)', async () => {
  const s = await shop(), two = await login(s); await call('card_save', [G, s.id, { ...s, cooldown: 0, max: 12, goal: 12 }], s.uid);
  for (let i = 0; i < 20; i++) { const h = await card(s), a = await pic(h), b = await pic(h), r = await Promise.all([hit(s, a), hit(s, a, two), mineHit(s, a), hit(s, b), mineHit(s, b), hit(s, b, two)]); assert.equal(r.filter(x => x.did === 'stamp').length, 1, JSON.stringify(r)); assert.equal((await now(h)).stamps, 1); await q('delete from public.card_limits'); }
});
test('ختم كمان لحد الأقصى، والإلغاء يرجّع العدد، والدوسة اللي اتبعتت مرتين ختم واحد', async () => {
  const s = await shop(), h = await card(s), press2 = (c, had) => call('card_till_press', [G, s.ses, c.code, had]); let r = await hit(s, await pic(h));
  const twice = await Promise.all([press2(r.card, 1), press2(r.card, 1)]); assert.deepEqual(twice.map(x => x.did).sort(), ['changed', 'stamp']); r = await press2(r.card, 2); assert.deepEqual([r.did, r.card.stamps, r.more], ['stamp', 3, false]); await err(press2(r.card, 3), 'cooldown');
  const u = await call('card_till_undo', [G, s.ses, r.event]); assert.equal(u.card.stamps, 2); await err(call('card_till_undo', [G, s.ses, r.event]), 'undo_late'); assert.equal((await now(h)).stamps, 2);
  const other = await login(s, s.pin, 'منى'), z = await shop(), e = (await hit(s, await pic(h))).event; await err(call('card_till_undo', [G, z.ses, e]), 'undo_late'); assert.equal((await call('card_till_undo', [G, other, e])).card.stamps, 1);
});
test('الختم الملغي مايحسبش زيارة: المسح بعده يختم', async () => { const s = await shop(), h = await card(s), r = await hit(s, await pic(h)); await call('card_till_undo', [G, s.ses, r.event]); const b = await hit(s, await pic(h)); assert.deepEqual([b.did, b.card.stamps], ['stamp', 1]); });
test('الكارت اللي كمل: المسح يقول الهدية ومايختمش، والهدية مرة واحدة ومن موبايل الزبون بس، عند الكاشير وعند صاحب المحل', async () => {
  for (const mine of [false, true]) {
    const s = await shop(), h = await card(s), give = t => mine ? call('card_owner_redeem', [G, s.id, t], s.uid) : call('card_redeem', [G, s.ses, t]), scanIt = async () => (mine ? mineHit : hit)(s, await pic(h));
    await q("update public.cards set stamps=5 where recovery_hash=$1", [h]); const last = await scanIt(); assert.deepEqual([last.did, last.card.status], ['stamp', 'complete']); const f = await scanIt(); assert.deepEqual([f.did, f.card.stamps], ['full', 6]);
    if (mine) await err(give(last.ticket), 'ticket_old'); const r = await Promise.allSettled(Array.from({ length: 5 }, () => give(f.ticket))); assert.ok(r.every(x => x.status === 'fulfilled'), JSON.stringify(r[0])); assert.equal((await q("select count(*)::int n from public.card_events where shop_id=$1 and kind='reward'", [s.id]))[0].n, 1);
    const c = await now(h); assert.deepEqual([c.stamps, c.round], [0, 2]); assert.equal((await scanIt()).did, 'again'); // the gift's own visit gives no new stamp
    if (mine) { const n = (await call('card_code', [G, h])).num, l = await call('card_owner_look', [G, s.id, n], s.uid); assert.ok(l.ticket); assert.equal((await now(h)).stamps, 0); await err(give(l.ticket), 'not_complete'); assert.equal((await call('card_owner_look', [G, s.id, c.code], s.uid)).error, 'code_old'); }
  }
});
test('الختم بالمسح: كل محل على كروته بس، والواقف مقفول، والمحاولات ليها حد', async () => {
  const a = await shop(), b = await shop(), h = await card(b); assert.equal((await hit(a, await pic(h))).error, 'other_shop'); assert.equal((await mineHit(a, await pic(h))).error, 'other_shop'); await err(call('card_owner_stamp', [G, b.id, await pic(h)], a.uid), 'not_yours'); await err(call('card_owner_press', [G, b.id, (await now(h)).code, 0], a.uid), 'not_yours'); await err(call('card_owner_redeem', [G, b.id, randomUUID()], a.uid), 'not_yours');
  const got = []; for (let i = 0; i < 13; i++) got.push((await hit(b, rnd())).error); assert.deepEqual([got[11], got[12]], ['code_old', 'too_many']); await q('delete from public.card_limits'); const old = await pic(h); await q("update public.card_codes set expires_at=now()-interval '1 second' where qr_hash=$1", [old]); assert.equal((await hit(b, old)).error, 'code_old');
  await q("update public.card_sessions set who='' where token_hash=$1", [b.ses]); await err(hit(b, await pic(h)), 'need_who'); await call('card_pause', [G, b.id, true], b.uid); await err(mineHit(b, rnd()), 'paused'); await err(hit(b, rnd()), 'no_shop'); assert.equal((await now(h).catch(() => ({ stamps: 0 })))?.stamps ?? 0, 0);
});
test('اسم المطعم في المنيو يتاخد لصاحبه بس', async () => { const s = await shop(), z = await shop(); const slug = (await q("select 1 from information_schema.columns where table_schema='public' and table_name='restaurants' and column_name='slug'")).length; await q(`insert into public.restaurants(owner_id,name${slug ? ',slug' : ''}) values($1,'مشويات البيت'${slug ? ",'mashwyat'" : ''})`, [s.uid]); assert.equal(await call('card_menu_name', [G], s.uid), 'مشويات البيت'); assert.equal(await call('card_menu_name', [G], z.uid), null); });

// ===== the wallets =====
const seedOf = h => q('select shop_id,seed,id from public.cards where recovery_hash=$1', [h]).then(r => r[0]), wallet = async (s, h, kind = 'apple') => (await call('card_wallet_add', [G, h, kind, randomUUID(), rnd()])), withSeed = async (s, name) => { const h = rnd(), r = await call('card_open', [G, 'ip' + n, s.slug, h, name, randomUUID()]); assert.ok(r.card, JSON.stringify(r)); return h; };
const take = () => call('card_wallet_take', [G, 20]), done = l => call('card_wallet_done', [G, JSON.stringify(l)]);
test('المحفظة: جداولها مقفولة من بره، والمفتاح الغلط مرفوض', async () => {
  for (const t of ['card_wallets', 'card_wallet_devices', 'card_wallet_jobs']) for (const role of ['anon', 'authenticated']) await err((async () => { const c = await pool.connect(); try { await c.query('begin'); await c.query('set local role ' + role); await c.query('select * from public.' + t); } finally { await c.query('rollback'); c.release(); } })(), 'permission denied');
  for (const [f, a] of [['card_wallet_data', [randomUUID()]], ['card_wallet_take', [5]], ['card_wallet_done', ['[]']], ['card_wallet_list', ['d', null]], ['card_wallet_logo', [randomUUID()]]]) await err(call(f, ['wrong', ...a]), 'forbidden');
});
test('الختم يتم حتى لو جداول المحفظة نفسها خربانة', async () => {
  const s = await shop(), h = await withSeed(s, 'سامي'); await wallet(s, h); await q('alter table public.card_wallet_jobs rename to card_wallet_jobs_gone'); try { const r = await stamp(s, h); assert.equal(r.card.stamps, 1); } finally { await q('alter table public.card_wallet_jobs_gone rename to card_wallet_jobs'); } assert.equal((await now(h)).stamps, 1);
});
test('زحمة: أختام وتغيير لون وإرسال في نفس اللحظة، مفيش ختم وقع ولا تحديث ضاع', async () => {
  const s = await shop({ goal: 12 }), hs = []; for (let i = 0; i < 12; i++) hs.push(await withSeed(s, 'زبون ' + i)); const w = await Promise.all(hs.map(h => wallet(s, h))), phone = {}; await q('delete from public.card_wallet_jobs'); let stop = false;
  const pump = async () => { while (!stop) { const l = await take(); for (const x of l) phone[x.id] = [x.card.stamps, x.shop.color]; if (l.length) await done(l.map(x => ({ id: x.id, ver: x.ver, ok: true, dead: [] }))); else await new Promise(r => setTimeout(r, 5)); } }, pumps = [pump(), pump(), pump()];
  const save = i => call('card_save', [G, s.id, { ...s, goal: 12, color: i % 2 ? '#112233' : '#445566' }], s.uid); await Promise.all([...hs.map(async h => { const c = await now(h); for (let i = 0; i < 6; i++) await call('card_person_set', [G, s.id, c.code, 'add'], s.uid); }), (async () => { for (let i = 0; i < 12; i++) await save(i); })()]);
  for (let i = 0; i < 200 && (await q('select 1 from public.card_wallet_jobs j join public.card_wallets w on w.id=j.wallet_id where w.shop_id=$1', [s.id])).length; i++) await new Promise(r => setTimeout(r, 25)); stop = true; await Promise.all(pumps);
  for (const x of w) assert.deepEqual(phone[x.id], [6, '#112233']); for (const h of hs) assert.equal((await now(h)).stamps, 6);
});
test('نفس الزبون نفس كارت المحفظة، وكارت المحفظة مربوط بالزبون مش بالدورة، وكارت قديم من غير رمز مالوش زرار', async () => {
  const s = await shop(), h = await withSeed(s, 'هدى'), many = await Promise.all(Array.from({ length: 8 }, () => wallet(s, h))); assert.equal(new Set(many.map(x => x.id)).size, 1); const k = (await seedOf(h)).id; await fill(s, h); const c = await call('card_code', [G, h]), t = await call('card_scan', [G, s.ses, null, c.num]); await call('card_redeem', [G, s.ses, t.ticket]);
  const d = await call('card_wallet_data', [G, many[0].id]); assert.equal(d.card.stamps, 0); assert.equal(d.card.round, 2); assert.notEqual((await q("select id from public.cards where seed=(select seed from public.card_wallets where id=$1) and status<>'redeemed'", [many[0].id]))[0].id, k); assert.equal((await wallet(s, h)).id, many[0].id);
  const old = await card(s); await q('update public.cards set seed=null where recovery_hash=$1', [old]); assert.equal((await wallet(s, old)).error, 'no_card');
});
test('مسح زبون: يختفي من كل مكان، وصاحب المحل بس يرجّعه بأختامه ورابطه', async () => {
  const s = await shop(), z = await shop(), h = await withSeed(s, 'ليلى'); await wallet(s, h); await stamp(s, h, 2); const ws0 = (await q('select status from public.card_wallets where shop_id=$1', [s.id]))[0].status, c = await now(h), code = await call('card_code', [G, h]);
  assert.equal((await call('card_till_remove', [G, z.ses, c.code])).error, 'no_card'); await err(call('card_person_remove', [G, s.id, c.code], z.uid), 'not_yours'); await err(call('card_till_remove', ['x', s.ses, c.code]), 'forbidden'); await err(call('card_till_remove', [G, rnd(), c.code]), 'session'); assert.equal((await now(h)).stamps, 2);
  // two tills at once: gone once
  const two = await Promise.all([1, 2].map(() => call('card_till_remove', [G, s.ses, c.code]))); assert.deepEqual(two.map(x => x.error || 'ok').sort(), ['no_card', 'ok']); assert.equal(two.find(x => x.ok)._room, h);
  assert.equal((await call('card_state', [G, h])).error, 'no_card'); assert.ok((await call('card_scan', [G, s.ses, null, code.num])).error); assert.equal((await press(s.ses, c)).error, 'no_card'); assert.equal((await call('card_till_people', [G, s.ses, 'ليلى'])).list.length, 0); assert.equal((await call('card_person', [G, s.id, c.code], s.uid)).error, 'no_card');
  const e = (await call('card_history', [G, s.id, null, ''], s.uid)).events.find(x => x.kind === 'gone'); assert.deepEqual([e.who, e.customer, e.can_back], ['أحمد', 'ليلى', true]);
  await err(call('card_person_back', [G, s.id, e.id], z.uid), 'not_yours'); assert.equal((await call('card_person_back', [G, z.id, e.id], z.uid)).error, 'no_card');
  assert.deepEqual((await q('select w.status, exists(select 1 from public.card_wallet_jobs where wallet_id=w.id) j from public.card_wallets w where w.shop_id=$1', [s.id]))[0], { status: 'off', j: false });
  // somebody new took the number meanwhile: the one who returns gets another
  await q("insert into public.cards(shop_id,program_id,recovery_hash,name,code) select shop_id,program_id,$2,'جديد',code from public.cards where shop_id=$1 and gone is not null", [s.id, rnd()]);
  const b = await call('card_person_back', [G, s.id, e.id], s.uid); assert.equal(b.card.stamps, 2); assert.notEqual(b.card.code, c.code); assert.equal((await now(h)).stamps, 2); assert.equal((await call('card_person_back', [G, s.id, e.id], s.uid)).error, 'no_card');
  assert.deepEqual((await q('select w.status, exists(select 1 from public.card_wallet_jobs where wallet_id=w.id) j from public.card_wallets w where w.shop_id=$1', [s.id]))[0], { status: ws0, j: true });
  // a full card comes back full, and the gift is still given once
  await cool(h); await stamp(s, h, 3); await cool(h); await stamp(s, h, 1); const f = await now(h); assert.equal(f.status, 'complete'); await call('card_person_remove', [G, s.id, f.code], s.uid); const e2 = (await call('card_history', [G, s.id, null, ''], s.uid)).events.find(x => x.kind === 'gone'); assert.equal((await call('card_person_back', [G, s.id, e2.id], s.uid)).card.status, 'complete');
  for (const fn of ['card_till_remove', 'card_person_remove', 'card_person_back']) assert.ok(fn); assert.equal((await q("select has_table_privilege('anon','public.cards','select') a"))[0].a, false);
});
test('الإدارة: تشوف وتوقّف وترجّع أي محل وأي عميل، وغير الأدمن مرفوض', async () => {
  const a = await shop(), b = await shop(), h = await card(a, 'منى'), boss = (await q("insert into auth.users(email) values('chief@x.com') returning id"))[0].id; await q("insert into card_private.admins values('chief@x.com')"); await scan(a, h); await press(a.ses, await now(h));
  // the code first: signed in is not enough, a wrong code opens nothing, and guessing stops after five
  await err(call('card_admin_panel', [G], boss), 'locked'); await err(call('card_person', [G, a.id, '1234'], boss), 'locked'); await err(call('card_admin_unlock', [G, '246810', rnd()], b.uid), 'forbidden');
  const un = async c => { const k = rnd(), r = await call('card_admin_unlock', [G, c, k], boss); return r.error || (keys[boss] = k) && 'ok'; };
  for (const c of ['111111', '', null, '246811', '2468100']) assert.equal(await un(c), 'bad_admin'); assert.equal(await un('246810'), 'too_many'); await err(call('card_admin_panel', [G], boss), 'locked'); await q("update public.card_limits set at=at-interval '16 minutes' where key like 'admin:%'"); assert.equal(await un('246810'), 'ok');
  keys[b.uid] = keys[boss]; await err(call('card_admin_panel', [G], b.uid), 'forbidden'); const mine = keys[boss]; await un('246810'); await err(call('card_admin_code', [G, '12345'], boss), 'bad_request'); await call('card_admin_code', [G, '975310'], boss); const last = keys[boss]; keys[boss] = mine; await err(call('card_admin_check', [G], boss), 'locked'); assert.equal(await un('246810'), 'bad_admin'); assert.equal(await un('975310'), 'ok');
  await q("update card_private.admin_keys set expires_at=now() where key_hash=$1", [keys[boss]]); await err(call('card_admin_check', [G], boss), 'locked'); keys[boss] = last; await call('card_admin_check', [G], boss);
  const had = (await q("select value from card_private.config where key='admin_code'"))[0].value; assert.ok(had.startsWith('$2')); await q("delete from card_private.config where key='admin_code'"); assert.equal(await un('975310'), 'bad_admin'); await q("insert into card_private.config values('admin_code',$1)", [had]);
  const C = [['card_admin_check', [G]], ['card_admin_code', [G, '123456']], ['card_admin_panel', [G]], ['card_admin_shop', [G, a.id]], ['card_admin_people', [G, '']], ['card_admin_log', [G, null]], ['card_admin_do', [G, a.id, 'stop', '']], ['card_admin_client', [G, a.uid, 'stop', null]]];
  for (const [f, x] of C) { await err(call(f, x, b.uid), 'forbidden'); await err(call(f, x), 'not_signed_in'); await err(call(f, ['wrong', ...x.slice(1)], boss), 'forbidden'); }
  assert.equal((await q("select has_table_privilege('anon','card_private.clients','select') or has_table_privilege('authenticated','card_private.clients','select') x"))[0].x, false);
  const panel = () => call('card_admin_panel', [G], boss), row = async (s = a) => (await panel()).shops.find(x => x.id === s.id), cl = async (s = a) => (await panel()).clients.find(x => x.id === s.uid);
  assert.deepEqual([(await row()).cards, (await row()).status, (await cl()).shops, (await cl()).max], [1, 'active', 1, 3]); assert.equal((await call('card_admin_people', [G, 'منى'], boss)).list.some(x => x.shop === a.id && x.stamps === 1), true);
  // inside a shop the studio has the owner's tools, and its name is on what it does. Another owner still has none
  const c = await now(h); await call('card_person_set', [G, a.id, c.code, 'take'], boss); await err(call('card_person_set', [G, a.id, c.code, 'take'], b.uid), 'not_yours');
  let ev = (await call('card_history', [G, a.id, null, ''], a.uid)).events[0]; assert.deepEqual([ev.kind, ev.who], ['take', 'مطل ستوديو']); await call('card_person_set', [G, a.id, c.code, 'add'], a.uid); ev = (await call('card_admin_log', [G, null], boss)).events[0]; assert.deepEqual([ev.who, ev.shop], ['صاحب المحل', a.id]);
  // stop a shop
  const go = (what, s = a) => call('card_admin_do', [G, s.id, what, 'سبب'], boss); await go('stop'); assert.equal((await call('card_shop', [G, a.slug])).error, 'no_shop'); await err(call('card_staff_me', [G, a.ses]), 'no_shop'); await err(call('card_pause', [G, a.id, false], a.uid), 'suspended');
  assert.equal((await call('card_history', [G, a.id, null, ''], a.uid)).events[0].note, 'سبب'); await go('start'); assert.equal((await call('card_shop', [G, a.slug])).shop.slug, a.slug);
  // remove a shop and bring it back exactly
  await call('card_pause', [G, a.id, true], a.uid); const was = await q('select * from public.cards where shop_id=$1', [a.id]); await go('remove'); await go('remove'); assert.equal((await call('card_owner', [G], a.uid)).shops.length, 0); await err(call('card_people', [G, a.id, ''], a.uid), 'not_yours'); assert.ok((await row()).gone); assert.equal((await call('card_admin_people', [G, 'منى'], boss)).list.some(x => x.shop === a.id), false);
  await go('back'); assert.deepEqual([(await row()).status, (await row()).gone], ['paused', null]); assert.deepEqual(await q('select * from public.cards where shop_id=$1', [a.id]), was); await call('card_pause', [G, a.id, false], a.uid);
  // stop a client: no way in, all shops closed, and each returns to what it was
  const m = (d, s = a, n = null) => call('card_admin_client', [G, s.uid, d, n], boss), two = (await call('card_create', [G, { name: 'فرع تاني', slug: a.slug + '-b', kind: 'cafe', color: '#7a3b2e', stamp: 'cup', goal: 6, reward: 'قهوة' }], a.uid)).shop; await call('card_pause', [G, two.id, true], a.uid);
  await m('stop'); await m('stop'); await err(call('card_owner', [G], a.uid), 'banned'); assert.equal((await call('card_shop', [G, a.slug])).error, 'no_shop'); await err(go('start'), 'owner_blocked'); assert.ok((await cl()).blocked); await go('remove', two); await err(go('back', two), 'owner_blocked');
  await m('start'); await go('back', two); assert.deepEqual([(await row()).status, (await row(two)).status], ['active', 'paused']); assert.equal((await call('card_owner', [G], a.uid)).shops.length, 2);
  await m('limit', a, 2); assert.equal((await call('card_owner', [G], a.uid)).can_create, false); await err(call('card_create', [G, { name: 'فرع', slug: a.slug + '-c', kind: 'cafe', color: '#7a3b2e', stamp: 'cup', goal: 6, reward: 'قهوة' }], a.uid), 'shops_full'); await err(m('limit', a, 51), 'bad_request'); await err(m('limit'), 'bad_request');
  // never another admin, never somebody who is not a client, and the name cannot be taken by a cashier
  const d = await shop(); await q('insert into card_private.admins select lower(email) from auth.users where id=$1', [d.uid]); await err(m('stop', d), 'admin_ban'); await err(m('stop', { uid: boss }), 'no_client'); await err(go('explode'), 'bad_request');
  await q('delete from card_private.admins where email in (select lower(email) from auth.users where id=any($1))', [[d.uid, boss]]); await err(panel(), 'forbidden');
});
