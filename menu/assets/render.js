// Builds the menu from data. Text is always set as text, never as HTML.
import { BASE } from './base.js';
import { NAME, MONEY } from './kefak-config.js';
export const PICK_ME = 'محتار؟ نختارلك من المنيو ده';

export const MARK = '<svg class="mark" viewBox="0 0 120 100" aria-hidden="true"><path d="M5 95L32 22 60 95Z" fill="#415950"/><path d="M52 95L86 14 115 95Z" fill="#415950"/><circle cx="60" cy="18" r="9" fill="#cca97d"/><path d="M5 10V95H20V42L60 80 100 42V95H115V10L60 62Z" fill="currentColor"/></svg>';

export function el(tag, props = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'class') e.className = v;
    else if (k === 'value') e.value = v;
    else e.setAttribute(k, v === true ? '' : v);
  }
  e.append(...kids.flat().filter(k => k != null && k !== false));
  return e;
}
const fmt = n => Number(n || 0).toLocaleString('en-US', { maximumFractionDigits: 3 });

export function renderMenu(root, d, { preview = false, picked = {} } = {}) {
  const cats = (d.menu || []).map(c => ({ ...c, items: c.items.filter(i => i.name) })).filter(c => c.name && c.items.length);
  const uid = Math.random().toString(36).slice(2, 7);
  const nav = el('nav', { class: 'mnu-nav', 'aria-label': 'أقسام المنيو' }, cats.map((c, i) => el('a', { href: `#c${uid}${i}`, onclick: e => {
    e.preventDefault();
    const t = root.querySelector(`#c${uid}${i}`), box = preview ? root.parentElement : null;
    if (box) box.scrollTo({ top: t.offsetTop - 40, behavior: 'smooth' }); else t.scrollIntoView();
  } }, c.name)));
  const H = preview ? 'p' : 'h1';
  const head = el('header', { class: 'mnu-top' }, el(H, preview ? { style: 'font-size:2.35em;font-weight:900;color:#fff;line-height:1.3;margin:0' } : {}, d.name || 'اسم مطعمك'),
    d.tagline && el('p', {}, d.tagline), d.cloud && preview && el('p', {}, 'مطعم سحابي، توصيل بس'), (d.where || d.place) && el('p', { class: 'place' }, [d.where, d.place].filter(Boolean).join('، '), !preview && d.map_url && el('a', { href: d.map_url, target: '_blank', rel: 'noopener noreferrer' }, 'افتح الخريطة')), !preview && d.kefak_here && el('p', { class: 'help' }, el('a', { href: BASE + '/kefak?r=' + d.slug, id: 'pick-me' }, PICK_ME)));
  const money = cats.length > 0 && MONEY[d.currency] && el('p', { class: 'mnu-cur' }, `الأسعار بالـ${MONEY[d.currency]}`.replace('بالـ', 'بال'));
  const body = el('div', { class: 'mnu-body' }, cats.length ? cats.map((c, i) => el('section', { class: 'mnu-cat', id: `c${uid}${i}` }, el(preview ? 'h3' : 'h2', preview ? { class: 'h2' } : {}, c.name),
    el('ul', {}, c.items.map(it => el('li', { class: `mnu-it${it.available === false ? ' gone' : ''}${picked[it.id] ? ' picked' : ''}`, 'data-i': it.id },
      el('div', { class: 'l' }, el('span', { class: 'n' }, it.name), el('span', { class: 'd' }),
        el('span', { class: 'p' }, fmt(it.price))),
      it.desc && el('div', { class: 's' }, it.desc), it.available === false && el('div', { class: 'out-t' }, 'خلص النهارده'), picked[it.id] && el('div', { class: 'pick-t' }, `من الأكلة اللي اخترناها × ${picked[it.id]}`))))))
    : el('p', { class: 'mnu-empty' }, 'الأصناف هتظهر هنا أول ما تكتبها.'));
  const made = el('a', { class: 'credit', href: preview ? null : BASE + '/' }); made.innerHTML = MARK + '<span>معمول بـ <b>مطل منيو</b></span>';
  const foot = el('footer', { class: 'mnu-foot' }, !preview && d.kefak && el('a', { class: 'own', href: BASE + '/kefak' }, `عايز أكلة تانية؟ جرّب ${NAME}`), made, !preview && el('a', { class: 'own', href: BASE + '/matam' }, 'عندك مطعم؟ اعمل منيو ببلاش'));
  root.className = 'mnu';
  root.replaceChildren(head, ...(cats.length > 1 ? [nav] : []), ...(money ? [money] : []), body, foot);
  if (!preview && 'IntersectionObserver' in window) {
    const links = [...nav.children];
    const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { const i = [...body.children].indexOf(e.target); links.forEach((a, j) => a.classList.toggle('on', i === j)); const a = links[i]; if (a) nav.scrollTo({ left: a.offsetLeft - nav.clientWidth / 2 + a.offsetWidth / 2, behavior: 'smooth' }); } }), { rootMargin: '-20% 0px -70% 0px' });
    [...body.children].forEach(s => io.observe(s)); links[0]?.classList.add('on');
  }
  return head;
}
