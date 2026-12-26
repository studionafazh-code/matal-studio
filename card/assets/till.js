// The cashier: the owner's own page without the shop's settings. Its number and name first, then the same list and the same customer page.
// Every rule is checked again on the server.
import { el, $, toast, call, live, store, digits, ask, html, MARK, NO_SHOP, slugOf, watchErrors } from './kit.js';
import { desk, field, SAY as DESK } from './desk.js';

const SAY = {
  ...DESK, code_old: 'الكود خلص وقته، خلي الزبون يوريك الكود الجديد.', other_shop: 'ده كارت محل تاني. خلي الزبون يفتح كارت المحل ده.', other_card: 'الرقم ده بتاع زبون تاني. اكتب الرقم اللي على موبايل الزبون ده.', ticket_old: 'عدى وقت على الرقم. اكتب الرقم الجديد من موبايل الزبون.',
  cooldown: 'الزبون أخد أختام الزيارة دي. استنى الوقت اللي المحل محدده.', not_complete: 'الكارت لسه ما كملش.', cut: 'النت قطع. وصّله ودوس تاني، ومش هيتسجل مرتين.', bad_num: 'اكتب الـ 6 أرقام اللي على موبايل الزبون.',
  bad_staff: 'اكتب اسمك إنت، من حرفين لـ 20 حرف.', need_live: 'الهدية محتاجة الرقم اللي على موبايل الزبون.', stopped: 'صاحب المحل وقّف الكود ده. كلّمه.', bad_pin: 'الكود غلط. راجعه، أو اطلبه من صاحب المحل.',
};
const say = e => SAY[e] || SAY.busy;

// ===== camera =====
let detector, jsqr;
async function reader() {
  if (detector === undefined) try { detector = 'BarcodeDetector' in window && (await BarcodeDetector.getSupportedFormats()).includes('qr_code') ? new BarcodeDetector({ formats: ['qr_code'] }) : null; } catch { detector = null; }
  if (detector) return async v => (await detector.detect(v))[0]?.rawValue;
  jsqr ||= new Promise((ok, no) => document.head.append(el('script', { src: '/card/assets/jsqr.js', onload: ok, onerror: no }))); await jsqr;
  const c = document.createElement('canvas'), x = c.getContext('2d', { willReadFrequently: true });
  return async v => { const s = Math.min(v.videoWidth, v.videoHeight), d = Math.min(480, s); c.width = c.height = d; x.drawImage(v, (v.videoWidth - s) / 2, (v.videoHeight - s) / 2, s, s, 0, 0, d, d); return jsQR(x.getImageData(0, 0, d, d).data, d, d, { inversionAttempts: 'dontInvert' })?.data; };
}

export async function start(root) {
  watchErrors('cashier'); root.className = 'own';
  const slug = slugOf('s'), saved = 's_' + slug; let token = store.get(saved), shop, who = '', stream, close, ticket, busy = false;
  const net = el('p', { class: 'net', role: 'alert' }, 'مفيش إنترنت. مش هينفع تختم غير لما النت يرجع.'), seeNet = () => { net.hidden = navigator.onLine; }; addEventListener('online', seeNet); addEventListener('offline', seeNet); seeNet();
  const logo = html(MARK, 'span', 'logo'); logo.append('مطل لويلتي كارد'); const bar = el('header', { class: 'bar' }, logo, el('nav', { id: 'nav' })); root.before(bar, net);
  const stopCam = () => { stream?.getTracks().forEach(t => t.stop()); stream = null; };
  const out = text => { d.stop(); stopCam(); close?.(); close = null; token = null; who = ''; ticket = null; busy = false; store.set(saved, null); login(text); };
  const gone = () => { d.stop(); stopCam(); close?.(); bar.remove(); net.remove(); root.className = ''; root.replaceChildren(NO_SHOP()); };
  // an answer that ends the session changes the page by itself, so whoever asked finds nothing left to update
  async function send(path, body) {
    const mine = token, r = await call('s/' + path, body, 'Staff ' + token); if (mine !== token) return { error: 'session' };
    if (r.error === 'session') out('اتخرجت من الصفحة. اكتب كود الكاشير عشان تدخل تاني.'); else if (r.error === 'no_shop') gone(); else if (r.error === 'need_who') name(); else if (r.error === 'net' && path === 'set') return { error: 'cut' };
    return r;
  }
  const d = desk({ root, say, send, shop: () => shop, home: () => token ? who ? d.board() : name() : login(), scan: read, gift, tools: camera,
    nav: () => el('button', { class: 'btn line', id: 'who', type: 'button', onclick: async () => { let swap; if (await ask({ title: who, text: 'لو حد تاني هيقف مكانك، يغيّر الاسم الأول.', yes: 'اخرج', body: el('button', { class: 'btn', value: 'swap', onclick: () => { swap = true; } }, 'غيّر الاسم') })) { send('out'); out(); } else if (swap) name(); } }, el('bdi', {}, who), ' ▾') });

  // names used before on this device, one press each
  const known = () => { try { return JSON.parse(store.get(saved + '_n') || '[]').filter(x => typeof x === 'string').slice(0, 5); } catch { return []; } };
  const remember = n => { who = n; store.set(saved + '_n', JSON.stringify([n, ...known().filter(x => x !== n)].slice(0, 5))); };
  function whoField() {
    const input = el('input', { class: 'in', id: 'sw', required: true, maxlength: 20, autocomplete: 'off' }), names = known();
    return [input, el('div', { class: 'field' }, el('label', { for: 'sw' }, 'اسمك'), input, names.length > 0 && el('div', { class: 'names' }, names.map(n => el('button', { type: 'button', onclick: () => { input.value = n; } }, n))), el('small', {}, 'كل ختم بيتسجل عند صاحب المحل باسم اللي عمله.'))];
  }
  // somebody else is at the till now
  function name() {
    stopCam(); const [input, box] = whoField(), msg = el('p', { class: 'msg', role: 'status' }), btn = el('button', { class: 'btn big deep' }, 'كمّل');
    const form = el('form', { class: 'one box', novalidate: true, onsubmit: async e => {
      e.preventDefault(); btn.disabled = true; msg.textContent = ''; const r = await send('who', { who: input.value }); if (!form.isConnected) return; btn.disabled = false;
      if (!r.who) { msg.textContent = say(r.error); return; } remember(r.who); d.board();
    } }, el('h1', {}, 'مين على الكاشير؟'), box, btn, msg);
    if (who) d.page(form); else { d.stop(); d.bar(''); root.replaceChildren(form); } input.focus();
  }
  function login(text = '') {
    d.bar(''); const msg = el('p', { class: 'msg', role: 'status' }, text), btn = el('button', { class: 'btn big deep' }, 'ادخل');
    const pin = el('input', { class: 'in', id: 'sp', type: 'password', required: true, inputmode: 'numeric', autocomplete: 'current-password', maxlength: 12 }), [me, meBox] = whoField();
    root.replaceChildren(el('form', { class: 'one box', novalidate: true, onsubmit: async e => {
      e.preventDefault(); if (!pin.value.trim()) { msg.textContent = 'اكتب كود الكاشير.'; return pin.focus(); } if (me.value.trim().length < 2) { msg.textContent = say('bad_staff'); return me.focus(); }
      btn.disabled = true; msg.textContent = '';
      const r = await call('s/login', { slug, pin: digits(pin.value), who: me.value }); btn.disabled = false;
      if (r.token) { token = r.token; store.set(saved, token); shop = r.shop; remember(r.who); return open(); }
      if (r.error === 'no_shop') return gone();
      msg.textContent = r.error === 'too_many' ? 'محاولات كتير غلط. استنى 10 دقايق، أو اطلب كود جديد من صاحب المحل.' : say(r.error); (r.error === 'bad_staff' ? me : pin).select();
    } }, el('h1', {}, shop?.name || 'دخول الكاشير'), field('كود الكاشير', pin, '6 أرقام، بتاخدهم من صاحب المحل.'), meBox, btn, msg)); pin.focus();
  }
  function open() { close?.(); close = live('s.' + token, m => { if (m.kind === 'out') out('صاحب المحل خرّجك. كلّمه لو محتاج تدخل.'); }); document.title = 'كاشير ' + shop.name; navigator.wakeLock?.request('screen').catch(() => {}); d.board(); }

  // the changing number or picture on a customer's phone opens that customer. Gives back what to say when it did not
  async function read(code) {
    if (busy) return; busy = true; const r = await send('scan', { code }); busy = false;
    if (!r.ticket) return say(r.error); ticket = { id: r.ticket, code: r.card.code }; navigator.vibrate?.(40); d.person({ ...r.card, wait: r.wait });
  }
  // a name or a number can be overheard, so a gift also needs the customer's own phone
  async function gift(card) {
    let t = ticket?.code === card.code && ticket.id;
    if (t) { if (!await ask({ title: 'سلّمت الهدية؟', text: card.reward, yes: 'أيوه، ابدأ من الأول', no: 'لسه' })) return; }
    else {
      const input = el('input', { class: 'in', id: 'gn', inputmode: 'numeric', autocomplete: 'off', maxlength: 9 });
      if (!await ask({ title: 'سلّم الهدية', text: card.reward, yes: 'اتسلمت، ابدأ من الأول', no: 'لسه', body: field('رقم الهدية اللي على موبايل الزبون', input, '6 أرقام بيتغيروا كل دقيقة. كده محدش ياخد هدية غيره.') })) return;
      const v = digits(input.value); if (v.length !== 6) return { error: 'bad_num' };
      const r = await send('scan', { code: v }); if (!r.ticket) return r; if (r.card.code !== card.code) return { error: 'other_card' }; t = r.ticket; ticket = { id: t, code: card.code };
    }
    const r = await send('redeem', { ticket: t }); if (r.error === 'net') return { error: 'cut' }; ticket = null; return r;
  }
  function camera() {
    ticket = null; const video = el('video', { playsinline: true, muted: true, autoplay: true }), hint = el('p', {}, 'بنفتح الكاميرا…'), cam = el('div', { class: 'cam', hidden: true }, video, hint), eye = el('button', { class: 'btn line', type: 'button', onclick: () => cam.hidden ? look() : shut() }, 'امسح بالكاميرا'), msg = el('p', { class: 'state', role: 'status', hidden: true });
    const shut = () => { stopCam(); cam.hidden = true; msg.hidden = true; eye.textContent = 'امسح بالكاميرا'; };
    async function look() {
      cam.hidden = false; eye.textContent = 'اقفل الكاميرا'; let dead = '';
      try {
        const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 } } }); if (!cam.isConnected || cam.hidden) return s.getTracks().forEach(t => t.stop());
        stream = s; video.srcObject = s; await video.play().catch(() => {}); cam.classList.add('on'); hint.textContent = 'وجّه الكاميرا على كود الزبون'; const see = await reader();
        while (cam.isConnected && stream === s) {
          if (!document.hidden && video.readyState >= 2) { const code = await see(video).catch(() => null); if (code && code !== dead && cam.isConnected && stream === s) { const t = await read(code); if (t) { msg.textContent = t; msg.hidden = false; if (navigator.onLine) dead = code; } } } // the same dead picture is not sent again and again
          await new Promise(r => setTimeout(r, 120));
        }
        s.getTracks().forEach(t => t.stop());
      } catch (e) {
        if (!cam.isConnected) return; stopCam(); cam.classList.remove('on');
        hint.textContent = e?.name === 'NotAllowedError' ? 'الكاميرا مقفولة على الصفحة دي. اسمح بيها من إعدادات المتصفح، أو اكتب كود الزبون.' : 'مفيش كاميرا هنا. اكتب كود الزبون أو اسمه.';
      }
    }
    return el('div', { class: 'eye' }, eye, cam, msg);
  }

  root.replaceChildren(el('section', { class: 'wait' }, el('p', { role: 'status' }, 'ثانية…')));
  const r = token ? await call('s/me', {}, 'Staff ' + token) : await call('s/shop', { slug });
  if (r.error === 'no_shop') return gone();
  if (r.error === 'net' || r.error === 'busy') return root.replaceChildren(el('section', { class: 'wait' }, el('p', {}, say(r.error)), el('button', { class: 'btn', onclick: () => location.reload() }, 'جرّب تاني')));
  shop = r.shop; if (token && shop) { who = r.who || ''; return who ? open() : name(); }
  if (token) { const s = await call('s/shop', { slug }); if (s.error === 'no_shop') return gone(); shop = s.shop; return out('الجلسة خلصت. اكتب كود الكاشير عشان تدخل تاني.'); }
  login();
}
