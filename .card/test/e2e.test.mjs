// The whole product in real browsers: an owner, customers on phones, cashiers. Needs test/up.sh running. SHOTS=dir keeps pictures.
import test from 'node:test'; import assert from 'node:assert/strict'; import { mkdirSync, writeFileSync } from 'node:fs'; import { createRequire } from 'node:module';
const require = createRequire(import.meta.url), { chromium, devices } = require('playwright'), jsQR = require('jsqr');
const B = process.env.URL || 'http://127.0.0.1:8899', F = 'http://127.0.0.1:54999', S = process.env.SHOTS || '/tmp/shots'; mkdirSync(S, { recursive: true });
const phone = { viewport: { width: 360, height: 740 }, locale: 'ar-EG', hasTouch: true, isMobile: true }, ran = Date.now().toString(36);
const browser = await chromium.launch(), problems = [];
const open = async (path, o = phone, b = browser) => { const c = await b.newContext(o), p = await c.newPage(); p.on('pageerror', e => problems.push(path + ' ' + e.message)); p.on('console', m => { if (m.type() === 'error' && !/404|401|409|429|Failed to load/.test(m.text())) problems.push(path + ' ' + m.text()); }); await p.goto(B + path); return p; };
const shot = (p, n, full) => p.screenshot({ path: `${S}/${n}.png`, fullPage: !!full });
const fits = async (p, n) => assert.equal(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, n + ' scrolls sideways');
const sql = (q, a = []) => fetch(F + '/test/sql', { method: 'POST', body: JSON.stringify({ q, a }) }).then(r => r.json());
const num = async p => { await p.waitForSelector('.code:not(.off)'); return (await p.textContent('.code-g b')).replace(/\s/g, ''); };
const own = async p => (await p.textContent('.code-n')).trim();
const newCard = async (path, name = '') => { const p = await open(path); await p.waitForSelector('#my'); if (name) { await p.fill('#my', name); await p.click('text=افتح الكارت'); } else await p.click('text=من غير اسم'); await num(p); return p; };
const stamps = p => p.locator('.cd-slots li.on').count();
async function owner(name, staff) {
  const p = await open('/card/app'), email = `${name.length}${ran}${Math.random().toString(36).slice(2, 6)}@test.com`; await p.fill('#em', email); await p.click('text=ابعت الكود'); await p.waitForSelector('#cd', { timeout: 30000 });
  await p.fill('#cd', (await fetch(F + '/test/code?email=' + email).then(r => r.json())).code); await p.waitForSelector('#f-name'); const t = Date.now(); if (staff) { await fits(p, 'wizard'); await shot(p, 'app-1'); }
  await p.fill('#f-name', name); await p.click('text=التالي'); await p.waitForSelector('text=شكل الختم'); if (staff) await shot(p, 'app-2', true); await p.click('text=التالي'); await p.waitForSelector('#f-goal'); await p.click('text=التالي'); await p.waitForSelector('#f-reward'); await p.click('text=اعمل الكارت'); await p.waitForSelector('.pin b'); const pin = await p.textContent('.pin b'), slug = (await p.locator('.lines a').first().textContent()).split('/').pop(); return { p, pin, slug, name, ms: Date.now() - t };
}
async function cashier(o, ctx = phone, b = browser) { const p = await open('/card/s/' + o.slug, ctx, b); await p.fill('#sp', o.pin); await p.click('text=ادخل'); await p.waitForSelector('#q'); return p; }
const type = async (till, n) => { await till.fill('#q', n); };
const stampBy = async (till, cust) => { await type(till, await num(cust)); await till.click('.got .btn.big'); await till.waitForSelector('text=تم ✓'); await till.click('text=الزبون اللي بعده'); };
const later = async slug => { await sql('delete from public.card_limits'); return sql("update public.cards c set last_stamp_at=last_stamp_at-interval '3 hours' from public.card_shops s where s.id=c.shop_id and s.slug=$1", [slug]); };
let A, cust, till; test.after(() => browser.close());

test('1. محل جديد يعمل كارت ويطبع الكود', async () => {
  A = await owner('كافيه الركن', true); assert.ok(A.ms < 180000); console.log('# owner setup ms', A.ms); await fits(A.p, 'ready'); await shot(A.p, 'app-ready', true);
  for (const [t, n] of [['بوستر A4 للحيطة', 'poster'], ['كارت A5 للكاونتر', 'counter']]) { const [d] = await Promise.all([A.p.waitForEvent('download'), A.p.click('text=' + t)]); await d.saveAs(`${S}/${n}.pdf`); }
  await A.p.click('text=روح للوحة'); await A.p.waitForSelector('text=وأول زبون هيظهر هنا'); await shot(A.p, 'app-empty', true);
});
test('2. الزبون يفتح الكارت من غير تسجيل', async () => { const p = await open('/card/c/' + A.slug); await p.waitForSelector('#my'); await fits(p, 'hello'); await shot(p, 'customer-hello'); await p.context().close(); cust = await newCard('/card/c/' + A.slug, 'أحمد سمير'); assert.match(await own(cust), /^\d{4}$/); assert.equal(await stamps(cust), 0); await fits(cust, 'customer'); await shot(cust, 'customer-0'); await shot(cust, 'customer-0-full', true); });
test('3. الختم بالرقم (عربي) يظهر عند الزبون من غير تحديث', async () => {
  till = await cashier(A); await fits(till, 'till'); await shot(till, 'till-scan'); const n = await num(cust);
  await type(till, n.replace(/\d/g, d => '٠١٢٣٤٥٦٧٨٩'[d])); await till.waitForSelector('.got'); await fits(till, 'got'); await shot(till, 'till-got'); const t = Date.now(); await till.click('.got .btn.big'); await cust.waitForSelector('.cd-slots li.on', { timeout: 5000 }); console.log('# stamp seen ms', Date.now() - t);
  await till.waitForSelector('text=تم ✓'); await shot(till, 'till-done'); await till.click('text=إلغاء الختم'); await cust.waitForFunction(() => !document.querySelector('.cd-slots li.on')); await till.waitForSelector('text=الختم اتلغى'); await till.click('text=الزبون اللي بعده');
});
test('3ب. الختم بالكاميرا', async () => {
  const c = await newCard('/card/c/' + A.slug); const png = await c.locator('.code-qr svg').screenshot(); const w = 640, h = 640;
  const blank = await browser.newPage(), px = await blank.evaluate(async ([b, w, h]) => { const i = await createImageBitmap(await (await fetch('data:image/png;base64,' + b)).blob()), k = Object.assign(document.createElement('canvas'), { width: w, height: h }), x = k.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); x.drawImage(i, 170, 170, 300, 300); const d = x.getImageData(0, 0, w, h).data, o = []; for (let j = 0; j < d.length; j += 4) o.push(d[j]); return o; }, [png.toString('base64'), w, h]);
  const frame = Buffer.concat([Buffer.from('FRAME\n'), Buffer.from(px.map(v => 16 + v * 219 / 255 | 0)), Buffer.alloc(w * h / 2, 128)]); writeFileSync(S + '/qr.y4m', Buffer.concat([Buffer.from(`YUV4MPEG2 W${w} H${h} F10:1 Ip A1:1 C420jpeg\n`), ...Array(10).fill(frame)]));
  const cam = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--use-file-for-fake-video-capture=' + S + '/qr.y4m'] });
  try { const t = await cashier(A, { ...phone, permissions: ['camera'] }, cam), s = Date.now(); await t.waitForSelector('.got', { timeout: 15000 }); console.log('# camera read ms', Date.now() - s); await t.click('.got .btn.big'); await c.waitForSelector('.cd-slots li.on', { timeout: 5000 }); await t.click('text=الزبون اللي بعده'); await t.waitForTimeout(1500); await shot(t, 'till-camera'); assert.match(await t.textContent('.say'), /خلص وقته/); } finally { await cam.close(); }
});
test('4. صورة قديمة للكود ماتشتغلش', async () => { const n = await num(cust); await sql('delete from public.card_limits'); await sql("update public.card_codes set expires_at=now()-interval '1 second' where num=$1", [n]); await type(till, n); await till.waitForSelector('text=الكود خلص وقته'); await shot(till, 'till-old'); await cust.reload(); });
test('5. نفس الكود من جهازين مع بعض: ختم واحد', async () => {
  const two = await cashier(A), n = await num(cust); await Promise.all([type(till, n), type(two, n)]); await till.waitForTimeout(1200); const got = [await till.locator('.got').count(), await two.locator('.got').count()]; assert.equal(got[0] + got[1], 1);
  await (got[0] ? till : two).click('.got .btn.big'); await cust.waitForSelector('.cd-slots li.on'); assert.equal(await stamps(cust), 1); await two.context().close(); if (got[0]) await till.click('text=الزبون اللي بعده');
});
test('الكاشير يلاقي الزبون بالكود أو بالاسم، ويختم', async () => {
  const c = await newCard('/card/c/' + A.slug, 'منى عادل'); await newCard('/card/c/' + A.slug, 'منى كامل'); await type(till, 'مني'); await till.waitForFunction(() => document.querySelectorAll('.found li').length === 2); await fits(till, 'found'); await shot(till, 'till-found');
  await type(till, 'زززز'); await till.waitForSelector('text=مفيش زبون بالاسم ده'); const k = await own(c); await type(till, k.replace(/\d/g, d => '٠١٢٣٤٥٦٧٨٩'[d])); await till.waitForSelector('.found button'); assert.equal(await till.locator('.found li').count(), 1); await till.click('.found button'); await till.waitForSelector('.got'); assert.match(await till.textContent('.who-is'), /منى عادل/);
  await till.click('.got .btn.big'); await c.waitForSelector('.cd-slots li.on', { timeout: 5000 }); await till.click('text=الزبون اللي بعده'); assert.match(await c.textContent('.code-s'), /1 من 6/);
});
test('الكاشير يعمل كارت بالاسم بس، والزبون يفتحه من موبايله', async () => {
  await till.click('text=زبون جديد'); await till.click('text=اعمل الكارت'); await till.waitForSelector('text=اكتب اسم الزبون'); await shot(till, 'till-new'); await till.fill('#nn', 'هاني'); await till.click('text=اعمل الكارت'); await till.waitForSelector('.made-qr svg'); await fits(till, 'made'); await shot(till, 'till-made', true);
  const link = decodeURIComponent((await till.getAttribute('.got a.btn', 'href')).split('text=')[1]).match(/https?:\S+/)[0], p = await open(new URL(link).pathname + new URL(link).hash); await num(p); assert.match(await till.textContent('.who-is'), new RegExp(await own(p)));
  await till.click('text=اختم له'); await till.waitForSelector('.dots'); await till.click('.got .btn.big'); await p.waitForSelector('.cd-slots li.on', { timeout: 5000 }); await till.click('text=الزبون اللي بعده'); await p.context().close();
});
test('ختم تاني قبل ساعتين يترفض ويقول الفاضل', async () => { await type(till, await num(cust)); await till.waitForSelector('text=الختم الجاي بعد'); await shot(till, 'till-wait'); await till.click('text=زبون تاني'); });
test('7. لينك الواتساب يفتح نفس الكارت على موبايل تاني', async () => { const href = await cust.getAttribute('.wa', 'href'), text = decodeURIComponent(href.split('text=')[1]), link = text.match(/https?:\S+/)[0]; assert.match(href, /^https:\/\/wa\.me\//); const p = await open(new URL(link).pathname + new URL(link).hash); await num(p); assert.equal(await stamps(p), 1); await p.context().close(); });
test('6. الكارت يكمّل، الهدية تتسلم مرة، وكارت جديد يبدأ', async () => {
  for (let i = 0; i < 4; i++) { await later(A.slug); await stampBy(till, cust); await cust.waitForFunction(n => document.querySelectorAll('.cd-slots li.on').length === n, i + 2); } await shot(cust, 'customer-5');
  await later(A.slug); await stampBy(till, cust); await cust.waitForSelector('.cd.done'); await cust.waitForTimeout(1300); await shot(cust, 'customer-gift'); await fits(cust, 'gift');
  await type(till, await own(cust)); await till.click('.found button'); await till.waitForSelector('text=عشان تسلّم الهدية'); assert.equal(await till.locator('.got .btn.big').count(), 0); await shot(till, 'till-need-phone'); await till.click('text=زبون تاني');
  const mine = await own(cust); await type(till, await num(cust)); await till.waitForSelector('.got .btn.big'); await shot(till, 'till-gift'); await till.click('.got .btn.big'); await till.click('text=أيوه، اتسلمت'); await till.waitForSelector('text=الهدية اتسلمت'); await cust.waitForFunction(() => !document.querySelector('.cd.done') && !document.querySelector('.cd-slots li.on')); await till.click('text=الزبون اللي بعده');
  assert.equal(await own(cust), mine); await sql('delete from public.card_limits'); await cust.reload(); await type(till, await num(cust)); await till.waitForSelector('text=الختم الجاي بعد'); assert.equal(await till.locator('text=سلّم الهدية').count(), 0); await till.click('text=زبون تاني');
});
test('لوحة المحل: الأرقام والحركات والإلغاء', async () => { await A.p.bringToFront(); await A.p.reload(); await A.p.waitForSelector('text=آخر الحركات'); await fits(A.p, 'board'); await shot(A.p, 'app-board', true); assert.equal(await A.p.locator('.three dd').nth(2).textContent(), '1'); });
test('8. تغيير الهدية مايأثرش على كارت بدأ', async () => {
  await A.p.click('text=تعديل الكارت'); await A.p.fill('#f-reward', 'كيكة هدية'); await A.p.waitForSelector('text=هتكمل بالشروط القديمة'); await shot(A.p, 'app-edit', true); await A.p.click('text=احفظ'); await A.p.waitForSelector('text=آخر الحركات');
  await cust.reload(); await num(cust); assert.match(await cust.textContent('.cd-prize'), /قهوة مجانًا/); const p = await newCard('/card/c/' + A.slug); assert.match(await p.textContent('.cd-prize'), /كيكة هدية/); await p.context().close();
});
test('9. كاشير محل أ مايختمش كارت محل ب', async () => { const z = await owner('<b>محل</b> بتاع أبو عبد الرحمن للقهوة والحلو'), c = await newCard('/card/c/' + z.slug), n = await num(c); await fits(c, 'long name'); await shot(c, 'customer-long'); assert.equal(await c.locator('.cd-name b').count(), 0); await type(till, n); await till.waitForSelector('text=الكود خلص وقته'); assert.equal(await till.locator('.got').count(), 0); assert.equal(await stamps(c), 0); });
test('10. إيقاف الكاشير يخرّجه فورًا', async () => { await A.p.click('.acts >> text=كود الكاشير'); await shot(A.p, 'app-staff', true); await A.p.locator('.lines .btn', { hasText: 'وقّف' }).first().click(); const t = Date.now(); await A.p.locator('dialog .btn', { hasText: 'وقّف' }).click(); await till.waitForSelector('text=صاحب المحل خرّجك', { timeout: 5000 }); console.log('# kicked out ms', Date.now() - t); await shot(till, 'till-login'); await till.fill('#sp', A.pin); await till.click('text=ادخل'); await till.waitForSelector('text=وقّف الكود ده'); });
test('النت بيقطع: الزبون والكاشير يعرفوا', async () => { await A.p.locator('.lines .btn', { hasText: 'شغّل' }).first().click(); await A.p.locator('.lines .btn', { hasText: 'وقّف' }).first().waitFor(); const t = await cashier(A); await t.context().setOffline(true); await t.waitForSelector('.net:not([hidden])'); await type(t, '123456'); await t.waitForSelector('text=مفيش حاجة اتختمت'); await shot(t, 'till-offline'); await t.context().close(); });
test('محل واقف أو مش موجود، ولينك غلط', async () => {
  for (const u of ['/card/c/nope-x', '/card/s/nope-x']) { const p = await open(u); await p.waitForSelector('text=الكارت مش متاح دلوقتي'); await shot(p, 'gone'); await p.context().close(); }
  const p = await open('/card/hello'); await p.waitForSelector('text=الصفحة دي مش موجودة'); assert.equal(await p.getAttribute('main a', 'href'), '/card'); await shot(p, 'lost'); await p.context().close();
  await A.p.goto(B + '/card/app'); await A.p.click('.acts >> text=وقّف'); await A.p.locator('dialog .btn', { hasText: 'وقّف' }).click(); await A.p.waitForSelector('text=الكارت واقف'); await cust.reload(); await cust.waitForSelector('text=الكارت مش متاح دلوقتي'); await A.p.click('.acts >> text=شغّل');  await A.p.locator('.acts >> text=وقّف').waitFor(); await cust.reload(); await num(cust);
});
test('11. تحديث أي صفحة مايطلعش 404', async () => { for (const u of ['/card', '/card/app', '/card/demo', '/card/c/' + A.slug, '/card/s/' + A.slug]) { const p = await open(u); await p.reload(); await p.waitForLoadState('networkidle'); assert.equal(await p.locator('text=مش موجودة').count(), 0, u); assert.ok((await p.textContent('body')).trim().length > 40); await p.context().close(); } });
test('/card والديمو', async () => {
  const p = await open('/card'); await shot(p, 'intro'); await shot(p, 'intro-full', true); await fits(p, 'intro'); await p.click('#stamp'); await p.click('#stamp'); await p.waitForSelector('.cd.done'); await p.waitForTimeout(900); await shot(p, 'intro-gift'); await p.click('text=مغسلة'); assert.equal(await stamps(p), 4); await shot(p, 'intro-laundry');
  const w = await open('/card', { viewport: { width: 1280, height: 800 } }); await w.waitForTimeout(400); await shot(w, 'intro-wide', true); const d = await open('/card/demo', { viewport: { width: 1280, height: 800 } }); await d.click('text=افتح كارت أحمد'); await shot(d, 'demo-wide'); await d.click('.got .btn.big'); assert.equal(await stamps(d), 4); const m = await open('/card/demo'); await fits(m, 'demo'); await shot(m, 'demo', true);
});
test('12. الاستوديو والمنيو زي ما هما', async () => { const p = await open('/', { viewport: { width: 1280, height: 800 } }); await p.waitForTimeout(3500); const c = p.locator('[data-product-title="مطل لويلتي كارد"]'); console.log('# product card in trial:', await c.count()); if (await c.count()) { await c.scrollIntoViewIfNeeded(); await p.waitForTimeout(900); await shot(p, 'studio-product'); assert.equal(await c.locator('a').last().getAttribute('target'), null); } const m = await open('/menu/zzz/qq'); await m.waitForSelector('text=ارجع لمطل منيو'); const k = await open('/menu'); assert.match(await k.title(), /مطل منيو/); });
test('مفيش أخطاء في المتصفح', () => assert.deepEqual(problems.filter(x => !/tailwind|firebase|recaptcha|ERR_|googleapis|gstatic|CORS|easymenu|net::/i.test(x)), []));
