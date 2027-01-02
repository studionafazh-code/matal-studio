import { BASE, API, KEY } from './base.js';
import { renderMenu, el, PICK_ME } from './render.js';
import { contact, cash } from './order.js';
const root = document.getElementById('menu');
let d; try { d = JSON.parse(document.getElementById('data').textContent || 'null'); } catch { d = { state: 'error' }; }
// a page that came without the menu in it asks for it: the address says which one, and that one alone is counted
if (!d) {
  const slug = decodeURIComponent(location.pathname.slice(BASE.length)).match(/^\/m\/([a-z0-9-]{3,32})$/i)?.[1].toLowerCase(), k = new URLSearchParams(location.search).get('k') === '1' ? '&k=1' : '';
  root.replaceChildren(el('p', { class: 'load mnu-load', role: 'status' }, 'بنفتح المنيو…'));
  try { d = slug ? await (await fetch(`${API}/api/menu?r=${slug}${k}`)).json() : { state: 'missing' }; } catch { d = { state: 'error' }; }
  document.title = d.state === 'live' ? `منيو ${d.name}` : 'مطل منيو';
}
if (d.state === 'live') {
  const q = new URLSearchParams(location.search), picked = Object.fromEntries((q.get('i') || '').split(',').map(x => x.match(/^([0-9a-f]{10})(?:\*(\d{1,3}))?$/)).filter(Boolean).map(m => [m[1], Math.max(1, +(m[2] || 1))]));
  // counted once by the server; a refresh or a shared link should not carry it
  if (q.has('k')) { q.delete('k'); history.replaceState(null, '', location.pathname + (q.size ? '?' + q : '')); }
  renderMenu(root, d, { picked });
  const css = h => new Promise(ok => { const l = el('link', { rel: 'stylesheet', href: h, onload: ok, onerror: ok }); const m = document.head.querySelector('link[href$="/assets/matal.css"]'); m ? m.before(l) : document.head.append(l); }); // the identity file stays last
  // a shop that takes orders from its menu. If this part does not load, the menu is still a menu
  let cart; if (d.orders) try { const [{ mountCart }] = await Promise.all([import('./cart.js'), css(BASE + '/assets/cart.css')]); cart = mountCart(root, d, { table: q.get('t') }); } catch {}
  // the chosen meal stays in sight: its total, the way to reach the restaurant, and the way back
  const strip = (p, back) => {
    root.querySelector('.mnu-strip')?.remove(); const items = d.menu.flatMap(c => c.items).filter(i => p[i.id]).map(i => ({ name: i.name, qty: p[i.id], line: Math.round(i.price * 1000) * p[i.id] / 1000 })); if (!items.length) return;
    const total = Math.round(items.reduce((n, i) => n + i.line * 1000, 0)) / 1000, call = contact({ restaurant: d.name, contact: d.contact, items, total }, d.currency); let at = ''; try { at = JSON.parse(sessionStorage[KEY + 'talk']).at || ''; } catch {}
    root.append(el('aside', { class: 'mnu-strip', 'aria-label': 'الأكلة اللي اخترناها' }, el('p', {}, 'الإجمالي ', el('b', {}, cash(total, d.currency))), cart ? el('button', { class: 'go', type: 'button', onclick: () => { cart.add(p); root.querySelector('.mnu-strip')?.remove(); } }, 'ضيفهم للسلة') : call && el('a', { class: 'go', href: call.href, ...(call.out && { target: '_blank', rel: 'noopener noreferrer' }) }, call.t), back && el('a', { href: BASE + '/kefak' + at }, 'رجوع للأكلات')));
  };
  strip(picked, true); root.querySelector('.picked')?.scrollIntoView({ block: 'center' });

  /* ---------- "choose for me" opens beside the menu ---------- */
  // on a wide screen a column next to the menu; on a phone a sheet over its lower part that folds to one line. The link still works without any of this.
  const btn = document.getElementById('pick-me'), ASK_ALL = 'ندور في كل المطاعم؟', THIS = 'ارجع للمنيو ده بس'; let side, talk;
  const mark = x => {
    root.querySelectorAll('.picked').forEach(li => { li.classList.remove('picked'); li.querySelector('.pick-t')?.remove(); }); const p = Object.fromEntries(x.items.map(i => [i.id, i.qty]));
    for (const id in p) { const li = root.querySelector(`[data-i="${id}"]`); li?.classList.add('picked'); li?.append(el('div', { class: 'pick-t' }, `من الأكلة اللي اخترناها × ${p[id]}`)); }
    strip(p); fold(true); root.querySelector('.picked')?.scrollIntoView({ block: 'center' });
  };
  const names = () => { const on = !!side && !side.hidden, t = !on ? PICK_ME : talk && talk.s.r === null ? THIS : ASK_ALL; btn.textContent = t; if (side) side.querySelector('.sd-all').textContent = t; };
  const fold = f => { if (!side) return; const small = innerWidth < 900; side.classList.toggle('fold', f && small); side.querySelector('.sd-fold').setAttribute('aria-expanded', String(!side.classList.contains('fold'))); };
  const show = on => { side.hidden = !on; document.documentElement.classList.toggle('with-side', on); if (on) fold(false); names(); (on ? side.querySelector('.sd-x') : btn).focus({ preventScroll: true }); };
  const swap = () => talk && talk.scope(talk.s.r === null ? d.slug : null);
  async function start() {
    if (side) return side.hidden ? show(true) : swap();
    const box = el('div', { class: 'sd-b' }, el('p', { class: 'load' }, 'ثواني وأكون معاك…')), f = el('button', { class: 'sd-fold', type: 'button', onclick: () => fold(!side.classList.contains('fold')) }, el('b', {}, 'كيفك'), el('span', {}, 'بيختارلك الأكل'));
    side = el('aside', { class: 'kf side', 'aria-label': 'كيفك بيختارلك' }, el('div', { class: 'sd-h' }, f, el('button', { class: 'sd-all', type: 'button', onclick: swap }, ASK_ALL), el('button', { class: 'sd-x', type: 'button', 'aria-label': 'اقفل الكلام', onclick: () => show(false) }, '×')), box);
    try {
      const [{ mountTalk }] = await Promise.all([import('./talk.js'), css(BASE + '/assets/kefak.css'), css(BASE + '/assets/kefak-chat.css')]); document.body.append(side); show(true);
      talk = await mountTalk(box, { at: { slug: d.slug, name: d.name }, on: { mark, scope: names, talk: () => fold(false) } }); if (talk.off) side.querySelector('.sd-all').hidden = true; names();
    } catch { location.href = btn.href; }
  }
  btn?.addEventListener('click', e => { if (e.metaKey || e.ctrlKey) return; e.preventDefault(); start(); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && side && !side.hidden && !document.querySelector('dialog[open]')) show(false); });
} else {
  const T = { draft: ['المنيو بيتجهّز', 'صاحب المطعم لسه بيضيف الأصناف. ارجع كمان شوية.'], off: ['المنيو متوقف', 'لو إنت صاحب المطعم، كلّم مطل استوديو.'], missing: ['مفيش منيو على الرابط ده', 'راجع الرابط أو امسح الكود تاني.'], error: ['المنيو ما فتحش', 'راجع الإنترنت وحدّث الصفحة.'] };
  const [h, p] = T[d.state] || T.error;
  root.replaceChildren(el('header', { class: 'mnu-top', style: 'flex:1;display:grid;align-content:center;min-height:100vh;border:0' }, el('h1', {}, h), el('p', {}, p), el('p', { class: 'help' }, el('a', { href: BASE + '/kefak' }, 'اختارلي أكل من مكان تاني'))));
}
