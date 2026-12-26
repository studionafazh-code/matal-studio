import { BASE } from './base.js';
import { sessionEmail } from './auth.js';

// اللينكات القديمة للرئيسية
if (['#try', '#compare'].includes(location.hash)) location.replace(BASE + '/matam' + location.hash);

// اللي داخل بحسابه يروح على مطاعمه على طول
if (sessionEmail()) {
  document.getElementById('own-cta').textContent = 'افتح مطاعمي';
  document.querySelector('.own').href = BASE + '/app';
}

// مفيش نجمة ثابتة ورا كلام
const quiet = () => { const t = [...document.querySelectorAll('.door h2,.door p,.door .btn,.brand')].map(e => e.getBoundingClientRect()); for (const c of document.querySelectorAll('.stars circle')) { c.style.display = ''; const b = c.getBoundingClientRect(); if (t.some(r => b.right > r.left - 5 && b.left < r.right + 5 && b.bottom > r.top - 3 && b.top < r.bottom + 3)) c.style.display = 'none'; } };
quiet(); document.fonts.ready.then(quiet); addEventListener('resize', quiet);

// الاختيار بيفتح ناحيته على الشاشة كلها، وبعدها الصفحة تتنقل
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
for (const a of document.querySelectorAll('[data-go]')) {
  a.addEventListener('pointerenter', () => document.head.append(Object.assign(document.createElement('link'), { rel: 'prefetch', href: a.href })), { once: true });
  a.addEventListener('click', (e) => {
    if (calm || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    if (document.body.matches('.to-eat,.to-own')) return;
    document.body.classList.add(a.dataset.go);
    // الصفحة تتنقل لما الحركة تخلص، مش في نصها
    let gone = false; const go = () => { if (!gone) { gone = true; location.href = a.href; } };
    document.querySelector('.day').addEventListener('transitionend', (t) => { if (t.target === t.currentTarget) go(); });
    setTimeout(go, 750);
  });
}
// لو رجع بزرار الرجوع، الصفحة ترجع نصين
addEventListener('pageshow', () => document.body.classList.remove('to-eat', 'to-own'));
