// The owner: the card is made in make.js, then three things here: the customers, the cashier's link, the settings.
import { HOME } from './config.js';
import { el, $, call, ask, toast, cardView, qrSvg, stampsWord, store, watchErrors } from './kit.js';
import { desk, copy, field, SAY as DESK } from './desk.js';
import { maker, fields, preview, KINDS } from './make.js';
import { mountAuth, bearer, hasSession, db } from './auth.js';
import { save as print } from './print.js';
import { studio } from './admin.js';

watchErrors('owner');
const root = $('#own'), ADMIN = /^\/card\/admin/.test(location.pathname); // the studio's page: its own panel, and any shop opened from it with these same tools
const SAY = { ...DESK, bad_name: 'اسم المحل من حرفين لـ 40 حرف.', bad_reward: 'اكتب الهدية، من حرفين لـ 50 حرف.', suspended: 'الكارت ده موقوف من مطل ستوديو. كلّمنا.', banned: 'الحساب ده موقوف. كلّم مطل ستوديو.', forbidden: 'الصفحة دي للإدارة بس.', bad_admin: 'الكود غلط.', owner_blocked: 'صاحب المحل موقوف. شغّل حسابه الأول.', admin_ban: 'مينفعش توقّف أدمن.', not_yours: 'المحل ده مش موجود.', bad_request: 'فيه خانة محتاجة مراجعة.' };
const say = e => SAY[e] || SAY.busy;
let me, shop, key; // key: the open panel's. It lives in this page only, so every visit to /card/admin asks for the code again
async function api(path, body) { const r = await call('o/' + path, key ? { ...body, admin: key } : body, await bearer().catch(() => '')); if (r.error === 'not_signed_in') { signIn(); return { error: 'not_signed_in' }; } if (r.error === 'locked' && ADMIN) codePage(); return r; }
const top = kid => $('#nav').replaceChildren(kid), homeLink = () => el('a', { class: 'btn line', href: '/card' }, 'الرئيسية');

function signIn() { const box = el('div', { class: 'auth' }); mine.quiet(el('section', { class: 'enter box' }, el('h1', {}, ADMIN ? 'ادخل للإدارة' : 'ادخل لمحلك'), box)); top(homeLink()); mountAuth(box, load, 'اكتب إيميلك ونبعتلك كود'); }
async function load() {
  root.replaceChildren(el('p', { class: 'wait', role: 'status' }, 'ثانية…')); const r = await api('me');
  if (r.error === 'not_signed_in') return; if (r.error) return root.replaceChildren(el('section', { class: 'wait' }, el('p', {}, say(r.error)), el('button', { class: 'btn', onclick: load }, 'جرّب تاني')));
  me = r; if (ADMIN) return me.admin ? codePage() : mine.quiet(el('section', { class: 'wait' }, el('p', {}, 'الصفحة دي للإدارة بس.'), el('a', { class: 'btn', href: '/card/app' }, 'افتح محلك')));
  const last = store.get('shop'); shop = r.shops.find(s => s.id === last) || r.shops[0]; const at = location.hash.slice(1); if (at) history.replaceState(history.state, '', location.pathname);
  if (!shop) return make(); store.set('shop', shop.id); if (at === 'ready') return ready(); if (at === 'new' && me.can_create) return make(true);
  mine.go(at === 'cashier' || at === 'settings' ? at : 'people');
  if (at === 'add') mine.add(); else if (/^c\d/.test(at)) { const x = await api('person', { shop: shop.id, code: at.slice(1) }); x.error ? toast(say(x.error)) : mine.person(x.card, x.token); }
}

// ===== the studio's code: before anything of the panel is shown =====
function codePage() {
  key = null; board.shut(); const input = el('input', { class: 'in', id: 'ac', type: 'password', inputmode: 'numeric', autocomplete: 'off', maxlength: 12 }), msg = el('p', { class: 'msg', role: 'status' }), btn = el('button', { class: 'btn big' }, 'افتح');
  mine.quiet(el('form', { class: 'enter box', novalidate: true, onsubmit: async e => {
    e.preventDefault(); if (!input.value.trim()) return input.focus(); btn.disabled = true; msg.textContent = ''; const r = await call('a/open', { code: input.value }, await bearer().catch(() => '')); btn.disabled = false;
    if (r.error === 'not_signed_in') return signIn(); if (r.error) { msg.textContent = say(r.error); input.value = ''; return input.focus(); } key = r.key; board.route();
  } }, el('h1', {}, 'كود الإدارة'), field('اكتب الكود عشان الصفحة تفتح', input), btn, msg)); top(homeLink()); input.focus();
}

// ===== a card in two steps =====
async function make(more) {
  const box = maker(s => { me.shops.push(shop = s); me.can_create = me.shops.length < me.max; ready(); }); if (more) box.dataset.more = 1;
  mine.quiet(el('div', { class: 'made' }, el('h1', {}, 'اعمل كارت لمحلك'), box)); top(more ? el('button', { class: 'btn line', type: 'button', onclick: () => mine.go('settings') }, 'رجوع') : homeLink());
  if (!more) { const n = (await api('menu-name', {})).name; if (box.isConnected) box.fill(n); }
}
function ready() {
  mine.quiet(el('div', { class: 'made' }, el('h1', {}, 'الكارت جاهز'), cardView(shop, { no: 'see', stamps: 0, goal: shop.goal, reward: shop.reward, status: 'active' }).root,
    printer('counter', 'اطبع كود الكاونتر', 'btn big'), el('button', { class: 'btn big deep', type: 'button', onclick: () => { mine.go('people'); mine.add(); } }, 'ضيف أول زبون')));
}

const url = kind => `${HOME}/${kind}/${shop.slug}`, show = u => u.replace(/^https?:\/\//, '');
const printer = (kind, label, cls = 'btn line') => { const b = el('button', { class: cls, type: 'button', onclick: async () => { b.disabled = true; b.textContent = 'بنجهّز الملف…'; try { await print(shop, kind); toast('الملف نزل على جهازك. افتحه واطبعه.'); } catch { toast('الملف ما اتعملش. جرّب تاني.'); } b.disabled = false; b.textContent = label; } }, label); return b; };
const link = (title, u, done) => el('li', {}, el('div', {}, el('b', {}, title), el('a', { href: u, target: '_blank', dir: 'ltr' }, show(u))), copy(u, done));
const when = t => { const d = new Date(t), today = new Date().toDateString() === d.toDateString(); return d.toLocaleString('ar-EG-u-nu-latn', today ? { hour: 'numeric', minute: '2-digit' } : { day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit' }); };

// ===== settings: everything that is not needed every day =====
// the cashier's number stays in sight here, and is never sent to the cashier's page
const pinBox = () => { const f = shop.staff[0]; return el('div', { class: 'pin' }, el('span', {}, 'كود الكاشير', el('small', {}, f.status === 'stopped' ? 'واقف، محدش يقدر يدخل بيه' : 'ظاهر ليك انت بس')), f.pin ? [el('b', {}, f.pin), copy(f.pin, 'كود الكاشير اتنسخ.')] : el('button', { class: 'btn line', onclick: () => code('pin') }, 'اعمل كود جديد عشان يظهر هنا')); };
const act = (t, f, why) => el('button', { type: 'button', onclick: f }, el('b', {}, t), why && el('small', {}, why));
async function pause() {
  const on = shop.status === 'active'; if (on && !await ask({ title: 'توقّف المحل؟', text: 'الزباين والكاشير مش هيقدروا يفتحوا لحد ما تشغّله تاني. الأختام مش بتضيع.', yes: 'وقّف' })) return;
  const r = await api('pause', { shop: shop.id, on }); if (r.error) return toast(say(r.error)); swap(r.shop); mine.go('settings');
}
const settings = () => mine.draw(el('div', { class: 'one-page' }, el('h1', {}, shop.name), el('div', { class: 'acts sheet' }, act('اطبع كود الكاونتر', paper, 'الزبون يمسحه ويفتح كارت'), act('تعديل الكارت', edit, 'الاسم واللون والأختام والهدية'), act('سجل الأحداث', () => log(), 'مين عمل إيه وإمتى'),
    shop.status !== 'suspended' && act(shop.status === 'paused' ? 'شغّل المحل' : 'وقّف المحل', pause, shop.status === 'paused' ? 'الكروت ترجع تشتغل' : 'الكروت تقف مؤقتًا والأختام محفوظة'), me.can_create && act('محل جديد', () => make(true)), me.admin && !ADMIN && act('إدارة مطل', () => { location.href = '/card/admin'; }, 'كل المحلات والعملاء')),
  el('div', { class: 'foot' }, el('bdi', {}, me.email), el('button', { class: 'txt', onclick: async () => { mine.stop(); await (await db()).auth.signOut({ scope: 'local' }).catch(() => {}); signIn(); } }, 'اخرج'))));
// ===== the cashier: one link to send and one number to say. The link opens the customers page and nothing more, and never works without the number =====
async function code(what) {
  const f = shop.staff[0], Q = { pin: ['تعمل كود جديد؟', 'الكود القديم هيقف، واللي فاتح الصفحة هيخرج منها.', 'اعمل كود جديد'], stop: ['توقّف كود الكاشير؟', 'محدش هيقدر يدخل بيه لحد ما تشغّله تاني.', 'وقّف'] }[what];
  if (Q && !await ask({ title: Q[0], text: Q[1], yes: Q[2] })) return;
  const r = await api('staff', { shop: shop.id, staff: f.id, do: what }); if (r.error) return toast(say(r.error)); Object.assign(f, r.staff); mine.go('cashier'); if (what === 'pin') toast('الكود اتغير، والقديم وقف.'); if (what === 'stop') toast('الكود وقف، وأي حد فاتح الصفحة خرج.');
}
function cashier() {
  const u = url('s'), qr = el('div', { class: 'made-qr' }), f = shop.staff[0]; if (window.qrcode) qr.innerHTML = qrSvg(u);
  mine.draw(el('section', { class: 'box one-page' }, el('h1', {}, 'الكاشير'), el('p', {}, 'ابعت الرابط ده للكاشير وقوله الكود. هتفتح عنده صفحة الزباين بس، من غير الإعدادات.'),
    el('ul', { class: 'lines' }, el('li', {}, el('div', {}, el('b', {}, 'رابط الكاشير'), el('a', { href: u, target: '_blank', dir: 'ltr' }, show(u))), el('span', { class: 'shops', style: 'margin:0' }, copy(u, 'رابط الكاشير اتنسخ.'), el('a', { class: 'btn line', target: '_blank', rel: 'noopener', href: 'https://wa.me/?text=' + encodeURIComponent(`صفحة الكاشير في ${shop.name}:\n${u}`) }, 'واتساب')))),
    pinBox(), el('div', { class: 'go' }, f.pin && el('button', { class: 'btn line', type: 'button', onclick: () => code('pin') }, 'كود جديد'), f.status === 'active' ? el('button', { class: 'btn line', type: 'button', onclick: () => code('stop') }, 'وقّف الكود') : el('button', { class: 'btn line', type: 'button', onclick: () => code('start') }, 'شغّل الكود')),
    qr, el('p', { class: 'sub' }, 'أو خليه يمسح الصورة دي بموبايله.')));
}
const mine = desk({
  root, say, shop: () => shop, send: (path, body) => api(path, { shop: shop.id, ...body }), nav: () => ADMIN ? el('a', { class: 'btn line', href: '#shops' }, 'الإدارة') : homeLink(), extra: [['cashier', 'الكاشير', cashier], ['settings', 'إعدادات', settings]],
  above: () => [ADMIN && el('p', { class: 'state' }, 'انت فاتح ', el('b', {}, el('bdi', {}, shop.name)), ' من الإدارة. صاحبه: ', el('bdi', {}, shop.email)), me.shops.length > 1 && el('div', { class: 'shops kinds' }, me.shops.map(s => el('button', { 'aria-pressed': String(s === shop), onclick: () => { shop = s; store.set('shop', s.id); mine.go(); } }, s.name))),
    shop.status === 'paused' && el('p', { class: 'state' }, 'المحل واقف: الزباين والكاشير مش هيقدروا يفتحوا. الأختام محفوظة.'), shop.status === 'suspended' && el('p', { class: 'state' }, ADMIN ? 'المحل ده موقوف من الإدارة.' : SAY.suspended)],
});
const page = mine.page, swap = s => { s.email = shop.email; me.shops[me.shops.findIndex(x => x.id === s.id)] = shop = s; };

// ===== the log: who did what, this shop only =====
const DID = { stamp: e => stampsWord(e.count) + ' لـ ', undo: e => 'إلغاء ' + stampsWord(e.count) + ' من كارت ', reward: () => 'تسليم الهدية لـ ', new: () => 'كارت جديد لـ ', in: () => 'دخول صفحة الكاشير', out: () => 'خروج من صفحة الكاشير', shop: () => 'إنشاء المحل', edit: () => 'تعديل الكارت', code: () => 'كود كاشير جديد', stop: () => 'إيقاف كود الكاشير', start: () => 'تشغيل كود الكاشير', pause: () => 'إيقاف المحل', resume: () => 'تشغيل المحل', take: () => 'شال ختم من ', zero: () => 'بدأ من الأول لـ ', gone: () => 'مسح ', back: () => 'رجّع ' };
function line(e, again) {
  const more = [when(e.at), e.till && 'كاشير', e.undone && 'اتلغى', e.note].filter(Boolean).join('، ');
  return el('li', {}, el('div', { class: 'ev' }, el('span', { class: e.undone ? 'un' : '' }, el('b', {}, el('bdi', {}, e.who || 'مش معروف')), ': ', (DID[e.kind] || (() => e.kind))(e), e.card && [el('bdi', {}, e.customer || 'زبون من غير اسم'), ` (${e.card})`]), el('small', {}, more)), e.can_back && el('button', { class: 'btn line', type: 'button', onclick: async b => { b.target.disabled = true; const r = await api('back', { shop: shop.id, event: e.id }); if (r.error) { b.target.disabled = false; return toast(say(r.error)); } toast('الزبون رجع بأختامه.'); again(); } }, 'رجّعه'));
}
async function log(who = '') {
  const box = el('div', { class: 'log' }), more = el('button', { class: 'btn line', hidden: true }, 'أقدم'), msg = el('p', { class: 'msg', role: 'status' }, 'ثانية…'), pick = el('select', { class: 'in', id: 'lw', onchange: () => log(pick.value) }, el('option', { value: '' }, 'كل الناس')); let last = null, day = '', ul;
  page(el('section', { class: 'box one-page' }, el('h1', {}, 'سجل الأحداث'), el('p', {}, 'مين عمل إيه وإمتى في ', el('bdi', {}, shop.name), '.'), el('div', { class: 'field' }, el('label', { for: 'lw' }, 'اعرض حركات'), pick), box, msg, more));
  const load = async () => {
    more.disabled = true; const r = await api('history', { shop: shop.id, before: last, who }); if (!box.isConnected) return; more.disabled = false; msg.textContent = r.error ? say(r.error) : ''; if (r.error) { more.hidden = false; more.textContent = 'جرّب تاني'; return; }
    more.textContent = 'أقدم'; if (last === null) { pick.append(...r.people.map(n => el('option', { value: n }, n))); pick.value = who; if (!r.events.length) msg.textContent = 'مفيش حركات لسه.'; }
    for (const e of r.events) { const d = new Date(e.at).toLocaleDateString('ar-EG-u-nu-latn', { weekday: 'long', day: 'numeric', month: 'long' }); if (d !== day) { day = d; box.append(el('h2', {}, d), ul = el('ul', { class: 'lines' })); } ul.append(line(e, () => log(who))); last = e.id; }
    more.hidden = r.events.length < 40;
  };
  more.onclick = load; load();
}

function edit() {
  const d = { name: shop.name, kind: shop.kind, color: shop.color, stamp: shop.stamp, logo: shop.logo, goal: shop.goal, reward: shop.reward, cooldown: shop.cooldown, max: shop.max }, note = el('p', { class: 'state', hidden: true }, 'الكروت اللي بدأت هتكمل بالشروط القديمة. الجديد للكروت الجديدة بس.');
  const [card, draw] = preview(d), f = fields(d, k => { if (k === 'kind') { d.stamp = KINDS[d.kind][1]; form.querySelectorAll('[name=stamp]').forEach(i => { i.checked = i.value === d.stamp; }); } draw(); note.hidden = d.goal === shop.goal && d.reward.trim() === shop.reward; }), msg = el('p', { class: 'msg', role: 'status' }), btn = el('button', { class: 'btn' }, 'احفظ');
  const sel = (id, label, items, now, set, hint) => field(label, el('select', { class: 'in', id, onchange: e => set(+e.target.value) }, items.map(([v, t]) => el('option', { value: v, selected: v === now }, t))), hint);
  const waits = [[0, 'من غير انتظار'], [30, 'نص ساعة'], [60, 'ساعة'], [120, 'ساعتين'], [240, '4 ساعات'], [720, '12 ساعة'], [1440, 'يوم كامل']];
  const form = el('form', { novalidate: true, onsubmit: async e => { e.preventDefault(); btn.disabled = true; msg.textContent = ''; const r = await api('save', { shop: shop.id, ...d }); btn.disabled = false; if (r.error) { msg.textContent = say(r.error); return; } swap(r.shop); mine.go('settings'); toast('اتحفظ.'); } }, el('h1', {}, 'تعديل الكارت'), f.name(), f.kind(), f.color(), f.stamp(), f.logo(), f.goal(), f.reward('زي: قهوة مجانًا، أو غسلة قميصين هدية.'), note,
    sel('f-cool', 'الوقت بين زيارة والتانية لنفس الزبون', waits, d.cooldown, v => d.cooldown = v), sel('f-max', 'أقصى أختام في الزيارة الواحدة', Array.from({ length: 12 }, (_, i) => [i + 1, stampsWord(i + 1)]), d.max, v => d.max = v, 'لو الزبون اشترى 3 قهوة، افتح كارته ودوس "زوّد ختم" 3 مرات.'), msg, el('div', { class: 'go' }, btn));
  page(el('div', { class: 'make' }, form, el('div', { class: 'see', 'aria-hidden': 'true' }, card)));
}
const paper = () => page(el('section', { class: 'box one-page' }, el('h1', {}, 'اطبع الكود'), el('p', {}, 'الكود ده بيفتح كارت جديد بس. محدش يقدر يختم بيه لنفسه.'), el('div', { class: 'go' }, printer('counter', 'كارت A5 للكاونتر', 'btn'), printer('poster', 'بوستر A4 للحيطة')), el('ul', { class: 'lines' }, link('رابط فتح كارت جديد', url('c'), 'لينك الكارت اتنسخ.'))));

const board = ADMIN && studio({
  mine, say, line, when, top, home: homeLink, api: async (path, body) => { const r = await call('a/' + path, { ...body, admin: key }, await bearer().catch(() => '')); if (r.error === 'not_signed_in') signIn(); if (r.error === 'locked') codePage(); return r; }, key: () => key,
  open: async (r, code) => { shop = { ...r.shop, email: r.email }; me.shops = [shop]; me.can_create = false; mine.go('people'); if (code) { const x = await api('person', { shop: shop.id, code }); x.error ? toast(say(x.error)) : mine.person(x.card, x.token); } },
});
hasSession() ? load() : signIn();
