// The shop's own screen: what was ordered, in the order it came. app.js opens it as one of a restaurant's pages.
import { el } from './render.js';
import { ask } from './ui.js';
import { cash } from './order.js';

const COL = [['new', 'جديد'], ['accepted', 'بيتحضّر'], ['ready', 'جاهز']], ENDED = { done: 'اتسلّم', rejected: 'اعتذرنا عنه', cancelled: 'الزبون لغاه' };
const GO = { new: ['accepted', 'اقبل الطلب'], accepted: ['ready', 'الطلب جاهز'], ready: ['done', 'اتسلّم'] }, BACK = { ready: 'accepted', done: 'ready' };
const mins = t => Math.max(0, Math.floor((Date.now() - new Date(t)) / 6e4)), ago = t => { const m = mins(t); return m < 1 ? 'دلوقتي' : m === 1 ? 'من دقيقة' : m === 2 ? 'من دقيقتين' : m < 11 ? `من ${m} دقايق` : m < 60 ? `من ${m} دقيقة` : m < 120 ? 'من ساعة' : `من ${Math.floor(m / 60)} ساعات`; };
let sound = null, wake = null; // stays on while the owner moves between pages
const ring = () => { if (!sound) return; const t = sound.currentTime; [0, .22, .44].forEach((w, i) => { const o = sound.createOscillator(), g = sound.createGain(); o.frequency.value = [880, 1175, 1568][i]; g.gain.setValueAtTime(.0001, t + w); g.gain.exponentialRampToValueAtTime(.5, t + w + .02); g.gain.exponentialRampToValueAtTime(.0001, t + w + .35); o.connect(g).connect(sound.destination); o.start(t + w); o.stop(t + w + .4); }); };
const awake = async () => { try { if (sound && !document.hidden) wake = await navigator.wakeLock?.request('screen'); } catch {} };

// x: { r, call, toast, menuUrl }
export function ordersPage(box, { r, call, toast, menuUrl }) {
  let d, seen = null, timer, lastAt = 0, off = false, moving = false, setup = false; const title = `${r.name} | مطل منيو`, alive = () => box.isConnected;
  const load = async () => {
    clearTimeout(timer); if (!alive()) return;
    try { const n = await call('orders_board', { p_id: r.id }); if (!alive()) return; if (!moving) { d = n; lastAt = Date.now(); off = false; const fresh = d.open.filter(o => o.status === 'new'); if (seen && fresh.some(o => !seen.has(o.id))) ring(); seen = new Set(d.open.map(o => o.id)); document.title = fresh.length ? `(${fresh.length}) طلب جديد | ${r.name}` : title; draw(); } }
    catch (e) { if (!d) { box.replaceChildren(el('p', { class: 'note' }, e.message), el('button', { class: 'btn', type: 'button', onclick: load }, 'جرّب تاني')); return; } off = true; draw(); }
    timer = setTimeout(load, 5000);
  };
  const move = async (o, to) => {
    if (moving) return; moving = true; draw();
    try { const a = await call('order_move', { p_order: o.id, p_from: o.status, p_to: to }); if (a.error) toast('الطلب ده اتغيرت حالته قبلها. دي آخر حالة.'); } catch (e) { toast(e.message); }
    moving = false; load();
  };
  const card = o => el('article', { class: `ord ${o.status}${o.status === 'new' && mins(o.at) >= 5 ? ' late' : ''}`, 'aria-label': `طلب رقم ${o.no}` }, el('header', {}, el('b', {}, o.no), el('span', {}, o.way === 'dine' ? `ترابيزة ${o.table}` : 'استلام', o.name && el('small', {}, o.name)), el('time', {}, ago(o.at))),
    el('ul', {}, o.items.map(i => el('li', {}, el('b', {}, i.qty), ' × ', i.name))), o.note && el('p', { class: 'ord-n' }, o.note), el('p', { class: 'ord-t' }, cash(o.total, o.currency)),
    GO[o.status] && el('div', { class: 'ord-b' }, el('button', { class: 'btn', type: 'button', disabled: moving, onclick: () => move(o, GO[o.status][0]) }, GO[o.status][1]),
      o.status === 'ready' ? el('button', { class: 'txt', type: 'button', disabled: moving, onclick: () => move(o, 'accepted') }, 'لسه ما جهزش') : el('button', { class: 'txt', type: 'button', disabled: moving, onclick: async () => { if (await ask({ title: `تعتذر عن طلب رقم ${o.no}؟`, text: 'الزبون هيشوف إن المحل اعتذر، ومش هتقدر ترجّعه.', yes: 'اعتذر', no: 'رجوع', keep: true })) move(o, 'rejected'); } }, 'اعتذر')));
  const past = o => el('li', {}, el('b', {}, o.no), el('span', {}, o.items.map(i => `${i.qty} × ${i.name}`).join('، ')), el('span', {}, cash(o.total, o.currency)), el('small', {}, ENDED[o.status]), BACK[o.status] && el('button', { class: 'txt', type: 'button', disabled: moving, onclick: () => move(o, BACK[o.status]) }, 'رجّعه'));
  // the order's own settings. Saved together, so two switches never cross
  const save = async (on, wa, c) => { try { await call('orders_set', { p_id: r.id, p_on: on, p_wa: wa, p_card: c || null }); toast(on === d.on ? 'اتحفظ' : on ? 'الطلب من المنيو اشتغل' : 'الطلب من المنيو وقف'); } catch (e) { toast(e.message); } load(); };
  const settings = () => { const wa = el('input', { type: 'checkbox', checked: d.wa, onchange: () => save(d.on, wa.checked, d.card) }), pick = el('select', { class: 'in', onchange: () => save(d.on, d.wa, pick.value) }, el('option', { value: '' }, 'من غير كارت'), d.cards.map(c => el('option', { value: c.id, selected: c.id === d.card }, c.name)));
    return el('details', { class: 'panel ord-s', open: setup, ontoggle: e => { setup = e.currentTarget.open; } }, el('summary', {}, 'إعدادات الطلب'), el('label', { class: 'tick' }, wa, 'الزبون يقدر يبعت نسخة من الطلب على واتساب المحل'), !r.order_contact && el('p', { class: 'muted' }, 'اكتب رقم التواصل في بيانات المطعم عشان زرار الواتساب يظهر.'),
      d.cards.length ? el('label', { class: 'field' }, el('span', {}, 'كارت الولاء بتاع المحل'), pick, el('small', {}, 'كده المنيو والكارت يبقوا محل واحد عندنا.')) : el('p', { class: 'muted' }, 'لما تعمل كارت ولاء بنفس الإيميل، هتقدر تربطه بالمنيو من هنا.'), el('div', {}, el('button', { class: 'btn line', type: 'button', onclick: async () => { if (await ask({ title: 'توقف الطلب من المنيو؟', text: 'المنيو هيفضل شغال، بس من غير سلة. الطلبات اللي عندك دلوقتي هتفضل هنا.', yes: 'وقّفه', no: 'رجوع', keep: true })) save(false, d.wa, d.card); } }, 'وقّف الطلب من المنيو'))); };
  const noisy = () => el('button', { class: 'btn' + (sound ? ' line' : ''), type: 'button', onclick: async () => { if (sound) { sound.close(); sound = null; wake?.release?.(); } else { sound = new (window.AudioContext || window.webkitAudioContext)(); await sound.resume(); ring(); awake(); } draw(); } }, sound ? 'اقفل صوت التنبيه' : 'شغّل صوت التنبيه');
  function draw() {
    if (box.querySelector('select:focus') || document.querySelector('dialog[open]')) return; // never under someone's hand
    if (!d.on && !d.open.length) return box.replaceChildren(el('div', { class: 'panel gate ord-off' }, el('h1', {}, 'خلّي الزبون يطلب من المنيو'), el('p', {}, 'الزبون يختار ويبعت، والطلب يظهرلك هنا برقم. الدفع بيفضل عندك في المحل.'), d.ways.length ? el('button', { class: 'btn', type: 'button', onclick: () => save(true, d.wa, d.card) }, 'شغّل الطلب من المنيو') : el('p', { class: 'note' }, 'مطعمك متسجل توصيل بس، والطلب من المنيو لسه بيشتغل للأكل في المكان والاستلام.')));
    const key = document.activeElement?.closest?.('.ord')?.getAttribute('aria-label');
    box.replaceChildren(el('div', { class: 'head ord-h' }, el('div', {}, el('h1', {}, 'الطلبات'), el('p', { class: 'muted' }, d.day.n ? `اتسلّم النهارده ${d.day.n}، بإجمالي ${cash(d.day.total, r.currency)}` : 'سيب الصفحة دي مفتوحة في المحل.')), el('div', { class: 'acts-b' }, noisy(), el('a', { class: 'btn line', href: menuUrl, target: '_blank', rel: 'noopener' }, 'افتح المنيو'))),
      ...[off && el('p', { class: 'note bad', role: 'alert' }, `مفيش اتصال، والطلبات الجديدة مش هتظهر. آخر تحديث ${ago(lastAt)}.`), !d.on && el('p', { class: 'note' }, 'الطلب من المنيو واقف. خلّص اللي عندك.', ' ', el('button', { class: 'txt', type: 'button', onclick: () => save(true, d.wa, d.card) }, 'شغّله تاني'))].filter(Boolean),
      el('div', { class: 'ord-c' }, COL.map(([k, t]) => { const l = d.open.filter(o => o.status === k); return el('section', {}, el('h2', {}, t, el('span', {}, l.length)), l.length ? l.map(card) : el('p', { class: 'muted' }, k === 'new' ? 'مفيش طلبات جديدة.' : 'فاضي.')); })),
      d.past.length ? el('details', { class: 'panel ord-p', open: draw.past, ontoggle: e => { draw.past = e.currentTarget.open; } }, el('summary', {}, `اللي خلص النهارده (${d.past.length})`), el('ul', {}, d.past.map(past))) : '', settings());
    if (key) box.querySelector(`[aria-label="${key}"] .btn`)?.focus({ preventScroll: true });
  }
  document.addEventListener('visibilitychange', function back() { if (!alive()) return document.removeEventListener('visibilitychange', back); if (!document.hidden) { awake(); load(); } });
  box.replaceChildren(el('p', { class: 'load' }, 'بنفتح الطلبات…')); load();
}
