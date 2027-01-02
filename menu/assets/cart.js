// The customer's cart, on a menu whose shop takes orders (d.orders). Loaded by menu.js only then.
// The order is made by the server from the menu itself. Here are only the choices, the key that opens this order, and what the shop says about it.
import { API, KEY } from './base.js';
import { el } from './render.js';
import { ask } from './ui.js';
import { cash, waOf, copyText, WAY } from './order.js';

const SAY = {
  closed: 'المحل مش بياخد طلبات من المنيو دلوقتي. اطلب من الموجودين في المحل.', full: 'المحل عنده طلبات كتير مستنية. جرّب بعد شوية، أو اطلب من المحل نفسه.', too_many: 'اتبعت طلبات كتير من نفس الشبكة. استنى عشر دقايق، أو اطلب من المحل نفسه.',
  price: 'الأسعار اتغيرت من ساعة ما فتحت المنيو. حدّث الصفحة وراجع السلة، وطلبك لسه ما اتبعتش.', bad_table: 'اكتب رقم الترابيزة.', bad_name: 'اكتب اسمك عشان ينادوا عليك.', no_links: 'مينفعش تكتب روابط في الاسم أو الملاحظة.', bad_way: 'طريقة الطلب دي مش متاحة دلوقتي. حدّث الصفحة.', no_order: 'الطلب ده مش موجود.',
};
const NET = 'الطلب ما وصلش. راجع الإنترنت ودوس تاني، ومش هيتكرر.';
const STEP = { new: ['وصل المحل', 'مستنيين يوافقوا عليه.'], accepted: ['بيتحضّر', 'المحل وافق وبيجهّز طلبك.'], ready: ['طلبك جاهز', ''], done: ['اتسلّم', 'بالهنا والشفا.'], rejected: ['المحل اعتذر عن الطلب', 'كلّم الموجودين في المحل لو محتاج تعرف السبب.'], cancelled: ['الطلب اتلغى', ''] };
const LINE = ['new', 'accepted', 'ready'], over = s => !LINE.includes(s), HOURS = 12 * 36e5;
const thou = n => Math.round(n * 1000), digits = s => s.replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d));
const plates = n => n === 1 ? 'صنف واحد' : n === 2 ? 'صنفين' : n < 11 ? `${n} أصناف` : `${n} صنف`;

export function mountCart(root, d, { table = '' } = {}) {
  const food = new Map(d.menu.flatMap(c => c.items).filter(i => i.available !== false).map(i => [i.id, i])), at = KEY + 'cart:' + d.slug, ways = d.orders.ways;
  // kept on this phone for half a day: a page that closes by mistake loses nothing, and next week starts empty
  let s = {}; try { s = JSON.parse(localStorage[at] || '{}'); if (!(Date.now() - s.at < HOURS)) s = {}; } catch {}
  const old = Object.entries(s.n || {}); s = { n: {}, way: '', table: '', name: '', note: '', ...s }; s.n = Object.fromEntries(old.filter(([id]) => food.has(id)));
  if (/^[\p{L}\p{N} -]{1,10}$/u.test(table || '')) { s.table = table; if (ways.includes('dine')) s.way = 'dine'; }
  if (!ways.includes(s.way)) s.way = ways.length === 1 ? ways[0] : '';
  let o = s.order || null, box = null, busy = false, timer, lost = false; // o: { key, no, status, ... } the last order from this phone
  const keep = () => { s.at = Date.now(); s.order = o; try { localStorage[at] = JSON.stringify(s); } catch {} };
  const rows = () => [...food.values()].filter(i => s.n[i.id]), count = () => rows().reduce((n, i) => n + s.n[i.id], 0), total = () => rows().reduce((n, i) => n + thou(i.price) * s.n[i.id], 0) / 1000;
  const set = (id, n) => { n = Math.max(0, Math.min(50, n)); n ? s.n[id] = n : delete s.n[id]; keep(); draw(); };
  const post = async (path, b) => (await fetch(API + path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b), signal: AbortSignal.timeout(15000) })).json();

  /* ---------- on the menu ---------- */
  const steps = (i, big) => { const n = s.n[i.id] || 0, b = (t, say, by) => el('button', { type: 'button', 'aria-label': `${say} ${i.name}`, 'data-by': by, onclick: e => { const where = e.currentTarget.closest('.qty').parentElement; set(i.id, (s.n[i.id] || 0) + by); (where.querySelector(`[data-by="${by}"]`) || where.querySelector('button'))?.focus({ preventScroll: true }); } }, t);
    return el('div', { class: 'qty' + (n ? ' on' : '') }, n || big ? [b('−', 'شيل واحد من', -1), el('b', { 'aria-live': 'polite' }, n), b('+', 'زوّد', 1)] : b('+ ضيف', 'ضيف للسلة', 1)); };
  const bar = el('aside', { class: 'cart-bar', 'aria-label': 'السلة' });
  function draw() {
    for (const i of food.values()) { const li = root.querySelector(`[data-i="${i.id}"]`); if (!li) continue; let q = li.querySelector('.qty-w'); if (!q) li.append(q = el('div', { class: 'qty-w' })); q.replaceChildren(steps(i)); }
    const n = count(); bar.hidden = !n && !o;
    bar.replaceChildren(...[o && el('button', { type: 'button', class: 'mine ' + o.status, onclick: () => open('order') }, el('span', {}, `طلبك رقم ${o.no}`), el('b', {}, STEP[o.status][0])), n > 0 && el('button', { type: 'button', class: 'go', onclick: () => open('cart') }, el('span', {}, `السلة: ${plates(n)}`), el('b', {}, cash(total(), d.currency)))].filter(Boolean));
    if (box?.page === 'cart') lines();
  }

  /* ---------- the sheet over it ---------- */
  let lines = () => {};
  function open(page) {
    if (!box) { box = el('dialog', { class: 'cart', 'aria-labelledby': 'cart-t' }); box.addEventListener('close', () => { box.remove(); box = null; lines = () => {}; poll(); }); box.addEventListener('click', e => { if (e.target === box) box.close(); }); document.body.append(box); box.showModal(); }
    box.page = page; (page === 'cart' ? cart : order)(); poll();
  }
  const head = t => el('div', { class: 'cart-h' }, el('h2', { id: 'cart-t', tabindex: -1 }, t), el('button', { type: 'button', class: 'x', 'aria-label': 'اقفل', onclick: () => box.close() }, '×'));
  function cart() {
    const list = el('ul', { class: 'cart-l' }), sum = el('p', { class: 'cart-sum' }), msg = el('p', { class: 'msg', role: 'alert' }), send = el('button', { class: 'btn' }, 'ابعت الطلب'), ask4 = el('div', { class: 'cart-f' });
    const input = (k, max, more) => el('input', { class: 'in', maxlength: max, value: s[k], oninput: e => { s[k] = e.target.value; keep(); e.target.removeAttribute('aria-invalid'); }, ...more });
    const tab = input('table', 10, { inputmode: 'numeric', autocomplete: 'off' }), name = input('name', 30, { autocomplete: 'given-name' }), note = input('note', 140, { placeholder: 'من غير بصل، أو أي حاجة تانية' }), field = (t, i) => el('label', { class: 'field' }, el('span', {}, t), i);
    const how = () => ask4.replaceChildren(...[s.way === 'dine' && field('رقم الترابيزة', tab), s.way && field(s.way === 'dine' ? 'اسمك (مش لازم)' : 'اسمك', name), field('ملاحظة للمحل (مش لازم)', note)].filter(Boolean));
    lines = () => { const r = rows(); send.disabled = busy || !r.length; list.replaceChildren(...(r.length ? [] : [el('li', {}, 'السلة فاضية. ارجع للمنيو واختار.')]), ...r.map(i => el('li', {}, el('span', { class: 'n' }, i.name, el('small', {}, cash(thou(i.price) * s.n[i.id] / 1000, d.currency))), steps(i, true)))); sum.replaceChildren('الإجمالي ', el('b', {}, cash(total(), d.currency))); };
    const no = (t, i) => { msg.textContent = t; i?.setAttribute('aria-invalid', 'true'); i?.focus(); };
    const form = el('form', { novalidate: true, onsubmit: async e => {
      e.preventDefault(); if (busy) return; s.table = digits(tab.value.trim()); s.name = name.value.trim();
      if (!s.way) return no('اختار هتاكل هنا ولا هتستلم.'); if (s.way === 'dine' && !s.table) return no(SAY.bad_table, tab); if (s.way === 'pickup' && s.name.length < 2) return no(SAY.bad_name, name);
      if (o && !over(o.status) && !await ask({ title: `عندك طلب رقم ${o.no} لسه شغال`, text: 'ده هيبقى طلب جديد جنبه، مش بداله.', yes: 'ابعته كطلب جديد', no: 'رجوع' })) return;
      busy = send.disabled = true; msg.textContent = 'بنبعت الطلب…';
      // the key stays until there is an answer, so pressing again after a dropped connection finds the same order
      s.key ||= [...crypto.getRandomValues(new Uint8Array(16))].map(x => x.toString(16).padStart(2, '0')).join(''); keep();
      let a; try { a = await post('/api/order', { r: d.slug, key: s.key, way: s.way, table: s.table, name: s.name, note: s.note.trim(), items: rows().map(i => ({ id: i.id, qty: s.n[i.id] })), total: total() }); } catch { a = { error: 'net' }; }
      busy = false; send.disabled = !count();
      if (a.no) {
        // the first try had arrived and the cart was changed after it: that order stands as it was, and the changed cart is still here, not sent
        const same = JSON.stringify(a.items.map(i => [i.id, i.qty]).sort()) === JSON.stringify(Object.entries(s.n).sort()); o = { ...a, key: s.key }; s.key = ''; if (same) { s.n = {}; s.note = ''; } keep(); open('order'); draw();
        if (!same) box.querySelector('.msg').textContent = 'طلبك الأول كان وصل المحل قبل ما تعدّل السلة، وده هو. السلة المعدّلة لسه ما اتبعتتش.'; return;
      }
      if (a.error === 'gone') { const out = a.items.map(id => food.get(id)?.name).filter(Boolean); a.items.forEach(id => { food.delete(id); delete s.n[id]; const li = root.querySelector(`[data-i="${id}"]`); li?.classList.add('gone'); li?.querySelector('.qty-w')?.replaceChildren(el('div', { class: 'out-t' }, 'خلص')); }); keep(); draw(); return no(`خلص دلوقتي: ${out.join('، ')}. شيلناه من السلة. راجعها وابعت تاني.`); }
      no(SAY[a.error] || NET, { bad_table: tab, bad_name: name }[a.error]);
      if (a.error === 'price') msg.append(' ', el('button', { type: 'button', class: 'txt', onclick: () => location.reload() }, 'حدّث الصفحة'));
    } }, list, sum, ways.length > 1 && el('fieldset', { class: 'cart-w' }, el('legend', {}, 'هتاكل فين؟'), ways.map(w => el('label', {}, el('input', { type: 'radio', name: 'way', value: w, checked: s.way === w, onchange: () => { s.way = w; keep(); how(); } }), el('span', {}, w === 'dine' ? 'هنا في المحل' : 'هستلم وأمشي')))), ask4, msg, send, el('p', { class: 'muted' }, 'الدفع في المحل.'));
    box.replaceChildren(head('السلة'), form); how(); lines(); box.querySelector('h2').focus({ preventScroll: true });
  }
  function order() {
    const [t, p] = STEP[o.status], wa = d.orders.wa && !over(o.status) && waOf(d.contact), go = LINE.indexOf(o.status), msg = el('p', { class: 'msg', role: 'alert' });
    const sub = o.status === 'ready' ? (o.way === 'dine' ? 'هييجي على الترابيزة.' : 'تقدر تستلمه دلوقتي.') : p;
    box.replaceChildren(head('طلبك'), el('div', { class: 'cart-o ' + o.status }, el('p', { class: 'num' }, 'رقم', el('b', {}, o.no)), el('div', { role: 'status' }, el('h3', {}, t), sub && el('p', {}, sub)), lost && el('p', { class: 'note' }, 'مفيش اتصال دلوقتي. الحالة دي آخر حاجة وصلتنا.'),
      go >= 0 && el('ol', { class: 'cart-s', 'aria-hidden': 'true' }, LINE.map((k, i) => el('li', { class: i <= go ? 'on' : '' }, { new: 'وصل', accepted: 'بيتحضّر', ready: 'جاهز' }[k]))),
      el('ul', { class: 'cart-i' }, o.items.map(i => el('li', {}, el('span', {}, `${i.qty} × ${i.name}`), el('span', {}, cash(thou(i.price) * i.qty / 1000, o.currency))))), el('p', { class: 'cart-sum' }, 'الإجمالي ', el('b', {}, cash(o.total, o.currency))), el('p', { class: 'muted' }, [WAY[o.way], o.table && `ترابيزة ${o.table}`, o.name].filter(Boolean).join('، ')), msg,
      el('div', { class: 'ask-b' }, wa && el('a', { class: 'btn', target: '_blank', rel: 'noopener noreferrer', href: `https://wa.me/${wa}?text=${encodeURIComponent(copyText(o, d.name))}` }, 'ابعت نسخة واتساب'),
        over(o.status) ? el('button', { class: 'btn', type: 'button', onclick: () => { o = null; keep(); box.close(); draw(); } }, 'اطلب تاني') : el('button', { class: 'btn line', type: 'button', onclick: () => box.close() }, 'رجوع للمنيو'),
        o.status === 'new' && el('button', { class: 'txt', type: 'button', onclick: async e => { const b = e.currentTarget; if (!await ask({ title: 'تلغي الطلب؟', text: 'المحل لسه ما وافقش عليه، فتقدر تلغيه.', yes: 'الغيه', no: 'سيبه', keep: true })) return; b.disabled = true;
          try { const a = await post('/api/order/cancel', { key: o.key }); if (!a.no) throw 0; take(a); if (a.status !== 'cancelled' && box) box.querySelector('.msg').textContent = 'المحل بدأ في الطلب، فمينفعش يتلغي من هنا. كلّمهم.'; } catch { b.disabled = false; msg.textContent = 'الإلغاء ما وصلش. راجع الإنترنت وجرّب تاني.'; } } }, 'الغي الطلب'))));
    box.querySelector('h2').focus({ preventScroll: true });
  }

  /* ---------- what the shop says ---------- */
  function take(a) { const was = o.status, off = lost; lost = false; o = { ...a, key: o.key }; keep(); if (was === a.status && !off) return; draw(); if (box?.page === 'order') order(); if (a.status === 'ready' && was !== 'ready') { try { navigator.vibrate?.([300, 120, 300]); } catch {} if (!box) open('order'); } }
  async function look() {
    if (!o || over(o.status) || document.hidden) return poll(); const key = o.key;
    try { const a = await post('/api/order/state', { key }); if (o?.key !== key) return; if (a.no) take(a); else if (a.error === 'no_order') { o = null; keep(); draw(); if (box?.page === 'order') box.close(); } else throw 0; } catch { if (o?.key === key && !lost) { lost = true; if (box?.page === 'order') order(); } }
    poll();
  }
  // quick while the customer is watching it, slower behind the menu, and not at all once it is over
  function poll() { clearTimeout(timer); if (o && !over(o.status) && !document.hidden) timer = setTimeout(look, box?.page === 'order' ? 5000 : 12000); }
  document.addEventListener('visibilitychange', () => { if (!document.hidden) look(); });

  root.append(bar);
  draw(); if (o && !over(o.status)) look();
  return { add: p => { for (const id in p) if (food.has(id)) s.n[id] = Math.max(s.n[id] || 0, p[id]); keep(); draw(); open('cart'); } };
}
