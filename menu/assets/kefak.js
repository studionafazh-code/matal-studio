// The page of whoever came to eat: كيفك first, every restaurant under him. While the restaurants scroll, his box stays fixed at the top.
import { BASE, API } from './base.js';
import { el } from './render.js';
import { mountTalk } from './talk.js';

const root = document.getElementById('kefak'), ai = el('section', { class: 'ai', 'aria-label': 'كيفك' }), $ = q => ai.querySelector(q);
ai.append(el('p', { class: 'load' }, 'ثواني وأكون معاك…')); root.replaceChildren(ai);

/* ---------- fixed at the top ---------- */
// the panel is sticky with a negative top: all of it slides away except its last row, where one writes. "open" brings it back over the list
const peek = el('button', { class: 'peek', type: 'button', onclick: () => fold(!ai.classList.contains('stuck')) }); peek.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 9l7 7 7-7"/></svg>';
let open = false;
const fold = shut => { open = !shut; ai.classList.toggle('open', open); if (shut) document.activeElement?.blur?.(); paint(); };
const size = () => { const w = $('.write'); if (w) ai.style.setProperty('--fold', `${-(ai.offsetHeight - w.offsetHeight - 22)}px`); };
function paint() {
  const w = $('.write'); if (!w) return; const past = root.getBoundingClientRect().top < -(ai.offsetHeight - w.offsetHeight - 24);
  if (open && !past && root.getBoundingClientRect().top > -8) { open = false; ai.classList.remove('open'); }
  // at the very end of the page there may be less room than the talk needs: move up by the difference
  if (open && past) { const short = ai.offsetHeight + parseFloat(getComputedStyle(root).paddingBottom) - root.getBoundingClientRect().bottom; if (short > 1) scrollBy({ top: -short, behavior: 'instant' }); }
  ai.classList.toggle('stuck', past && !open); ai.classList.toggle('over', past && open);
  peek.setAttribute('aria-label', open ? 'ارجع للمطاعم' : 'افتح الكلام'); peek.title = peek.getAttribute('aria-label');
}
addEventListener('scroll', () => requestAnimationFrame(paint), { passive: true });
// moving the list, or touching it, puts the talk away again
for (const e of ['wheel', 'touchmove', 'pointerdown']) document.addEventListener(e, x => { if (ai.classList.contains('over') && !ai.contains(x.target) && !x.target.closest?.('dialog')) fold(true); }, { passive: true });
const front = () => { if (ai.classList.contains('stuck')) fold(false); };

/* ---------- every restaurant ---------- */
const plural = n => n === 1 ? 'مطعم واحد' : n === 2 ? 'مطعمين' : `${n} ${n % 100 > 2 && n % 100 < 11 ? 'مطاعم' : 'مطعم'}`, items = n => n === 1 ? 'صنف واحد' : n === 2 ? 'صنفين' : `${n} ${n % 100 > 2 && n % 100 < 11 ? 'أصناف' : 'صنف'}`;
const grid = el('div', { class: 'lists' }), head = el('p', { class: 'all-n', role: 'status' }), q = el('input', { class: 'in', type: 'search', maxlength: 40, placeholder: 'دوّر باسم المطعم أو نوع الأكل', 'aria-label': 'دوّر في المطاعم', oninput: () => { clearTimeout(wait); wait = setTimeout(() => load(), 300); } });
const more = el('button', { class: 'btn line', type: 'button', onclick: () => load(failed ?? true) }, 'ورّيني كمان'), all = el('section', { class: 'all', 'aria-labelledby': 'all-h' }, el('div', { class: 'all-t' }, el('h2', { id: 'all-h' }, 'كل المطاعم'), q), head, grid, el('div', { class: 'all-m' }, more));
let wait, turn = 0, at = 0, place = '', failed = null; // failed: which load to repeat
const card = r => el('a', { href: `${BASE}/m/${r.slug}` }, el('strong', {}, r.name), r.where && el('span', {}, r.where + (r.brings ? '، وعنده توصيل' : '')), r.cats.length > 0 && el('span', { class: 'cats' }, r.cats.join('، ')), el('u', {}, `افتح المنيو، ${items(r.n)}`));
async function load(next) {
  const me = ++turn; at = next ? at + 24 : 0; more.disabled = true; let r;
  try { r = await (await fetch(API + '/api/all?' + new URLSearchParams({ p: at, ...(q.value.trim() && { q: q.value.trim() }), ...(place && { z: place }) }))).json(); } catch { r = { error: 'net' }; }
  if (me !== turn) return; more.disabled = false;
  if (r.error) { head.textContent = 'المطاعم ما ظهرتش. راجع النت.'; more.textContent = 'جرّب تاني'; more.hidden = false; failed = !!next; if (next) at -= 24; return; }
  failed = null; more.textContent = 'ورّيني كمان';
  if (r.on === false) return all.remove();
  head.textContent = q.value.trim() ? (r.n ? `لقينا ${plural(r.n)}` : 'مفيش مطعم بالاسم ده. اسأل كيفك فوق.') : !r.n ? 'لسه مفيش مطاعم مسجلة.' : plural(r.n) + (r.near ? '، والأقرب ليك في الأول' : '');
  grid[next ? 'append' : 'replaceChildren'](...r.items.map(card)); more.hidden = !r.more;
}

root.append(all); load();
const talk = await mountTalk(ai, { on: { talk: front, place: s => { const z = String(s.zone || '').startsWith('*') ? '' : s.zone || ''; if (z !== place) { place = z; load(); } },
  // when the meals arrive the whole panel comes into view
  shown: back => { if (!back && !open) requestAnimationFrame(() => { const r = ai.getBoundingClientRect(); if (r.bottom > innerHeight) scrollBy({ top: r.top }); }); } } });
if (!talk.off) { $('.write').prepend(peek); talk.box.addEventListener('focus', front); new ResizeObserver(() => { size(); paint(); }).observe(ai); size(); paint(); }
