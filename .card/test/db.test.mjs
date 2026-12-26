// The rules, against a real Postgres with many connections at once.
import test from 'node:test'; import assert from 'node:assert/strict'; import { createHash, randomBytes, randomUUID } from 'node:crypto'; import pg from 'pg';
const pool = new pg.Pool({ host: '127.0.0.1', user: 'postgres', password: 'x', database: 'card_test', max: 30 });
const G = 'test-gate', sha = s => createHash('sha256').update(s).digest('hex'), rnd = () => sha(randomBytes(16));
const q = async (s, a = []) => (await pool.query(s, a)).rows;
const call = async (fn, args = [], uid) => { const c = await pool.connect(); try { await c.query('begin'); if (uid) await c.query("select set_config('test.uid',$1,true)", [uid]); const r = await c.query(`select public.${fn}(${args.map((_, i) => '$' + (i + 1)).join(',')}) r`, args); await c.query('commit'); return r.rows[0].r; } catch (e) { await c.query('rollback'); throw e; } finally { c.release(); } };
let n = 0;
async function shop(over = {}) {
  const uid = (await q('insert into auth.users(email) values($1) returning id', [`o${++n}@x.com`]))[0].id, slug = 'shop-' + n;
  const r = await call('card_create', [G, { name: 'محل ' + n, slug, kind: 'cafe', color: '#7a3b2e', stamp: 'cup', goal: 6, reward: 'قهوة مجانًا', ...over }], uid);
  const s = { uid, slug, id: r.shop.id, pin: r.staff.pin, staffId: r.staff.id, ...r.shop }; s.ses = await login(s); return s;
}
const login = async (s, pin = s.pin, who = 'أحمد') => { const t = rnd(), r = await call('card_staff_login', [G, 'ip', s.slug, pin, t, who]); if (r.error) throw new Error(r.error); return t; };
const card = async (s, name = '') => { const h = rnd(), r = await call('card_open', [G, 'ip' + n, s.slug, h, name]); assert.ok(r.card, JSON.stringify(r)); return h; };
const scan = async (s, h, ses = s.ses) => call('card_scan', [G, ses, null, (await call('card_code', [G, h])).num]);
const stamp = async (s, h, k = 1) => { const t = await scan(s, h); return call('card_stamp', [G, s.ses, t.ticket, k]); };
const cool = h => q("update public.cards set last_stamp_at=last_stamp_at-interval '3 hours' where recovery_hash=$1", [h]);
const fill = async (s, h) => { let r; for (let i = 0; i < 2; i++) { r = await stamp(s, h, 3); await cool(h); } assert.equal(r.card.status, 'complete'); return r; };
const err = (p, m) => assert.rejects(p, e => (assert.match(e.message, new RegExp(m)), true));
test.after(() => pool.end());

test('كاشيرين مسحوا نفس الكود في نفس اللحظة: ختم واحد (20 مرة)', async () => {
  const s = await shop(), sb = await login(s);
  await call('card_save', [G, s.id, { ...s, goal: 12, cooldown: 0, max: 3 }], s.uid);
  for (let i = 0; i < 20; i++) {
    const h = await card(s), c = await call('card_code', [G, h]);
    const got = await Promise.all([s.ses, sb, s.ses, sb].map(x => call('card_scan', [G, x, null, c.num]).then(r => r.ticket ? call('card_stamp', [G, x, r.ticket, 1]).then(() => 1) : 0)));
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
  const s = await shop(), h = await card(s); await fill(s, h); await err(stamp(s, h), 'complete');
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
  await err(call('card_stamp', [G, a.ses, t.ticket, 1]), 'ticket_old'); await err(call('card_redeem', [G, a.ses, t.ticket]), 'ticket_old');
  const e = await call('card_stamp', [G, b.ses, t.ticket, 1]); await err(call('card_undo', [G, a.ses, e.event]), 'undo_late');
  assert.equal((await call('card_state', [G, h])).card.stamps, 1);
  for (const [fn, args] of [['card_board', [G, b.id]], ['card_history', [G, b.id, null, '']], ['card_owner_undo', [G, b.id, e.event]], ['card_pause', [G, b.id, true]], ['card_staff_set', [G, b.id, b.staffId, 'pin']], ['card_save', [G, b.id, { ...b, cooldown: 0, max: 1 }]]]) await err(call(fn, args, a.uid), 'not_yours');
  await err(call('card_staff_set', [G, a.id, b.staffId, 'pin'], a.uid), 'not_yours'); await err(call('card_owner_undo', [G, a.id, e.event], a.uid), 'undo_late');
});
test('ختم واحد كل ساعتين، والمحل يقدر يغيرها، والعدد ليه حد', async () => {
  const s = await shop(), h = await card(s); await stamp(s, h);
  const t = await scan(s, h); assert.ok(t.wait > 7000 && t.wait <= 7200); await err(call('card_stamp', [G, s.ses, t.ticket, 1]), 'cooldown');
  await call('card_save', [G, s.id, { ...s, cooldown: 0, max: 2 }], s.uid);
  await err(stamp(s, h, 3), 'too_much'); assert.equal((await stamp(s, h, 2)).card.stamps, 3); await stamp(s, h, 2); await err(stamp(s, h, 2), 'too_much'); assert.equal((await stamp(s, h, 1)).card.status, 'complete');
});
test('تغيير الشروط مابيأثرش على كارت بدأ قبلها', async () => {
  const s = await shop(), old = await card(s); await call('card_save', [G, s.id, { ...s, goal: 10, reward: 'كيكة هدية', cooldown: 120, max: 3 }], s.uid);
  const a = (await call('card_state', [G, old])).card, b = (await call('card_state', [G, await card(s)])).card;
  assert.deepEqual([a.goal, a.reward, b.goal, b.reward], [6, 'قهوة مجانًا', 10, 'كيكة هدية']);
  await fill(s, old); const t = await scan(s, old); const r = await call('card_redeem', [G, s.ses, t.ticket]); assert.deepEqual([r.reward, r.card.goal], ['قهوة مجانًا', 10]);
});
test('الإلغاء: 5 دقايق للكاشير، وبعدها المحل بس، ومش بعد الهدية', async () => {
  const s = await shop(), h = await card(s), e = await stamp(s, h); assert.equal((await call('card_undo', [G, s.ses, e.event])).card.stamps, 0); await err(call('card_undo', [G, s.ses, e.event]), 'undo_late');
  const f = await stamp(s, h); await q("update public.card_events set at=at-interval '6 minutes' where id=$1", [f.event]); await err(call('card_undo', [G, s.ses, f.event]), 'undo_late');
  assert.equal((await call('card_owner_undo', [G, s.id, f.event], s.uid)).card.stamps, 0); await cool(h);
  const l = await fill(s, h); assert.equal((await call('card_undo', [G, s.ses, l.event])).card.status, 'active'); await cool(h); const l2 = await stamp(s, h, 3);
  const t = await scan(s, h); await call('card_redeem', [G, s.ses, t.ticket]); await err(call('card_owner_undo', [G, s.id, l2.event], s.uid), 'undo_gift');
  const log = await q('select kind,staff_id,card_id from public.card_events where shop_id=$1 and kind in (\'stamp\',\'undo\',\'reward\')', [s.id]); assert.ok(log.every(x => x.card_id && x.staff_id !== undefined) && ['stamp', 'undo', 'reward'].every(k => log.some(x => x.kind === k)));
});
test('إيقاف كاشير أو تغيير رقمه يخرّجه فورًا، حتى لو ماسك مسح', async () => {
  const s = await shop(), h = await card(s), t = await scan(s, h); await call('card_staff_set', [G, s.id, s.staffId, 'stop'], s.uid);
  await err(call('card_stamp', [G, s.ses, t.ticket, 1]), 'session'); await err(login(s), 'stopped');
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
test('إعادة إرسال نفس الختم بعد قطع النت ماتختمش مرتين', async () => {
  const s = await shop(), h = await card(s), t = await scan(s, h), r = await Promise.all([1, 2, 3].map(() => call('card_stamp', [G, s.ses, t.ticket, 1])));
  assert.equal(new Set(r.map(x => x.event)).size, 1); assert.equal((await call('card_state', [G, h])).card.stamps, 1);
});
test('من غير مفتاح السيرفر مفيش حاجة تشتغل، والجداول مقفولة، والأسرار hash بس', async () => {
  const s = await shop(), h = await card(s); await err(call('card_state', ['wrong', h]), 'forbidden'); await err(call('card_backup', [null]), 'forbidden');
  const c = await pool.connect(); await c.query('set role anon'); for (const t of ['card_shops', 'cards', 'card_staff', 'card_codes', 'card_events', 'card_sessions', 'card_programs', 'card_limits', 'card_errors']) await assert.rejects(c.query('select * from public.' + t), /permission denied/);
  await assert.rejects(c.query("select card_private.undo(1,null,null)"), /permission denied/); await c.query('reset role'); c.release();
  assert.equal((await q("select count(*)::int n from pg_class c join pg_namespace n on n.oid=c.relnamespace where relkind='r' and nspname in ('public','card_private') and relname ~ 'card|config|admins' and not relrowsecurity"))[0].n, 0);
  const [f] = await q('select pin_hash from public.card_staff where id=$1', [s.staffId]); assert.match(f.pin_hash, /^\$2a\$08\$/); assert.ok(!JSON.stringify(await q('select * from public.card_staff')).includes(s.pin));
});
test('كل زبون ليه كود ثابت مايتكررش في المحل، ويفضل معاه في الكارت الجديد', async () => {
  const s = await shop(), all = []; for (let i = 0; i < 38; i++) all.push((await call('card_state', [G, await card(s)])).card.code); assert.equal(new Set(all).size, 38); assert.ok(all.every(x => /^\d{4}$/.test(x)));
  await q('delete from public.card_limits'); const h = await card(s), code = (await call('card_state', [G, h])).card.code; await fill(s, h); const t = await scan(s, h), r = await call('card_redeem', [G, s.ses, t.ticket]); assert.equal(r.card.code, code);
});
test('الكاشير يلاقي الزبون بالكود أو بالاسم، ويعمل كارت جديد بالاسم، ومحله بس', async () => {
  const s = await shop(), z = await shop(), h = await card(s, 'أحمد سمير'), code = (await call('card_state', [G, h])).card.code; await card(s, 'منى'); await card(z, 'أحمد الغريب');
  const find = async (ses, x) => (await call('card_find', [G, ses, x])).list; assert.deepEqual((await find(s.ses, 'احمد')).map(c => c.name), ['أحمد سمير']); assert.deepEqual((await find(s.ses, 'سمير')).map(c => c.code), [code]); assert.deepEqual((await find(s.ses, code)).map(c => c.name), ['أحمد سمير']);
  assert.deepEqual(await find(s.ses, '%%'), []); assert.deepEqual(await find(s.ses, 'ا'), []); assert.ok(!JSON.stringify(await find(s.ses, 'احمد')).match(/[0-9a-f]{64}/));
  const t = await call('card_pick', [G, s.ses, code]), e = await call('card_stamp', [G, s.ses, t.ticket, 2]); assert.equal(e.card.stamps, 2); assert.equal((await q('select via from public.card_events where id=$1', [e.event]))[0].via, 'code');
  if (!(await find(z.ses, code)).length) assert.equal((await call('card_pick', [G, z.ses, code])).error, 'no_card'); await err(call('card_stamp', [G, z.ses, t.ticket, 1]), 'ticket_old');
  const nh = rnd(), n = await call('card_new', [G, s.ses, nh, ' سارة  علي ']); assert.equal(n.card.name, 'سارة علي'); assert.equal((await call('card_state', [G, nh])).card.code, n.card.code); await err(call('card_new', [G, s.ses, rnd(), ' ']), 'bad_who'); await err(call('card_new', [G, rnd(), rnd(), 'حد']), 'session');
});
test('الهدية ماتتسلمش بالكود الثابت ولا بالاسم، لازم موبايل الزبون', async () => {
  const s = await shop(), h = await card(s); const r = await fill(s, h), t = await call('card_pick', [G, s.ses, r.card.code]); assert.equal(t.live, false); await err(call('card_redeem', [G, s.ses, t.ticket]), 'need_live');
  assert.equal((await call('card_scan', [G, s.ses, null, r.card.code])).error, 'code_old'); const ok = await scan(s, h); assert.equal(ok.live, true); assert.equal((await call('card_redeem', [G, s.ses, ok.ticket])).card.round, 2);
});
test('نفس الزبون مفتوح عند كاشيرين بالكود: ختم واحد حتى من غير وقت انتظار', async () => {
  const s = await shop(), b = await login(s); await call('card_save', [G, s.id, { ...s, cooldown: 0, max: 1 }], s.uid);
  for (let i = 0; i < 10; i++) { const h = await card(s), code = (await call('card_state', [G, h])).card.code, t = await Promise.all([s.ses, b].map(x => call('card_pick', [G, x, code]))); const r = await Promise.allSettled(t.map((k, j) => call('card_stamp', [G, [s.ses, b][j], k.ticket, 1]))); assert.equal(r.filter(x => x.status === 'fulfilled').length, 1); await q('delete from public.card_limits'); }
});
test('السجل: مين عمل إيه، ولكل محل سجله بس، ومفيش ختم من غير اسم', async () => {
  const s = await shop(), z = await shop(), m = await login(s, s.pin, 'منى'), h = await card(s, 'هاني'), log = async (x, who = '', before = null) => (await call('card_history', [G, x.id, before, who], x.uid));
  const e = await stamp(s, h); await call('card_undo', [G, m, e.event]); await call('card_new', [G, m, rnd(), 'سارة']); await call('card_save', [G, s.id, { ...s, reward: 'كيكة هدية', cooldown: 0, max: 3 }], s.uid); await call('card_save', [G, s.id, { ...s, reward: 'كيكة هدية', cooldown: 0, max: 3 }], s.uid);
  const all = (await log(s)).events.map(x => [x.who, x.kind, x.customer]).reverse();
  assert.deepEqual(all, [['صاحب المحل', 'shop', ''], ['أحمد', 'in', ''], ['منى', 'in', ''], ['الزبون', 'new', 'هاني'], ['أحمد', 'stamp', 'هاني'], ['منى', 'undo', 'هاني'], ['منى', 'new', 'سارة'], ['صاحب المحل', 'edit', '']]);
  const l = await log(s, 'احمد'); assert.deepEqual(l.events.map(x => x.kind), ['stamp', 'in']); assert.deepEqual(new Set(l.people), new Set(['أحمد', 'منى', 'الزبون', 'صاحب المحل'])); assert.match((await log(s)).events[0].note, /الهدية بقت كيكة هدية، الوقت بين الختمين بقى 0/);
  assert.equal((await log(s, '', (await log(s)).events[5].id)).events.length, 2); assert.ok(!JSON.stringify(await log(z)).includes('هاني')); await err(call('card_history', [G, s.id, null, ''], z.uid), 'not_yours');
  for (const bad of ['', 'ا', 'صاحب المحل', 'الزبون']) { await err(login(s, s.pin, bad), 'bad_staff'); await err(call('card_staff_who', [G, m, bad]), 'bad_staff'); }
  await call('card_staff_who', [G, m, 'كريم']); const t = await scan(s, h, m), f = await call('card_stamp', [G, m, t.ticket, 1]); assert.equal((await log(s)).events[0].who, 'كريم');
  await q("update public.card_sessions set who='' where token_hash=$1", [m]); await err(call('card_undo', [G, m, f.event]), 'need_who'); await err(call('card_new', [G, m, rnd(), 'حد']), 'need_who'); await err(call('card_stamp', [G, m, t.ticket, 1]), 'need_who');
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
