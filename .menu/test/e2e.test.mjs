// The menu's three steps, in a real browser at a phone's width. Run test/up.sh first.   SHOTS=<folder> saves pictures
import test, { before, after } from 'node:test'; import assert from 'node:assert/strict'; import { createRequire } from 'node:module'; import { mkdirSync } from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright'), B = 'http://127.0.0.1:8898', F = 'http://127.0.0.1:54998', SHOTS = process.env.SHOTS; if (SHOTS) mkdirSync(SHOTS, { recursive: true });
const post = (u, b, h = {}) => fetch(u, { method: 'POST', headers: { 'content-type': 'application/json', origin: B, ...h }, body: typeof b === 'string' ? b : JSON.stringify(b) }).then(async r => ({ status: r.status, ...(await r.json().catch(() => ({}))) }));
const sql = (q, a = []) => fetch(F + '/test/sql', { method: 'POST', body: JSON.stringify({ q, a }) }).then(r => r.json()), ai = o => fetch(F + '/test/ai', { method: 'POST', body: JSON.stringify(o) }).then(r => r.json());
const code = async e => { for (let i = 0; i < 60; i++) { const { code } = await fetch(F + '/test/code?email=' + encodeURIComponent(e)).then(r => r.json()); if (code) return code; await new Promise(r => setTimeout(r, 100)); } };
const DISH = ['كفتة على الفحم', 'شيش طاووق', 'كباب ضاني', 'طرب', 'ريش', 'فراخ على الفحم', 'حواوشي بلدي', 'كبدة إسكندراني', 'سجق', 'مكرونة بشاميل', 'أرز بالخلطة', 'ملوخية', 'سلطة خضرا', 'طحينة', 'بابا غنوج', 'شوربة عدس', 'مياه', 'بيبسي', 'عصير لمون', 'أم علي'];
const paper = { sections: [{ name: 'مشويات', items: DISH.slice(0, 9).map((n, i) => ({ name: n, desc: i ? '' : 'نص كيلو مع عيش وسلطة', price: String(100 + i * 10), sure: 1 })) }, { name: 'أطباق', items: DISH.slice(9, 16).map((n, i) => ({ name: n, price: '٤' + i, sure: 1 })) }, { name: 'مشروبات وحلو', items: DISH.slice(16).map((n, i) => ({ name: n, price: String(10 + i * 5), sure: 1 })) }] };
let br, photo; const errors = [];
const phone = async (o = {}) => { const c = await br.newContext({ viewport: { width: 360, height: 740 }, isMobile: true, hasTouch: true, locale: 'ar-EG', permissions: ['clipboard-read', 'clipboard-write'], ...o }), p = await c.newPage(); c.setDefaultTimeout(7000); p.on('pageerror', e => errors.push(e.message)); p.on('console', m => m.type() === 'error' && !/Failed to load resource/.test(m.text()) && errors.push(m.text())); return p; };
const shot = (p, n) => SHOTS && p.waitForTimeout(350).then(() => p.screenshot({ path: `${SHOTS}/menu-${n}.png`, fullPage: false }));
const wide = p => p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
const enter = async (p, email) => { await p.locator('input[type=email]').fill(email); await p.getByRole('button', { name: 'ابعت الكود' }).click(); await p.locator('.code').first().fill(await code(email)); };
// one address makes six restaurants a day; here every test comes from the same one
const begin = async (p, name) => { await sql('delete from private.creations'); await p.goto(B + '/menu/matam'); await p.getByLabel('اسم المطعم').first().fill(name); };
const snap = (p, files) => p.locator('input[type=file]').setInputFiles(files);
const rest = async name => (await sql('select * from public.restaurants where name=$1 order by created_at desc', [name]))[0];

before(async () => {
  br = await chromium.launch(); const p = await (await br.newContext({ viewport: { width: 1500, height: 2000 }, deviceScaleFactor: 2 })).newPage();
  await p.setContent(`<body dir=rtl style="font:40px Tahoma;padding:80px;background:#f5efe0"><h1>منيو</h1>${paper.sections.map(s => `<h2>${s.name}</h2>` + s.items.map(i => `<div style="display:flex;justify-content:space-between"><span>${i.name}</span><b>${i.price}</b></div>`).join('')).join('')}`);
  photo = { name: 'menu.jpg', mimeType: 'image/jpeg', buffer: await p.screenshot({ type: 'jpeg', quality: 95 }) }; await p.close();
});
after(() => br.close());

test('1. a paper menu of 20 dishes: from opening the page to the code, in two screens after the first', async () => {
  await ai({ menus: [paper] }); const p = await phone(), t = Date.now(); await begin(p, 'مطعم الفحم'); await shot(p, '1-start');
  const b = await p.getByRole('button', { name: 'صوّر المنيو الورق' }).boundingBox(); assert.ok(b.y + b.height < 740, 'the main button shows without scrolling');
  await snap(p, [photo]); await p.getByRole('heading', { name: 'اكتب إيميلك عشان نحفظ المنيو' }).waitFor(); assert.equal((await ai({ menus: [paper] })).length, 0, 'nothing is read before there is an account'); await shot(p, '2-mail');
  await enter(p, 'one@test.com'); await p.getByRole('heading', { name: 'راجع الأسعار' }).waitFor(); await shot(p, '3-review'); assert.equal(await wide(p), 0);
  assert.equal(await p.locator('.ln').count(), 20); assert.equal(await p.locator('.ln .pc').nth(9).inputValue(), '40', 'Arabic digits are read');
  await p.getByRole('button', { name: 'انشر المنيو' }).click(); await p.getByRole('heading', { name: 'المنيو طلع' }).waitFor(); await shot(p, '4-ready'); assert.equal(await wide(p), 0);
  const secs = (Date.now() - t) / 1000; console.log('paper menu to code, by robot:', secs.toFixed(1) + 's'); assert.ok(secs < 60);
  const r = await rest('مطعم الفحم'); assert.equal(r.item_count, 20); assert.equal(r.slug, 'alfhm'); assert.ok(r.published_at); assert.equal(r.phone, null);
  const sizes = await ai({ menus: [paper] }); assert.equal(sizes.length, 1); assert.ok(sizes[0] < 14e5 && sizes[0] < photo.buffer.length * 4 / 3, 'the phone made the photo smaller'); console.log('photo', Math.round(photo.buffer.length / 1024) + 'KB ->', Math.round(sizes[0] * .75 / 1024) + 'KB');
  for (const n of ['اطبعه', 'انسخ اللينك']) assert.ok(await p.getByRole('button', { name: n }).isVisible()); assert.match(await p.getByRole('link', { name: 'ابعته واتساب' }).getAttribute('href'), /^https:\/\/wa\.me\/\?text=.*alfhm/);
  await p.goto(B + '/menu/m/alfhm'); await p.getByText('كفتة على الفحم').waitFor(); await shot(p, '5-public');
  // the kinds and ingredients came by themselves and stay an estimate
  for (let i = 0; i < 40 && !(await rest('مطعم الفحم')).menu[0].items[0].contains?.includes('لحمة'); i++) await new Promise(r => setTimeout(r, 100));
  const it = (await rest('مطعم الفحم')).menu.flatMap(c => c.items); assert.ok(it.every(i => i.kind && i.serves && i.auto === true)); await p.context().close();
});
test('2. a menu pasted as text, seen before any email is asked', async () => {
  const p = await phone(); await begin(p, 'Pasta Home'); await p.getByRole('button', { name: 'الصقه مكتوب' }).click();
  await p.getByLabel('المنيو مكتوب').fill('مكرونات\nبشاميل 120\nنجرسكو (فراخ وكريمة) 150\nكفتة 90 / 180\nمشروبات\nشاي ١٠'); await p.getByRole('button', { name: 'رتّبه' }).click();
  await p.getByRole('heading', { name: 'راجع الأسعار' }).waitFor(); assert.equal(await p.locator('.ln').count(), 4); assert.equal(await p.locator('.ln.odd').count(), 1); assert.equal(await p.locator('.ln.odd .pc').inputValue(), '', 'two prices on a line: none is chosen');
  await p.getByRole('button', { name: 'انشر المنيو' }).click(); await p.getByText('فيه سعر واحد ناقص').first().waitFor(); await shot(p, '6-price'); await p.locator('.ln.odd .pc').fill('90');
  await p.getByRole('button', { name: 'انشر المنيو' }).click(); await enter(p, 'two@test.com'); await p.getByRole('heading', { name: 'المنيو طلع' }).waitFor(); const r = await rest('Pasta Home'); assert.equal(r.item_count, 4); assert.equal(r.slug, 'pasta-home'); assert.equal(r.menu[0].items[1].desc, 'فراخ وكريمة'); await p.context().close();
});
test('3. a price that is not clear in the photo is empty and marked, never guessed', async () => {
  await ai({ menus: [{ sections: [{ name: 'مشويات', items: [{ name: 'كفتة', price: '260', sure: 1 }, { name: 'شيش', price: '13?', sure: 1 }, { name: 'كباب', price: '300', sure: 0 }, { name: 'طرب', price: '', sure: 0 }] }] }] });
  const p = await phone(); await begin(p, 'مطعم الهزة'); await snap(p, [photo]); await enter(p, 'three@test.com'); await p.getByRole('heading', { name: 'راجع الأسعار' }).waitFor(); await shot(p, '7-unclear');
  assert.deepEqual(await p.locator('.ln .pc').evaluateAll(a => a.map(i => i.value)), ['260', '', '', '']); assert.equal(await p.locator('.ln.odd').count(), 3); assert.equal(await p.getByText('محتاج مراجعة: السعر مش باين في الصورة').count(), 3);
  await p.getByRole('button', { name: 'انشر المنيو' }).click(); await p.waitForTimeout(300); assert.equal(await rest('مطعم الهزة'), undefined, 'nothing is published with a missing price');
  for (const [i, v] of [[1, '١٣٠'], [2, '300'], [3, '280']]) await p.locator('.ln .pc').nth(i).fill(v); assert.equal(await p.locator('.ln.odd').count(), 0); await p.getByRole('button', { name: 'انشر المنيو' }).click(); await p.getByRole('heading', { name: 'المنيو طلع' }).waitFor(); assert.equal((await rest('مطعم الهزة')).menu[0].items[1].price, 130); await p.context().close();
});
test('4. the reader is down: paste or type, and nothing is lost', async () => {
  await ai({ down: true }); const p = await phone(); await begin(p, 'مطعم الضلمة'); await snap(p, [photo]); await enter(p, 'four@test.com'); await p.getByText('قراية الصور مش شغالة دلوقتي').waitFor(); await shot(p, '8-down');
  await p.getByRole('button', { name: 'الصق المنيو مكتوب' }).click(); await p.getByLabel('المنيو مكتوب').fill('فول 10\nطعمية 12\nبطاطس 15'); await p.getByRole('button', { name: 'رتّبه' }).click(); await p.getByRole('button', { name: 'انشر المنيو' }).click(); await p.getByRole('heading', { name: 'المنيو طلع' }).waitFor();
  const r = await rest('مطعم الضلمة'); assert.equal(r.item_count, 3); assert.equal(r.menu[0].name, 'الأصناف'); const e = await sql("select code from private.app_errors where place='photo'"); assert.ok(e.length); assert.ok(e.every(x => /^ai \d+$/.test(x.code)), 'the log has a code and nothing else'); await p.context().close();
});
test('5. the page closed half way: name, photos, code step and prices are all there', async () => {
  await ai({ menus: [paper, paper] }); let p = await phone(); const c = p.context(), again = async u => { await p.close(); p = await c.newPage(); await p.goto(B + u); };
  await begin(p, 'مطعم الرجوع'); await again('/menu/matam'); assert.equal(await p.getByLabel('اسم المطعم').first().inputValue(), 'مطعم الرجوع'); await snap(p, [photo, photo]);
  await p.locator('input[type=email]').fill('five@test.com'); await p.getByRole('button', { name: 'ابعت الكود' }).click(); await p.locator('.code').waitFor(); await again('/menu/app'); await p.locator('.code').fill(await code('five@test.com'));
  await p.getByRole('heading', { name: 'راجع الأسعار' }).waitFor(); assert.equal(await p.locator('.ln').count(), 40, 'both photos were kept'); await p.locator('.ln .pc').first().fill('777'); await again('/menu/app'); await p.getByRole('heading', { name: 'راجع الأسعار' }).waitFor(); assert.equal(await p.locator('.ln .pc').first().inputValue(), '777');
  await p.getByRole('button', { name: 'انشر المنيو' }).click(); await p.getByRole('heading', { name: 'المنيو طلع' }).waitFor(); await again('/menu/app'); await p.getByRole('heading', { name: 'مطعم الرجوع' }).waitFor(); assert.equal(await p.evaluate(() => Object.keys(localStorage).filter(k => /new|draft/.test(k)).length), 0); await c.close();
});
test('6. by hand: the next line comes by itself', async () => {
  const p = await phone(); await begin(p, 'مطعم الإيد'); await p.getByRole('button', { name: 'اكتبه بإيدك' }).click(); await p.locator('.ln .nm').first().click();
  for (const [n, v] of [['فول', '10'], ['طعمية', '12'], ['بيض', '15']]) { await p.keyboard.type(n); await p.keyboard.press('Enter'); await p.keyboard.type(v); await p.keyboard.press('Enter'); }
  assert.equal(await p.locator('.ln').count(), 4); await p.getByRole('button', { name: 'انشر المنيو' }).click(); await enter(p, 'six@test.com'); await p.getByRole('heading', { name: 'المنيو طلع' }).waitFor(); assert.equal((await rest('مطعم الإيد')).item_count, 3); await p.context().close();
});
test('7. no zone: the menu is open and nobody is sent to it. Three questions later it is recommended', async () => {
  const p = await phone(); await begin(p, 'مطعم المكان'); await p.getByRole('button', { name: 'الصقه مكتوب' }).click(); await p.getByLabel('المنيو مكتوب').fill('كشري 40\nكشري كبير 60\nطاجن 80'); await p.getByRole('button', { name: 'رتّبه' }).click(); await p.getByRole('button', { name: 'انشر المنيو' }).click(); await enter(p, 'seven@test.com'); await p.getByRole('heading', { name: 'المنيو طلع' }).waitFor();
  const { slug } = await rest('مطعم المكان'), listed = async () => { const a = (await sql("select public.pick_all('test-gate') r"))[0].r.rows, z = (await sql("select public.pick_places('test-gate',$1,'zayed','{}','{}','','EGP',null,false,true) r", [Math.random().toString(16).slice(2).padEnd(64, 'a').slice(0, 64)]))[0].r.restaurants; return [a, z].map(x => x.some(y => y.slug === slug)); };
  assert.equal((await fetch(B + '/api/menu?r=' + slug).then(r => r.json())).state, 'live'); assert.deepEqual(await listed(), [false, false]);
  await p.getByText('قول مكانك').click(); await p.getByRole('heading', { name: 'المطعم في أنهي منطقة؟' }).waitFor(); await shot(p, '9-zone'); await p.getByPlaceholder('اكتب اسم المنطقة، زي زايد').fill('زايد'); await p.locator('.towns button').first().click();
  await p.getByRole('heading', { name: 'الزبون بياخد الأكل إزاي؟' }).waitFor(); await p.getByLabel('بتوصّل لحد عنده').check(); await p.getByRole('button', { name: 'التالي' }).click(); await p.getByText('اكتب بتوصّل لحد كام كيلو.').waitFor(); await shot(p, '10-how'); await p.getByLabel('بتوصّل لحد كام كيلو؟').fill('20'); await p.getByRole('button', { name: 'التالي' }).click();
  await p.getByText('الرقم ده هيظهر للناس').waitFor(); await shot(p, '11-phone'); await p.getByLabel('رقم واتساب').fill('01012345678'); await p.getByRole('button', { name: 'خلّصت' }).click(); await p.getByRole('heading', { name: 'كود المنيو' }).or(p.getByRole('heading', { name: 'المنيو طلع' })).waitFor();
  const r = await rest('مطعم المكان'); assert.equal(r.cloud, true, 'delivery only is understood by itself'); assert.equal(r.listed, true); assert.equal(r.order_contact, '201012345678'); assert.ok(r.delivers.length > 1); assert.deepEqual(await listed(), [true, true]); assert.equal(await p.getByText('قول مكانك').count(), 0); await p.context().close();
});
test('8. the owner comes back: straight to the menu, one button when something changed, one list for the rest', async () => {
  const p = await phone(); await p.goto(B + '/menu/app'); await enter(p, 'one@test.com'); await p.getByRole('heading', { name: 'مطعم الفحم' }).waitFor(); await shot(p, '12-board'); assert.equal(await wide(p), 0); assert.equal(await p.getByText('مطاعمي').count(), 0);
  const pub = p.getByRole('button', { name: 'انشر التعديلات' }); assert.equal(await pub.isVisible(), false); await p.locator('.ln .pc').first().fill('111'); await pub.click(); await p.getByText('اتنشر').waitFor(); assert.equal((await rest('مطعم الفحم')).menu[0].items[0].price, 111); await p.waitForTimeout(400); assert.equal(await pub.isVisible(), false);
  await p.getByRole('button', { name: 'الوصف والباقي' }).first().click(); await p.getByText('نوعه ويكفّي كام وفيه إيه').click(); await shot(p, '13-item'); await p.getByRole('button', { name: 'المكونات صح' }).click(); await p.getByRole('button', { name: 'نزّل الصنف' }).first().click(); await pub.click(); await p.waitForTimeout(700);
  const it = (await rest('مطعم الفحم')).menu[0].items; assert.equal(it[1].name, 'كفتة على الفحم'); assert.equal(it[1].auto, undefined, 'confirmed by the owner'); assert.equal(it[0].auto, true, 'the others stay an estimate');
  await p.getByRole('button', { name: 'القايمة' }).click(); await shot(p, '14-list'); for (const n of ['الإشعارات', 'حسابي']) assert.ok(await p.locator('#nav').getByText(n).isVisible()); assert.ok(await p.getByRole('button', { name: 'خروج' }).isVisible());
  await p.locator('#nav').getByText('حسابي').click(); await p.getByRole('link', { name: 'أضف مطعم' }).waitFor(); await p.goto(B + '/menu/app#/r/alfhm/info'); await p.getByRole('heading', { name: 'بيانات المطعم' }).waitFor(); await shot(p, '15-info'); assert.equal(await wide(p), 0); await p.context().close();
});
test('9. the address can change until the code is printed or shared, and never after', async () => {
  const p = await phone(); await p.goto(B + '/menu/app'); await enter(p, 'two@test.com'); await p.getByRole('link', { name: 'بيانات المطعم' }).click(); await p.getByLabel('رابط المنيو').fill('pasta-7'); await p.getByRole('button', { name: 'غيّر الرابط' }).click(); await p.getByText('الرابط اتغيّر').waitFor(); assert.equal((await rest('Pasta Home')).slug, 'pasta-7');
  await p.goto(B + '/menu/app#/r/pasta-7/qr'); await p.getByRole('button', { name: 'انسخ اللينك' }).click(); await p.getByText('اللينك اتنسخ').waitFor(); assert.equal(await p.evaluate(() => navigator.clipboard.readText()), B + '/menu/m/pasta-7'); await p.waitForTimeout(300); assert.equal((await rest('Pasta Home')).slug_open, false);
  await p.goto(B + '/menu/app#/r/pasta-7/info'); await p.getByText('الرابط ثابت').waitFor(); assert.equal(await p.getByRole('button', { name: 'غيّر الرابط' }).count(), 0);
  await p.goto(B + '/menu/app#/r/pasta-7/qr'); await p.evaluate(() => { window.print = () => { window.printed = document.getElementById('print').innerHTML.length; }; }); await p.getByRole('button', { name: 'اطبعه' }).click(); await shot(p, '16-print'); await p.getByRole('button', { name: /كروت ترابيزات/ }).click(); await p.waitForFunction(() => window.printed > 1000); await p.context().close();
});
test('10. menus made before: open, edited and kept as they were', async () => {
  const [u] = await sql("insert into auth.users(email) values('old@test.com') returning id"); await sql("insert into public.restaurants(owner_id,canonical_email,slug,name,phone,menu,item_count,zone,service,order_contact,delivers,listed) values($1,'old@test.com','old-one','القديم','201000000001',$2,3,'zayed','{dine}','19019','{}',true)", [u.id, JSON.stringify([{ name: 'ساندوتشات', items: [1, 2, 3].map(n => ({ id: 'id' + n, name: 'ساندوتش ' + n, desc: 'عيش بلدي', price: n * 10, kind: 'main', serves: 1, contains: ['قمح'] })) }])]);
  const p = await phone(); await p.goto(B + '/menu/m/old-one'); await p.getByText('ساندوتش 1').waitFor(); await p.goto(B + '/menu/app'); await enter(p, 'old@test.com'); await p.getByRole('heading', { name: 'القديم' }).waitFor(); await p.locator('.ln .pc').first().fill('12.5'); await p.getByRole('button', { name: 'انشر التعديلات' }).click(); await p.getByText('اتنشر').waitFor();
  let r = await rest('القديم'); assert.equal(r.menu[0].items[0].price, 12.5); assert.equal(r.menu[0].items[0].id, 'id1'); assert.deepEqual(r.menu[0].items[0].contains, ['قمح']); assert.equal(r.menu[0].items[0].auto, undefined); assert.equal(r.menu[0].items[0].desc, 'عيش بلدي');
  await p.getByRole('link', { name: 'بيانات المطعم' }).click(); await p.getByLabel('جملة تحت الاسم').fill('أحلى ساندوتش'); await p.getByRole('button', { name: 'احفظ البيانات' }).click(); await p.getByText('البيانات اتحفظت').waitFor(); r = await rest('القديم'); assert.equal(r.tagline, 'أحلى ساندوتش'); assert.equal(r.phone, '201000000001'); assert.equal(r.zone, 'zayed'); assert.equal(r.order_contact, '19019'); assert.equal(r.slug, 'old-one'); await p.context().close();
});
test('11. the server: who may read photos, how many, and the old page\'s requests', async () => {
  const s = await post(F + '/functions/v1/send-code', { email: 'lim@test.com' }); assert.ok(s.ok); const v = await post(F + '/auth/v1/verify', { email: 'lim@test.com', token: await code('lim@test.com') }), A = { authorization: 'Bearer ' + v.access_token, 'content-type': 'text/plain' }, img = '/9j/' + 'A'.repeat(600); await ai({ menus: [paper] });
  assert.equal((await post(B + '/api/read-menu', img, { 'content-type': 'text/plain' })).status, 401); assert.equal((await post(B + '/api/read-menu', img, { ...A, origin: 'https://evil.example' })).status, 403); assert.equal((await post(B + '/api/read-menu', 'hello'.repeat(200), A)).error, 'bad_photo'); assert.equal((await post(B + '/api/read-menu', '/9j/' + 'A'.repeat(21e5), A)).status, 413);
  const all = await Promise.all(Array.from({ length: 16 }, () => post(B + '/api/read-menu', img, A))); assert.equal(all.filter(x => x.sections).length, 12, 'twelve a day, also when they come together'); assert.equal(all.filter(x => x.error === 'limited').length, 4);
  await sql("update private.photo_use set n=150 where who='*'"); await sql("delete from private.photo_use where who='lim@test.com'"); assert.equal((await post(B + '/api/read-menu', img, A)).error, 'full'); await sql("update private.photo_use set n=0 where who='*'");
  const J = { authorization: A.authorization }; await sql('delete from private.creations'); assert.equal((await post(B + '/api/restaurant', { name: 'قديم الصفحة', phone: '01099999999', slug: 'from-old', zone: 'zayed' }, J)).error, 'need_service'); assert.equal((await post(B + '/api/restaurant', { name: 'قديم الصفحة', phone: '01099999999', slug: 'from-old', service: ['dine'] }, J)).error, 'need_zone');
  assert.ok((await post(B + '/api/restaurant', { name: 'قديم الصفحة', phone: '01099999999', slug: 'from-old', zone: 'zayed', service: ['dine'], listed: true }, J)).id); const r = await rest('قديم الصفحة'); assert.equal(r.slug_open, false); assert.equal(r.listed, true);
  assert.equal((await post(B + '/api/restaurant', { name: 'سرقة رقم', phone: '201000000001', slug: 'steal-it' }, J)).error, 'phone_taken');
});
const FILL = `fill${Date.now()}@test.com`;
test('12. every dish is filled by itself: typed, pasted or read from a photo, and what the owner chose stays', async () => {
  await ai({}); const p = await phone(), info = n => p.locator('.ln', { has: p.locator(`.nm`) }).nth(n).locator('.ln-i');
  // the very first menu has no restaurant yet: the guess is there at once, and the AI goes over it after publishing
  await begin(p, 'مطعم الملى'); await p.getByRole('button', { name: 'الصقه مكتوب' }).click(); await p.getByText('اللي بين القوسين ( ) بيبقى الوصف').waitFor(); await shot(p, '9-paste');
  await p.getByLabel('المنيو مكتوب').fill('مشويات\nكفتة على الفحم (لحم ضاني متبل ومشوي) 260\nشيش طاووق )ربع كيلو( 130\nمشروبات\nشاي 10'); await p.getByRole('button', { name: 'رتّبه' }).click(); await p.getByRole('heading', { name: 'راجع الأسعار' }).waitFor();
  assert.equal(await info(0).textContent(), 'طبق رئيسي، يكفّي 1، فيه لحمة'); assert.match(await info(2).textContent(), /^مشروب، يكفّي 1/); await shot(p, '10-filled'); assert.equal(await wide(p), 0);
  await p.getByRole('button', { name: 'انشر المنيو' }).click(); await enter(p, FILL); await p.getByRole('heading', { name: 'المنيو طلع' }).waitFor(); let m = (await rest('مطعم الملى')).menu; assert.equal(m[0].items[0].desc, 'لحم ضاني متبل ومشوي'); assert.equal(m[0].items[1].desc, 'ربع كيلو');
  for (let i = 0; i < 40 && (await rest('مطعم الملى')).menu[1].items[0].serves !== 2; i++) await new Promise(r => setTimeout(r, 100)); assert.equal((await rest('مطعم الملى')).menu[1].items[0].serves, 2);
  // one dish typed in the menu that is already out
  await p.getByRole('link', { name: 'عدّل المنيو' }).click(); await p.locator('.lcat').nth(0).getByRole('button', { name: '+ صنف' }).click(); await p.keyboard.type('كبدة إسكندراني'); await p.keyboard.press('Enter'); assert.match(await info(2).textContent(), /^طبق رئيسي، يكفّي 1/); await p.keyboard.type('90');
  await p.waitForFunction(() => document.querySelectorAll('.ln-i')[2]?.textContent === 'طبق رئيسي، يكفّي 2، فيه لحمة', null, { timeout: 9000 }); await p.locator('.ln').nth(2).locator('.xp').click(); await p.getByText('نوعه ويكفّي كام وفيه إيه').click(); assert.equal(await p.locator('.k').inputValue(), 'main'); await shot(p, '11-typed');
  // the owner says it is a side dish: a new description fills the rest again and leaves that
  await p.locator('.k').selectOption('side'); assert.match(await info(2).textContent(), /^طبق جانبي/); await p.locator('.ln .desc').fill('مع عيش'); await p.locator('.ln .desc').blur(); await p.waitForTimeout(5200); assert.match(await info(2).textContent(), /^طبق جانبي، يكفّي 2/);
  // pasted into it: the AI is asked at once
  await p.getByRole('button', { name: 'عندك أصناف مكتوبة؟ الصقها' }).click(); await p.getByLabel('الأصناف مكتوبة').fill('حلو\nأم علي (بالمكسرات) 45'); await p.getByRole('button', { name: 'رتّبها' }).click(); await p.getByText('الذكاء الاصطناعي ملى بيانات الأصناف').waitFor(); await shot(p, '12-pasted');
  await p.getByRole('button', { name: 'انشر التعديلات' }).click(); await p.getByText('اتنشر', { exact: true }).waitFor(); m = (await rest('مطعم الملى')).menu; assert.equal(m[0].items[2].kind, 'side'); assert.deepEqual([m[2].items[0].desc, m[2].items[0].serves, m[2].items[0].auto], ['بالمكسرات', 2, true]); assert.ok(!JSON.stringify(m).includes('_g') && !JSON.stringify(m).includes('_ai'));
  // a second menu from a photo: filled on the review page itself
  await ai({ menus: [paper] }); await sql('delete from private.creations'); await p.goto(B + '/menu/app#/start'); await p.getByLabel('اسم المطعم').first().fill('مطعم تاني للملى'); await snap(p, [photo]); await p.getByRole('heading', { name: 'راجع الأسعار' }).waitFor(); await p.waitForFunction(() => { const a = [...document.querySelectorAll('.ln-i')].filter(x => x.textContent); return a.length === 20 && a.every(x => /^طبق رئيسي، يكفّي \d+، فيه لحمة/.test(x.textContent)); }); await shot(p, '13-photo');
  // the AI is away: the guess stays and nothing stops
  await ai({ down: true }); await p.getByRole('button', { name: 'انشر المنيو' }).click(); await p.getByRole('heading', { name: 'المنيو طلع' }).waitFor(); assert.ok(!(await p.evaluate(() => Object.keys(localStorage).some(k => /new$/.test(k))))); await ai({}); await p.context().close();
});
test('13. the logo opens the main page of the menu, the signed-in one', async () => {
  const p = await phone(); await p.goto(B + '/menu/app'); await enter(p, FILL); await p.getByRole('heading', { name: 'مطاعمي' }).waitFor(); await p.locator('.logo:visible').first().click(); await p.waitForURL('**/menu/matam'); await p.getByText('أهلًا بيك تاني').first().waitFor(); await shot(p, '14-home'); await p.context().close();
});
test('14. brackets of every shape are the description', async () => {
  const { parseMenu } = await import('../../menu/assets/paste.js'), one = t => { const i = parseMenu('مشويات\n' + t)[0].items[0]; return [i.name, i.desc, i.price]; };
  for (const t of ['كفتة (لحم ضاني متبل) 260', 'كفتة 260 (لحم ضاني متبل)', 'كفتة )لحم ضاني متبل( 260', 'كفتة [لحم ضاني متبل] - 260 جنيه', 'كفتة (لحم ضاني متبل 260', 'كفتة: لحم ضاني متبل 260', 'كفتة - لحم ضاني متبل - 260', '| كفتة | لحم ضاني متبل | 260 |', 'كفتة\tلحم ضاني متبل\t٢٦٠', 'كفتة 260\n(لحم ضاني متبل)']) assert.deepEqual(one(t), ['كفتة', 'لحم ضاني متبل', 260], t);
  assert.deepEqual(one('شيش طاووق: 130'), ['شيش طاووق', '', 130]); assert.deepEqual(one('شاي (15)'), ['شاي', '', 15]); assert.deepEqual(one('بيبسي - كانز 20'), ['بيبسي - كانز', '', 20]); assert.deepEqual(one('| الصنف | الوصف | السعر |\n|---|---|---|\n| كفتة | لحم | 260 |'), ['كفتة', 'لحم', 260]);
  const { tidy } = await import('../server/photo.js'); assert.deepEqual(tidy({ sections: [{ name: 'م', items: [{ name: 'كفتة (لحم ضاني متبل ومشوي)', price: '260', sure: 1 }, { name: 'شاي (كبير)', price: '15', sure: 1 }] }] })[0].items, [{ name: 'كفتة', desc: 'لحم ضاني متبل ومشوي', price: 260 }, { name: 'شاي (كبير)', desc: '', price: 15 }]);
});
test('no page made an error', () => assert.deepEqual(errors, []));
