import { BASE, HOME } from './base.js';
import { el, renderMenu } from './render.js';
import { sessionEmail } from './auth.js';
import { starter } from './start.js';
import { avatar } from './ui.js';
import { sky, bag } from './sky.js';
import { NAME } from './kefak-config.js';
const $ = s => document.querySelector(s);
const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;

// the first step of a new menu, or straight to the dashboard for someone already signed in
const mail = sessionEmail();
if (mail) {
  document.body.classList.add('signed');
  $('#enter').replaceChildren(avatar(mail), 'المنيو'); $('#enter2').textContent = 'المنيو بتاعي'; $('#own-go').textContent = 'افتح المنيو بتاعك'; $('#own-go').href = BASE + '/app';
  $('#auth').replaceChildren(el('div', { class: 'hello' }, avatar(mail), el('div', {}, el('strong', {}, 'أهلًا بيك تاني'), el('bdi', {}, mail)), el('a', { class: 'btn', href: BASE + '/app' }, 'افتح المنيو بتاعك')));
} else starter($('#auth'), { onReady: () => { location.href = BASE + '/app#/start'; } });

// the QR made of stars
qrcode.stringToBytes = qrcode.stringToBytesFuncs['UTF-8'] || qrcode.stringToBytes;
const q = qrcode(0, 'M'); q.addData(HOME + '/m/demo'); q.make();
const n = q.getModuleCount(), matrix = Array.from({ length: n }, (_, y) => Array.from({ length: n }, (_, x) => q.isDark(y, x)));
const dishes = ['كشري', 'شاورما', 'فتة', 'مشاوي', 'حواوشي', 'كنافة', 'ملوخية', 'بيتزا', 'قهوة', 'كبسة', 'برجر', 'مندي'];
const s = sky($('#sky'), {
  density: 0,
  ...(innerWidth > 860 && { qr: { stage: $('#stage'), matrix } }), // a phone cannot scan its own screen
  words: { list: dishes, spots: () => [] },
});
document.fonts?.ready.then(() => s.layout());
new ResizeObserver(() => s.layout()).observe($('.hero-in'));
$('#stage').onclick = () => s.tap();

// headline: a new line and a new entrance each time
const flip = $('#flip'), nextLine = bag(['على كل ترابيزة', 'بمسحة موبايل', 'يتعدّل في ثانية', 'من غير مطبعة', 'ببلاش', 'في جيب الزبون', 'محدّث دايمًا', 'برابط خاص']), nextIn = bag(['burst', 'drop', 'slide', 'focus', 'flipx']);
if (!calm) setInterval(() => { if (document.hidden) return; let t = nextLine(); if (t === flip.textContent) t = nextLine(); flip.textContent = t; flip.className = ''; void flip.offsetWidth; flip.className = nextIn(); }, 2800);

// live demo
const demo = { name: 'مطعم الشرفة', tagline: 'أكل بيتي على السطوح', menu: [{ name: 'الأكتر طلبًا', items: [{ name: 'كفتة على الفحم', price: 260, desc: 'نص كيلو مع عيش وسلطة' }, { name: 'حواوشي بلدي', price: 85 }, { name: 'أم علي', price: 80, desc: 'بالمكسرات' }] }] };
const paint = () => renderMenu($('#demo-menu'), demo, { preview: true });
$('#demo-form').append(
  el('label', { class: 'field' }, el('span', {}, 'اسم المطعم'), el('input', { class: 'in', maxlength: 50, value: demo.name, oninput: e => { demo.name = e.target.value; paint(); } })),
  el('div', { class: 'r h', 'aria-hidden': 'true' }, el('span', {}, 'الصنف'), el('span', {}, 'السعر')),
  ...demo.menu[0].items.map((it, i) => el('div', { class: 'r' },
    el('input', { class: 'in', maxlength: 60, value: it.name, 'aria-label': `اسم الصنف ${i + 1}`, oninput: e => { it.name = e.target.value; paint(); } }),
    el('input', { class: 'in', type: 'number', min: 0, max: 999999, inputmode: 'decimal', value: it.price, 'aria-label': `سعر الصنف ${i + 1}`, oninput: e => { it.price = e.target.value; paint(); } }))));
paint();

// the sun keeps crossing the steps, at a slightly different pace each day
const path = $('#path'), sun = $('#sun'), arc = $('.arc'), len = path.getTotalLength(), steps = [...document.querySelectorAll('.how li')];
let day = 9000, from = 0, seen = false;
const place = k => { const r = arc.getBoundingClientRect(), p = path.getPointAtLength(len * (1 - k)); sun.style.transform = `translate(${p.x / 1000 * r.width}px,${p.y / 240 * r.height}px) scale(${.75 + .45 * Math.sin(k * Math.PI)})`; sun.style.opacity = Math.min(1, k * 12, (1 - k) * 12); steps.forEach((x, i) => x.classList.toggle('on', Math.min(2, k * 3 | 0) === i)); };
const run = t => { if (!seen) return; if (!from) from = t; let k = (t - from) / day; if (k >= 1) { from = t; k = 0; day = 7000 + Math.random() * 5000; } place(k); requestAnimationFrame(run); };
if (calm) place(.5); else new IntersectionObserver(e => { const v = e[0].isIntersecting; if (v && !seen) { seen = true; from = 0; requestAnimationFrame(run); } seen = v; }).observe(arc);

const yes = '<svg viewBox="0 0 24 24" role="img" aria-label="موجود"><path d="M4 13l5 5L20 7" fill="none" stroke="#e0c49d" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>';
$('#cmp').innerHTML = [['منيو برابط خاص وكود QR', 1], ['تعديل الأصناف والأسعار', 1], [`الظهور في ${NAME}`, 1], ['صور للأصناف وتصميم بهويتك', 0], ['دومين باسم مطعمك', 0], ['استقبال طلبات وتوصيل', 0], ['حجز ترابيزات', 0], ['دفع أونلاين', 0]]
  .map(([t, f]) => `<tr><th scope="row">${t}</th><td>${f ? yes : '<span class="no">لا</span>'}</td><td>${yes}</td></tr>`).join('');
