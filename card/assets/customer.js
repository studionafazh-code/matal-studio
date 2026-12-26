// The customer's card. Nothing here can give a stamp. It shows the customer's own number, which finds the card,
// and a picture that changes every minute, which the gift needs.
import { BASE, HOME } from './config.js';
import { el, call, live, cardView, qrSvg, html, wear, store, ask, toast, NO_SHOP, slugOf, stampsWord, watchErrors } from './kit.js';

export async function start(root) {
  watchErrors('customer');
  const slug = slugOf('c'), saved = 'c_' + slug; let token = null, view, codeTimer, codeEnds = 0, up = false, close;
  const link = () => `${HOME}/c/${slug}#${token}`, auth = () => 'Card ' + token;
  const gone = () => { close?.(); clearTimeout(codeTimer); root.className = ''; root.removeAttribute('style'); root.replaceChildren(NO_SHOP()); document.title = 'الكارت مش متاح دلوقتي'; };
  const stuck = (text, again) => { root.className = ''; root.replaceChildren(el('section', { class: 'wait' }, el('p', { role: 'status' }, text), el('button', { class: 'btn', onclick: again }, 'جرّب تاني'))); };
  const keep = t => { token = t; store.set(saved, t); history.replaceState(null, '', location.pathname + '#' + t); }; // in the address too, so a home-screen icon opens the same card

  async function begin() {
    root.replaceChildren(el('section', { class: 'wait' }, el('p', { role: 'status' }, 'بنفتح كارتك…')));
    const fromLink = /^#([A-Za-z0-9_-]{43})$/.exec(location.hash)?.[1], here = store.get(saved);
    let [a, b] = await Promise.all([fromLink, here !== fromLink && here].map(t => t && call('c/state', {}, 'Card ' + t)));
    if (a?.error === 'net' || b?.error === 'net' || a?.error === 'busy' || b?.error === 'busy') return stuck(navigator.onLine ? 'الكارت ما فتحش. أختامك محفوظة، جرّب تاني.' : 'مفيش إنترنت. أختامك محفوظة، وصّل النت وجرّب تاني.', begin);
    if (a?.error === 'no_shop' || b?.error === 'no_shop') return gone();
    // two different cards on one phone: only a person can say which one is theirs
    if (a?.card && b?.card && (b.card.stamps || b.card.round > 1) && !await ask({ title: 'عندك كارت تاني على الموبايل ده', text: `الكارت اللي في اللينك فيه ${a.card.stamps ? stampsWord(a.card.stamps) : 'صفر أختام'}، واللي على الموبايل فيه ${b.card.stamps ? stampsWord(b.card.stamps) : 'صفر أختام'}.`, yes: 'افتح اللي في اللينك', no: 'خليني على كارتي' })) a = null;
    if (a?.card) { keep(fromLink); return show(a); }
    if (b?.card) { keep(here); return show(b); }
    if (fromLink) return deadLink();
    return fresh();
  }
  const deadLink = () => root.replaceChildren(el('section', { class: 'gone' }, el('h1', {}, 'اللينك ده مش شغال'), el('p', {}, 'افتح رسالة الواتساب الأصلية ودوس على اللينك منها. لو مش لاقيها، ابدأ كارت جديد.'), el('button', { class: 'btn', onclick: fresh }, 'ابدأ كارت جديد')));
  // a new card asks for one thing, and even that can be skipped
  async function fresh() {
    const s = await call('s/shop', { slug }); if (s.error === 'no_shop') return gone(); if (s.error) return stuck(s.error === 'net' ? 'مفيش إنترنت. وصّل النت وجرّب تاني.' : 'الكارت ما فتحش. جرّب تاني.', fresh);
    const name = el('input', { class: 'in', id: 'my', maxlength: 30, autocomplete: 'given-name' }), msg = el('p', { class: 'say bad', role: 'status' }), btn = el('button', { class: 'btn wa' }, 'افتح الكارت'), skip = el('button', { class: 'btn quiet', type: 'button', onclick: () => go('') }, 'من غير اسم');
    const go = async n => {
      btn.disabled = skip.disabled = true; msg.textContent = ''; const r = await call('c/open', { slug, name: n });
      if (r.card) { keep(r.token); return show(r); } if (r.error === 'no_shop') return gone(); btn.disabled = skip.disabled = false;
      msg.textContent = r.error === 'too_many' ? 'ناس كتير بتفتح كروت دلوقتي. استنى دقيقتين وجرّب تاني.' : r.error === 'net' ? 'مفيش إنترنت. وصّل النت وجرّب تاني.' : 'الكارت ما فتحش. جرّب تاني.';
    };
    document.title = 'كارت ' + s.shop.name; root.className = 'mine'; wear(root, s.shop.color);
    root.replaceChildren(el('form', { class: 'hello', onsubmit: e => { e.preventDefault(); go(name.value); } }, el('h1', {}, 'كارت ', el('bdi', {}, s.shop.name)), el('div', { class: 'field' }, el('label', { for: 'my' }, 'اسمك'), name, el('small', {}, 'عشان الكاشير يلاقي كارتك بسرعة. مش محتاجين رقم موبايل ولا إيميل.')), btn, skip, msg));
  }

  function show({ shop, card }) {
    document.title = 'كارت ' + shop.name; root.className = 'mine'; wear(root, shop.color);
    document.querySelector('meta[name=theme-color]')?.setAttribute('content', shop.color);
    view = cardView(shop, card);
    const qr = el('div', { class: 'code-qr' }), num = el('b'), got = el('p', { class: 'code-s' }), box = el('section', { class: 'code off', 'aria-label': 'كودك' }, qr, el('div', {}, el('h2', {}, 'كودك'), el('p', { class: 'code-n' }, card.code), got, el('small', { class: 'code-h' }, 'قوله للكاشير أو وريه الصورة.'), el('p', { class: 'code-g' }, 'رقم الهدية ', num, el('small', {}, 'بيتغير كل دقيقة'))));
    const count = c => { got.textContent = `معاك ${c.stamps} من ${c.goal}`; box.classList.toggle('full', c.status === 'complete'); }; count(card);
    const name = el('input', { class: 'in', id: 'nm', maxlength: 30, autocomplete: 'given-name', value: card.name });
    const ios = /iPhone|iPad/.test(navigator.userAgent);
    root.replaceChildren(view.root, box,
      el('a', { class: 'btn wa', target: '_blank', rel: 'noopener', href: 'https://wa.me/?text=' + encodeURIComponent(`كارتي في ${shop.name}:\n${link()}\nاللينك ده بيفتح نفس الكارت من أي موبايل. ابعته لنفسك بس.`) }, 'احفظ الكارت على واتساب'),
      el('div', { class: 'more' },
        el('details', {}, el('summary', {}, 'حط الكارت على شاشة موبايلك'), el('div', {}, el('p', {}, ios ? 'دوس زرار المشاركة تحت في سفاري، واختار "إضافة إلى الشاشة الرئيسية".' : 'افتح قايمة المتصفح (التلات نقط فوق)، واختار "إضافة إلى الشاشة الرئيسية".'))),
        el('details', {}, el('summary', {}, card.name ? 'غيّر اسمك' : 'اكتب اسمك (اختياري)'), el('form', { onsubmit: async e => { e.preventDefault(); const r = await call('c/name', { name: name.value }, auth()); toast(r.card ? 'اسمك اتحفظ.' : 'الاسم ما اتحفظش. جرّب تاني.'); } }, el('p', {}, el('label', { for: 'nm' }, 'الكاشير بيدوّر عليك بيه لو نسيت كودك.')), el('div', { class: 'row' }, name, el('button', { class: 'btn' }, 'احفظ'))))),
      el('footer', {}, el('p', {}, 'مابنطلبش رقم موبايلك ولا إيميلك. الكارت بيحفظ اسمك وأختامك بس.'), el('p', {}, el('a', { href: BASE }, 'معمول بـ مطل'))));

    const draw = c => { if (!c || c.error) return; view.set(c); count(c); };
    async function code() {
      clearTimeout(codeTimer); if (document.hidden) return;
      const r = await call('c/code', {}, auth());
      if (r.error === 'no_shop' || r.error === 'no_card') return gone();
      if (r.qr) { qr.innerHTML = qrSvg(r.qr); num.textContent = r.num.replace(/(...)/, '$1 '); box.classList.remove('off'); codeEnds = Date.now() + r.seconds * 1000; codeTimer = setTimeout(code, r.seconds * 1000); }
      else { if (Date.now() > codeEnds + 45000) { box.classList.add('off'); qr.textContent = r.error === 'net' ? 'مفيش إنترنت. الكود هيظهر أول ما النت يرجع.' : 'ثواني والكود يظهر.'; } codeTimer = setTimeout(code, r.error === 'too_many' ? 15000 : 4000); }
    }
    async function sync() { const r = await call('c/state', {}, auth()); if (r.error === 'no_shop') return gone(); if (r.card) { view.dress(r.shop); draw(r.card); } }
    let first = true;
    close = live('c.' + token, m => {
      if (m.kind === 'code') { codeEnds = 0; return code(); } // the one on the screen has just been used
      if (m.kind === 'reward') toast('ألف هنا! بدأنا لك كارت جديد.'); draw(m.card);
    }, ok => { up = ok; if (ok && !first) sync(); first = false; });
    const poll = setInterval(() => { if (!root.isConnected || !root.classList.contains('mine')) return clearInterval(poll); if (!up && !document.hidden) sync(); }, 7000); // only while the live line is down
    document.addEventListener('visibilitychange', () => { if (!document.hidden && root.classList.contains('mine')) { sync(); if (Date.now() >= codeEnds) code(); } });
    addEventListener('online', () => { sync(); code(); });
    code();
  }
  begin();
}
