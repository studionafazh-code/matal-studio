// The first page for someone signed in: the same page, with their own card, numbers and last customers on top.
import { BASE, HOME } from './config.js';
import { el, $, call, store, personCard } from './kit.js';
import { hasSession, bearer, db } from './auth.js';
import { own } from './intro.js';
const page = document.documentElement, go = (s, what = '') => { store.set('shop', s.id); location.href = `${BASE}/app${what}`; };
function show(s, r) {
  const b = s.board, now = [b.ready > 0 && `كارتهم كمل وليهم هدية: ${b.ready}`, b.near > 0 && `فاضلهم ختم واحد: ${b.near}`].filter(Boolean);
  $('#hello').replaceChildren(el('h1', {}, 'أهلًا بيك في ', el('bdi', {}, s.name)),
    s.status === 'active' ? '' : el('p', { class: 'state' }, 'المحل واقف، الزباين والكاشير مش هيقدروا يفتحوا.'),
    el('dl', { class: 'nums' }, [['زباين', r.total || 0], ['أختام النهارده', b.today], ['هدايا اتسلمت', b.gifts]].map(([t, n]) => el('div', {}, el('dt', {}, t), el('dd', {}, String(n))))), now.length ? el('p', { class: 'now' }, now.join('، ')) : '');
  $('#ctas').replaceChildren(el('button', { class: 'btn', onclick: () => go(s) }, 'افتح محلك'), el('button', { class: 'btn line', onclick: () => go(s, '#add') }, 'ضيف زبون'));
  const last = $('#last'); last.hidden = !r.list?.length;
  last.replaceChildren(el('header', { class: 'head' }, el('h2', {}, 'آخر الزباين'), el('a', { class: 'btn line', href: `${HOME}/s/${s.slug}`, target: '_blank' }, 'صفحة الكاشير')), el('ul', { class: 'found' }, (r.list || []).slice(0, 3).map(c => personCard(s, c, () => go(s, '#c' + c.code)))));
}
async function start() {
  const auth = await bearer().catch(() => ''), me = auth ? await call('o/me', {}, auth) : { error: 'not_signed_in' };
  if (me.error === 'not_signed_in') return page.classList.remove('signed');
  $('#nav').replaceChildren(el('button', { class: 'btn line', onclick: async () => { await (await db()).auth.signOut({ scope: 'local' }).catch(() => {}); location.reload(); } }, 'اخرج'));
  if (me.error) return $('#ctas a').textContent = 'افتح محلك'; // no net: the page still stands, and the button leads in
  if (!me.shops.length) return $('#ctas a').textContent = 'اعمل محلك';
  const people = await Promise.all(me.shops.map(s => call('o/people', { shop: s.id, q: '' }, auth))); // three shops at most
  own(me.shops, k => { const i = me.shops.findIndex(s => s.slug === k); show(me.shops[i], people[i]); });
}
if (page.classList.contains('signed')) (hasSession() ? start() : Promise.resolve()).catch(() => {}).finally(() => page.classList.add('known'));
addEventListener('pageshow', e => { if (e.persisted && page.classList.contains('signed')) location.reload(); }); // back from the shop: fresh numbers
