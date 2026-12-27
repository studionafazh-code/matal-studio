// The three things a diner needs before a restaurant can be recommended: where, how, and who to write to. One question on each screen.
import { el } from './render.js';
import { SERVICE } from './kefak-config.js';
import { GROUPS, zone, find, nameOf } from './places.js';
import { digits } from './kefak-form.js';
export function questions(box, r, { done, back }) {
  let at = 0, id = zone(r.zone)?.id || '', other = false; const note = { group: '', name: '' }, way = new Set(r.service || []); let km = r.radius_km || '', phone = r.order_contact ? (/^\d{8,}$/.test(r.order_contact) ? '+' + r.order_contact : r.order_contact) : '';
  const shell = (title, body, next, lack) => {
    const msg = el('p', { class: 'msg', role: 'alert' }), btn = el('button', { class: 'btn' }, next);
    box.replaceChildren(el('form', { class: 'panel gate ques', novalidate: true, onsubmit: async e => { e.preventDefault(); const no = lack(); msg.textContent = no || ''; if (no) return; if (at < 2) { at++; return draw(); }
      btn.disabled = true; try { await done(answer()); } catch (x) { msg.textContent = x.message; btn.disabled = false; } } },
      el('small', { class: 'muted' }, `سؤال ${at + 1} من 3`), el('h1', {}, title), body, msg, el('div', { class: 'acts-b' }, btn, el('button', { class: 'btn line', type: 'button', onclick: () => { if (at) { at--; draw(); } else back(); } }, 'رجوع'))));
    scrollTo({ top: 0, behavior: 'instant' }); box.querySelector('.in')?.focus({ preventScroll: true });
  };
  const only = () => way.size === 1 && way.has('delivery');
  // delivery only means there is no place to visit
  const answer = () => ({ ...(other ? { zone_group: note.group, zone_note: note.name.trim() } : { zone: id }), service: [...way], cloud: only() && !other, radius_km: way.has('delivery') && !other ? +km : 0, delivers: [], order_contact: phone.trim() });
  const draw = () => [where, how, who][at]();
  function where() {
    const list = el('div', { class: 'towns zl' }), q = el('input', { class: 'in', maxlength: 40, autocomplete: 'off', placeholder: 'اكتب اسم المنطقة، زي زايد', 'aria-label': 'اسم المنطقة', value: id ? nameOf(id) : '', oninput: () => { id = ''; hits(); } });
    const hits = () => { const t = q.value.trim(), a = t ? find(t).slice(0, 8) : []; list.replaceChildren(...a.map(z => el('button', { type: 'button', 'aria-pressed': String(z.id === id), onclick: () => { id = z.id; at++; draw(); } }, z.name)), ...(t && !a.length ? [el('p', { class: 'towns-h' }, 'مش في القايمة.')] : [])); };
    const group = el('select', { class: 'in', 'aria-label': 'المحافظة', onchange: () => { note.group = group.value; } }, el('option', { value: '' }, 'اختار المحافظة'), GROUPS.map(g => el('option', { value: g }, g))), nm = el('input', { class: 'in', maxlength: 40, placeholder: 'اسم المنطقة', 'aria-label': 'اسم المنطقة', value: note.name, oninput: () => { note.name = nm.value; } }); group.value = note.group;
    const flip = el('button', { class: 'txt', type: 'button', onclick: () => { other = !other; id = ''; draw(); } }, other ? 'ارجع للقايمة' : 'منطقتي مش موجودة');
    shell('المطعم في أنهي منطقة؟', el('div', { class: 'more-q' }, ...(other ? [group, nm] : [q, list]), flip), 'التالي', () => other ? (!note.group || note.name.trim().length < 2) && 'اختار المحافظة واكتب اسم المنطقة.' : !id && 'اختار المنطقة من القايمة.'); if (!other) hits();
  }
  function how() {
    const T = { dine: 'ياكل عندك', pickup: 'يستلم وياخده معاه', delivery: 'بتوصّل لحد عنده' }, far = el('label', { class: 'field' }, el('span', {}, 'بتوصّل لحد كام كيلو؟'), el('input', { class: 'in', inputmode: 'numeric', maxlength: 3, value: km, placeholder: 'مثال: 10', oninput: e => { km = digits(e.target.value); if (km !== e.target.value) e.target.value = km; } })), show = () => { far.hidden = !way.has('delivery') || other; };
    shell('الزبون بياخد الأكل إزاي؟', el('div', { class: 'more-q' }, el('div', { class: 'ticks col' }, Object.keys(SERVICE).map(k => el('label', { class: 'tick' }, el('input', { type: 'checkbox', checked: way.has(k), onchange: e => { e.target.checked ? way.add(k) : way.delete(k); show(); } }), T[k]))), far), 'التالي', () => !way.size ? 'اختار واحدة على الأقل.' : way.has('delivery') && !other && !(+km >= 1 && +km <= 500) ? 'اكتب بتوصّل لحد كام كيلو.' : ''); show();
  }
  function who() {
    const i = el('input', { class: 'in', type: 'tel', dir: 'ltr', maxlength: 20, autocomplete: 'tel', placeholder: '01xxxxxxxxx', 'aria-label': 'رقم واتساب', value: phone, oninput: () => { phone = i.value; } });
    shell('رقم واتساب يستقبل الطلبات؟', el('div', { class: 'more-q' }, i, el('p', { class: 'note' }, 'الرقم ده هيظهر للناس. الزبون هيبعتلك عليه الأكلة اللي اختارها.')), 'خلّصت', () => digits(phone).length < 8 && 'اكتب الرقم كامل.');
  }
  draw();
}
