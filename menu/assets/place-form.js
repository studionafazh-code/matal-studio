// Where the restaurant is and how it serves: the same fields when creating and when editing.
// What the owner will get from them is shown at once, counted by the same code that answers the diner.
import { el } from './render.js';
import { NAME, SERVICE } from './kefak-config.js';
import { ZONES, GROUPS, zone, find, reach, nameOf, within } from './places.js';

const field = (label, input, hint) => el('label', { class: 'field' }, el('span', {}, label), input, hint && el('small', {}, hint));
const some = a => a.length > 7 ? a.slice(0, 6).join('، ') + ` و${a.length - 6} مناطق كمان` : a.join('، ');
const phoned = t => (String(t).replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/(\d)[\s().+-]+(?=\d)/g, '$1').match(/\d{7,}/) || []).length > 0;

// v: the restaurant, or {} for a new one. phone: the studio's phone input, for "same number"
export function placeFields(v, phone) {
  let id = zone(v.zone)?.id || '', other = !id && !!v.zone_note, open = !id && !other;
  const brings = new Set((v.delivers || []).filter(x => x === '*' || zone(x)));
  // a cloud kitchen: no place to visit, only a distance it brings food to
  let cloud = !!v.cloud, far_ = v.radius_km || 0; const kind = (on, t, h) => el('label', { class: 'way' }, el('input', { type: 'radio', name: 'cloud', checked: cloud === on, onchange: () => { cloud = on; if (on && !far_) setKm(10); if (on && other) { other = false; open = true; } if (!on && !v.radius_km) { far_ = 0; km.value = ''; brings.clear(); } paint(); } }), el('span', {}, el('b', {}, t), el('small', {}, h)));
  const kinds = el('div', { class: 'ways', role: 'radiogroup', 'aria-label': 'نوع المطعم' }, kind(false, 'مطعم ليه مكان', 'الناس تقدر تيجي تاكل أو تستلم'), kind(true, 'مطعم سحابي', 'مالوش مكان، بيوصّل بس'));
  const inside = () => id && far_ ? within(id, far_) : [];
  const setKm = n => { far_ = Math.min(500, Math.max(0, Math.floor(+n || 0))); km.value = far_ || ''; brings.clear(); inside().forEach(x => brings.add(x)); };
  const km = el('input', { class: 'in', type: 'number', min: 1, max: 500, inputmode: 'numeric', value: far_ || '', placeholder: 'مثال: 20', 'aria-label': 'بتوصّل لحد كام كيلو؟', oninput: () => { setKm(km.value); paint(); } });
  const q = el('input', { class: 'in', maxlength: 40, autocomplete: 'off', placeholder: 'اكتب اسم المنطقة، زي زايد', 'aria-label': 'المطعم في أنهي منطقة؟', oninput: () => hits() }), list = el('div', { class: 'towns zl' }), where = el('div', { class: 'field' });
  const group = el('select', { class: 'in', 'aria-label': 'المحافظة', onchange: () => paint() }, el('option', { value: '' }, 'اختار المحافظة'), GROUPS.map(g => el('option', { value: g }, g))), note = el('input', { class: 'in', maxlength: 40, placeholder: 'اسم المنطقة', 'aria-label': 'اسم المنطقة', value: v.zone_note || '' });
  group.value = v.zone_group || '';
  const hits = () => { const a = find(q.value.trim()); list.replaceChildren(...(q.value.trim() ? a.slice(0, 8) : []).map(z => el('button', { type: 'button', onclick: () => { id = z.id; brings.clear(); if (far_) setKm(far_); open = other = false; paint(); where.querySelector('button')?.focus(); } }, z.name)), ...(q.value.trim() && !a.length ? [el('p', { class: 'towns-h' }, 'مش في القايمة. ' + (cloud ? 'اختار أقرب منطقة ليك.' : 'دوس «منطقتي مش موجودة».'))] : [])); };
  const ways = Object.entries(SERVICE).map(([k, t]) => [k, el('input', { type: 'checkbox', checked: !!v.service?.includes(k), onchange: () => paint() }), t]), service = () => ways.filter(([, i]) => i.checked).map(([k]) => k);
  // once anything is chosen the own zone goes with it: relation() reads the list as the whole answer
  const goes = () => { const x = [...brings].filter(x => x !== id); return x.length && id ? [id, ...x] : x; };
  const far = el('div', { class: 'field' }), ticks = el('div'), seen = el('div', { class: 'reach', role: 'status' });
  const paint = () => {
    where.replaceChildren(el('span', {}, cloud ? 'المطبخ في أنهي منطقة؟' : 'المطعم في أنهي منطقة؟'), ...(id && !open ? [el('div', { class: 'zone-ok' }, el('b', {}, nameOf(id)), el('button', { class: 'txt', type: 'button', onclick: () => { open = true; q.value = ''; hits(); paint(); q.focus(); } }, 'غيّرها'))]
      : other ? [el('div', { class: 'two' }, group, note), el('small', {}, 'هنضيفها للقايمة. لحد ما تتضاف، هتظهر لزباين المحافظة بعد اللي منطقتهم مكتوبة.'), el('button', { class: 'txt', type: 'button', onclick: () => { other = false; open = true; paint(); q.focus(); } }, 'ارجع للقايمة')]
      : [q, list, cloud ? el('small', {}, 'مش هنكتب عنوانك. بنحسب منها المسافة بس. مش موجودة؟ اختار أقرب واحدة ليك.') : el('button', { class: 'txt', type: 'button', onclick: () => { other = true; id = ''; paint(); group.focus(); } }, 'منطقتي مش موجودة')]));
    serve.hidden = address.hidden = mapF.hidden = cloud;
    const svc = cloud ? ['delivery'] : service(), z = zone(id), all = brings.has('*'), tick = (k, t, on, dis) => el('label', { class: 'tick' }, el('input', { type: 'checkbox', checked: on, disabled: dis, onchange: e => { e.target.checked ? brings.add(k) : brings.delete(k); paint(); far.querySelector(`[data-k="${k}"]`)?.focus(); }, 'data-k': k }), t);
    far.hidden = !svc.includes('delivery') || !z;
    if (!far.hidden) { const more = [...brings].filter(x => x !== '*' && x !== id && !z.near.includes(x));
      const reach_ = inside(), quick = el('div', { class: 'chips' }, [5, 10, 20, 50, 100].map(n => el('button', { class: 'chp', type: 'button', 'aria-pressed': String(far_ === n), onclick: () => { setKm(n); paint(); } }, `${n} كيلو`)));
      if (!far.contains(km)) far.replaceChildren(el('span', {}, 'بتوصّل لحد كام كيلو؟'), el('div', { class: 'km' }, km, el('span', {}, 'كيلو')), el('div'), ticks);
      far.children[2].replaceWith(quick);
      if (far_) ticks.replaceChildren(el('small', {}, `كده بتوصّل لـ${brings.size} منطقة، محسوبة خط مستقيم من ${z.name}. شيل العلامة من اللي مش بتوصّلها.`), el('div', { class: 'ticks' }, reach_.map(x => tick(x, nameOf(x), x === id || brings.has(x), x === id))), ...(cloud ? [] : [el('button', { class: 'txt', type: 'button', onclick: () => { setKm(0); paint(); } }, 'أختار المناطق بإيدي')]));
      else if (cloud) ticks.replaceChildren();
      else ticks.replaceChildren(el('small', {}, 'أو اختار المناطق بإيدك:'), el('div', { class: 'ticks' }, tick(id, z.name, true, true), [...z.near, ...more].map(x => tick(x, nameOf(x), all || brings.has(x), all)), z.metro === 'cairo' && tick('*', 'كل القاهرة الكبرى', all))); }
    if (z && svc.length && !cloud) { const r = reach({ zone: id, group: z.group, service: svc, delivers: goes() }), first = r.first.length ? r.first : r.brings.includes(z.name) ? [z.name] : [], next = r.next.filter(x => !r.brings.includes(x));
      seen.replaceChildren(el('p', {}, 'هتظهر الأول للي في: ', el('b', {}, some(first)), '.', ...(next.length ? [' وبعدهم للي في: ', el('b', {}, some(next)), '.'] : [])), ...(r.brings.length && !far_ ? [el('p', {}, 'وبتوصّل لـ: ', el('b', {}, some(r.brings)), '.')] : [])); }
    seen.hidden = !(z && svc.length) || cloud;
  };
  const old = v.order_contact || '', contact = el('input', { class: 'in', dir: 'ltr', maxlength: 200, value: /^[0-9]{8,}$/.test(old) ? '+' + old : old, placeholder: '01xxxxxxxxx' }), on = el('input', { type: 'checkbox', checked: v.listed !== false });
  let kept = contact.value; const same = el('input', { type: 'checkbox', onchange: () => { if (same.checked) kept = contact.value; contact.readOnly = same.checked; contact.value = same.checked ? phone.value : kept; } }); phone.addEventListener('input', () => { if (same.checked) contact.value = phone.value; });
  const place = el('input', { class: 'in', maxlength: 60, value: v.place || '', placeholder: '15 شارع النصر، جنب المترو' }), bad = el('small', { class: 'bad-t', role: 'alert' }), map = el('input', { class: 'in', dir: 'ltr', maxlength: 300, inputmode: 'url', value: v.map_url || '', placeholder: 'https://maps.app.goo.gl/...' });
  const wrong = () => { const b = phoned(place.value); place.setAttribute('aria-invalid', String(b)); bad.textContent = b ? 'الرقم ليه خانة لوحده تحت.' : ''; return b; }; place.addEventListener('input', wrong); if (v.place) wrong();
  const serve = el('div', { class: 'field' }, el('span', {}, 'بتقدّم الأكل إزاي؟'), el('div', { class: 'ticks' }, ways.map(([, i, t]) => el('label', { class: 'tick' }, i, t))));
  const address = el('div', { class: 'field' }, el('label', {}, el('span', {}, 'العنوان (اختياري)'), place), bad, el('small', {}, 'اسم الشارع أو علامة قريبة. ', el('b', {}, 'ده بيظهر للناس.'))), mapF = field('لينك الخريطة (اختياري)', map, 'من Google Maps: افتح مكان المطعم، دوس مشاركة، وانسخ اللينك.');
  paint();
  return {
    // what stops the form, in the order of the fields: [the field, what to say]
    lack: () => !id && !other ? [q, 'اختار منطقة المطعم من القايمة.'] : other && (!group.value || note.value.trim().length < 2) ? [group.value ? note : group, 'اختار المحافظة واكتب اسم المنطقة.'] : cloud && !far_ ? [km, 'اكتب بتوصّل لحد كام كيلو.'] : cloud ? null : !service().length ? [ways[0][1], 'اختار بتقدّم الأكل إزاي، واحدة على الأقل.'] : wrong() ? [place, 'الرقم ليه خانة لوحده تحت.'] : null,
    read: () => ({ ...(other ? { zone_group: group.value, zone_note: note.value.trim() } : id && { zone: id }), cloud, radius_km: cloud || service().includes('delivery') ? far_ : 0, service: cloud ? ['delivery'] : service(), delivers: cloud || service().includes('delivery') ? goes() : [], place: cloud ? '' : place.value, map_url: cloud ? '' : map.value.trim(), order_contact: contact.value, listed: on.checked }),
    node: el('fieldset', { class: 'more' }, el('legend', {}, 'مكان المطعم'), kinds, where, serve, far, seen, address, mapF,
      el('div', { class: 'field' }, el('label', {}, el('span', {}, 'رقم التواصل مع الزباين (اختياري)'), contact), el('label', { class: 'tick' }, same, 'نفس رقم المطعم اللي فوق'), el('small', {}, el('b', {}, 'الرقم ده هيظهر للناس. '), 'موبايل عليه واتساب: الزبون يبعتلك الأكلة اللي اختارها مكتوبة. رقم أرضي أو مختصر: يتصل بيك.')),
      el('label', { class: 'tick' }, on, `أظهر في «${NAME}»`), el('small', { class: 'muted' }, 'لما زبون يقول ميزانيته وعدده، بنرشّحله أكلة كاملة من أصنافك. ببلاش، وتقدر تقفلها في أي وقت من بيانات المطعم.')) };
}
