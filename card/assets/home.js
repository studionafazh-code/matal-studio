// The first page for someone signed in: their shops, how today went, and the last customers.
import { BASE, HOME } from './config.js';
import { el, $, call, html, shape, wear, store, personCard } from './kit.js';
import { hasSession, bearer, db } from './auth.js';
const root = $('#home'), page = document.documentElement, out = () => page.classList.remove('signed');
const go = (s, what = '') => { store.set('shop', s.id); location.href = `${BASE}/app${what}`; };
function panel(s, r) {
  const b = s.board, total = r.total || 0, now = [b.ready > 0 && `كارتهم كمل وليهم هدية: ${b.ready}`, b.near > 0 && `فاضلهم ختم واحد: ${b.near}`].filter(Boolean);
  return el('section', { class: 'box shop' }, el('header', { class: 'head' }, el('div', { class: 'shop-n' }, wear(html(shape(s.stamp), 'span', 'ink'), s.color), el('h2', {}, s.name)), el('button', { class: 'btn deep', onclick: () => go(s) }, 'افتح المحل')),
    s.status !== 'active' && el('p', { class: 'state' }, 'المحل واقف، الزباين والكاشير مش هيقدروا يفتحوا.'),
    el('dl', { class: 'nums' }, [['زباين', total], ['أختام النهارده', b.today], ['هدايا اتسلمت', b.gifts]].map(([t, n]) => el('div', {}, el('dt', {}, t), el('dd', {}, String(n))))),
    now.length > 0 && el('p', { class: 'now' }, now.join('، ')),
    r.list?.length > 0 && [el('h3', {}, 'آخر الزباين'), el('ul', { class: 'found' }, r.list.slice(0, 3).map(c => personCard(s, c, () => go(s, '#c' + c.code))))],
    el('div', { class: 'go' }, el('button', { class: 'btn line', onclick: () => go(s, '#add') }, 'ضيف زبون'), el('a', { class: 'btn line', href: `${HOME}/s/${s.slug}`, target: '_blank' }, 'صفحة الكاشير')));
}
async function start() {
  root.replaceChildren(el('p', { class: 'wait', role: 'status' }, 'ثانية…'));
  const auth = await bearer().catch(() => ''), me = auth ? await call('o/me', {}, auth) : { error: 'not_signed_in' };
  if (me.error === 'not_signed_in') return out();
  if (me.error) return root.replaceChildren(el('section', { class: 'wait' }, el('p', {}, me.error === 'net' ? 'مفيش إنترنت. وصّل النت وجرّب تاني.' : 'السيرفر مشغول. جرّب تاني كمان شوية.'), el('button', { class: 'btn', onclick: start }, 'جرّب تاني')));
  const people = await Promise.all(me.shops.map(s => call('o/people', { shop: s.id, q: '' }, auth))); // three shops at most
  $('#nav').replaceChildren(el('button', { class: 'btn line', onclick: async () => { await (await db()).auth.signOut({ scope: 'local' }).catch(() => {}); location.reload(); } }, 'اخرج'));
  document.title = 'محلاتي | مطل لويلتي كارد';
  root.replaceChildren(el('header', { class: 'head' }, el('div', {}, el('h1', {}, me.shops.length > 1 ? 'محلاتك' : 'محلك'), el('p', { class: 'count' }, el('bdi', {}, me.email))), me.can_create && me.shops.length > 0 && el('button', { class: 'btn line', onclick: () => location.href = BASE + '/app#new' }, 'محل جديد')),
    ...me.shops.length ? me.shops.map((s, i) => panel(s, people[i])) : [el('section', { class: 'box one-page' }, el('h2', {}, 'لسه معملتش محل'), el('p', {}, 'اكتب اسم المحل والهدية، وبعدها ضيف زباينك.'), el('a', { class: 'btn deep', href: BASE + '/app' }, 'اعمل محلك'))]);
}
if (page.classList.contains('signed')) hasSession() ? start() : out();
addEventListener('pageshow', e => { if (e.persisted && hasSession()) start(); });
