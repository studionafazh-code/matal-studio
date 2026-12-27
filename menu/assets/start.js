// Step 1 of a new menu: the restaurant's name and one big button. The same on the first page and inside the dashboard.
import { el } from './render.js';
import { svg } from './ui.js';
import { draft, photos, small } from './draft.js';
export const MAX_PHOTOS = 4;
export function starter(root, { onReady }) {
  const old = draft.get(), msg = el('p', { class: 'msg', role: 'status' });
  const name = el('input', { class: 'in', id: 'rn', maxlength: 50, autocomplete: 'organization', enterkeyhint: 'done', value: old?.name || '', oninput: () => { name.removeAttribute('aria-invalid'); draft.set({ name: name.value.trim() }); } });
  const named = () => { if (name.value.trim().length >= 2) return true; name.setAttribute('aria-invalid', 'true'); msg.textContent = 'اكتب اسم المطعم الأول.'; name.focus(); return false; };
  const begin = d => { draft.set({ name: name.value.trim(), cats: null, text: '', ask: false, ...d }); onReady(); };
  const pick = el('input', { type: 'file', accept: 'image/*', multiple: true, hidden: true, 'aria-label': 'صور المنيو', onchange: async () => {
    const files = [...pick.files].slice(0, MAX_PHOTOS), more = pick.files.length > MAX_PHOTOS; pick.value = ''; if (!files.length) return;
    shoot.disabled = true; msg.textContent = 'بنجهّز الصور…';
    try { const a = []; for (const f of files) a.push(await small(f)); await photos.put(a); begin({ way: 'photo', n: a.length, more }); } catch { msg.textContent = 'الصورة ما اتفتحتش. جرّب صورة تانية، أو الصق المنيو مكتوب.'; } finally { shoot.disabled = false; }
  } });
  const shoot = el('button', { class: 'btn big', type: 'button', onclick: () => named() && pick.click() }, svg('cam'), 'صوّر المنيو الورق');
  root.replaceChildren(el('form', { class: 'start', novalidate: true, onsubmit: e => { e.preventDefault(); if (named()) shoot.focus(); } }, el('label', { for: 'rn' }, 'اسم المطعم'), name, shoot, pick, msg,
    el('div', { class: 'links' }, el('button', { class: 'txt', type: 'button', onclick: () => named() && begin({ way: 'paste' }) }, 'الصقه مكتوب'), el('button', { class: 'txt', type: 'button', onclick: () => named() && begin({ way: 'type', cats: [{ name: '', items: [{ name: '', desc: '', price: '' }] }] }) }, 'اكتبه بإيدك'))));
}
