// What /kefak knows about the order, and the sheets that fill it by hand.
import { BASE } from './base.js';
import { el } from './render.js';
import { ALLERGENS, SERVICE } from './kefak-config.js';
import { ZONES, zone, find, resolve, nameOf, currencyOf } from './places.js';

// a zone id, or * for anywhere (*sa: anywhere in riyals)
const place = v => ['*', '*sa'].includes(v) ? v : zone(v)?.id || null, town = v => resolve(v || '')?.zone || null;
export const isAny = s => String(s.zone || '').startsWith('*'), whereOf = s => isAny(s) ? 'أي مكان' : [s.zone, s.also].filter(Boolean).map(nameOf).join(' و');
export const moneyOf = s => s.zone === '*sa' ? 'SAR' : currencyOf(s.zone);
const list = v => (v || '').split(',').map(s => s.trim()).filter(Boolean).slice(0, 8);
const num = (v, lo, hi) => { const n = Math.floor(Number(v)); return v && n >= lo && n <= hi ? n : null; };
export const digits = s => String(s).replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/\D/g, '');

// what the link says, and nothing else. Nobody's place is remembered or guessed: it is asked for on every visit.
export function recall(search = location.search) {
  const p = new URLSearchParams(search); try { delete localStorage.kefak; } catch {} // an older version kept the last place here
  const from = p.has('n') || p.has('b');
  const s = from ? { people: num(p.get('n'), 1, 50), budget: num(p.get('b'), 1, 1e6), zone: place(p.get('z')) || town(p.get('c')), also: place(p.get('z2')), want: list(p.get('w')), avoid: list(p.get('x')), service: SERVICE[p.get('v')] ? p.get('v') : null } : { people: null, budget: null, zone: null, also: null, want: [], avoid: [], service: null };
  return { ...s, far: false, just: false, allergy: [], skip: [], r: /^[a-z0-9-]{3,32}$/.test(p.get('r') || '') ? p.get('r') : null };
}
export function link(s, extra = {}) {
  const p = new URLSearchParams(); if (s.r) p.set('r', s.r); if (s.people) p.set('n', s.people); if (s.budget) p.set('b', s.budget); if (s.zone && !s.r) p.set('z', s.zone); if (s.also && !s.r) p.set('z2', s.also);
  if (s.want.length) p.set('w', s.want.join()); if (s.avoid.length) p.set('x', s.avoid.join()); if (s.service) p.set('v', s.service); for (const k in extra) p.set(k, extra[k]);
  return BASE + '/kefak?' + p;
}
const places = n => n === 1 ? 'مطعم واحد' : n === 2 ? 'مطعمين' : `${n} ${n < 11 ? 'مطاعم' : 'مطعم'}`;

function sheet(title, body, done) {
  const d = el('dialog', { class: 'ask kf-sheet', 'aria-labelledby': 'kf-t' }, el('form', { method: 'dialog' }, el('h2', { id: 'kf-t' }, title), body, el('div', { class: 'ask-b' }, el('button', { class: 'btn', value: 'ok' }, 'تمام'))));
  d.addEventListener('click', e => { if (e.target === d) d.close(); }); d.addEventListener('close', () => { d.remove(); done(d.returnValue === 'ok'); });
  document.body.append(d); d.showModal(); return d;
}
export const step = (label, get, set, lo, hi) => {
  const out = el('output', {}, get()), b = (t, name, by) => el('button', { class: 'pm', type: 'button', 'aria-label': name, onclick: () => { set(Math.min(hi, Math.max(lo, (Number(get()) || lo - by) + by))); out.textContent = get(); } }, t);
  return el('div', { class: 'stepper', role: 'group', 'aria-label': label }, b('−', 'قلّل واحد', -1), out, b('+', 'زوّد واحد', 1));
};
function chips(options, chosen, { max = 6, hint }) {
  const box = el('div', { class: 'chips' }), all = [...new Set([...options, ...chosen])], say = el('p', { class: 'msg', role: 'status' });
  const flip = t => { const i = chosen.indexOf(t); if (i >= 0) chosen.splice(i, 1); else if (chosen.length >= max) say.textContent = `${max} حاجات كفاية.`; else chosen.push(t); draw(); };
  const draw = () => box.replaceChildren(...all.map(t => el('button', { class: 'chp', type: 'button', 'aria-pressed': String(chosen.includes(t)), onclick: e => { const at = all.indexOf(t); flip(t); box.children[at]?.focus(); } }, t)));
  const own = el('input', { class: 'in', maxlength: 24, placeholder: hint, 'aria-label': hint, enterkeyhint: 'done' });
  const add = () => { const t = own.value.replace(/[<>,،]/g, ' ').trim(); if (!t) return; own.value = ''; if (!all.includes(t)) all.push(t); if (!chosen.includes(t)) flip(t); };
  own.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); add(); } }); draw();
  return { node: el('div', { class: 'pickbox' }, box, el('div', { class: 'own' }, own, el('button', { class: 'btn line', type: 'button', onclick: add }, 'ضيف')), say), add };
}

// s: the shared state. zones: [{id,n}], how many restaurants each place really has. changed(k) is called only when something was really chosen.
export function sheets(s, { zones = () => [], changed = () => {} } = {}) {
  const now = k => k === 'place' ? String(s.zone) : k === 'allergy' ? s.allergy.join() : String(s[k]), back = (k, was) => () => { if (now(k) !== was) changed(k); };
  const open = {
    people: () => { const was = now('people'); sheet('كام واحد هياكل؟', step('عدد الأفراد', () => s.people || 1, v => { s.people = v; }, 1, 50), ok => { if (ok) s.people ||= 1; back('people', was)(); }); },
    budget: () => { const was = now('budget'), i = el('input', { class: 'in big', inputmode: 'numeric', maxlength: 7, value: s.budget || '', 'aria-label': 'الميزانية', autofocus: true, enterkeyhint: 'done', oninput: () => { s.budget = num(digits(i.value), 1, 1e6); } });
      sheet('معاكم كام للأكل كله؟', [i, el('div', { class: 'chips' }, [100, 200, 300, 500, 800].map(n => el('button', { class: 'chp', type: 'button', onclick: () => { s.budget = n; i.value = n; } }, n)))], () => { s.budget ??= num(was, 1, 1e6); back('budget', was)(); }); i.select(); },
    place: () => {
      const was = String(s.zone);
      const n = Object.fromEntries(zones().map(z => [z.id, z.n])), box = el('div', { class: 'towns' });
      const q = el('input', { class: 'in', maxlength: 40, placeholder: 'اكتب اسم المنطقة', 'aria-label': 'دوّر على منطقة', oninput: () => list() });
      const take = id => { s.zone = id; s.also = null; s.far = s.just = false; d.close(); };
      const row = z => el('button', { type: 'button', 'aria-pressed': String(z.id === s.zone), onclick: () => take(z.id) }, el('span', {}, z.name), n[z.id] && el('small', {}, places(n[z.id])));
      const list = () => { const t = q.value.trim(), wide = t && resolve(t)?.choose, all = wide ? wide.map(zone) : find(t), live = all.filter(z => n[z.id]).sort((a, b) => n[b.id] - n[a.id]), rest = all.filter(z => !n[z.id]);
        box.replaceChildren(...live.map(row), ...(live.length && rest.length ? [el('p', { class: 'towns-h' }, 'باقي المناطق')] : []), ...rest.map(row), ...(all.length ? [] : [el('p', { class: 'towns-h' }, 'مش لاقيينها. اكتب اسم المنطقة، زي زايد أو مدينة نصر.')])); };
      list(); const d = sheet('إنتوا فين؟', [q, el('div', { class: 'chips' }, el('button', { class: 'chp', type: 'button', 'aria-pressed': String(isAny(s)), onclick: () => take(moneyOf(s) === 'SAR' ? '*sa' : '*') }, 'أي مكان، مش فارقة')), box], back('place', was));
    },
    allergy: () => { const was = now('allergy'), c = chips(ALLERGENS, s.allergy, { max: 8, hint: 'أو اكتب نوع تاني' }); sheet('حساسية من إيه؟', [el('p', {}, 'مش بنحفظها، ومش بتدخل في لينك المشاركة.'), c.node], () => { c.add(); back('allergy', was)(); }); },
  };
  return { open, lack: () => !s.zone && !s.r ? 'place' : !s.people ? 'people' : !s.budget ? 'budget' : null, ready: () => s.people && s.budget && (s.zone || s.r) };
}
