// The first page for someone signed in: the same page, with their own card, numbers and last customers on top.
import { BASE } from './config.js';
import { el, $, call, store, personCard, cardView } from './kit.js';
import { hasSession, bearer, db } from './auth.js';
import { box } from './intro.js';
const page = document.documentElement, go = (s, what = '') => { store.set('shop', s.id); location.href = `${BASE}/app${what}`; };
function show(shops, i, people) {
  const s = shops[i], r = people[i], b = s.board, now = [b.ready > 0 && `كارتهم كمل وليهم هدية: ${b.ready}`, b.near > 0 && `فاضلهم ختم واحد: ${b.near}`].filter(Boolean);
  $('#hello').replaceChildren(el('h1', {}, 'أهلًا بيك في ', el('bdi', {}, s.name)),
    s.status === 'active' ? '' : el('p', { class: 'state' }, 'المحل واقف، الزباين والكاشير مش هيقدروا يفتحوا.'),
    el('dl', { class: 'nums' }, [['زباين', r.total || 0], ['أختام النهارده', b.today], ['هدايا اتسلمت', b.gifts]].map(([t, n]) => el('div', {}, el('dt', {}, t), el('dd', {}, String(n))))), now.length ? el('p', { class: 'now' }, now.join('، ')) : '',
    el('div', { class: 'ctas' }, el('button', { class: 'btn', onclick: () => go(s) }, 'الزباين'), el('button', { class: 'btn line', onclick: () => go(s, '#cashier') }, 'رابط الكاشير')));
  $('#mk').replaceChildren(cardView(s, { no: s.slug, stamps: Math.min(4, s.goal - 1), goal: s.goal, reward: s.reward, status: 'active' }).root, shops.length > 1 ? el('div', { class: 'kinds', role: 'group', 'aria-label': 'محلاتك' }, shops.map((x, j) => el('button', { 'aria-pressed': String(j === i), onclick: () => show(shops, j, people) }, x.name))) : '');
  const last = $('#last'); last.hidden = !r.list?.length;
  last.replaceChildren(el('header', { class: 'head' }, el('h2', {}, 'آخر الزباين')), el('ul', { class: 'found' }, (r.list || []).slice(0, 3).map(c => personCard(s, c, () => go(s, '#c' + c.code)))));
}
async function start() {
  const auth = await bearer().catch(() => ''), me = auth ? await call('o/me', {}, auth) : { error: 'not_signed_in' };
  if (me.error === 'not_signed_in') return page.classList.remove('signed');
  if (me.error) return; // no net: the page still stands, and "ادخل لمحلك" leads in
  $('#nav').replaceChildren(el('button', { class: 'btn line', onclick: async () => { await (await db()).auth.signOut({ scope: 'local' }).catch(() => {}); location.reload(); } }, 'اخرج'));
  if (!me.shops.length) return box.fill((await call('o/menu-name', {}, auth)).name);
  const people = await Promise.all(me.shops.map(s => call('o/people', { shop: s.id, q: '' }, auth))); // three shops at most
  show(me.shops, 0, people);
}
if (page.classList.contains('signed')) (hasSession() ? start() : Promise.resolve()).catch(() => {}).finally(() => page.classList.add('known'));
addEventListener('pageshow', e => { if (e.persisted && page.classList.contains('signed')) location.reload(); }); // back from the shop: fresh numbers
