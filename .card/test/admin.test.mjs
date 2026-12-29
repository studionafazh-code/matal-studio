// The studio's panel at /card/admin in a real browser. Needs test/up.sh running. SHOTS=dir keeps pictures.
import test from 'node:test'; import assert from 'node:assert/strict'; import { mkdirSync } from 'node:fs'; import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright'), B = 'http://127.0.0.1:8899', F = 'http://127.0.0.1:54999', S = process.env.SHOTS || '/tmp/shots', ran = Date.now().toString(36); mkdirSync(S, { recursive: true });
const sql = (q, a = []) => fetch(F + '/test/sql', { method: 'POST', body: JSON.stringify({ q, a }) }).then(r => r.json()), browser = await chromium.launch(), problems = []; test.after(() => browser.close());
const phone = { viewport: { width: 360, height: 700 }, locale: 'ar-EG', hasTouch: true, isMobile: true }, wide = { viewport: { width: 1280, height: 800 }, locale: 'ar-EG' };
const open = async (path, o = phone) => { const c = await browser.newContext(o), p = await c.newPage(); p.setDefaultTimeout(9000); p.on('pageerror', e => problems.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/40[1349]|429|Failed to load/.test(m.text())) problems.push(m.text()); }); await p.goto(B + path); return p; };
const shot = async (p, n) => { await p.waitForTimeout(250); await p.screenshot({ path: `${S}/admin-${n}.png`, fullPage: true }); assert.equal(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, n + ' scrolls sideways'); };
const post = async (path, b, auth) => (await fetch(B + '/api/' + path, { method: 'POST', headers: { origin: B, 'content-type': 'application/json', ...auth && { authorization: auth } }, body: JSON.stringify(b) })).json();
const user = async email => { const [u] = await sql('insert into auth.users(email) values($1) returning id', [email]); return 'Bearer h.' + 'x'.repeat(20) + '.' + u.id; };
const shop = async (auth, name, kind, color, stamp, reward) => (await post('o/create', { name, slug: `${kind}-${ran}`, kind, color, stamp, goal: 6, reward, cooldown: 0, max: 3 }, auth)).shop;
const signIn = async (p, email) => { await p.fill('#em', email); await p.click('text=ابعت الكود'); await p.waitForSelector('#cd', { timeout: 30000 }); await p.fill('#cd', (await fetch(F + '/test/code?email=' + email).then(r => r.json())).code); };
const row = (p, t) => p.locator('.adm li', { hasText: t }), yes = p => p.click('dialog .btn:not(.line)'), said = (p, t) => p.waitForFunction(t => document.querySelector('#toast.on')?.textContent.includes(t), t), tab = (p, t) => p.click(`.tabs:visible >> text=${t}`);
const mails = [`cafe-${ran}@x.com`, `wash-${ran}@x.com`], boss = `boss-${ran}@x.com`; let A, W, a, w, p, mona;

test('ناس عادية: الصفحة بتقفل في وشهم', async () => {
  [a, w] = [await user(mails[0]), await user(mails[1])]; A = await shop(a, 'كافيه البرج', 'cafe', '#7a3b2e', 'cup', 'قهوة مجانًا'); W = await shop(w, 'مغسلة النور', 'laundry', '#1f5f8b', 'shirt', 'غسلة هدية'); assert.ok(A?.id && W?.id);
  mona = (await post('o/add', { shop: A.id, name: 'منى' }, a)).card.code; await post('o/add', { shop: A.id, name: 'كريم' }, a); await post('o/add', { shop: W.id, name: 'منى ' + ran }, w); await post('o/set', { shop: A.id, code: mona, do: 'add' }, a);
  const x = await open('/card/admin'); await x.waitForSelector('text=ادخل للإدارة'); await signIn(x, `nobody-${ran}@x.com`); await x.waitForSelector('text=الصفحة دي للإدارة بس'); assert.equal(await x.locator('.adm, .tabs:visible').count(), 0); await shot(x, 'no'); await x.context().close();
});
test('الأدمن يدخل ويشوف كل المحلات، ويدوّر', async () => {
  await sql('insert into card_private.admins values($1)', [boss]); p = await open('/card/admin'); await signIn(p, boss); await p.waitForSelector('.adm li'); assert.ok(await row(p, mails[0]).count() === 1); assert.match(await row(p, mails[0]).first().textContent(), /زبونين/); assert.equal(await p.locator('#nav >> text=الرئيسية').count(), 1); await shot(p, 'shops');
  await p.fill('#aq', mails[1]); assert.equal(await p.locator('.adm li').count(), 1); assert.match(await p.textContent('.adm li'), /مغسلة النور/); await p.fill('#aq', '');
});
test('يفتح محل ويعمل فيه كل حاجة، والسجل يقول إنه الاستوديو', async () => {
  await row(p, mails[0]).locator('text=افتح').click(); await p.waitForSelector('.found li'); assert.match(await p.textContent('.state'), new RegExp(mails[0])); await shot(p, 'inside'); await p.click('.found >> text=منى'); await p.click('.one >> text=زوّد ختم'); await p.waitForFunction(() => /^2 من/.test(document.querySelector('.one .n').textContent)); await p.click('#nav >> text=رجوع');
  await tab(p, 'الكاشير'); assert.equal((await p.textContent('.pin b')).trim(), A.staff[0].pin); await tab(p, 'إعدادات'); assert.equal(await p.locator('.sheet >> text=إدارة مطل').count(), 0); await p.click('.sheet >> text=سجل الأحداث'); await p.waitForSelector('.log li'); assert.match(await p.textContent('.log li'), /مطل ستوديو.*منى/s); await p.click('#nav >> text=رجوع');
  await p.click('.sheet >> text=تعديل الكارت'); await p.fill('#f-reward', 'كيكة'); await p.click('text=احفظ'); await said(p, 'اتحفظ'); assert.match(await p.textContent('.state'), new RegExp(mails[0])); assert.equal((await post('o/me', {}, a)).shops[0].reward, 'كيكة');
  await p.reload(); await p.waitForSelector('.found li'); await p.click('#nav >> text=الإدارة'); await p.waitForSelector('.adm li');
});
test('يوقّف محل ويشغّله، ويمسحه ويرجّعه', async () => {
  const card = await open('/card/c/' + A.slug); await card.waitForSelector('.code-n'); await row(p, mails[0]).locator('text=وقّفه').click(); await p.fill('#why', 'مراجعة'); await shot(p, 'stop'); await yes(p); await said(p, 'المحل وقف'); await p.waitForSelector('.adm .chip.bad'); const n = await open('/card/c/' + A.slug); await n.waitForTimeout(800); assert.equal(await n.locator('.code-n').count(), 0); await n.context().close(); await card.context().close();
  await row(p, mails[0]).locator('text=شغّله').click(); await said(p, 'رجع يشتغل'); await row(p, mails[0]).locator('text=امسحه').click(); await yes(p); await said(p, 'اتمسح'); await p.waitForSelector('text=محلات اتمسحت'); await shot(p, 'removed'); assert.equal((await post('o/me', {}, a)).shops.length, 0);
  await row(p, mails[0]).locator('text=رجّعه').click(); await said(p, 'بكل زباينه'); const s = (await post('o/me', {}, a)).shops[0]; assert.equal(s.status, 'active'); assert.equal((await post('o/people', { shop: s.id, q: 'منى' }, a)).list[0].stamps, 2);
});
test('العملاء: عدد المحلات، وإيقاف عميل ورجوعه', async () => {
  await tab(p, 'العملاء'); await row(p, mails[0]).waitFor(); await shot(p, 'clients'); await row(p, mails[0]).locator('text=عدد المحلات').click(); await p.fill('#mx', '٥'); await yes(p); await said(p, 'اتحفظ'); assert.equal((await post('o/me', {}, a)).max, 5);
  await row(p, mails[0]).locator('.txt.bad').click(); await yes(p); await said(p, 'العميل وقف'); assert.equal((await post('o/me', {}, a)).error, 'banned'); await row(p, mails[0]).locator('text=شغّله').click(); await said(p, 'العميل رجع'); assert.equal((await post('o/me', {}, a)).shops[0].status, 'active');
  await row(p, mails[0]).locator('text=محلاته').click(); await p.waitForFunction(m => document.querySelector('#aq')?.value === m, mails[0]); assert.equal(await p.locator('.adm li').count(), 1); assert.match(await p.textContent('.adm li'), /كافيه البرج/);
});
test('زبون من أي محل، والحركات، والنظام', async () => {
  await tab(p, 'الزباين'); await p.waitForSelector('text=كل الزباين'); await p.fill('#aq', 'منى'); await p.waitForFunction(() => { const l = [...document.querySelectorAll('.found li')]; return l.length >= 2 && l.every(x => x.textContent.includes('منى')); }); await shot(p, 'people'); await p.locator('.found li', { hasText: ran }).first().click(); await p.waitForSelector('.one .n'); assert.match(p.url(), new RegExp('#s/' + W.id)); await shot(p, 'person');
  await p.click('#nav >> text=رجوع'); await p.waitForSelector('.found li'); assert.match(await p.textContent('.state'), new RegExp(mails[1])); await p.click('#nav >> text=الإدارة'); await p.waitForSelector('.adm li'); await tab(p, 'الحركات'); await p.waitForSelector('.lines li a'); await shot(p, 'log'); await tab(p, 'النظام'); await p.waitForSelector('text=النسخ الاحتياطية'); await shot(p, 'system'); await p.goBack(); await p.waitForSelector('.lines li a');
  const l = await open('/card/admin', wide); await signIn(l, boss); await l.waitForSelector('.adm li'); await shot(l, 'wide'); assert.deepEqual(problems, []);
});
