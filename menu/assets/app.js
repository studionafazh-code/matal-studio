import { BASE, HOME, API, STUDIO, KEY } from './base.js';
import { el, renderMenu } from './render.js';
import { db, mountAuth } from './auth.js';
import { qrSVG, posterSVG, cardsSVG } from './poster.js';
import { ask, askLogout, avatar, svg, I } from './ui.js';
import { adminPage, noteCard, KIND } from './admin.js';
import { NAME, missing } from './kefak-config.js';
import { placeFields } from './place-form.js';
import { parseMenu } from './paste.js';
import { draft as made, photos } from './draft.js';
import { starter } from './start.js';
import { lines, blank, count, estimate, put, payload, used } from './lines.js';
import { questions } from './questions.js';
import { ordersPage } from './orders.js';

const $ = id => document.getElementById(id), app = $('app'), rail = $('rail');
let me, r, menu, dirty = false, tab = 'menu', refresh = () => {}, fresh = '';
const LIMITS = { min_items: 3, max_items: 80, max_categories: 15 }; // before sign-in. The server keeps its own

const ERR = {
  quota: 'الحساب ده وصل للحد المسموح من المطاعم. محتاج أكتر؟ كلّم مطل استوديو.', too_many: 'اتعمل مطاعم كتير من نفس الشبكة النهارده. جرّب بكرة.',
  phone_taken: 'الرقم ده متسجل لمطعم تاني. اكتب رقم مطعمك.', bad_phone: 'رقم التليفون مش مظبوط. اكتبه كامل بكود البلد.', slug_taken: 'الرابط ده محجوز. اختار غيره.',
  limited: 'قريت صور كتير النهارده. كمّل باللصق أو الكتابة، أو جرّب بكرة.', full: 'قراية الصور خلصت النهارده على الموقع كله. كمّل باللصق أو الكتابة، أو جرّب بكرة.', down: 'قراية الصور مش شغالة دلوقتي. كمّل باللصق أو الكتابة.',
  no_links: 'مينفعش تكتب روابط في الأسماء أو الوصف.', conflict: 'المنيو اتعدّل من جهاز تاني. حدّث الصفحة عشان تشوف آخر نسخة، وبعدها عدّل.',
  too_many_items: 'وصلت للحد الأقصى للأصناف.', too_many_categories: 'وصلت للحد الأقصى للأقسام.', bad_menu: 'فيه صنف اسمه أو سعره ناقص.', not_signed_in: 'جلستك خلصت. سجّل دخول تاني.', not_yours: 'المطعم ده مش على حسابك.', suspended: 'المطعم ده متوقف من الإدارة، فمينفعش تمسحه. كلّم مطل استوديو.', forbidden: 'مش مسموح.', banned: 'حسابك محظور من إدارة الموقع.',
  need_radius: 'اكتب بتوصّل لحد كام كيلو.', need_zone: 'اختار منطقة المطعم من القايمة.', need_service: 'اختار بتقدّم الأكل إزاي، واحدة على الأقل.', bad_map: 'لينك الخريطة لازم يكون من Google Maps ويبدأ بـ https://', place_phone: 'الرقم في العنوان ليه خانة لوحده تحت.', slug_locked: 'الرابط اتقفل عشان الكود المطبوع يفضل شغال.', gone: 'مدة الرجوع خلصت، والمطعم اتمسح نهائي.',
  no_way: 'مطعمك متسجل توصيل بس، والطلب من المنيو لسه بيشتغل للأكل في المكان والاستلام.',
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
const err = () => el('p', { class: 'msg', role: 'alert' });
const live = (x = r) => x.status === 'active' && x.item_count >= me.min_items;

/* ---------- entry ---------- */
async function load() {
  app.setAttribute('aria-busy', 'true');
  let s; try { s = (await (await db()).auth.getSession()).data.session; } catch {}
  if (!s) return made.get()?.way || location.hash === '#/start' ? start() : signIn();
  try { me = await call('my_account'); }
  catch (e) {
    if (e.code === 'not_signed_in' || /jwt/i.test(e.code)) { await (await db()).auth.signOut({ scope: 'local' }); return signIn(); }
    return app.replaceChildren(el('div', { class: 'panel gate' }, el('h1', {}, 'اللوحة ما فتحتش'), el('p', {}, e.message), el('button', { class: 'btn', onclick: load }, 'جرّب تاني')));
  }
  if (me.banned) return bannedPage();
  seen = Date.now(); document.body.classList.add('signed'); rail.hidden = false;
  if (made.get()?.way && location.hash !== '#/start') history.replaceState(null, '', '#/start'); // a menu was being made on this phone: go on with it
  route();
}
function signIn() {
  document.body.classList.remove('signed'); rail.hidden = true; app.removeAttribute('aria-busy'); me = r = null; shown = '';
  const a = el('div', { class: 'auth' });
  app.replaceChildren(el('div', { class: 'panel gate' }, el('h1', {}, 'ادخل على المنيو بتاعك'), el('p', {}, 'اكتب نفس الإيميل اللي عملت بيه المنيو.'), a, el('p', {}, 'أول مرة؟ ', el('a', { href: BASE + '/matam' }, 'اعمل منيو مطعمك'))));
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
  // one restaurant opens on itself, and none opens on making one. The list is for whoever has more, or has something in the bin
  const all = me.restaurants, extra = me.removed.length + (me.trash || []).length;
  if (!page && all.length === 1 && !extra) return history.replaceState(null, '', `#/r/${all[0].slug}/menu`), route();
  if (!page && !all.length && !extra && me.can_create || page === 'new') return history.replaceState(null, '', '#/start'), route();
  const name = x ? 'r' : page === 'start' && (me.can_create || made.get()?.id) ? 'start' : page === 'account' ? 'account' : page === 'all' && me.is_admin ? 'all' : page === 'inbox' ? 'inbox' : 'home';
  if (name !== 'r') r = menu = null;
  shown = location.hash || '#/'; if (name === 'r' && !t) shown = `#/r/${slug}/menu`;
  drawRail(name); app.removeAttribute('aria-busy');
  if (x) { pick(x); tab = ['menu', 'qr', 'info', 'kefak', 'orders'].includes(t) ? t : 'menu'; board(); } else ({ home, start, account, inbox, all: () => admin(slug) })[name]();
  document.title = `${x ? x.name : { home: 'مطاعمي', start: 'منيو جديد', account: 'حسابي', inbox: 'الإشعارات', all: 'لوحة التحكم' }[name]} | مطل منيو`;
  scrollTo({ top: 0, behavior: 'instant' });
}
addEventListener('hashchange', route);
let at = 'home';
function drawRail(now) {
  at = now; const fresh = me.notices.filter(n => !n.read).length;
  $('me').replaceChildren(el('a', { class: 'me', href: '#/account' }, avatar(me.email), el('span', {}, el('bdi', {}, me.email), el('small', {}, `${me.restaurants.length} من ${me.max_restaurants} مطاعم`))));
  menuOpen(false);
  $('nav').replaceChildren(...[me.restaurants.length === 1 ? [`#/r/${me.restaurants[0].slug}/menu`, 'shop', 'المنيو', ['r']] : ['#/mine', 'shop', 'مطاعمي', ['home', 'r', 'start']], ['#/inbox', 'bell', 'الإشعارات', ['inbox']], ['#/account', 'me', 'حسابي', ['account']], ...(me.is_admin ? [['#/all', 'all', 'لوحة التحكم', ['all']]] : [])]
    .map(([href, ic, n, on]) => el('a', { href, 'aria-current': on.includes(at) ? 'page' : null }, svg(ic), n, ic === 'bell' && fresh > 0 && el('b', { class: 'badge' }, fresh, el('span', { class: 'sr' }, ' جديد')))), el('button', { class: 'out in-nav', type: 'button', onclick: logout }, svg('out'), 'خروج'));
  more.classList.toggle('dot', fresh > 0);
}
// on a phone the whole list sits behind one button
const more = el('button', { class: 'ic more-n', id: 'more', type: 'button', 'aria-label': 'القايمة', 'aria-controls': 'nav', 'aria-expanded': 'false', onclick: () => menuOpen(!rail.classList.contains('open')) }); more.append(svg('all')); rail.append(more);
const menuOpen = on => { rail.classList.toggle('open', on); more.setAttribute('aria-expanded', String(on)); };
document.addEventListener('click', e => { if (!rail.contains(e.target)) menuOpen(false); }); document.addEventListener('keydown', e => { if (e.key === 'Escape' && rail.classList.contains('open')) { menuOpen(false); more.focus(); } });

/* ---------- my restaurants ---------- */
const PEAKS = '<svg viewBox="0 0 120 100" aria-hidden="true"><path d="M5 95L32 22 60 95Z" fill="#415950"/><path d="M52 95L86 14 115 95Z" fill="#415950"/><circle cx="60" cy="18" r="9" fill="#cca97d"/><path d="M5 10V95H20V42L60 80 100 42V95H115V10L60 62Z" fill="#f3f0ea"/></svg>';
const noPlace = x => !x.zone && !x.zone_note;
const until = d => new Date(d).toLocaleDateString('ar-EG', { weekday: 'long', day: 'numeric', month: 'long' });
const state = x => x.status !== 'active' ? ['off', 'متوقف من الإدارة'] : live(x) ? ['on', 'ظاهر للزباين'] : ['wait', `ناقص ${count(me.min_items - x.item_count)} عشان يظهر`];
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
  app.replaceChildren(top ? el('a', { class: `strip ${top.kind}`, href: '#/inbox' }, svg('bell'), el('span', {}, el('b', {}, KIND[top.kind] + ': '), top.title), el('u', {}, 'افتح الإشعارات')) : '', el('div', { class: 'head' }, el('div', {}, el('h1', {}, 'مطاعمي'), el('p', { class: 'muted' }, none ? 'صوّر المنيو الورق، وخد لينك وكود للترابيزات.' : 'دوس على المطعم عشان تعدّل المنيو وتطبع الكود.'))),
    el('div', { class: 'rests' }, me.restaurants.map(card), me.removed.map(gone), (me.trash || []).map(bin), me.can_create && el('a', { class: 'rest add-r', href: '#/start' }, svg('plus'), el('strong', {}, none ? 'اعمل أول منيو' : 'أضف مطعم'), el('span', { class: 'muted' }, none ? 'صوّر المنيو الورق' : left === 1 ? 'باقيلك مطعم واحد' : left === 2 ? 'باقيلك مطعمين' : `باقيلك ${left} مطاعم`))),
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
      el('div', { class: 'acts-b' }, el('a', { class: 'btn', href: '#/mine' }, 'كل مطاعمي'), me.can_create && me.restaurants.length > 0 && el('a', { class: 'btn line', href: '#/start' }, 'أضف مطعم'))),
    el('div', { class: 'panel acc' }, el('h2', {}, 'الخروج من الجهاز ده'), el('p', { class: 'muted' }, 'الدخول تاني بيحتاج كود جديد على إيميلك، والأكواد ليها حد. اخرج بس لو الجهاز مش بتاعك.'), el('div', {}, el('button', { class: 'btn line', onclick: logout }, 'خروج'))));
}

/* ---------- new restaurant ---------- */
const TR = { ا: 'a', أ: 'a', إ: 'e', آ: 'a', ب: 'b', ت: 't', ث: 'th', ج: 'g', ح: 'h', خ: 'kh', د: 'd', ذ: 'z', ر: 'r', ز: 'z', س: 's', ش: 'sh', ص: 's', ض: 'd', ط: 't', ظ: 'z', ع: 'a', غ: 'gh', ف: 'f', ق: 'q', ك: 'k', ل: 'l', م: 'm', ن: 'n', ه: 'h', ة: 'a', و: 'o', ي: 'y', ى: 'a', ئ: 'e', ؤ: 'o' };
const slugify = s => s.replace(/^مطعم\s+/, '').toLowerCase().replace(/[\u0621-\u064a]/g, c => TR[c] || '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 32).replace(/-+$/, '');
// a free address made from the name. The owner can change it later, before printing
async function freeSlug(name) {
  const b = slugify(name).slice(0, 27).replace(/-+$/, ''), rand = () => Math.random().toString(36).slice(2, 6), base = b.length >= 3 ? b : `menu-${rand()}`;
  for (const s of [base, `${base}-2`, `${base}-3`, `${base}-${rand()}`]) if (await call('slug_free', { p_slug: s })) return s;
  return `${base.slice(0, 22)}-${rand()}${rand()}`;
}
/* 1 name and photo   2 check the prices   3 the code. What is made here stays on the phone until it is saved */
let reading = null;
function start() {
  const d = made.get(); app.removeAttribute('aria-busy');
  if (!me) { rail.hidden = true; document.title = 'منيو جديد | مطل منيو'; }
  if (!d?.way) { const a = el('div', { class: 'auth' }); app.replaceChildren(el('div', { class: 'panel gate' }, el('h1', {}, 'منيو مطعمك على الموبايل'), a)); return starter(a, { onReady: start }); }
  if (d.cats?.length) return d.ask && !me ? mailStep(d) : review(d);
  if (d.way === 'paste') return pasteStep(d);
  return me ? readPhotos(d) : mailStep(d);
}
const restart = () => { made.set({ way: null, cats: null, text: '', ask: false }); photos.drop(); start(); };
function mailStep(d) {
  const a = el('div', { class: 'auth' });
  app.replaceChildren(el('div', { class: 'panel gate' }, el('h1', {}, 'اكتب إيميلك عشان نحفظ المنيو'), el('p', {}, d.way === 'photo' && !d.cats ? `${d.n === 1 ? 'الصورة جاهزة' : 'الصور جاهزة'}. هنقراها أول ما تدخل الكود.` : 'المنيو بتاعك مكتوب ومحفوظ على الموبايل ده. هيتنشر أول ما تدخل الكود.'), a, el('div', {}, el('button', { class: 'txt', type: 'button', onclick: () => d.cats ? (made.set({ ask: false }), start()) : restart() }, 'رجوع'))));
  mountAuth(a, { onDone: load, label: 'إيميلك' });
}
const how = () => [el('p', {}, 'كل صنف في سطر ومعاه سعره. اللي بين القوسين ( ) بيبقى الوصف، والسطر اللي من غير سعر بيبقى اسم قسم.'), el('p', { class: 'muted' }, 'الباقي بيتملى لوحده بالذكاء الاصطناعي: نوع كل صنف، ويكفّي كام، وفيه إيه.')];
function pasteStep(d) {
  const msg = err(), box = el('textarea', { class: 'in', rows: 10, 'aria-label': 'المنيو مكتوب', placeholder: 'مشويات\nكفتة على الفحم (نص كيلو مع عيش وسلطة) 260\nشيش طاووق (ربع كيلو) 130\n\nمشروبات\nشاي 10', value: d.text || '', oninput: () => made.set({ text: box.value }) });
  app.replaceChildren(el('div', { class: 'panel gate' }, el('h1', {}, 'الصق المنيو'), ...how(), box, msg, el('div', { class: 'acts-b' }, el('button', { class: 'btn', type: 'button', onclick: () => { const c = pasted(box.value); if (!c.length) { msg.textContent = 'مالقيناش أصناف. اكتب كل صنف في سطر ومعاه سعره.'; return; } made.set({ cats: c }); start(); } }, 'رتّبه'), el('button', { class: 'btn line', type: 'button', onclick: restart }, 'رجوع')))); box.focus();
}
// a line with two numbers, or with its number first, has no clear price: it is left empty for the owner
const pasted = t => parseMenu(t).filter(c => c.items.length).map(c => ({ name: c.name.slice(0, 40), items: c.items.map(({ raw, why, ...i }) => { const two = /أكتر من سعر|أول السطر/.test(why || ''); return { ...i, desc: i.desc || '', price: two ? '' : i.price, ...(why && { why: /الاسم/.test(why) ? why : `السعر مش واضح في «${raw}»` }) }; }) }));
async function readPhotos(d) {
  const say = el('p', { role: 'status' }, 'ثواني، ومش هتحتاج تكتب حاجة.');
  app.replaceChildren(el('div', { class: 'panel gate wait' }, el('h1', {}, 'بنقرا المنيو…'), say, el('i', { class: 'bar-w', 'aria-hidden': 'true' })));
  reading ||= (async () => {
    const all = await photos.get(); if (!all.length) return { error: 'gone' };
    const { data } = await (await db()).auth.getSession(), out = await Promise.all(all.map(p => fetch(API + '/api/read-menu', { method: 'POST', headers: { 'content-type': 'text/plain', authorization: 'Bearer ' + data.session?.access_token }, body: p }).then(x => x.json(), () => ({ error: 'net' }))));
    const cats = []; for (const o of out) for (const s of o.sections || []) { const at = s.name ? cats.find(c => c.name === s.name) : cats.at(-1), items = s.items.map(({ odd, ...i }) => ({ ...i, ...(odd && { why: 'السعر مش باين في الصورة' }) })); at ? at.items.push(...items) : cats.push({ name: s.name, items }); }
    return { cats, missed: out.flatMap((o, n) => o.sections ? [] : [n + 1]), n: all.length, error: out.find(o => o.error)?.error };
  })();
  const g = await reading; reading = null; if (made.get()?.way !== 'photo') return;
  if (g.cats?.length) { made.set({ cats: g.cats, missed: g.missed }); photos.drop(); return start(); }
  const other = (way, x) => () => { made.set({ way, ...x }); photos.drop(); start(); }, seen = g.error !== 'gone' && !g.error;
  app.replaceChildren(el('div', { class: 'panel gate' }, el('h1', {}, seen ? 'مالقيناش أصناف في الصورة' : g.error === 'gone' ? 'الصور مش موجودة على الجهاز ده' : 'الصور ما اتقرتش'), el('p', { role: 'alert' }, seen ? 'صوّر المنيو من قريب وفي نور كويس، أو الصقه مكتوب.' : g.error === 'gone' ? 'صوّر المنيو تاني، أو الصقه مكتوب.' : ERR[g.error] || 'راجع الإنترنت وجرّب تاني، أو الصق المنيو مكتوب.'),
    el('div', { class: 'acts-b' }, el('button', { class: 'btn', type: 'button', onclick: other('paste') }, 'الصق المنيو مكتوب'), el('button', { class: 'btn line', type: 'button', onclick: other('type', { cats: [{ name: '', items: [blank()] }] }) }, 'اكتبه بإيدك')), el('div', {}, el('button', { class: 'txt', type: 'button', onclick: () => ['limited', 'full', 'gone'].includes(g.error) || seen ? restart() : start() }, seen || g.error === 'gone' ? 'صوّره تاني' : ['limited', 'full'].includes(g.error) ? 'رجوع' : 'جرّب تاني'))));
}
function review(d) {
  const cats = d.cats, L = me || LIMITS, msg = err(), odd = cats.flatMap(c => c.items).filter(i => i.why).length;
  const ed = lines(cats, { max: L.max_items, maxCats: L.max_categories, say: toast, changed: () => made.set({ cats }), think, eager: true }), btn = el('button', { class: 'btn', type: 'button', onclick: () => publish() }, 'انشر المنيو');
  const publish = async () => {
    msg.textContent = ''; const no = ed.lack(), n = ed.total(); if (no) return toast(msg.textContent = no);
    if (n < L.min_items) return toast(msg.textContent = `المنيو بيطلع من أول ${L.min_items} أصناف. عندك ${count(n)}.`); if (n > L.max_items) return toast(msg.textContent = `عندك ${count(n)}، والحد ${L.max_items}. امسح شوية.`);
    if (cats.filter(c => c.items.some(used)).length > L.max_categories) return toast(msg.textContent = ERR.too_many_categories);
    if (!me) { made.set({ ask: true, cats }); return start(); }
    btn.disabled = true; btn.textContent = 'بننشر المنيو…';
    try {
      let { id, slug, rev = 1 } = made.get() || {};
      if (!id) for (let k = 0; !id; k++) { slug = await freeSlug(d.name); try { id = (await saveInfo({ name: d.name, slug })).id; } catch (e) { if (e.code !== 'slug_taken' || k > 1) throw e; } }
      made.set({ id, slug }); const left = estimate(cats), x = await call('save_menu', { p_id: id, p_menu: payload(cats), p_rev: rev });
      me = await call('my_account'); made.drop(); fresh = id; dirty = false; r = menu = null; const saved = me.restaurants.find(y => y.id === id); better(saved, x.menu, left); go(`#/r/${saved.slug}/qr`);
    } catch (e) { toast(msg.textContent = e.message); btn.disabled = false; btn.textContent = 'انشر المنيو'; }
  };
  app.replaceChildren(el('div', { class: 'head' }, el('div', {}, el('h1', {}, 'راجع الأسعار'), el('p', { class: 'muted' }, d.name, odd ? `. ${odd === 1 ? 'فيه سعر واحد محتاج مراجعة' : `فيه ${odd} محتاجين مراجعة`}.` : '', d.missed?.length ? ` ${d.missed.length === 1 ? `الصورة رقم ${d.missed[0]} ما اتقرتش` : 'فيه صور ما اتقرتش'}، ضيف أصنافها بإيدك.` : ''))),
    el('div', { class: 'panel' }, ed.node, msg), el('div', {}, el('button', { class: 'txt again', type: 'button', onclick: async () => { if (!cats.some(c => c.items.some(used)) || await ask({ title: 'تبدأ من الأول؟', text: 'الأصناف اللي على الشاشة هتتمسح من الموبايل ده.', yes: 'ابدأ من الأول', keep: true })) restart(); } }, 'ابدأ من الأول')), el('div', { class: 'save on' }, btn));
  if (d.ask && me) { made.set({ ask: false }); publish(); }
}
// asks the AI what these dishes are, how many they feed and what is in them. The server wants a restaurant of this account; the very first menu has none before it is out
function think(list, id = made.get()?.id || r?.id || me?.restaurants[0]?.id) {
  if (!me || !id || me.kefak === false || !list.length) return null;
  return (async () => { const { data } = await (await db()).auth.getSession(), j = await (await fetch(API + '/api/suggest', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + data.session?.access_token }, body: JSON.stringify({ id, items: list.map(({ i, cat }) => ({ name: i.name.trim(), desc: (i.desc || '').trim(), cat })) }) })).json(); return j.ai && j.items || null; })();
}
// after the menu is out, the AI goes quietly over what it has not seen yet. It never changes a name, a price or anything the owner chose, and what it says is in a dish stays an estimate
async function better(x, saved, left) {
  const same = i => `${i.name.trim()}|${(i.desc || '').trim()}`, want = new Set(left.map(({ i }) => same(i))), it = saved.flatMap(c => c.items.map(i => ({ i, cat: c.name }))).filter(({ i }) => i.auto && want.has(same(i))).slice(0, 100);
  const got = it.length && await think(it, x.id)?.catch(() => null); if (!got) return;
  const m = structuredClone(saved), by = new Map(it.map(({ i }, k) => [i.id, got[k]])); m.forEach(c => c.items.forEach(i => { const g = by.get(i.id); if (g) put(i, g, true); }));
  const cur = me.restaurants.find(y => y.id === x.id); if (!cur || JSON.stringify(cur.menu) !== JSON.stringify(saved)) return;
  if (r?.id === x.id && dirty) return menu.forEach(c => c.items.forEach(i => { const g = by.get(i.id); if (g && i.auto) put(i, g, true); })); // being edited now: it goes with the next publish
  try { const d = await call('save_menu', { p_id: x.id, p_menu: payload(m), p_rev: cur.rev }); Object.assign(cur, { rev: d.rev, item_count: d.item_count, menu: d.menu }); if (r?.id === x.id && !dirty) { menu = structuredClone(d.menu); if (tab === 'menu' && !app.contains(document.activeElement)) editor(board.box); } } catch {}
}

/* ---------- one restaurant ---------- */
function board() {
  const box = el('div'), btn = el('button', { class: 'btn', type: 'button', onclick: persist }, 'انشر التعديلات'), save = el('div', { class: 'save' + (dirty ? ' on' : '') }, btn), status = el('div');
  Object.assign(board, { save, btn, box });
  board.status = () => status.replaceChildren(r.status !== 'active' ? el('p', { class: 'note' }, 'المنيو متوقف من الإدارة. كلّم مطل استوديو عشان يرجع.') : live() ? '' : el('p', { class: 'note' }, `المنيو لسه مش ظاهر للزباين. محتاج ${me.min_items} أصناف على الأقل، وعندك ${r.item_count}.`));
  const home = tab === 'menu', back = home ? me.restaurants.length > 1 && el('a', { class: 'back', href: '#/mine' }, svg('back'), 'مطاعمي') : el('a', { class: 'back', href: `#/r/${r.slug}/menu` }, svg('back'), r.name);
  app.replaceChildren(...[back, home && el('div', { class: 'head' }, el('h1', {}, r.name), el('div', { class: 'acts-b two-b' }, el('a', { class: 'btn', href: `#/r/${r.slug}/qr` }, 'الكود'), live() && el('a', { class: 'btn line', href: `#/r/${r.slug}/orders` }, 'الطلبات'), el('a', { class: 'btn line', href: `#/r/${r.slug}/info` }, 'بيانات المطعم'))), status, box, save].filter(Boolean));
  board.status(); refresh = () => {}; ({ menu: editor, qr, info, kefak: place, orders: b => ordersPage(b, { r, call, toast, menuUrl: url() }) })[tab](box);
}
const touch = () => { dirty = true; draft.put(); board.save.classList.add('on'); refresh(); };
addEventListener('beforeunload', e => { if (dirty) e.preventDefault(); });

async function persist() {
  if (tab !== 'menu') { go(`#/r/${r.slug}/menu`); await new Promise(ok => setTimeout(ok, 60)); }
  const no = board.lines.lack(); if (no) return toast(no);
  board.btn.disabled = true;
  try {
    const was = live(), x = r, left = estimate(menu), d = await call('save_menu', { p_id: r.id, p_menu: payload(menu), p_rev: r.rev });
    Object.assign(r, { rev: d.rev, item_count: d.item_count, menu: d.menu }); menu = structuredClone(d.menu); dirty = false; draft.drop(r.id); r.published_at ||= live() ? new Date().toISOString() : null;
    board.save.classList.remove('on'); board.status(); if (tab === 'menu') editor(board.box);
    toast(live() ? (was ? 'اتنشر' : 'مبروك، المنيو بقى ظاهر للزباين') : 'اتحفظ'); better(x, d.menu, left);
  } catch (e) { toast(e.message); } finally { board.btn.disabled = false; }
}
function editor(box) {
  const view = el('div'); if (!menu.length) menu.push({ name: '', items: [blank()] });
  refresh = () => renderMenu(view, { ...r, menu: menu.map(c => ({ ...c, items: c.items.filter(i => i.name.trim()) })) }, { preview: true });
  const ed = board.lines = lines(menu, { max: me.max_items, maxCats: me.max_categories, say: toast, changed: touch, think, eager: dirty });
  // what was typed before the page closed. Offered only over the same menu it was typed on
  const old = !dirty && draft.get(r.id), saved = el('div');
  if (old && JSON.stringify(old.menu) !== JSON.stringify(r.menu)) {
    const fits = old.rev === r.rev || old.base === JSON.stringify(r.menu), shut = () => { draft.drop(r.id); saved.replaceChildren(); };
    saved.append(el('section', { class: 'note back-n' }, el('p', {}, fits ? 'لقينا تعديلات ما اتنشرتش. نرجّعها؟' : 'كان فيه تعديلات ما اتنشرتش، بس المنيو اتعدّل بعدها، فسبنا الأحدث.'), el('div', { class: 'acts-b' }, fits && el('button', { class: 'btn', type: 'button', onclick: () => { menu = old.menu; dirty = true; touch(); editor(box); } }, 'رجّعها'), el('button', { class: 'btn line', type: 'button', onclick: shut }, fits ? 'لأ، سيبها' : 'تمام'))));
  }
  const paste = el('button', { class: 'txt', type: 'button', onclick: () => pasteBox(cats => { cats.forEach(c => { const at = menu.find(x => x.name.trim() === c.name.trim()); at ? at.items.push(...c.items) : menu.push(c); }); menu.forEach(c => { c.items = c.items.filter(used); }); menu = menu.filter(c => c.items.length); touch(); editor(box); }) }, 'عندك أصناف مكتوبة؟ الصقها');
  // the phone beside the items can be put away, and stays away until it is asked for
  let seen = true; try { seen = localStorage[KEY + 'preview'] !== '0'; } catch {}
  const eye = el('button', { class: 'btn line eye', type: 'button', 'aria-controls': 'pv', onclick: () => { seen = !seen; try { localStorage[KEY + 'preview'] = seen ? '1' : '0'; } catch {} look(); } }), look = () => { eye.textContent = seen ? 'اخفي الموبايل' : 'ورّيني الموبايل'; eye.setAttribute('aria-expanded', String(seen)); work.classList.toggle('no-pv', !seen); };
  const work = el('div', { class: 'work' }, el('div', { class: 'edit' }, saved, el('div', { class: 'panel' }, ed.node), el('div', {}, paste)), el('aside', { class: 'side' }, eye, el('div', { class: 'phone', id: 'pv' }, el('div', { class: 'screen', tabindex: 0, 'aria-label': 'معاينة المنيو' }, view))));
  box.replaceChildren(work); look(); refresh();
}
function pasteBox(done) {
  const d = el('dialog', { class: 'ask paste', 'aria-labelledby': 'pst' }), msg = err(), box = el('textarea', { class: 'in', rows: 9, 'aria-label': 'الأصناف مكتوبة', placeholder: 'مشويات\nكفتة على الفحم (نص كيلو مع عيش وسلطة) 260\nشيش طاووق (ربع كيلو) 130' }); d.addEventListener('close', () => d.remove());
  d.append(el('h2', { id: 'pst' }, 'الصق الأصناف'), ...how(), box, msg, el('div', { class: 'ask-b' }, el('button', { class: 'btn', type: 'button', onclick: () => { const c = pasted(box.value); if (!c.length) { msg.textContent = 'مالقيناش أصناف. اكتب كل صنف في سطر ومعاه سعره.'; return; } d.close(); done(c); } }, 'رتّبها'), el('button', { class: 'btn line', type: 'button', onclick: () => d.close() }, 'رجوع')));
  document.body.append(d); d.showModal(); box.focus();
}
const upsell = () => el('div', { class: 'up' }, el('div', {}, el('h2', {}, 'عايز الزبون يطلب من الموبايل؟'), el('p', {}, 'المنيو ده للعرض بس. مطل استوديو بيعملك موقع بطلبات وتوصيل وصور ودومين باسم مطعمك.')), el('a', { class: 'btn', href: STUDIO + '/#contact' }, 'اطلب موقع لمطعمك'));

/* ---------- QR ---------- */
const down = (href, name) => { const a = el('a', { href, download: name }); document.body.append(a); a.click(); a.remove(); };
// the first time the code leaves this page, its address is fixed for good
const lock = () => { if (r.slug_open) { r.slug_open = false; const x = r; call('lock_slug', { p_id: r.id }).catch(() => { x.slug_open = true; }); } };
function qr(box) {
  const code = el('div', { class: 'code' }), svgs = qrSVG(url()), first = fresh === r.id; code.innerHTML = svgs;
  const png = () => { lock(); const im = new Image(); im.onload = () => { const c = el('canvas', { width: 2048, height: 2048 }), g = c.getContext('2d'); g.imageSmoothingEnabled = false; g.drawImage(im, 0, 0, 2048, 2048); c.toBlob(b => { const u = URL.createObjectURL(b); down(u, `qr-${r.slug}.png`); setTimeout(() => URL.revokeObjectURL(u), 5e3); }); }; im.src = 'data:image/svg+xml,' + encodeURIComponent(svgs); };
  const print = () => {
    const d = el('dialog', { class: 'ask pr', 'aria-labelledby': 'pr-t' }), go = s => { lock(); d.close(); document.getElementById('print').innerHTML = s; document.fonts.ready.then(() => window.print()); }; d.addEventListener('close', () => d.remove()); d.addEventListener('click', e => { if (e.target === d) d.close(); });
    const sheet = (s, t, text, full) => { const p = el('span', { class: 'paper', 'aria-hidden': 'true' }); p.innerHTML = s; return el('button', { class: 'pr-b', type: 'button', onclick: () => go(full()) }, p, el('strong', {}, t), el('small', {}, text)); };
    d.append(el('h2', { id: 'pr-t' }, 'تطبع إيه؟'), el('div', { class: 'pr-2' }, sheet(posterSVG(r.name, url(), 'pv'), 'بوستر', 'ورقة للحيطة أو الباب', () => posterSVG(r.name, url())), sheet(cardsSVG(r.name, url(), 'cv'), 'كروت ترابيزات', 'أربعة في الورقة', () => cardsSVG(r.name, url()))), el('div', { class: 'ask-b' }, el('button', { class: 'btn line', type: 'button', onclick: () => d.close() }, 'رجوع'))); document.body.append(d); d.showModal();
  };
  const copy = async () => { lock(); try { await navigator.clipboard.writeText(url()); toast('اللينك اتنسخ'); } catch { prompt('انسخ اللينك:', url()); } };
  box.replaceChildren(el('div', { class: 'out-c' }, el('h1', {}, live() ? (first ? 'المنيو طلع' : 'كود المنيو') : 'الكود جاهز'), code, el('a', { class: 'out-l', href: url(), target: '_blank', rel: 'noopener', dir: 'ltr' }, url().replace(/^https?:\/\//, '')),
    el('div', { class: 'out-b' }, el('button', { class: 'btn', type: 'button', onclick: print }, 'اطبعه'), el('button', { class: 'btn line', type: 'button', onclick: copy }, 'انسخ اللينك'), el('a', { class: 'btn line', href: 'https://wa.me/?text=' + encodeURIComponent(`منيو ${r.name}\n${url()}`), target: '_blank', rel: 'noopener', onclick: lock }, 'ابعته واتساب')),
    el('details', { class: 'out-m' }, el('summary', {}, 'صيغ تانية'), el('div', { class: 'acts-b' }, el('button', { class: 'btn line', type: 'button', onclick: png }, 'صورة PNG'), el('button', { class: 'btn line', type: 'button', onclick: () => { lock(); down('data:image/svg+xml,' + encodeURIComponent(svgs), `qr-${r.slug}.svg`); } }, 'ملف SVG للمطبعة'))),
    me.kefak !== false && noPlace(r) && !r.city && el('a', { class: 'ask-k', href: `#/r/${r.slug}/kefak` }, el('span', {}, `عايز زباين «${NAME}» يلاقوك؟`), el('u', {}, 'قول مكانك')),
    first && me.restaurants.length > 0 && el('a', { class: 'txt', href: `#/r/${r.slug}/menu` }, 'عدّل المنيو')));
}

/* ---------- three questions, only for being recommended ---------- */
function place(box) {
  questions(box, r, { done: async b => {
    r.rev = (await saveInfo({ id: r.id, name: r.name, tagline: r.tagline, phone: r.phone ? '+' + r.phone : '', currency: r.currency, place: r.place, map_url: r.map_url, rev: r.rev, listed: true, ...b })).rev;
    me = await call('my_account'); const cur = me.restaurants.find(x => x.id === r.id); if (cur) { r = cur; if (!dirty) menu = structuredClone(cur.menu); }
    toast(`تمام، زباين «${NAME}» هيلاقوك`); go(`#/r/${r.slug}/qr`);
  }, back: () => history.back() });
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
  const f = { name: el('input', { class: 'in', required: true, minlength: 2, maxlength: 50, value: r.name }), tag: el('input', { class: 'in', maxlength: 90, value: r.tagline }), phone: el('input', { class: 'in', type: 'tel', dir: 'ltr', maxlength: 20, value: r.phone ? '+' + r.phone : '', placeholder: '01xxxxxxxxx' }) };
  const none = noPlace(r) && !r.service?.length, msg = err(), btn = el('button', { class: 'btn' }, 'احفظ البيانات'), more = !none && placeFields(r, f.phone);
  box.replaceChildren(el('form', { class: 'panel', onsubmit: async e => {
    e.preventDefault(); msg.textContent = ''; const no = more && more.lack(); if (no) { msg.textContent = no[1]; no[0].focus(); return; } btn.disabled = true; const old = draft.get(r.id);
    try { r.rev = (await saveInfo({ id: r.id, name: f.name.value, tagline: f.tag.value, phone: f.phone.value, currency: r.currency, rev: r.rev, ...(more ? more.read() : { place: r.place }) })).rev; if (old?.base === JSON.stringify(r.menu)) { old.rev = r.rev; try { localStorage[draft.key(r.id)] = JSON.stringify(old); } catch {} }
      try { me = await call('my_account'); const cur = me.restaurants.find(x => x.id === r.id); if (cur) Object.assign(r, cur); me.restaurants = me.restaurants.map(x => x.id === r.id ? r : x); } catch {}
      Object.assign(r, { name: f.name.value.trim(), tagline: f.tag.value.trim() }); board(); toast('البيانات اتحفظت'); }
    catch (x) { msg.textContent = x.message; btn.disabled = false; }
  } }, el('div', { class: 'info' }, el('h1', {}, 'بيانات المطعم'), field('اسم المطعم', f.name), address(), field('جملة تحت الاسم (اختياري)', f.tag), field('تليفون المطعم (اختياري)', f.phone, 'لمطل استوديو بس، عشان نتواصل معاك. مش بيظهر في المنيو.'), more && more.node, msg, el('div', {}, btn))), kefakBox(), wipe(), upsell());
}
// how the restaurant does in "على كيفك", and what is still missing for it
function kefakBox() {
  const all = r.menu.flatMap(c => c.items), sure = all.filter(i => !i.auto && !missing(i).length).length, w = me.week?.[r.id];
  if (!all.length || me.kefak === false) return '';
  const l = [!r.service?.length && 'اختار بتقدّم الأكل إزاي', !r.order_contact && 'اكتب رقم التواصل مع الزباين'].filter(Boolean);
  return el('div', { class: 'rdy' }, el('div', { class: 'rdy-t' }, el('div', {}, el('h2', {}, `الترشيح في «${NAME}»`), el('p', {}, 'الزبون بيقول معاه كام وعددهم كام، وإحنا بنختارله من أصنافك.')), !noPlace(r) && r.listed && live() && el('a', { class: 'txt see', href: `${BASE}/m/${r.slug}`, target: '_blank', rel: 'noopener' }, 'جرّبه من منيو مطعمك')),
    noPlace(r) ? el('div', {}, el('a', { class: 'btn deep', href: `#/r/${r.slug}/kefak` }, 'قول مكانك')) : !r.listed ? el('p', { class: 'note' }, 'الظهور مقفول. افتحه من فوق.') : l.length > 0 && el('div', { class: 'note lacks' }, el('b', {}, 'عشان ناس أكتر تشوفك:'), el('ul', {}, l.map(t => el('li', {}, t)))),
    sure < all.length && el('p', { class: 'wk' }, `أكّدت مكونات ${sure} من ${all.length}. دي اختيارية: اللي عنده حساسية بنرشّحله الأصناف اللي أكّدتها بنفسك بس.`),
    w?.shown > 0 && el('p', { class: 'wk' }, `اترشّحت ${w.shown} مرة الأسبوع ده، و${w.opened} فتحوا المنيو.`));
}
// the address of the menu: free to change until the code is first printed or shared, then locked for good
function address() {
  if (r.published_at && !r.slug_open) return el('div', { class: 'field' }, el('span', {}, 'رابط المنيو'), el('code', { class: 'locked' }, url().replace(/^https?:\/\//, '')), el('small', {}, 'الرابط ثابت عشان أي كود مطبوع يفضل شغال.'));
  const i = el('input', { maxlength: 32, value: r.slug, spellcheck: 'false', autocapitalize: 'off', 'aria-label': 'رابط المنيو', oninput: () => { i.value = i.value.toLowerCase().replace(/[\s_]+/g, '-').replace(/[^a-z0-9-]/g, ''); b.disabled = i.value === r.slug || i.value.length < 3; } }), hint = el('small', { role: 'status' }, 'تقدر تغيّره لحد ما تطبع الكود أو تبعت اللينك. بعدها بيتقفل عشان المطبوع يفضل شغال.');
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
