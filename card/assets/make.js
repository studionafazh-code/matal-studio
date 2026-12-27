// Making a card: two fields, and the card itself changing above them. Used on the first page and inside the shop's pages.
// The kind follows the name until it is picked by hand, and brings its stamp, colour and usual gift. Touching the card changes them by hand.
import { BASE } from './config.js';
import { el, call, ask, html, shape, SHAPES, cardView, stampsWord, store } from './kit.js';
import { field } from './desk.js';
import { mountAuth, bearer, hasSession, waiting } from './auth.js';

// kind: [name, stamp, colour, usual gift, words that give it away]
export const KINDS = {
  carwash: ['غسيل عربيات', 'car', '#1f6f66', 'غسلة هدية', /عربي(ات|ه)|سيار|car ?wash|\bcars?\b|\bauto/], laundry: ['مغسلة', 'shirt', '#1f5f8b', 'غسلة قميصين هدية', /مغسل|غسيل|غسله|دراي|تنظيف|مكوا|كوي|قميص|laundry|clean/],
  barber: ['حلاق', 'scissors', '#8c2f39', 'حلاقة مجانًا', /حلاق|صالون|كوافير|باربر|قصه|بيوتي|تجميل|barber|salon|hair/], cafe: ['كافيه', 'cup', '#6b3a2a', 'قهوة مجانًا', /كافي|كوفي|قهو|بن |البن|شاي|مشروب|عصير|cafe|coffee|espresso|tea/],
  restaurant: ['مطعم', 'plate', '#3f5d3a', 'وجبة هدية', /مطعم|مشوي|كباب|شاورما|برجر|بيتزا|كشري|فول|طعميه|سمك|اسماك|فراخ|وجبه|ساندو|سندو|مطبخ|اكل|حلواني|حلويات|مخبز|فطير|كريب|دجاج|لحوم|كيك|restaurant|grill|burger|pizza|food|kitchen|bakery/], other: ['نشاط تاني', 'star', '#1f2633', 'هدية من المحل', /$^/],
};
const COLORS = ['#6b3a2a', '#8c2f39', '#b3541e', '#d9a441', '#3f5d3a', '#1f6f66', '#1f5f8b', '#3d3a78', '#8a4b73', '#1f2633'];
const norm = t => ` ${t.toLowerCase().replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي')} `, find = t => Object.keys(KINDS).find(k => KINDS[k][4].test(norm(t)));
const BLANK = { name: '', kind: 'cafe', color: KINDS.cafe[2], stamp: 'cup', logo: '', goal: 6, reward: KINDS.cafe[3], slug: '', own: {} };
// what the owner has not set by hand follows what they wrote
export function guess(d) { const own = d.own ||= {}, k = own.kind ? d.kind : find(d.name) || own.reward && find(d.reward) || (own.reward ? 'other' : 'cafe'); d.kind = k; if (!own.stamp) d.stamp = KINDS[k][1]; if (!own.color) d.color = KINDS[k][2]; if (!own.reward) d.reward = KINDS[k][3]; return d; }
export const draft = () => { try { return guess({ ...BLANK, ...JSON.parse(store.get('draft') || '{}') }); } catch { return { ...BLANK, own: {} }; } };
const keep = d => store.set('draft', JSON.stringify(d));

// ===== the fields, shared with "change the card" =====
const text = (d, k, max, extra = {}) => el('input', { class: 'in', id: 'f-' + k, maxlength: max, autocomplete: 'off', value: d[k], ...extra });
const radios = (name, legend, items, now, pick) => el('fieldset', { class: 'pick' }, el('legend', {}, legend), items.map(([v, span]) => el('label', {}, el('input', { type: 'radio', name, value: v, checked: v === now, onchange: () => pick(v) }), span)));
export function fields(d, see) { // each returns its part of the form and keeps d and the preview in step
  const up = (k, v) => { d[k] = v; see(k); };
  return {
    name: () => { const i = text(d, 'name', 40, { placeholder: 'كافيه الركن', oninput: () => up('name', i.value) }); return field('اسم المحل', i); },
    kind: () => radios('kind', 'نوع المحل', Object.entries(KINDS).map(([k, [t]]) => [k, el('span', {}, t)]), d.kind, v => up('kind', v)),
    color: () => { const f = radios('color', 'لون المحل', COLORS.map(c => [c, el('span', { class: 'sw', style: '--s:' + c, title: c })]), d.color, v => up('color', v)), any = el('input', { type: 'color', value: d.color, 'aria-label': 'لون تاني', oninput: () => { f.querySelectorAll('[name=color]').forEach(r => { r.checked = false; }); up('color', any.value); } }); f.append(el('span', { class: 'any', title: 'لون تاني' }, '+', any)); return f; },
    stamp: () => radios('stamp', 'شكل الختم', Object.entries(SHAPES).map(([k, [t]]) => { const s = html(shape(k), 'span', 'shp'); s.title = t; s.setAttribute('aria-label', t); return [k, s]; }), d.stamp, v => up('stamp', v)),
    logo: () => { const msg = el('small', { role: 'status' }), off = el('button', { class: 'btn quiet', type: 'button', hidden: !d.logo, onclick: () => { off.hidden = true; up('logo', ''); } }, 'شيل اللوجو'); const i = el('input', { type: 'file', accept: 'image/*', onchange: async () => { try { up('logo', await small(i.files[0])); off.hidden = false; msg.textContent = ''; } catch { msg.textContent = 'الصورة دي ما فتحتش. جرّب صورة PNG أو JPG.'; } i.value = ''; } }); return el('div', { class: 'field' }, el('span', {}, 'اللوجو (اختياري)'), el('div', { class: 'file' }, el('label', {}, i, el('span', { class: 'btn line' }, 'اختار صورة')), off), msg); },
    goal: () => { const out = el('output', {}, stampsWord(d.goal)), i = el('input', { type: 'range', id: 'f-goal', min: 4, max: 12, value: d.goal, oninput: () => { out.textContent = stampsWord(+i.value); up('goal', +i.value); } }); return el('div', { class: 'field' }, el('label', { for: 'f-goal' }, 'الكارت يكمل بعد كام ختم؟'), el('div', { class: 'goal' }, i, out)); },
    reward: hint => { const i = text(d, 'reward', 50, { oninput: () => up('reward', i.value) }); return field('الهدية', i, hint); },
  };
}
async function small(file) { // resized here, so the card opens fast on a weak connection
  const b = await createImageBitmap(file), s = Math.min(1, 200 / Math.max(b.width, b.height)), c = Object.assign(document.createElement('canvas'), { width: Math.max(1, b.width * s | 0), height: Math.max(1, b.height * s | 0) }); c.getContext('2d').drawImage(b, 0, 0, c.width, c.height);
  for (const [t, q] of [['image/png'], ['image/webp', .85], ['image/webp', .6]]) { const u = c.toDataURL(t, q); if (u.length < 88000) return u; }
  const j = c.toDataURL('image/jpeg', .7); if (j.length < 88000) return j; throw 0;
}
export function preview(d) { const v = cardView({ name: '', color: d.color, stamp: d.stamp }), draw = () => { v.dress({ name: d.name || 'اسم المحل', color: d.color, stamp: d.stamp, logo: d.logo }); v.set({ no: 'see', stamps: Math.min(2, d.goal - 1), goal: d.goal, reward: d.reward || 'الهدية', status: 'active' }, { still: true }); }; draw(); return [v.root, draw]; }

// ===== making it =====
const LAT = { ا: 'a', أ: 'a', إ: 'e', آ: 'a', ب: 'b', ت: 't', ث: 'th', ج: 'g', ح: 'h', خ: 'kh', د: 'd', ذ: 'z', ر: 'r', ز: 'z', س: 's', ش: 'sh', ص: 's', ض: 'd', ط: 't', ظ: 'z', ع: 'a', غ: 'gh', ف: 'f', ق: 'q', ك: 'k', ل: 'l', م: 'm', ن: 'n', ه: 'h', ة: 'a', و: 'o', ي: 'y', ى: 'a', ئ: 'e', ؤ: 'o', ء: '' };
const latin = s => [...s.toLowerCase()].map(c => LAT[c] ?? (/[a-z0-9]/.test(c) ? c : /\s|-|_/.test(c) ? '-' : '')).join('').replace(/-+/g, '-').replace(/^-|-$/g, '').slice(0, 26).replace(/-$/, '');
const SAY = { bad_name: 'اسم المحل من حرفين لـ 40 حرف.', bad_reward: 'اكتب الهدية، من حرفين لـ 50 حرف.', shops_full: 'وصلت لأقصى عدد محلات (3).', banned: 'الحساب ده موقوف. كلّم مطل ستوديو.', net: 'مفيش إنترنت. وصّل النت وجرّب تاني.', not_signed_in: 'اكتب إيميلك تاني عشان نحفظ الكارت.' };
async function create(d) {
  const auth = await bearer().catch(() => ''), b = (latin(d.name) || 'shop').padEnd(3, 'x'); let r = { error: 'busy' };
  for (const slug of [b, `${b}-2`, `${b}-${10 + Math.random() * 89 | 0}`, `${b}-${1000 + Math.random() * 8999 | 0}`]) { r = await call('o/create', { ...d, slug, tz: Intl.DateTimeFormat().resolvedOptions().timeZone }, auth); if (r.error !== 'slug_taken') break; }
  if (r.shop) { store.set('draft', null); store.set('shop', r.shop.id); } return r;
}
// made(shop): the card is ready. Someone without an account writes the mail only after they have seen their card
export function maker(made) {
  const d = draft(), [card, draw] = preview(d), msg = el('p', { class: 'msg', role: 'status' }), btn = el('button', { class: 'btn big' }, 'اعمل الكارت'), see = k => { if (k === 'reward') d.own.reward = d.reward.trim() !== ''; if (k === 'color' || k === 'stamp') d.own[k] = true; if (k === 'kind') d.own = { kind: true, reward: d.own.reward }; guess(d); if (!d.own.reward && k !== 'reward') form.querySelector('#f-reward').value = d.reward; form.querySelectorAll('[name=kind]').forEach(i => { i.checked = i.value === d.kind; }); draw(); keep(d); };
  const change = async () => { const [mini, again] = preview(d), g = fields(d, k => { see(k); again(); }); await ask({ title: 'شكل الكارت', yes: 'تمام', no: null, body: el('div', { class: 'dress' }, el('div', { 'aria-hidden': 'true' }, mini), g.color(), g.stamp(), g.goal(), g.logo()) }); };
  const face = el('button', { class: 'face', type: 'button', 'aria-label': 'غيّر شكل الكارت', onclick: change }, card), tip = el('p', { class: 'tip' }, 'دوس على الكارت لو عايز تغيّر شكله.'), f = fields(d, see);
  const finish = async () => {
    btn.disabled = true; msg.textContent = 'بنعمل الكارت…'; const auth = await bearer().catch(() => ''), me = await call('o/me', {}, auth); let r = me;
    if (!me.error) {
      // an owner who came back through the first page: a second shop is made only when they say so
      if (me.shops.length && !root.dataset.more) { const full = !me.can_create; if (full || !await ask({ title: `عندك كارت ${me.shops[0].name}`, text: `تعمل كارت تاني باسم ${d.name.trim()}؟`, yes: 'اعمل كارت تاني', no: 'افتح اللي عندي' })) { store.set('draft', null); location.href = BASE + '/app'; return; } }
      r = await create(d); if (r.shop) return made(r.shop);
    }
    btn.disabled = false; if (r.error === 'not_signed_in') return mail(); if (!form.isConnected) root.replaceChildren(face, tip, form); msg.textContent = SAY[r.error] || 'السيرفر مشغول. جرّب تاني كمان شوية.';
  };
  const mail = () => { const box = el('div', { class: 'auth' }); root.classList.add('mailing'); root.replaceChildren(face, el('div', { class: 'one' }, box, el('button', { class: 'txt', type: 'button', onclick: () => { store.set('mail', null); root.classList.remove('mailing'); root.replaceChildren(face, tip, form); } }, 'رجوع للكارت'))); mountAuth(box, () => { root.classList.remove('mailing'); root.replaceChildren(face, tip, form); finish(); }, 'اكتب إيميلك عشان نحفظ الكارت'); };
  const form = el('form', { novalidate: true, onsubmit: e => {
    e.preventDefault(); const bad = d.name.trim().length < 2 ? 'name' : d.reward.trim().length < 2 ? 'reward' : ''; if (bad) { msg.textContent = SAY['bad_' + bad]; return form.querySelector('#f-' + bad).focus(); }
    msg.textContent = ''; hasSession() ? finish() : mail();
  } }, f.kind(), f.name(), f.reward(), btn, msg);
  const root = el('div', { class: 'mk' }, face, tip, form); root.fill = n => { if (n && !d.name) { d.name = n; form.querySelector('#f-name').value = n; see('name'); } }; if (!hasSession() && waiting() && d.name.trim().length > 1) mail(); return root;
}
