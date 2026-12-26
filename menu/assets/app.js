import { BASE, HOME, API, STUDIO, KEY } from './base.js';
import { el, renderMenu } from './render.js';
import { db, mountAuth } from './auth.js';
import { qrSVG, posterSVG, cardsSVG } from './poster.js';
import { ask, askLogout, avatar, svg, I } from './ui.js';
import { adminPage, noteCard, KIND } from './admin.js';
import { step } from './kefak-form.js';
import { NAME, KINDS, SPICY, TAGS, NONE, missing } from './kefak-config.js';
import { placeFields } from './place-form.js';
import { parseMenu } from './paste.js';
import { guess } from './guess.js';

const $ = id => document.getElementById(id), app = $('app'), rail = $('rail');
let me, r, menu, dirty = false, tab = 'menu', refresh = () => {};

const ERR = {
  quota: 'الحساب ده وصل للحد المسموح من المطاعم. محتاج أكتر؟ كلّم مطل استوديو.', too_many: 'اتعمل مطاعم كتير من نفس الشبكة النهارده. جرّب بكرة.',
  phone_taken: 'الرقم ده متسجل لمطعم تاني. اكتب رقم مطعمك.', bad_phone: 'رقم التليفون مش مظبوط. اكتبه كامل بكود البلد.', slug_taken: 'الرابط ده محجوز. اختار غيره.',
  no_links: 'مينفعش تكتب روابط في الأسماء أو الوصف.', conflict: 'المنيو اتعدّل من جهاز تاني. حدّث الصفحة عشان تشوف آخر نسخة، وبعدها عدّل.',
  too_many_items: 'وصلت للحد الأقصى للأصناف.', too_many_categories: 'وصلت للحد الأقصى للأقسام.', bad_menu: 'فيه صنف اسمه أو سعره ناقص.', not_signed_in: 'جلستك خلصت. سجّل دخول تاني.', not_yours: 'المطعم ده مش على حسابك.', suspended: 'المطعم ده متوقف من الإدارة، فمينفعش تمسحه. كلّم مطل استوديو.', forbidden: 'مش مسموح.', banned: 'حسابك محظور من إدارة الموقع.',
  need_radius: 'اكتب بتوصّل لحد كام كيلو.', need_zone: 'اختار منطقة المطعم من القايمة.', need_service: 'اختار بتقدّم الأكل إزاي، واحدة على الأقل.', bad_map: 'لينك الخريطة لازم يكون من Google Maps ويبدأ بـ https://', place_phone: 'الرقم في العنوان ليه خانة لوحده تحت.', slug_locked: 'المنيو اتنشر، فالرابط اتقفل عشان الكود المطبوع يفضل شغال.', gone: 'مدة الرجوع خلصت، والمطعم اتمسح نهائي.',
  bad_contact: 'رقم أو لينك الطلب مش مظبوط. اكتب رقم، أو لينك كامل بيبدأ بـ https://',
  admin_ban: 'مينفعش تحظر أدمن.', no_client: 'مفيش عميل بالإيميل ده.', bad_limit: 'الأرقام مش مظبوطة. المطاعم من 0 لـ 50، والأكواد من 1 لـ 20.', bad_notice: 'راجع العنوان، ومتزودش الكلام عن 600 حرف.',
};
async function call(fn, args) {
  const { data, error } = await (await db()).rpc(fn, args);
  if (error) { const e = new Error(ERR[error.message] || 'الطلب ما وصلش. راجع الإنترنت وجرّب تاني.'); e.code = error.message; throw e; }
  return data;
}
// name, place and service go through the site's own server, so the place is checked against the same list the diner sees
async function saveInfo(b) {
  const { data } = await (await db()).auth.getSession(); let j;
  try { j = await (await fetch(API + '/api/restaurant', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + data.session?.access_token }, body: JSON.stringify(b) })).json(); } catch { j = { error: 'net' }; }
  if (j.error) { const e = new Error(ERR[j.error] || 'البيانات ما وصلتش. راجع الإنترنت وجرّب تاني.'); e.code = j.error; throw e; }
  return j;
}
// unsaved items stay in this browser, one draft for each restaurant, until they are saved or refused
const draft = { key: id => KEY + 'draft:' + id, get: id => { try { return JSON.parse(localStorage[draft.key(id)]); } catch { return null; } }, drop: id => { try { localStorage.removeItem(draft.key(id)); } catch {} },
  put: () => { try { localStorage[draft.key(r.id)] = JSON.stringify({ rev: r.rev, base: JSON.stringify(r.menu), menu }); } catch {} } };
let tt; const toast = m => { const t = document.getElementById('toast'); t.textContent = m; t.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => t.classList.remove('on'), 3200); };
const icon = (k, label, onclick, disabled) => { const b = el('button', { class: 'ic', type: 'button', title: label, 'aria-label': label, disabled, onclick }); b.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${I[k]}"/></svg>`; return b; };
const url = () => `${HOME}/m/${r.slug}`;
const field = (label, input, hint) => el('label', { class: 'field' }, el('span', {}, label), input, hint && el('small', {}, hint));
const count = n => n === 1 ? 'صنف واحد' : n === 2 ? 'صنفين' : `${n} ${n < 11 ? 'أصناف' : 'صنف'}`;
const err = () => el('p', { class: 'msg', role: 'alert' });
const live = (x = r) => x.status === 'active' && x.item_count >= me.min_items;

/* ---------- entry ---------- */
async function load() {
  app.setAttribute('aria-busy', 'true');
  let s; try { s = (await (await db()).auth.getSession()).data.session; } catch {}
  if (!s) return signIn();
  try { me = await call('my_account'); }
  catch (e) {
    if (e.code === 'not_signed_in' || /jwt/i.test(e.code)) { await (await db()).auth.signOut({ scope: 'local' }); return signIn(); }
    return app.replaceChildren(el('div', { class: 'panel gate' }, el('h1', {}, 'اللوحة ما فتحتش'), el('p', {}, e.message), el('button', { class: 'btn', onclick: load }, 'جرّب تاني')));
  }
  if (me.banned) return bannedPage();
  seen = Date.now(); document.body.classList.add('signed'); rail.hidden = false; route();
}
function signIn() {
  document.body.classList.remove('signed'); rail.hidden = true; app.removeAttribute('aria-busy'); me = r = null; shown = '';
  const a = el('div', { class: 'auth' });
  app.replaceChildren(el('div', { class: 'panel gate' }, el('h1', {}, 'ادخل على مطاعمك'), el('p', {}, 'اكتب نفس الإيميل اللي عملت بيه المنيو. لو أول مرة، هنعملك حساب بيه.'), a));
  mountAuth(a, { onDone: load });
}
function bannedPage() {
  document.body.classList.remove('signed'); rail.hidden = true; app.removeAttribute('aria-busy'); dirty = false; r = menu = null; shown = '';
  document.title = 'حسابك محظور | مطل منيو';
  app.replaceChildren(el('div', { class: 'panel gate' }, el('h1', {}, 'حسابك محظور'), el('p', {}, 'إدارة الموقع حظرت ', el('bdi', {}, me.email), '. مش هتقدر تعدّل مطاعمك، والمنيو بتاعها مش ظاهر للزباين.'), me.reason && el('p', { class: 'note' }, `السبب: ${me.reason}`),
    el('div', { class: 'acts-b' }, el('a', { class: 'btn', href: STUDIO, target: '_blank', rel: 'noopener' }, 'كلّم مطل استوديو'), el('button', { class: 'btn line', onclick: async () => { await (await db()).auth.signOut({ scope: 'local' }); location.href = BASE + '/matam'; } }, 'خروج'))));
}
// picks up what the studio changed while the page is open, without touching unsaved edits
let seen = 0;
async function sync() {
  if (!me || me.banned || document.hidden || Date.now() - seen < 45e3) return;
  seen = Date.now(); let n; try { n = await call('my_account'); } catch { return; }
  if (n.banned) { me = n; return bannedPage(); }
  if (r) n.restaurants = n.restaurants.map(x => x.id === r.id ? r : x);
  const was = JSON.stringify([me.notices, me.removed]); me = n;
  if (was === JSON.stringify([n.notices, n.removed])) return;
  const page = location.hash.replace(/^#\/?/, '').split('/')[0]; if (!page || page === 'inbox') route(); else drawRail(at);
}
setInterval(sync, 6e4); document.addEventListener('visibilitychange', sync);
async function logout() {
  if (!await askLogout(me.email, dirty)) return;
  dirty = false; try { Object.keys(localStorage).filter(k => k.startsWith(KEY + 'draft:')).forEach(k => localStorage.removeItem(k)); } catch {}
  await (await db()).auth.signOut({ scope: 'local' }); location.href = BASE + '/matam';
}
$('out').append(svg('out'), 'خروج'); $('out').onclick = logout;
function pick(x) { if (r?.id === x.id && menu) return; r = x; menu = structuredClone(x.menu); dirty = false; }

/* ---------- pages ---------- */
// #/  my restaurants   #/r/<slug>/<tab>  one restaurant   #/new   #/account   #/all (studio)
let shown = '';
const go = h => { if (location.hash === h) route(); else location.hash = h; };
async function route() {
  if (!me) return;
  const [page = '', slug, t] = location.hash.replace(/^#\/?/, '').split('/');
  if (dirty && !(page === 'r' && slug === r.slug)) {
    const next = location.hash; history.replaceState(null, '', shown);
    if (!await ask({ title: 'تسيب التعديلات؟', text: `فيه تعديلات في منيو «${r.name}» لسه ما اتحفظتش، وهتضيع لو خرجت منه.`, yes: 'سيبها واخرج', no: 'كمّل تعديل', keep: true })) return;
    dirty = false; draft.drop(r.id); history.pushState(null, '', next);
  }
  const x = page === 'r' && me.restaurants.find(x => x.slug === slug);
  const name = x ? 'r' : page === 'new' && me.can_create ? 'new' : page === 'account' ? 'account' : page === 'all' && me.is_admin ? 'all' : page === 'inbox' ? 'inbox' : 'home';
  if (name !== 'r') r = menu = null;
  const same = name === 'r' && shown.startsWith(`#/r/${slug}/`);
  shown = location.hash || '#/'; if (name === 'r' && !t) shown = `#/r/${slug}/menu`;
  drawRail(name); app.removeAttribute('aria-busy');
  if (x) { pick(x); tab = ['menu', 'qr', 'info'].includes(t) ? t : 'menu'; board(); } else ({ home, new: create, account, inbox, all: () => admin(slug) })[name]();
  document.title = `${x ? x.name : { home: 'مطاعمي', new: 'مطعم جديد', account: 'حسابي', inbox: 'الإشعارات', all: 'لوحة التحكم' }[name]} | مطل منيو`;
  if (same) app.querySelector('.tabs [aria-current]').focus({ preventScroll: true }); else scrollTo({ top: 0, behavior: 'instant' });
}
addEventListener('hashchange', route);
let at = 'home';
function drawRail(now) {
  at = now; const fresh = me.notices.filter(n => !n.read).length;
  $('me').replaceChildren(el('a', { class: 'me', href: '#/account' }, avatar(me.email), el('span', {}, el('bdi', {}, me.email), el('small', {}, `${me.restaurants.length} من ${me.max_restaurants} مطاعم`))));
  $('nav').replaceChildren(...[['#/', 'shop', 'مطاعمي', ['home', 'r', 'new']], ['#/inbox', 'bell', 'الإشعارات', ['inbox']], ['#/account', 'me', 'حسابي', ['account']], ...(me.is_admin ? [['#/all', 'all', 'لوحة التحكم', ['all']]] : [])]
    .map(([href, ic, n, on]) => el('a', { href, 'aria-current': on.includes(at) ? 'page' : null }, svg(ic), n, ic === 'bell' && fresh > 0 && el('b', { class: 'badge' }, fresh, el('span', { class: 'sr' }, ' جديد')))));
}

/* ---------- my restaurants ---------- */
const PEAKS = '<svg viewBox="0 0 120 100" aria-hidden="true"><path d="M5 95L32 22 60 95Z" fill="#415950"/><path d="M52 95L86 14 115 95Z" fill="#415950"/><circle cx="60" cy="18" r="9" fill="#cca97d"/><path d="M5 10V95H20V42L60 80 100 42V95H115V10L60 62Z" fill="#f3f0ea"/></svg>';
const noPlace = x => !x.zone && !x.zone_note;
const until = d => new Date(d).toLocaleDateString('ar-EG', { weekday: 'long', day: 'numeric', month: 'long' });
const state = x => x.status !== 'active' ? ['off', 'متوقف من الإدارة'] : live(x) ? (noPlace(x) ? ['wait', 'ظاهر، بس منطقته مش مكتوبة'] : ['on', 'ظاهر للزباين']) : ['wait', `ناقص ${count(me.min_items - x.item_count)} عشان يظهر`];
function home() {
  const left = Math.max(0, me.max_restaurants - me.restaurants.length), none = !me.restaurants.length;
  const card = (x, i) => { const [k, t] = state(x), top = el('span', { class: 'rest-sky s' + i % 3 }); top.innerHTML = PEAKS;
    return el('div', { class: 'rest-w' }, el('a', { class: 'rest', href: `#/r/${x.slug}/menu` }, top, el('span', { class: 'rest-in' }, el('strong', {}, x.name), x.place && el('span', { class: 'muted' }, x.place), el('span', { class: 'st ' + k }, t), el('span', { class: 'rest-n' }, x.item_count ? count(x.item_count) : 'المنيو فاضي', el('b', {}, 'افتح')))),
      x.status === 'active' && el('button', { class: 'rest-del', type: 'button', 'aria-label': `امسح مطعم ${x.name}`, onclick: async e => {
        const b = e.currentTarget; b.disabled = true;
        try { if (await remove(x)) { me = await call('my_account'); route(); toast(`«${x.name}» اتمسح`); } } catch (e) { toast(e.message); } finally { b.disabled = false; }
      } }, svg('del'), 'امسح')); };
  const gone = x => { const top = el('span', { class: 'rest-sky gone' }); top.innerHTML = PEAKS;
    return el('button', { class: 'rest gone-r', type: 'button', onclick: async () => {
      if (!await ask({ title: `مطعم «${x.name}» ممسوح`, text: ['إدارة الموقع مسحته، فمينفعش يتفتح أو يتعدّل. الكود المطبوع بتاعه مش شغال.', x.reason && `السبب: ${x.reason}`], yes: 'اقفله وشيله من عندي', no: 'رجوع' })) return;
      try { await call('dismiss_removed', { p_id: x.id }); me.removed = me.removed.filter(y => y !== x); route(); } catch (e) { toast(e.message); }
    } }, top, el('span', { class: 'rest-in' }, el('strong', {}, x.name), el('span', { class: 'st bad' }, 'ممسوح من إدارة الموقع'), x.reason && el('span', { class: 'muted' }, `السبب: ${x.reason}`), el('span', { class: 'rest-n' }, 'مينفعش يتفتح', el('b', {}, 'اقفله')))); };
  // deleted by the owner less than a week ago
  const bin = x => { const top = el('span', { class: 'rest-sky gone' }); top.innerHTML = PEAKS;
    return el('div', { class: 'rest gone-r' }, top, el('span', { class: 'rest-in' }, el('strong', {}, x.name), el('span', { class: 'st off' }, 'ممسوح'), el('span', { class: 'muted' }, `تقدر ترجّعه لحد ${until(x.until)}، وبعدها بيتمسح نهائي.`), el('button', { class: 'btn line', type: 'button', onclick: async e => { const b = e.currentTarget; b.disabled = true;
      try { const slug = await call('restore_restaurant', { p_id: x.id }); me = await call('my_account'); toast(`«${x.name}» رجع زي ما كان`); go(`#/r/${slug}/menu`); } catch (e) { toast(e.message); b.disabled = false; } } }, svg('undo'), 'رجّعه'))); };
  const rank = ['warning', 'alert', 'statement', 'system', 'info'], top = me.notices.filter(n => !n.read).sort((a, b) => rank.indexOf(a.kind) - rank.indexOf(b.kind))[0];
  app.replaceChildren(top ? el('a', { class: `strip ${top.kind}`, href: '#/inbox' }, svg('bell'), el('span', {}, el('b', {}, KIND[top.kind] + ': '), top.title), el('u', {}, 'افتح الإشعارات')) : '', el('div', { class: 'head' }, el('div', {}, el('h1', {}, 'مطاعمي'), el('p', { class: 'muted' }, none ? `سجّل مطعمك واعمل المنيو بتاعه. حسابك يشيل لحد ${me.max_restaurants} مطاعم.` : 'دوس على المطعم عشان تعدّل المنيو وتطبع الكود.'))),
    el('div', { class: 'rests' }, me.restaurants.map(card), me.removed.map(gone), (me.trash || []).map(bin), me.can_create && el('a', { class: 'rest add-r', href: '#/new' }, svg('plus'), el('strong', {}, none ? 'سجّل أول مطعم' : 'أضف مطعم'), el('span', { class: 'muted' }, none ? 'بياخد دقيقة' : left === 1 ? 'باقيلك مطعم واحد' : left === 2 ? 'باقيلك مطعمين' : `باقيلك ${left} مطاعم`))),
    ...(me.can_create ? [] : [el('p', { class: 'full muted' }, `وصلت للحد: ${me.max_restaurants} مطاعم للحساب. محتاج أكتر؟ `, el('a', { href: STUDIO, target: '_blank', rel: 'noopener' }, 'كلّم مطل استوديو'))]));
}

/* ---------- notices ---------- */
function inbox() {
  const box = el('div', { class: 'notes' }), draw = () => box.replaceChildren(...(me.notices.length ? me.notices.map(n => noteCard(n, el('button', { class: 'txt', type: 'button', onclick: async () => {
    try { await call('hide_notice', { p_id: n.id }); me.notices = me.notices.filter(y => y !== n); draw(); } catch (e) { toast(e.message); } } }, 'شيله من عندي'))) : [el('p', { class: 'panel muted' }, 'مفيش إشعارات. أي رسالة من مطل استوديو هتظهر هنا.')]));
  app.replaceChildren(el('div', { class: 'head' }, el('div', {}, el('h1', {}, 'الإشعارات'), el('p', { class: 'muted' }, 'رسايل وتنبيهات من إدارة الموقع.'))), box); draw();
  if (me.notices.some(n => !n.read)) call('read_notices').then(() => { me.notices.forEach(n => { n.read = true; }); drawRail(at); }, () => {});
}

/* ---------- account ---------- */
function account() {
  app.replaceChildren(el('div', { class: 'head' }, el('h1', {}, 'حسابي')),
    el('div', { class: 'panel acc' }, el('div', { class: 'acc-me' }, avatar(me.email), el('div', {}, el('bdi', {}, me.email), el('p', { class: 'muted' }, 'ده الإيميل الوحيد اللي يقدر يعدّل مطاعمك.'))),
      el('dl', {}, el('div', {}, el('dt', {}, 'المطاعم'), el('dd', {}, `${me.restaurants.length} من ${me.max_restaurants}`)), el('div', {}, el('dt', {}, 'ظاهر للزباين'), el('dd', {}, me.restaurants.filter(x => live(x)).length)), el('div', {}, el('dt', {}, 'الأصناف'), el('dd', {}, me.restaurants.reduce((n, x) => n + x.item_count, 0)))),
      el('a', { class: 'btn', href: '#/' }, 'افتح مطاعمي')),
    el('div', { class: 'panel acc' }, el('h2', {}, 'الخروج من الجهاز ده'), el('p', { class: 'muted' }, 'الدخول تاني بيحتاج كود جديد على إيميلك، والأكواد ليها حد. اخرج بس لو الجهاز مش بتاعك.'), el('div', {}, el('button', { class: 'btn line', onclick: logout }, 'خروج'))));
}

/* ---------- new restaurant ---------- */
const back = () => el('a', { class: 'back', href: '#/' }, svg('back'), 'مطاعمي');
const TR = { ا: 'a', أ: 'a', إ: 'e', آ: 'a', ب: 'b', ت: 't', ث: 'th', ج: 'g', ح: 'h', خ: 'kh', د: 'd', ذ: 'z', ر: 'r', ز: 'z', س: 's', ش: 'sh', ص: 's', ض: 'd', ط: 't', ظ: 'z', ع: 'a', غ: 'gh', ف: 'f', ق: 'q', ك: 'k', ل: 'l', م: 'm', ن: 'n', ه: 'h', ة: 'a', و: 'o', ي: 'y', ى: 'a', ئ: 'e', ؤ: 'o' };
const slugify = s => s.replace(/^مطعم\s+/, '').toLowerCase().replace(/[\u0621-\u064a]/g, c => TR[c] || '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 32).replace(/-+$/, '');
function create() {
  let touched = false, timer;
  const name = el('input', { class: 'in', required: true, minlength: 2, maxlength: 50, autocomplete: 'organization', oninput: () => { if (!touched) { slug.value = slugify(name.value); look(); } } });
  const slug = el('input', { required: true, minlength: 3, maxlength: 32, spellcheck: 'false', autocapitalize: 'off', 'aria-describedby': 'sh', oninput: () => { touched = true; slug.value = slug.value.toLowerCase().replace(/[\s_]+/g, '-').replace(/[^a-z0-9-]/g, ''); look(); } });
  const hint = el('small', { id: 'sh' }, 'الرابط ده بيتطبع في الكود. تقدر تغيّره لحد أول نشر للمنيو.');
  const look = () => { clearTimeout(timer); if (slug.value.length < 3) return; timer = setTimeout(async () => { const v = slug.value; try { const ok = await call('slug_free', { p_slug: v }); if (v === slug.value) hint.textContent = ok ? 'الرابط متاح. تقدر تغيّره لحد أول نشر للمنيو.' : 'الرابط ده محجوز أو مش مناسب. اختار غيره.'; } catch {} }, 400); };
  const phone = el('input', { class: 'in', type: 'tel', dir: 'ltr', required: true, maxlength: 20, autocomplete: 'tel', placeholder: '01xxxxxxxxx', value: me.restaurants[0]?.phone ? '+' + me.restaurants[0].phone : '' });
  const more = placeFields({}, phone), msg = err(), btn = el('button', { class: 'btn' }, 'اعمل المنيو');
  app.replaceChildren(back(), el('div', { class: 'panel gate' }, el('h1', {}, me.restaurants.length ? 'مطعم جديد' : 'سجّل مطعمك'), el('p', {}, `ده المطعم رقم ${me.restaurants.length + 1} من ${me.max_restaurants} على حسابك.`),
    el('form', { class: 'new', onsubmit: async e => {
      e.preventDefault(); msg.textContent = ''; const no = more.lack(); if (no) { msg.textContent = no[1]; no[0].focus(); return; } btn.disabled = true;
      try { const id = (await saveInfo({ name: name.value, phone: phone.value, slug: slug.value.replace(/^-+|-+$/g, '').replace(/-{2,}/g, '-'), ...more.read() })).id; me = await call('my_account'); go(`#/r/${me.restaurants.find(x => x.id === id).slug}/menu`); }
      catch (x) { msg.textContent = x.message; btn.disabled = false; }
    } }, field('اسم المطعم', name), el('div', { class: 'field' }, el('label', { for: 'slug' }, 'رابط المنيو'), el('div', { class: 'slug' }, el('span', {}, HOME.replace(/^https?:\/\//, '') + '/m/'), slug), hint),
      field('تليفون المطعم', phone, 'لمطل استوديو بس، عشان نتواصل معاك. مش بيظهر في المنيو.'), more.node, msg, el('div', {}, btn))));
  slug.id = 'slug'; name.focus();
}

/* ---------- one restaurant ---------- */
function board() {
  const tabs = [['menu', 'الأصناف'], ['qr', 'الكود والطباعة'], ['info', 'بيانات المطعم']], box = el('div');
  const bar = el('nav', { class: 'tabs', 'aria-label': 'أقسام المطعم' }, tabs.map(([k, n]) => el('a', { href: `#/r/${r.slug}/${k}`, 'aria-current': k === tab ? 'page' : null }, n)));
  const saveBtn = el('button', { class: 'btn', onclick: persist }, 'احفظ وانشر'), save = el('div', { class: 'save' + (dirty ? ' on' : '') }, el('span', {}, 'فيه تعديلات لسه ما اتنشرتش'), saveBtn);
  const status = el('div');
  Object.assign(board, { save, btn: saveBtn, box });
  board.status = () => status.replaceChildren(r.status !== 'active' ? el('p', { class: 'note' }, 'المنيو متوقف من الإدارة. كلّم مطل استوديو عشان يرجع.') : live() ? '' : el('p', { class: 'note' }, `المنيو لسه مش ظاهر للزباين. محتاج ${me.min_items} أصناف على الأقل، وعندك ${r.item_count}.`), r.status === 'active' && noPlace(r) && tab !== 'info' ? el('p', { class: 'note' }, r.zone_group ? 'مطعمك بيترشّح للزباين آخر واحد عشان منطقته مش مكتوبة. ' : 'مطعمك مش بيترشّح للزباين عشان مكانه مش مكتوب. ', el('a', { href: `#/r/${r.slug}/info` }, 'حدد المنطقة')) : '');
  const head = el('div', { class: 'head' }, el('h1', {}, r.name),
    el('div', { class: 'link' }, el('code', {}, url().replace(/^https?:\/\//, '')), el('button', { class: 'btn deep', onclick: async () => { try { await navigator.clipboard.writeText(url()); toast('الرابط اتنسخ'); } catch { prompt('انسخ الرابط:', url()); } } }, 'انسخ الرابط'), el('a', { class: 'btn line', href: url(), target: '_blank', rel: 'noopener' }, 'افتح المنيو')));
  app.replaceChildren(back(), head, status, bar, box, save);
  board.status(); refresh = () => {}; ({ menu: editor, qr, info })[tab](box);
}
const touch = () => { dirty = true; draft.put(); board.save.classList.add('on'); refresh(); };
addEventListener('beforeunload', e => { if (dirty) e.preventDefault(); });

const clean = () => menu.map(c => ({ ...c, name: c.name.trim(), items: c.items.filter(i => i.name.trim() || String(i.price ?? '').trim()) }));
async function persist() {
  if (tab !== 'menu') { go(`#/r/${r.slug}/menu`); await new Promise(ok => setTimeout(ok, 60)); }
  const bad = [...app.querySelectorAll('.cat')].flatMap((box, ci) => { const c = menu[ci], out = [];
    const nameIn = box.querySelector('.cat-h .in'); const no = !c.name.trim(); nameIn.setAttribute('aria-invalid', String(no)); if (no) out.push(nameIn);
    box.querySelectorAll('.it').forEach((row, i) => { const it = c.items[i], n = row.querySelector('.nm'), p = row.querySelector('.pc'), hasN = !!it.name.trim(), hasP = String(it.price ?? '').trim() !== '';
      const bn = hasP && !hasN, bp = hasN && !(hasP && +it.price >= 0 && +it.price < 1e6); n.setAttribute('aria-invalid', String(bn)); p.setAttribute('aria-invalid', String(bp)); if (bn) out.push(n); if (bp) out.push(p); }); return out; });
  if (bad.length) { bad[0].focus(); return toast('كمّل الخانات المتعلّمة بالأحمر: اسم أو سعر ناقص'); }
  board.btn.disabled = true;
  try {
    const was = live();
    const payload = clean().map(c => ({ name: c.name, items: c.items.map(i => ({ ...(i.id && { id: i.id }), name: i.name, desc: i.desc || '', price: String(Math.round(+i.price * 1000) / 1000), kind: i.kind || null, serves: i.serves || null, contains: i.contains || [], spicy: i.spicy || null, available: i.available !== false, auto: i.auto === true })) }));
    const d = await call('save_menu', { p_id: r.id, p_menu: payload, p_rev: r.rev });
    Object.assign(r, { rev: d.rev, item_count: d.item_count, menu: d.menu }); menu = structuredClone(d.menu); dirty = false; draft.drop(r.id); r.published_at ||= live() ? new Date().toISOString() : null;
    board.save.classList.remove('on'); board.status(); if (tab === 'menu') editor(board.box);
    toast(live() ? (was ? 'اتحفظ واتنشر' : 'مبروك، المنيو بقى ظاهر للزباين') : 'اتحفظ');
  } catch (e) { toast(e.message); } finally { board.btn.disabled = false; }
}

function editor(box) {
  const list = el('div'), view = el('div');
  refresh = () => { renderMenu(view, { ...r, menu }, { preview: true }); paintGuide(); };
  const total = () => menu.reduce((n, c) => n + c.items.length, 0);
  const blank = () => ({ name: '', desc: '', price: '' });
  const move = (a, i, d) => { [a[i], a[i + d]] = [a[i + d], a[i]]; touch(); draw(); };
  const facts = factsOf(() => draw(), () => paintBar()), edited = it => { if (it.auto && !filled.has(it)) filled.set(it, said(it)); };
  // one item, one card: what the customer reads in the menu first, then what the recommendation needs
  const row = (c, it, i) => el('div', { class: 'it' },
    el('div', { class: 'it-h' }, el('b', {}, `صنف ${i + 1}`), el('div', { class: 'tools' }, icon('up', 'طلّع الصنف', () => move(c.items, i, -1), i === 0), icon('down', 'نزّل الصنف', () => move(c.items, i, 1), i === c.items.length - 1), icon('del', 'امسح الصنف', async () => { if (!it.name.trim() || await ask({ title: `تمسح «${it.name.trim()}»؟`, text: 'هيختفي من المنيو أول ما تحفظ.', yes: 'امسح الصنف', keep: true })) { c.items.splice(c.items.indexOf(it), 1); touch(); draw(); } }))),
    el('div', { class: 'it-b' },
      field('اسم الصنف', el('input', { class: 'in nm', maxlength: 60, placeholder: 'مثال: كفتة على الفحم', value: it.name, oninput: e => { edited(it); it.name = e.target.value; touch(); facts.typed(it); } })),
      el('div', { class: 'pr' }, field('السعر', el('input', { class: 'in pc', type: 'number', min: 0, max: 999999, step: 'any', inputmode: 'decimal', placeholder: 'مثال: 120', value: it.price, oninput: e => { it.price = e.target.value; touch(); } }))),
      el('div', { class: 'ds' }, field('الوصف (اختياري)', el('input', { class: 'in desc', maxlength: 140, placeholder: 'مثال: 2 كيلو مع عيش وسلطة', value: it.desc || '', oninput: e => { edited(it); it.desc = e.target.value; touch(); facts.typed(it); } })))),
    facts.node(c, it));
  // the next step, always one thing to do
  const guide = el('div'), paintGuide = () => {
    const all = menu.flatMap(c => c.items).filter(i => i.name.trim()), named = all.filter(i => String(i.price ?? '').trim() !== '').length, need = all.filter(empty).length, K = me.kefak !== false && r.listed !== false;
    const st = [['اكتب الأصناف', named >= me.min_items], ...(K ? [['تعبئة تلقائية', all.length > 0 && !need]] : []), ['احفظ وانشر', live() && !dirty], ['اطبع الكود', null]], now = st.findIndex(x => !x[1]);
    const T = {
      'اكتب الأصناف': () => [named ? `كمّل ${me.min_items} أصناف باسم وسعر` : 'اكتب أول أصنافك', `عندك ${named} من ${me.min_items}. أول ما تكمّلهم المنيو يقدر يظهر للزباين.`, null],
      'تعبئة تلقائية': () => ['سيب الباقي على الذكاء الاصطناعي', `دوس الزرار وهيملى ${count(need)} من الاسم والوصف: نوع الصنف، ويكفّي كام، وفيه إيه. مش مطلوب منك تملى حاجة بإيدك.`, ['تعبئة تلقائية', e => facts.fill(all.filter(empty), e.currentTarget)]],
      'احفظ وانشر': () => [live() ? 'احفظ التعديلات' : 'انشر المنيو', live() ? 'الزباين لسه شايفين النسخة القديمة.' : 'الأصناف جاهزة. دوس وهتظهر للزباين على طول.', ['احفظ وانشر', () => persist()]],
      'اطبع الكود': () => ['كله تمام، اطبع الكود', 'حطه على الترابيزات. لو عدّلت أي سعر بعدين، المطبوع هيفضل شغال.', ['افتح الكود والطباعة', () => go(`#/r/${r.slug}/qr`)]],
    }[st[now][0]]();
    guide.replaceChildren(el('section', { class: 'next', 'aria-label': 'الخطوة الجاية' },
      el('ol', {}, st.map(([t, d], n) => el('li', { class: d ? 'done' : n === now ? 'now' : '', 'aria-current': n === now ? 'step' : null }, el('i', { 'aria-hidden': 'true' }, d ? '✓' : String(n + 1)), el('span', {}, t, d && el('span', { class: 'sr' }, ' (خلصت)'))))),
      el('div', { class: 'next-b' }, el('div', {}, el('h2', {}, T[0]), el('p', {}, T[1])), T[2] && el('div', { class: 'acts-b' }, el('button', { class: 'btn', type: 'button', onclick: T[2][1] }, T[2][0])))));
  };
  const bar = el('div');
  // these widen who sees the restaurant. None of them is needed to be recommended
  const lacks = () => [!r.listed && `الظهور في «${NAME}» مقفول. افتحه`, noPlace(r) && 'حدد منطقة المطعم', !r.service?.length && 'اختار بتقدّم الأكل إزاي', !r.order_contact && 'اكتب رقم التواصل مع الزباين'].filter(Boolean);
  const paintBar = () => {
    paintGuide();
    const all = menu.flatMap(c => c.items).filter(i => i.name.trim()), sure = all.filter(i => !i.auto && !missing(i).length).length, w = me.week?.[r.id], l = lacks();
    if (!all.length || me.kefak === false) return bar.replaceChildren();
    bar.replaceChildren(el('div', { class: 'rdy' },
      el('div', { class: 'rdy-t' }, el('div', {}, el('h2', {}, `الترشيح في «${NAME}»`), el('p', {}, 'الزبون بيقول معاه كام وعددهم كام، وإحنا بنختارله من أصنافك كلها، حتى اللي بياناتها تقدير.')),
        !noPlace(r) && r.listed && live() && el('a', { class: 'txt see', href: `${BASE}/m/${r.slug}`, target: '_blank', rel: 'noopener' }, 'جرّبه من منيو مطعمك')),
      sure < all.length && el('p', { class: 'wk' }, `أكّدت مكونات ${sure} من ${all.length}. دي اختيارية: اللي عنده حساسية بنرشّحله الأصناف اللي أكّدتها بنفسك بس.`),
      w?.shown > 0 && el('p', { class: 'wk' }, `اترشّحت ${w.shown} مرة الأسبوع ده، و${w.opened} فتحوا المنيو.`),
      live() && l.length > 0 && el('div', { class: 'note lacks' }, el('b', {}, 'عشان ناس أكتر تشوفك:'), el('ul', {}, l.map(t => el('li', {}, el('a', { href: `#/r/${r.slug}/info` }, t)))))));
  };
  const draw = () => { paintBar(); list.replaceChildren(...menu.map((c, ci) => el('section', { class: 'cat' },
    el('div', { class: 'cat-h' }, el('label', { class: 'cat-n' }, el('span', {}, 'القسم'), el('input', { class: 'in', maxlength: 40, placeholder: 'مثال: مشويات', value: c.name, oninput: e => { c.name = e.target.value; touch(); } })), el('span', { class: 'cat-c' }, c.items.length ? count(c.items.length) : 'فاضي'),
      icon('up', 'طلّع القسم', () => move(menu, ci, -1), ci === 0), icon('down', 'نزّل القسم', () => move(menu, ci, 1), ci === menu.length - 1),
      icon('del', 'امسح القسم', async () => { if (!c.items.some(i => i.name) || await ask({ title: `تمسح قسم «${c.name || 'من غير اسم'}»؟`, text: 'كل الأصناف اللي فيه هتتمسح معاه.', yes: 'امسح القسم', keep: true })) { menu.splice(ci, 1); touch(); draw(); } })),
    c.items.map((it, i) => row(c, it, i)),
    el('button', { class: 'more-i', type: 'button', onclick: () => { if (total() >= me.max_items) return toast(`الحد الأقصى ${me.max_items} صنف.`); c.items.push(blank()); touch(); draw(); [...list.children[ci].querySelectorAll('.nm')].at(-1).focus(); } }, `+ صنف جديد${c.name.trim() ? ` في ${c.name.trim()}` : ''}`)))); };
  const cn = el('input', { class: 'in', maxlength: 40, placeholder: 'مثال: مشويات', required: true }), cc = el('input', { class: 'in', type: 'number', min: 1, max: 40, value: 5, inputmode: 'numeric', required: true });
  // what was typed before the page closed. Offered only over the same menu it was typed on
  const old = !dirty && draft.get(r.id), saved = el('div');
  if (old && JSON.stringify(old.menu) !== JSON.stringify(menu)) {
    const fits = old.rev === r.rev || old.base === JSON.stringify(r.menu), shut = () => { draft.drop(r.id); saved.replaceChildren(); };
    saved.append(el('section', { class: 'note back-n' }, el('p', {}, fits ? 'لقينا تعديلات ما اتحفظتش. نرجّعها؟' : 'كان فيه تعديلات ما اتحفظتش، بس المنيو اتحفظ بعدها بنسخة أحدث، فسبنا الأحدث.'), el('div', { class: 'acts-b' }, fits && el('button', { class: 'btn', type: 'button', onclick: () => { menu = old.menu; saved.replaceChildren(); touch(); draw(); toast('رجّعناها. دوس احفظ وانشر لما تخلص.'); } }, 'رجّعها'), el('button', { class: 'btn line', type: 'button', onclick: shut }, fits ? 'لأ، سيبها' : 'تمام'))));
  }
  const paste = el('button', { class: 'more-i', type: 'button', onclick: () => pasteBox({ total, done: cats => { cats.forEach(c => { const at = menu.find(x => x.name.trim() === c.name.trim()); at ? at.items.push(...c.items) : menu.push(c); }); menu.forEach(c => { c.items = c.items.filter(i => i.name.trim() || String(i.price ?? '').trim()); }); saved.replaceChildren(); touch(); draw(); const fresh = cats.flatMap(c => c.items); if (me.kefak === false) return toast('الأصناف اتضافت. راجعها ودوس احفظ وانشر.'); facts.fill(menu.flatMap(c => c.items).filter(i => fresh.includes(i) && empty(i))); } }) }, 'عندك المنيو مكتوب؟ الصقه هنا');
  const add = el('form', { class: 'panel add new-c', onsubmit: e => {
    e.preventDefault(); if (menu.length >= me.max_categories) return toast(ERR.too_many_categories);
    const n = Math.min(+cc.value || 1, me.max_items - total()); if (n < 1) return toast(ERR.too_many_items);
    menu.push({ name: cn.value.trim(), items: Array.from({ length: n }, blank) }); cn.value = ''; touch(); draw(); list.lastElementChild.querySelector('.nm').focus();
  } }, el('h2', {}, 'قسم جديد'), field('اسم القسم', cn), el('div', { class: 'n' }, field('فيه كام صنف؟', cc)), el('button', { class: 'btn deep' }, 'أضف القسم'));
  // the phone beside the items can be put away, and stays away until it is asked for
  let seen = true; try { seen = localStorage[KEY + 'preview'] !== '0'; } catch {}
  const eye = el('button', { class: 'btn line eye', type: 'button', 'aria-controls': 'pv', onclick: () => { seen = !seen; try { localStorage[KEY + 'preview'] = seen ? '1' : '0'; } catch {} look(); } }), look = () => { eye.textContent = seen ? 'اخفي الموبايل' : 'ورّيني الموبايل'; eye.setAttribute('aria-expanded', String(seen)); work.classList.toggle('no-pv', !seen); };
  const work = el('div', { class: 'work' }, el('div', { class: 'edit' }, saved, guide, list, add, paste, bar, upsell()), el('aside', { class: 'side' }, eye, el('div', { class: 'phone', id: 'pv' }, el('div', { class: 'screen', tabindex: 0, 'aria-label': 'معاينة المنيو' }, view))));
  box.replaceChildren(work); look(); draw(); refresh();
}
// the facts under an item's name and price. The automatic fill writes them; an owner who wants to can correct any of them.
const said = i => `${i.name.trim()}|${(i.desc || '').trim()}`, filled = new WeakMap(); // the words an automatic fill was made from
const empty = i => !!i.name.trim() && (missing(i).length > 0 || !!i.auto && filled.has(i) && filled.get(i) !== said(i));
const words = i => { const l = missing(i); return empty(i) ? (l.length < 3 && !i.auto ? 'ناقص: ' + l.join('، ') : l.length ? 'بياناته لسه فاضية' : 'الاسم أو الوصف اتغيّر') : `${KINDS[i.kind]}، يكفّي ${i.serves}${i.contains?.filter(t => t !== NONE).length ? '، فيه ' + i.contains.filter(t => t !== NONE).slice(0, 3).join(' و') : ''}`; };
const shut = new WeakMap();
function factsOf(draw, bar) {
  const boxes = new WeakMap();
  const node = (c, it) => {
    const box = el('div', { class: 'facts' });
    const paint = () => {
      const lack = empty(it), open = shut.get(it) === false, set = (k, v) => { it[k] = v; if (k === 'contains') delete it.auto; touch(); paint(); bar(); };
      const kind = el('select', { class: 'in', 'aria-label': 'نوعه إيه؟', onchange: e => { if (['drink', 'dessert', 'sauce'].includes(e.target.value) && !it.serves) it.serves = 1; set('kind', e.target.value || null); again('.k'); } }, el('option', { value: '' }, 'اختار النوع'), Object.entries(KINDS).map(([k, t]) => el('option', { value: k }, t))); kind.value = it.kind || ''; kind.classList.add('k');
      const again = q => box.querySelector(q)?.focus();
      const flip = t => { if (t === NONE) return set('contains', it.contains?.includes(NONE) ? [] : [NONE]); const a = it.contains = (it.contains || []).filter(x => x !== NONE), i = a.indexOf(t); if (i >= 0) a.splice(i, 1); else if (a.length >= 12) return toast('12 مكوّن بالكتير.'); else a.push(t); set('contains', a); };
      const all = [...new Set([...TAGS, ...(it.contains || []).filter(t => t !== NONE), NONE])], own = el('input', { class: 'in', maxlength: 24, placeholder: 'مكوّن تاني', 'aria-label': 'اكتب مكوّن تاني', onkeydown: e => { if (e.key === 'Enter') { e.preventDefault(); put(); } } }), put = () => { const t = own.value.trim(); if (t && !it.contains?.includes(t)) flip(t); again('.own .in'); };
      const Q = (t, ...x) => el('div', { class: 'q' }, el('div', { class: 'q-h' }, el('b', {}, t)), ...x);
      box.classList.toggle('full-f', !lack); box.classList.toggle('open', open);
      box.replaceChildren(...[el('div', { class: 'facts-h' },
        el('p', { class: 'bdg ' + (lack ? 'lack' : 'okk') }, words(it), it.auto && !lack && el('small', {}, 'اتملت تلقائي')),
        el('div', { class: 'facts-a' }, lack && el('button', { class: 'btn', type: 'button', onclick: e => facts.fill([it], e.currentTarget) }, 'تعبئة تلقائية'), el('button', { class: 'txt hand', type: 'button', 'aria-expanded': String(open), onclick: () => { shut.set(it, open); paint(); again('.hand'); } }, open ? 'اقفل' : lack ? 'أو بإيدك' : 'عدّل'),
          el('label', { class: 'tick sw' }, el('input', { type: 'checkbox', role: 'switch', checked: it.available !== false, onchange: e => set('available', e.target.checked) }), it.available === false ? 'خلص النهارده' : 'موجود النهارده'))),
        open && el('div', { class: 'facts-b' },
          Q('نوعه إيه؟', kind, it.kind && c.items.length > 1 && el('button', { class: 'txt', type: 'button', onclick: () => { c.items.forEach(x => { x.kind = it.kind; if (['drink', 'dessert', 'sauce'].includes(it.kind) && !x.serves) x.serves = 1; }); touch(); draw(); toast(`كل أصناف «${c.name || 'القسم'}» بقت ${KINDS[it.kind]}`); } }, 'خلّي القسم كله كده')),
          Q('يكفّي كام فرد؟', step('يكفّي كام فرد؟', () => it.serves || '؟', v => { it.serves = v; touch(); bar(); const l = empty(it); box.querySelector('.bdg').firstChild.textContent = words(it); box.classList.toggle('full-f', !l); }, 1, 20)),
          el('div', { class: 'q wide' }, el('div', { class: 'q-h' }, el('b', {}, 'فيه إيه؟'), el('small', {}, it.auto ? 'دي تقدير من الاسم والوصف. لو صح دوس «المكونات صح»، وساعتها نرشّحه كمان للي عنده حساسية.' : 'دوس على كل اللي فيه، خصوصًا المكسرات والسمسم واللبن. في زباين عندها حساسية.')), el('div', { class: 'chips' }, all.map((t, n) => el('button', { class: 'chp', type: 'button', 'aria-pressed': String(!!it.contains?.includes(t)), onclick: () => { flip(t); box.querySelectorAll('.wide .chp')[n]?.focus(); } }, t))), el('div', { class: 'own' }, own, el('button', { class: 'btn line', type: 'button', onclick: put }, 'ضيف')), it.auto && it.contains?.length > 0 && el('button', { class: 'btn line sure', type: 'button', onclick: () => { set('contains', it.contains); again('.hand'); } }, 'المكونات صح')),
          el('div', { class: 'q wide' }, el('div', { class: 'q-h' }, el('b', {}, 'حار؟ (اختياري)')), el('div', { class: 'chips' }, Object.entries(SPICY).map(([k, t]) => el('button', { class: 'chp', type: 'button', 'aria-pressed': String(it.spicy === k), onclick: () => set('spicy', it.spicy === k ? null : k) }, t)))),
          el('div', { class: 'wide' }, el('button', { class: 'btn deep', type: 'button', onclick: () => { shut.set(it, true); paint(); again('.hand'); } }, 'تمام')))].filter(Boolean));
    };
    box.paint = paint; box.hidden = !it.name.trim(); paint(); boxes.set(it, box); return box;
  };
  const facts = { node,
    typed: it => { const b = boxes.get(it); if (b?.hidden && it.name.trim()) b.hidden = false; if (b && shut.get(it) !== false) b.paint(); bar(); },
    // fills what is empty and never touches what the owner chose. When the AI is away the same estimate is made here, so the button always works
    fill: async (items, btn) => {
      if (!items.length) return toast('كل الأصناف متعبّية.'); const at = menu, was = btn?.textContent; if (btn) { btn.disabled = true; btn.textContent = 'بيقرا أصنافك…'; } else toast('الأصناف اتضافت. بنملى بياناتها تلقائي…');
      const cat = i => at.find(c => c.items.includes(i))?.name || ''; let got = [], ai = 0;
      try { const { data } = await (await db()).auth.getSession(), j = await (await fetch(API + '/api/suggest', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + data.session?.access_token }, body: JSON.stringify({ id: r.id, items: items.map(i => ({ name: i.name, desc: i.desc || '', cat: cat(i) })) }) })).json(); got = j.items || []; ai = j.ai || 0; } catch {}
      if (at !== menu) return;
      items.forEach((it, k) => { if (!it.name.trim()) return; const g = got[k] || guess(it, cat(it)), old = it.auto === true; if (old || !it.kind) it.kind = g.kind; if (old || !it.serves) it.serves = g.serves; if (old || !it.contains?.length) { it.contains = g.contains; it.auto = true; } if (g.spicy && !it.spicy) it.spicy = g.spicy; filled.set(it, said(it)); });
      if (btn?.isConnected) { btn.disabled = false; btn.textContent = was; } touch(); draw(); toast(`${ai ? 'اتملت تلقائي' : 'اتملت بتقدير من الاسم والوصف'}: ${count(items.length)}. بص عليها ودوس احفظ وانشر.`);
    } };
  return facts;
}
const upsell = () => el('div', { class: 'up' }, el('div', {}, el('h2', {}, 'عايز الزبون يطلب من الموبايل؟'), el('p', {}, 'المنيو ده للعرض بس. مطل استوديو بيعملك موقع بطلبات وتوصيل وصور ودومين باسم مطعمك.')), el('a', { class: 'btn', href: STUDIO + '/#contact' }, 'اطلب موقع لمطعمك'));

/* ---------- a menu written elsewhere ---------- */
function pasteBox({ total, done }) {
  const d = el('dialog', { class: 'ask paste', 'aria-labelledby': 'pst' }), close = () => { d.close(); }; d.addEventListener('close', () => d.remove());
  const box = el('textarea', { class: 'in', rows: 9, 'aria-label': 'المنيو مكتوب', placeholder: 'مشويات\nكفتة على الفحم (2 كيلو مع عيش وسلطة) 700\nشيش طاووق (ربع كيلو) 130\n\nمشروبات\nشاي 10' }), msg = err();
  const write = () => { msg.textContent = ''; d.replaceChildren(el('h2', { id: 'pst' }, 'الصق المنيو'), el('p', {}, 'كل صنف في سطر ومعاه سعره. الوصف اكتبه بين قوسين ( ). السطر اللي من غير سعر بيبقى اسم قسم.'), box, el('p', { class: 'pst-ai' }, 'بعد ما تلصقه، الذكاء الاصطناعي بيملى الباقي لوحده: نوع كل صنف، ويكفّي كام، وفيه إيه. مش محتاج تملى حاجة بإيدك.'), msg, el('div', { class: 'ask-b' }, el('button', { class: 'btn', type: 'button', onclick: () => { const c = parseMenu(box.value); if (!c.some(x => x.items.length)) { msg.textContent = 'مالقيناش أصناف. اكتب كل صنف في سطر ومعاه سعره.'; return; } check(c); } }, 'قسّمه'), el('button', { class: 'btn line', type: 'button', onclick: close }, 'رجوع'))); box.focus(); };
  const check = cats => {
    cats = cats.filter(c => c.items.length); const flagged = cats.flatMap(c => c.items).filter(i => i.why).length, all = () => cats.reduce((n, c) => n + c.items.length, 0), list = el('div', { class: 'pst-l' }), h = el('p', { role: 'status' });
    const say = () => { h.textContent = `لقينا ${count(all())}${flagged ? `، ${flagged === 1 ? 'واحد منهم متعلّم' : `${flagged} منهم متعلّمين`} عشان تراجعه` : '. راجعهم'}. لسه مفيش حاجة اتحفظت.`; };
    const draw = () => { say(); list.replaceChildren(...cats.map(c => el('section', {}, el('input', { class: 'in pst-c', maxlength: 40, placeholder: 'اسم القسم', 'aria-label': 'اسم القسم', value: c.name, oninput: e => { c.name = e.target.value; } }),
      c.items.map(i => el('div', { class: 'pst-i' + (i.why ? ' odd' : '') }, el('input', { class: 'in', maxlength: 60, placeholder: 'اسم الصنف', 'aria-label': 'اسم الصنف', value: i.name, oninput: e => { i.name = e.target.value; } }), el('input', { class: 'in', type: 'number', min: 0, max: 999999, step: 'any', inputmode: 'decimal', placeholder: 'السعر', 'aria-label': 'السعر', value: i.price, oninput: e => { i.price = e.target.value; } }), icon('del', 'شيل السطر ده', () => { c.items.splice(c.items.indexOf(i), 1); cats = cats.filter(x => x.items.length); cats.length ? draw() : write(); }), (i.desc || i.why) && el('input', { class: 'in pst-d', maxlength: 140, placeholder: 'الوصف', 'aria-label': 'الوصف', value: i.desc || '', oninput: e => { i.desc = e.target.value; } }), i.why && el('small', {}, `${i.why}. السطر: ${i.raw}`)))))); };
    msg.textContent = ''; draw();
    d.replaceChildren(el('h2', { id: 'pst' }, 'راجع الأصناف'), h, list, msg, el('div', { class: 'ask-b' }, el('button', { class: 'btn', type: 'button', onclick: () => {
      const bad = [...list.querySelectorAll('.in')].filter(x => { if (x.classList.contains('pst-d')) return false; const no = !x.value.trim() || (x.type === 'number' && !(+x.value >= 0 && +x.value < 1e6)); x.setAttribute('aria-invalid', String(no)); return no; });
      if (bad.length) { msg.textContent = 'كمّل الخانات المتعلّمة بالأحمر، أو شيل السطر.'; return bad[0].focus(); }
      if (total() + all() > me.max_items) { msg.textContent = `كده يبقوا ${total() + all()} صنف، والحد ${me.max_items}. شيل شوية.`; return; }
      if (new Set([...menu.map(c => c.name.trim()), ...cats.map(c => c.name.trim())]).size > me.max_categories) { msg.textContent = ERR.too_many_categories; return; }
      close(); done(cats.map(c => ({ name: c.name.trim(), items: c.items.map(i => ({ name: i.name.trim(), desc: (i.desc || '').trim(), price: i.price })) })));
    } }, 'ضيفهم للمنيو'), el('button', { class: 'btn line', type: 'button', onclick: write }, 'ارجع للنص')));
  };
  document.body.append(d); d.showModal(); write();
}

/* ---------- QR ---------- */
const down = (href, name) => { const a = el('a', { href, download: name }); document.body.append(a); a.click(); a.remove(); };
function qr(box) {
  const svg = qrSVG(url()), code = el('div', { class: 'code' }); code.innerHTML = svg;
  const png = () => { const im = new Image(); im.onload = () => { const c = el('canvas', { width: 2048, height: 2048 }), g = c.getContext('2d'); g.imageSmoothingEnabled = false; g.drawImage(im, 0, 0, 2048, 2048); c.toBlob(b => { const u = URL.createObjectURL(b); down(u, `qr-${r.slug}.png`); setTimeout(() => URL.revokeObjectURL(u), 5e3); }); }; im.src = 'data:image/svg+xml,' + encodeURIComponent(svg); };
  const print = s => { document.getElementById('print').innerHTML = s; document.fonts.ready.then(() => window.print()); };
  const sheet = (s, title, text, full) => { const p = el('div', { class: 'paper' }); p.innerHTML = s; return el('figure', {}, p, el('figcaption', { style: 'text-align:center' }, el('strong', {}, title), el('div', { class: 'muted' }, text)), el('button', { class: 'btn', onclick: () => print(full) }, 'اطبع ' + title)); };
  box.replaceChildren(el('div', { class: 'panel qr' }, code, el('div', {}, el('h2', {}, 'كود مطعمك'), el('p', {}, 'الكود ثابت. عدّل الأصناف والأسعار براحتك، والمطبوع هيفضل شغال.'),
    el('div', { class: 'acts' }, el('button', { class: 'btn', onclick: png }, 'نزّل صورة PNG'), el('button', { class: 'btn line', onclick: () => down('data:image/svg+xml,' + encodeURIComponent(svg), `qr-${r.slug}.svg`) }, 'نزّل SVG للمطبعة')))),
    el('div', { class: 'sheets' }, sheet(posterSVG(r.name, url(), 'pv'), 'البوستر', 'ورقة A4 للحيطة أو الباب', posterSVG(r.name, url())), sheet(cardsSVG(r.name, url(), 'cv'), 'كروت الترابيزات', 'أربع كروت في ورقة A4، قصّهم على الخط', cardsSVG(r.name, url()))), upsell());
}

/* ---------- delete ---------- */
// the name has to be written before the delete button works
const typed = name => { const same = s => s.trim().replace(/\s+/g, ' ').replace(/[أإآ]/g, 'ا'), i = el('input', { class: 'in', autocomplete: 'off', required: true, oninput: () => i.setCustomValidity(same(i.value) === same(name) ? '' : 'اكتب اسم المطعم زي ما هو مكتوب فوق.') }); i.setCustomValidity('اكتب اسم المطعم زي ما هو مكتوب فوق.'); return field(`اكتب اسم المطعم عشان تأكد: ${name}`, i); };
async function remove(x) {
  if (!await ask({ title: `تمسح مطعم «${x.name}»؟`, yes: 'امسح المطعم', no: 'سيبه', keep: true, text: [
    `المنيو هيختفي دلوقتي${x.item_count ? `، وفيه ${count(x.item_count)}` : ''}. تقدر ترجّعه خلال 7 أيام من صفحة «مطاعمي»، وبعدها بيتمسح نهائي.`,
    'أي كود QR مطبوع للمطعم ده هيقف لحد ما ترجّعه.'], fields: [typed(x.name)] })) return false;
  await call('delete_restaurant', { p_id: x.id }); draft.drop(x.id);
  return true;
}

/* ---------- details ---------- */
function info(box) {
  const f = { name: el('input', { class: 'in', required: true, minlength: 2, maxlength: 50, value: r.name }), tag: el('input', { class: 'in', maxlength: 90, value: r.tagline }), phone: el('input', { class: 'in', type: 'tel', dir: 'ltr', required: true, maxlength: 20, value: '+' + (r.phone || '') }) };
  const msg = err(), btn = el('button', { class: 'btn' }, 'احفظ البيانات'), more = placeFields(r, f.phone);
  box.replaceChildren(el('form', { class: 'panel', onsubmit: async e => {
    e.preventDefault(); msg.textContent = ''; const no = more.lack(); if (no) { msg.textContent = no[1]; no[0].focus(); return; } btn.disabled = true; const old = draft.get(r.id);
    try { r.rev = (await saveInfo({ id: r.id, name: f.name.value, tagline: f.tag.value, phone: f.phone.value, currency: r.currency, rev: r.rev, ...more.read() })).rev; if (old?.base === JSON.stringify(r.menu)) { old.rev = r.rev; try { localStorage[draft.key(r.id)] = JSON.stringify(old); } catch {} }
      try { me = await call('my_account'); const cur = me.restaurants.find(x => x.id === r.id); if (cur) Object.assign(r, cur); me.restaurants = me.restaurants.map(x => x.id === r.id ? r : x); } catch {}
      Object.assign(r, { name: f.name.value.trim(), tagline: f.tag.value.trim(), phone: f.phone.value.replace(/\D/g, '') }); board(); toast('البيانات اتحفظت'); }
    catch (x) { msg.textContent = x.message; btn.disabled = false; }
  } }, el('div', { class: 'info' }, field('اسم المطعم', f.name), address(), field('جملة تحت الاسم (اختياري)', f.tag), field('تليفون المطعم', f.phone, 'لمطل استوديو بس. مش بيظهر في المنيو.'), more.node, msg, el('div', {}, btn))), wipe());
}
// the address of the menu: free to change until the menu is first published, then locked for the printed codes
function address() {
  if (r.published_at) return el('div', { class: 'field' }, el('span', {}, 'رابط المنيو'), el('code', { class: 'locked' }, url().replace(/^https?:\/\//, '')), el('small', {}, 'المنيو اتنشر، فالرابط اتقفل عشان أي كود مطبوع يفضل شغال.'));
  const i = el('input', { maxlength: 32, value: r.slug, spellcheck: 'false', autocapitalize: 'off', 'aria-label': 'رابط المنيو', oninput: () => { i.value = i.value.toLowerCase().replace(/[\s_]+/g, '-').replace(/[^a-z0-9-]/g, ''); b.disabled = i.value === r.slug || i.value.length < 3; } }), hint = el('small', { role: 'status' }, 'تقدر تغيّره لحد أول نشر للمنيو. بعدها بيتقفل عشان الكود المطبوع يفضل شغال.');
  const b = el('button', { class: 'btn line', type: 'button', disabled: true, onclick: async () => { b.disabled = true; try { r.slug = await call('change_slug', { p_id: r.id, p_slug: i.value.replace(/^-+|-+$/g, '').replace(/-{2,}/g, '-') }); shown = `#/r/${r.slug}/info`; history.replaceState(null, '', shown); board(); toast('الرابط اتغيّر'); } catch (e) { hint.textContent = e.message; b.disabled = false; } } }, 'غيّر الرابط');
  return el('div', { class: 'field' }, el('span', {}, 'رابط المنيو'), el('div', { class: 'slug' }, el('span', {}, HOME.replace(/^https?:\/\//, '') + '/m/'), i), el('div', {}, b), hint);
}
function wipe() {
  if (r.status !== 'active') return el('p', { class: 'full muted' }, ERR.suspended);
  const x = r, msg = err(), btn = el('button', { class: 'btn line', onclick: async () => {
    btn.disabled = true; msg.textContent = '';
    try { if (await remove(x)) { dirty = false; me = await call('my_account'); go('#/'); toast(`«${x.name}» اتمسح`); } }
    catch (e) { msg.textContent = e.message; } finally { btn.disabled = false; }
  } }, svg('del'), 'امسح المطعم');
  return el('div', { class: 'panel acc wipe' }, el('h2', {}, 'مسح المطعم'), el('p', { class: 'muted' }, 'المنيو والكود المطبوع هيقفوا. تقدر ترجّعه خلال 7 أيام، وبعدها بيتمسح نهائي. لو عايز تغيّر الاسم أو الأصناف بس، عدّلهم من غير ما تمسح.'), msg, el('div', {}, btn));
}

/* ---------- studio admin ---------- */
const admin = (tab = '') => adminPage({ app, tab, call, toast, go, count, reload: async () => { me = await call('my_account'); if (at === 'all') route(); } });
load();
