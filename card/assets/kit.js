// Shared by every page: elements, calls to the server, the stamp shapes, and the card itself.
import { API, KEY } from './config.js';

export function el(tag, props = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k === 'class') e.className = v; else if (k === 'value') e.value = v; else e.setAttribute(k, v === true ? '' : v);
  }
  e.append(...kids.flat(3).filter(k => k != null && k !== false)); return e;
}
export const $ = s => document.querySelector(s);
export const store = { get: k => { try { return localStorage.getItem(KEY + k); } catch { return null; } }, set: (k, v) => { try { v == null ? localStorage.removeItem(KEY + k) : localStorage.setItem(KEY + k, v); } catch {} } };
export const digits = s => String(s).replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).replace(/\D/g, '');

// { error: 'net' } means no answer came back at all
export async function call(path, body = {}, auth) {
  try {
    const r = await fetch(API + '/api/' + path, { method: 'POST', signal: AbortSignal.timeout?.(12000), headers: { 'content-type': 'application/json', ...auth && { authorization: auth } }, body: JSON.stringify(body) });
    const d = await r.json(); return r.ok || d?.error ? d : { error: 'busy' };
  } catch { return { error: 'net' }; }
}
// keeps a line open to the server; onState tells whether it is up
export function live(secret, onMessage, onState = () => {}) {
  let ws, wait = 1000, stop = false, beat, timer;
  const go = () => {
    clearTimeout(timer); if (stop || document.hidden || ws && ws.readyState < 2) return;
    ws = new WebSocket(API.replace(/^http/, 'ws') + '/api/live', ['card', secret]);
    ws.onopen = () => { wait = 1000; onState(true); clearInterval(beat); beat = setInterval(() => ws.readyState === 1 && ws.send('ping'), 25000); };
    ws.onmessage = e => { if (e.data !== 'pong') try { onMessage(JSON.parse(e.data)); } catch {} };
    ws.onclose = () => { clearInterval(beat); onState(false); if (!stop) { timer = setTimeout(go, wait); wait = Math.min(wait * 2, 20000); } };
  };
  const seen = () => { if (!document.hidden) go(); };
  document.addEventListener('visibilitychange', seen); addEventListener('online', seen); go();
  return () => { stop = true; clearTimeout(timer); clearInterval(beat); ws?.close(); document.removeEventListener('visibilitychange', seen); removeEventListener('online', seen); };
}
let oops = 0;
export function watchErrors(place) { const send = c => { if (oops++ < 3) call('oops', { place, code: String(c || 'error').slice(0, 80) }); }; addEventListener('error', e => send(e.message)); addEventListener('unhandledrejection', e => send(e.reason?.message)); }

export function toast(text) { let t = $('#toast'); if (!t) document.body.append(t = el('div', { id: 'toast', role: 'status' })); t.textContent = text; t.classList.add('on'); clearTimeout(t.t); t.t = setTimeout(() => t.classList.remove('on'), 3600); }
export const ask = ({ title, text, yes, no = 'رجوع', body }) => new Promise(done => {
  const d = el('dialog', { class: 'ask', 'aria-labelledby': 'ask-t' }, el('form', { method: 'dialog' }, el('h2', { id: 'ask-t' }, title), text && el('p', {}, text), body, el('div', { class: 'ask-b' }, yes && el('button', { class: 'btn', value: 'yes' }, yes), no && el('button', { class: 'btn line', value: 'no' }, no))));
  d.addEventListener('close', () => { d.remove(); done(d.returnValue === 'yes'); }); d.addEventListener('click', e => { if (e.target === d) d.close('no'); }); document.body.append(d); d.showModal();
});

export const MARK = '<svg class="mark" viewBox="0 0 120 100" aria-hidden="true"><path d="M5 95L32 22 60 95Z" fill="#415950"/><path d="M52 95L86 14 115 95Z" fill="#415950"/><circle cx="60" cy="18" r="9" fill="#cca97d"/><path d="M5 10V95H20V42L60 80 100 42V95H115V10L60 62Z" fill="currentColor"/></svg>';
export const html = (s, tag = 'span', cls) => { const e = el(tag, { class: cls }); e.innerHTML = s; return e; }; // only for our own drawings, never for people's text

// ===== stamp shapes, on a 48 grid. "currentColor" is the ink =====
export const SHAPES = {
  cup: ['فنجان', '<path d="M10 17h23v9.5A10.500 10.500 0 0 1 22.500 37h-2A10.500 10.500 0 0 1 10 26.500z" fill="currentColor"/><path d="M33 19.500h2.500a4.750 4.750 0 0 1 0 9.500H32" fill="none" stroke="currentColor" stroke-width="3"/><path d="M9 41h26" stroke="currentColor" stroke-width="3" stroke-linecap="round"/><path d="M17 13c-2-2.500 2-3.500 0-6.500M25.500 13c-2-2.500 2-3.500 0-6.500" fill="none" stroke="currentColor" stroke-width="2.600" stroke-linecap="round"/>'],
  shirt: ['قميص', '<path d="M17.500 8 7 13.500l3.500 9L15 21v19h18V21l4.500 1.500 3.500-9L30.500 8c-1 3-3.500 4.700-6.500 4.700S18.500 11 17.500 8z" fill="currentColor" stroke="currentColor" stroke-width="1.500" stroke-linejoin="round"/>'],
  scissors: ['مقص', '<g fill="none" stroke="currentColor" stroke-width="3.400" stroke-linecap="round"><circle cx="15" cy="35" r="5.300"/><circle cx="33" cy="35" r="5.300"/><path d="M18 30.500 32.500 8M30 30.500 15.500 8"/></g>'],
  plate: ['طبق', '<circle cx="24" cy="24" r="9.500" fill="currentColor"/><circle cx="24" cy="24" r="13" fill="none" stroke="currentColor" stroke-width="2"/><path d="M6 10v8a2.500 2.500 0 0 0 2.500 2.500M8.500 10v28M11 10v8a2.500 2.500 0 0 1-2.500 2.500M40 38V10c-3 2-4 6-4 11.500h4" fill="none" stroke="currentColor" stroke-width="2.600" stroke-linecap="round" stroke-linejoin="round"/>'],
  car: ['عربية', '<path d="M12.500 18.500 15 12.500a4 4 0 0 1 3.700-2.500h10.600a4 4 0 0 1 3.700 2.500l2.500 6a5 5 0 0 1 4.500 5V34h-3v3a2 2 0 0 1-2 2h-2a2 2 0 0 1-2-2v-3H17v3a2 2 0 0 1-2 2h-2a2 2 0 0 1-2-2v-3H8V23.500a5 5 0 0 1 4.500-5zM16.500 18.500h15l-1.700-4.200a1 1 0 0 0-.9-.6H19.100a1 1 0 0 0-.9.600zM14.500 29a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5zM33.500 29a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5z" fill="currentColor" fill-rule="evenodd"/>'],
  star: ['نجمة', '<path d="m24 7 5.200 10.800 11.800 1.600-8.600 8.200 2.100 11.800L24 33.700l-10.500 5.700 2.100-11.800L7 19.400l11.800-1.600z" fill="currentColor" stroke="currentColor" stroke-width="1.500" stroke-linejoin="round"/>'],
};
const GIFT = '<path d="M9 19h30v6H9zM11.500 27.500h11V40h-11zM25.500 27.500h11V40h-11z" fill="currentColor"/><path d="M24 18c-2-7-10-9-11-5s5 5 11 5zm0 0c2-7 10-9 11-5s-5 5-11 5z" fill="none" stroke="currentColor" stroke-width="2.800" stroke-linejoin="round"/>';
export const shape = k => `<svg viewBox="0 0 48 48" aria-hidden="true">${k === 'gift' ? GIFT : (SHAPES[k] || SHAPES.star)[1]}</svg>`;

// ===== colour: what is written on the card, and an ink dark enough to read on its paper =====
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const lum = c => { const [r, g, b] = c.map(v => (v /= 255) <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4); return .2126 * r + .7152 * g + .0722 * b; };
export const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + .05) / (y + .05); };
const PAPER = [255, 252, 246], DARK = [31, 38, 51], WHITE = [255, 255, 255];
export function paint(hex) {
  const c = rgb(/^#[0-9a-f]{6}$/i.test(hex) ? hex : '#1f2633'); let ink = c;
  for (let i = 0; i < 20 && contrast(ink, PAPER) < 4.6; i++) ink = ink.map(v => Math.round(v * .9));
  const css = v => `rgb(${v.join(' ')})`; return { '--c': css(c), '--ink': css(ink), '--on': css(contrast(c, WHITE) >= 4.5 || contrast(c, WHITE) > contrast(c, DARK) ? WHITE : DARK) };
}
export const wear = (e, hex) => { for (const [k, v] of Object.entries(paint(hex))) e.style.setProperty(k, v); return e; };

// ===== words =====
export const stampsWord = n => n === 1 ? 'ختم واحد' : n === 2 ? 'ختمين' : n <= 10 ? `${n} أختام` : `${n} ختم`;
export const leftLine = c => c.status === 'complete' ? 'الكارت كمل' : c.stamps ? `فاضلك ${stampsWord(c.goal - c.stamps)}` : `اجمع ${stampsWord(c.goal)}`;

// ===== the card =====
const COLS = { 4: 4, 5: 5, 6: 3, 7: 4, 8: 4, 9: 5, 10: 5, 11: 4, 12: 4 }, TILT = [-9, 6, -4, 11, -7, 3, 8, -11, 5, -3, 9, -6];
// set(card) redraws. New stamps land one after the other with one short press, and nothing else on the card moves
export function cardView(shop, card) {
  const name = el('strong', { class: 'cd-name' }), logo = el('span', { class: 'cd-logo' }), slots = el('ol', { class: 'cd-slots' }), left = el('p', { class: 'cd-left' }), prize = el('p', { class: 'cd-prize' });
  const gift = el('p', { class: 'cd-gift-t' }), giftShop = el('p', { class: 'cd-gift-s' });
  const front = el('div', { class: 'cd-side cd-front' }, el('header', {}, logo, name), slots, el('footer', {}, left, prize));
  const back = el('div', { class: 'cd-side cd-back', 'aria-hidden': 'true' }, html(shape('gift'), 'span', 'cd-gift-i'), el('h2', {}, 'مبروك!'), gift, el('p', { class: 'cd-show' }, 'وريها للكاشير'), giftShop);
  const root = el('article', { class: 'cd' }, el('div', { class: 'cd-in' }, front, back)); let was = null;
  const dress = s => { shop = { ...shop, ...s }; wear(root, shop.color); name.textContent = shop.name; giftShop.textContent = shop.name; logo.replaceChildren(...shop.logo ? [el('img', { src: shop.logo, alt: '' })] : []); logo.hidden = !shop.logo; name.classList.toggle('long', shop.name.length > 18); };
  function set(c, { still = false } = {}) {
    const same = was && was.no === c.no && was.goal === c.goal && was.shape === shop.stamp, from = same ? was.stamps : c.stamps;
    slots.style.setProperty('--cols', COLS[c.goal] || 4); slots.dataset.n = c.goal;
    if (!same) slots.replaceChildren(...Array.from({ length: c.goal }, (_, i) => el('li', { style: `--t:${TILT[i % 12]}deg` }, i === c.goal - 1 ? html(shape('gift'), 'span', 'cd-last') : el('span', { class: 'cd-no' }, String(i + 1)))));
    [...slots.children].forEach((li, i) => {
      const on = i < c.stamps, has = li.querySelector('.st');
      if (on && !has) { const s = html(shape(shop.stamp), 'span', 'st'); if (!still && i >= from) { s.classList.add('hit'); s.style.animationDelay = (i - from) * 160 + 'ms'; } li.append(s); } else if (!on) has?.remove();
      li.classList.toggle('on', on);
    });
    slots.setAttribute('aria-label', `${c.stamps} من ${c.goal} أختام`);
    left.textContent = leftLine(c); prize.replaceChildren(c.status === 'complete' ? 'هديتك: ' : 'وهديتك: ', el('b', {}, c.reward)); gift.textContent = c.reward;
    const done = c.status === 'complete', turn = () => { root.classList.toggle('done', done); front.setAttribute('aria-hidden', done); back.setAttribute('aria-hidden', !done); };
    if (done && same && !still && from < c.stamps) setTimeout(turn, 700 + (c.stamps - from) * 160); else turn();
    was = { ...c, shape: shop.stamp };
  }
  dress(shop); if (card) set(card, { still: true });
  return { root, set, dress, get card() { return was; } };
}

export function qrSvg(text, dark = '#111') { // drawn from squares; "text" is only ever our own code or link
  const q = qrcode(0, 'M'); q.addData(text); q.make(); const n = q.getModuleCount(); let d = '';
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) { let w = 1; while (c + w < n && q.isDark(r, c + w)) w++; d += `M${c} ${r}h${w}v1h-${w}z`; c += w; }
  return `<svg viewBox="-3 -3 ${n + 6} ${n + 6}" shape-rendering="crispEdges" role="img" aria-label="كود QR"><path fill="#fff" d="M-3-3h${n + 6}v${n + 6}h-${n + 6}z"/><path fill="${dark}" d="${d}"/></svg>`;
}
export const slugOf = kind => (location.pathname.toLowerCase().match(new RegExp(`^/card/${kind}/([a-z0-9-]{3,32})/?$`)) || [])[1] || '';
export const NO_SHOP = () => el('section', { class: 'gone' }, html(MARK, 'span'), el('h1', {}, 'الكارت مش متاح دلوقتي'), el('p', {}, 'اسأل المحل على الكارت، ولو رجع هتلاقي أختامك زي ما هي.'));
// one customer in a list: a small card with their own stamps on it, in the shop's colour
export const stamps = (shop, c) => { const d = html(Array.from({ length: c.goal }, (_, i) => `<i${i < c.stamps ? ' class="on"' : ''}>${shape(i === c.goal - 1 && i >= c.stamps ? 'gift' : shop.stamp)}</i>`).join(''), 'span', 'dots'); d.setAttribute('aria-hidden', 'true'); d.style.setProperty('--n', c.goal); return wear(d, shop.color); };
export const personCard = (shop, c, open) => el('li', {}, el('button', { type: 'button', onclick: open, class: c.status === 'complete' ? 'full' : '' }, el('bdi', {}, c.name || 'من غير اسم'), el('span', { class: 'cd4' }, c.code), stamps(shop, c), el('small', {}, c.status === 'complete' ? 'كمل، ليه هدية' : `${c.stamps} من ${c.goal}`)));
