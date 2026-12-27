// The menu as the owner edits it: one line for a dish, its name and its price. Everything else is inside the line.
import { el } from './render.js';
import { ask, svg, I } from './ui.js';
import { step } from './kefak-form.js';
import { KINDS, SPICY, TAGS, NONE, missing } from './kefak-config.js';
import { guess } from './guess.js';

export const blank = () => ({ name: '', desc: '', price: '' });
export const count = n => n === 1 ? 'صنف واحد' : n === 2 ? 'صنفين' : `${n} ${n < 11 ? 'أصناف' : 'صنف'}`;
const num = s => String(s ?? '').replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[٫,]/g, '.').replace(/[^\d.]/g, '').replace(/(\..*)\./g, '$1');
export const priced = i => /^\d{1,6}(\.\d{1,3})?$/.test(num(i.price)), used = i => !!i.name.trim() || String(i.price ?? '').trim() !== '';
const icon = (k, label, onclick, disabled) => { const b = el('button', { class: 'ic', type: 'button', title: label, 'aria-label': label, disabled, onclick }); b.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${I[k]}"/></svg>`; return b; };
const field = (label, input) => el('label', { class: 'field' }, el('span', {}, label), input);

/* what a dish is, how many it feeds and what is in it. Filled by itself the moment the dish is written, pasted or read from a photo: a guess made here
   first, then the AI over it. The owner may correct any of it, and what they chose is never written over.
   Three marks stay with the item on this phone only: _g the words the fill was made from, _ai the AI has been over them, _own what the owner chose */
const said = i => `${i.name.trim()}|${(i.desc || '').trim()}`, ready = i => i.auto && i._g === undefined && (i._g = said(i), i._ai = 1); // a saved dish was filled before
const empty = i => !!i.name.trim() && (missing(i).length > 0 || !!i.auto && i._g !== undefined && i._g !== said(i));
// writes only what is empty or was itself an estimate. An estimate of what is in a dish stays marked "auto", and is never used for someone with an allergy until the owner confirms it
export function put(it, g, ai) { const old = it.auto === true, own = it._own || ''; if (!own.includes('k') && (old || !it.kind)) it.kind = g.kind; if (!own.includes('s') && (old || !it.serves)) it.serves = g.serves; if (old || !it.contains?.length) { it.contains = g.contains; it.auto = true; } if (g.spicy && !it.spicy) it.spicy = g.spicy; it._g = said(it); if (ai) it._ai = 1; else delete it._ai; }
// every dish that has nothing yet gets the guess. Returns the ones the AI has not been over
export function estimate(menu) { const out = []; for (const c of menu) for (const i of c.items) { ready(i); if (empty(i)) put(i, guess(i, c.name)); if (i.auto && !i._ai && i.name.trim()) out.push({ i, cat: c.name }); } return out; }
const told = i => !i.kind ? '' : `${KINDS[i.kind]}، يكفّي ${i.serves || 1}${i.contains?.some(t => t !== NONE) ? '، فيه ' + i.contains.filter(t => t !== NONE).slice(0, 4).join(' و') : ''}`;
let calls = 0; // the server allows twenty a day, and publishing needs one of its own
export const payload = menu => menu.map(c => ({ name: c.name.trim() || 'الأصناف', items: c.items.filter(used).map(i => ({ ...(i.id && { id: i.id }), name: i.name.trim(), desc: (i.desc || '').trim(), price: String(Math.round(+num(i.price) * 1000) / 1000), kind: i.kind || null, serves: i.serves || null, contains: i.contains || [], spicy: i.spicy || null, available: i.available !== false, auto: i.auto === true })) })).filter(c => c.items.length);

function facts(it, changed) {
  const box = el('div', { class: 'facts-b' }), mine = (k, on = true) => { it._own = (it._own || '').replace(k, '') + (on ? k : ''); };
  const paint = () => {
    const set = (k, v) => { it[k] = v; if (k === 'contains') delete it.auto; changed(); paint(); }, back = q => box.querySelector(q)?.focus();
    const kind = el('select', { class: 'in k', 'aria-label': 'نوعه إيه؟', onchange: e => { mine('k', !!e.target.value); if (['drink', 'dessert', 'sauce'].includes(e.target.value) && !it.serves) it.serves = 1; set('kind', e.target.value || guess(it).kind); back('.k'); } }, el('option', { value: '' }, 'يتملى لوحده'), Object.entries(KINDS).map(([k, t]) => el('option', { value: k }, t))); kind.value = it.kind || '';
    const flip = t => { if (t === NONE) return set('contains', it.contains?.includes(NONE) ? [] : [NONE]); const a = (it.contains || []).filter(x => x !== NONE), i = a.indexOf(t); if (i >= 0) a.splice(i, 1); else if (a.length < 12) a.push(t); set('contains', a); };
    const all = [...new Set([...TAGS, ...(it.contains || []).filter(t => t !== NONE), NONE])], own = el('input', { class: 'in', maxlength: 24, placeholder: 'مكوّن تاني', 'aria-label': 'اكتب مكوّن تاني', onkeydown: e => { if (e.key === 'Enter') { e.preventDefault(); add(); } } }), add = () => { const t = own.value.trim(); if (t && !it.contains?.includes(t)) flip(t); back('.own .in'); };
    const Q = (t, ...x) => el('div', { class: 'q' }, el('div', { class: 'q-h' }, el('b', {}, t)), ...x);
    box.replaceChildren(Q('نوعه إيه؟', kind), Q('يكفّي كام فرد؟', step('يكفّي كام فرد؟', () => it.serves || '؟', v => { mine('s'); it.serves = v; changed(); }, 1, 20)),
      el('div', { class: 'q wide' }, el('div', { class: 'q-h' }, el('b', {}, 'فيه إيه؟'), el('small', {}, it.auto ? 'دي تقدير من الاسم والوصف. لو صح دوس «المكونات صح»، وساعتها نرشّحه كمان للي عنده حساسية.' : 'دوس على كل اللي فيه، خصوصًا المكسرات والسمسم واللبن. في زباين عندها حساسية.')),
        el('div', { class: 'chips' }, all.map((t, n) => el('button', { class: 'chp', type: 'button', 'aria-pressed': String(!!it.contains?.includes(t)), onclick: () => { flip(t); box.querySelectorAll('.wide .chp')[n]?.focus(); } }, t))), el('div', { class: 'own' }, own, el('button', { class: 'btn line', type: 'button', onclick: add }, 'ضيف')), it.auto && it.contains?.length > 0 && el('button', { class: 'btn line sure', type: 'button', onclick: () => set('contains', it.contains) }, 'المكونات صح')),
      el('div', { class: 'q wide' }, el('div', { class: 'q-h' }, el('b', {}, 'حار؟ (اختياري)')), el('div', { class: 'chips' }, Object.entries(SPICY).map(([k, t]) => el('button', { class: 'chp', type: 'button', 'aria-pressed': String(it.spicy === k), onclick: () => set('spicy', it.spicy === k ? null : k) }, t)))));
  };
  paint(); return box;
}

// menu is edited in place. changed() is called after every change; say() shows a short line
// think([{ i, cat }]) asks the AI about these dishes and gives back a fill for each, or nothing. eager: the menu has just come in, so it is asked at once
export function lines(menu, { max, maxCats, changed, say, think, eager }) {
  const paints = new Map(); let wait, busy = false, asked = new Set();
  const soon = ms => { if (!think) return; clearTimeout(wait); wait = setTimeout(run, ms); };
  async function run() {
    if (busy || calls >= 8 || !list.isConnected) return; const l = estimate(menu).slice(0, 100), was = l.map(x => said(x.i)), many = eager; if (!l.length) return;
    const got = think(l); if (!got) return; busy = true; calls++; asked = new Set(l.map(x => x.i)); eager = false; paint();
    const a = await got.catch(() => null); busy = false; asked = new Set(); if (!list.isConnected) return;
    if (a) { l.forEach(({ i }, k) => { if (a[k] && i.auto && said(i) === was[k]) put(i, a[k], true); }); changed(); if (many) say('الذكاء الاصطناعي ملى بيانات الأصناف: نوعها ويكفّي كام وفيها إيه.'); }
    paint(); if (a && estimate(menu).length) soon(1500);
  }
  const paint = () => paints.forEach(f => f());
  const list = el('div', { class: 'lines' }), open = new Set(), total = () => menu.reduce((n, c) => n + c.items.filter(used).length, 0);
  const move = (a, i, d, focus) => { [a[i], a[i + d]] = [a[i + d], a[i]]; changed(); draw(); focus?.(); };
  const at = (ci, i, cls) => list.children[ci]?.querySelectorAll('.ln')[i]?.querySelector(cls);
  const fresh = (c, ci) => { if (total() >= max) return say(`الحد الأقصى ${max} صنف.`); c.items.push(blank()); draw(); at(ci, c.items.length - 1, '.nm')?.focus(); };
  const row = (c, ci, it, i) => {
    const hint = el('small', { class: 'ln-w' }), info = el('small', { class: 'ln-i' }), box = el('div', { class: 'ln' }), x = el('div', { class: 'ln-x' });
    const mark = () => { const w = it.why && !(priced(it) && it.name.trim()); if (it.why && !w) delete it.why; hint.hidden = !w; hint.textContent = w ? `محتاج مراجعة: ${it.why}` : ''; box.classList.toggle('odd', !!w); };
    // the dish is written: fill the rest of it now, and let the AI look once the typing stops
    const wrote = () => { estimate(menu); paints.get(it)?.(); soon(4000); };
    const nm = el('input', { class: 'nm', maxlength: 60, onchange: wrote, placeholder: 'اسم الصنف', 'aria-label': 'اسم الصنف', enterkeyhint: 'next', value: it.name, oninput: () => { it.name = nm.value; nm.removeAttribute('aria-invalid'); changed(); mark(); }, onkeydown: e => { if (e.key === 'Enter') { e.preventDefault(); pc.focus(); } } });
    const pc = el('input', { class: 'pc', inputmode: 'decimal', maxlength: 10, placeholder: 'السعر', 'aria-label': 'السعر', enterkeyhint: 'next', value: it.price, oninput: () => { const v = num(pc.value); if (v !== pc.value) pc.value = v; it.price = v; pc.removeAttribute('aria-invalid'); changed(); mark();
      if (v && it.name.trim() && c.items.at(-1) === it && total() < max) { c.items.push(blank()); list.children[ci].querySelector('.more-l').before(row(c, ci, c.items.at(-1), c.items.length - 1)); } }, onkeydown: e => { if (e.key === 'Enter') { e.preventDefault(); i + 1 < c.items.length ? at(ci, i + 1, '.nm').focus() : fresh(c, ci); } } });
    const more = el('button', { class: 'ic xp', type: 'button', 'aria-label': 'الوصف والباقي', onclick: () => { open.has(it) ? open.delete(it) : open.add(it); inside(); } }); more.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${I.down2}"/></svg>`;
    const inside = () => { const o = open.has(it); more.setAttribute('aria-expanded', String(o)); box.classList.toggle('open', o); x.hidden = !o; if (!o) return x.replaceChildren();
      const f = el('details', { class: 'ln-f', open: !!x.querySelector('.ln-f')?.open }, el('summary', {}, 'نوعه ويكفّي كام وفيه إيه'), facts(it, () => { changed(); show(); }));
      x.replaceChildren(field('الوصف (اختياري)', el('input', { class: 'in desc', maxlength: 140, placeholder: 'مثال: نص كيلو مع عيش وسلطة', value: it.desc || '', onchange: wrote, oninput: e => { it.desc = e.target.value; changed(); } })),
        el('label', { class: 'tick sw' }, el('input', { type: 'checkbox', role: 'switch', checked: it.available !== false, onchange: e => { it.available = e.target.checked; changed(); } }), 'موجود النهارده'), f,
        el('div', { class: 'ln-t' }, icon('up', 'طلّع الصنف', () => move(c.items, i, -1), i === 0), icon('down', 'نزّل الصنف', () => move(c.items, i, 1), i === c.items.length - 1),
          el('button', { class: 'txt', type: 'button', onclick: async () => { if (it.name.trim() && !await ask({ title: `تمسح «${it.name.trim()}»؟`, text: 'هيختفي من المنيو أول ما تنشر.', yes: 'امسح الصنف', keep: true })) return; c.items.splice(c.items.indexOf(it), 1); changed(); draw(); } }, svg('del'), 'امسح الصنف'))); };
    const show = () => { const t = asked.has(it) ? 'الذكاء الاصطناعي بيملى بياناته…' : it.name.trim() ? told(it) : ''; info.textContent = t; info.hidden = !t; };
    paints.set(it, () => { show(); if (open.has(it) && !x.contains(document.activeElement)) inside(); });
    box.append(nm, pc, more, info, hint, x); mark(); show(); inside(); return box;
  };
  const cat = (c, ci) => {
    const x = el('div', { class: 'ln-t', hidden: !open.has(c) }), more = icon('down2', 'ترتيب القسم ومسحه', () => { open.has(c) ? open.delete(c) : open.add(c); x.hidden = !open.has(c); more.setAttribute('aria-expanded', String(!x.hidden)); });
    more.classList.add('xp'); more.setAttribute('aria-expanded', String(!x.hidden));
    x.append(icon('up', 'طلّع القسم', () => move(menu, ci, -1), ci === 0), icon('down', 'نزّل القسم', () => move(menu, ci, 1), ci === menu.length - 1),
      el('button', { class: 'txt', type: 'button', onclick: async () => { if (c.items.some(i => i.name.trim()) && !await ask({ title: `تمسح قسم «${c.name || 'من غير اسم'}»؟`, text: 'كل الأصناف اللي فيه هتتمسح معاه.', yes: 'امسح القسم', keep: true })) return; menu.splice(ci, 1); changed(); draw(); } }, svg('del'), 'امسح القسم'));
    return el('section', { class: 'lcat' }, el('div', { class: 'lcat-h' }, el('input', { class: 'cn', maxlength: 40, placeholder: 'اسم القسم، زي مشويات', 'aria-label': 'اسم القسم', value: c.name, enterkeyhint: 'next', oninput: e => { c.name = e.target.value; changed(); }, onkeydown: e => { if (e.key === 'Enter') { e.preventDefault(); at(ci, 0, '.nm')?.focus(); } } }), more), x,
      c.items.map((it, i) => row(c, ci, it, i)), el('button', { class: 'txt more-l', type: 'button', onclick: () => fresh(c, ci) }, '+ صنف'));
  };
  const draw = () => { paints.clear(); estimate(menu); list.replaceChildren(...menu.map(cat)); };
  const add = el('button', { class: 'txt more-c', type: 'button', onclick: () => { if (menu.length >= maxCats) return say('وصلت للحد الأقصى للأقسام.'); menu.push({ name: '', items: [blank()] }); draw(); list.lastElementChild.querySelector('.cn').focus(); } }, '+ قسم');
  draw(); if (eager) soon(300);
  return { node: el('div', {}, list, add), draw, total,
    // the first line that cannot be published, marked and focused. Returns what to say, or ''
    lack: () => { const bad = []; menu.forEach((c, ci) => c.items.forEach((it, i) => { if (!used(it)) return; const n = at(ci, i, '.nm'), p = at(ci, i, '.pc'), bn = !it.name.trim(), bp = !priced(it); n.setAttribute('aria-invalid', String(bn)); p.setAttribute('aria-invalid', String(bp)); if (bn) bad.push([n, 1]); if (bp) bad.push([p, 0]); }));
      if (!bad.length) return ''; bad[0][0].focus(); bad[0][0].scrollIntoView({ block: 'center' }); const p = bad.filter(b => !b[1]).length;
      return p === 1 ? 'فيه سعر واحد ناقص. اكتبه أو امسح الصنف.' : p ? `فيه ${p === 2 ? 'سعرين' : p < 11 ? p + ' أسعار' : p + ' سعر'} ناقصين. اكتبهم أو امسح الأصناف.` : 'فيه صنف من غير اسم. اكتب اسمه أو امسحه.'; } };
}
