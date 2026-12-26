// The cashier. One job: find the customer by code, name or camera, then press stamp. Every rule is checked again on the server.
import { HOME } from './config.js';
import { el, $, qrSvg, toast, call, live, store, digits, ask, NO_SHOP, slugOf, stampsWord, watchErrors } from './kit.js';

const SAY = {
  code_old: 'الكود خلص وقته، خلي الزبون يوريك الكود الجديد.', other_shop: 'ده كارت محل تاني. خلي الزبون يفتح كارت المحل ده.', too_many: 'محاولات كتير غلط. استنى 5 دقايق وجرّب تاني.',
  ticket_old: 'عدى وقت على المسح. امسح الكود الجديد من موبايل الزبون.', complete: 'الكارت كمل. امسحه تاني وسلّم الهدية.', cooldown: 'الكارت ده اتختم من شوية. استنى الوقت اللي المحل محدده.', too_much: 'العدد أكبر من المسموح. امسح الكارت تاني وقلل العدد.',
  not_complete: 'الكارت لسه ما كملش. امسحه تاني واختم.', undo_late: 'وقت الإلغاء خلص. صاحب المحل يقدر يلغيه من لوحته.', undo_gift: 'الهدية اتسلمت، فالختم ده مايتلغيش.', net: 'مفيش إنترنت. وصّل النت وجرّب تاني، مفيش حاجة اتختمت.', busy: 'السيرفر مشغول. جرّب تاني كمان شوية.',
  bad_staff: 'اكتب اسمك إنت، من حرفين لـ 20 حرف.', need_who: 'اكتب اسمك الأول، عشان الختم يتسجل باسمك.',
  no_card: 'مفيش زبون بالكود ده.', bad_who: 'اكتب اسم الزبون، حرفين على الأقل.', need_live: 'الهدية محتاجة الكود اللي على موبايل الزبون. امسحه بالكاميرا، أو اكتب رقم الهدية.',
};
export const say = e => SAY[e] || SAY.busy;
export function waitWords(s) { const m = Math.ceil(s / 60), h = Math.floor(m / 60), r = m % 60, hw = h === 1 ? 'ساعة' : h === 2 ? 'ساعتين' : h + ' ساعات', mw = r === 1 ? 'دقيقة' : r === 2 ? 'دقيقتين' : r > 10 ? r + ' دقيقة' : r + ' دقايق'; return h ? hw + (r ? ' و' + mw : '') : mw; }
const dots = c => el('div', { class: 'dots', 'aria-hidden': 'true' }, Array.from({ length: c.goal }, (_, i) => el('i', { class: i < c.stamps ? 'on' : '' })));

// after the scan. The demo uses the same screen
export function gotCard({ card, max = 1, wait = 0, live = true }, { stamp, redeem, back, backText = 'زبون تاني', who, notMe }) {
  let n = 1; const out = el('output', {}, stampsWord(1)), less = el('button', { type: 'button', 'aria-label': 'أقل', onclick: () => set(n - 1) }, '−'), more = el('button', { type: 'button', 'aria-label': 'أكتر', onclick: () => set(n + 1) }, '+');
  const set = v => { n = Math.max(1, Math.min(max, v)); out.textContent = stampsWord(n); less.disabled = n === 1; more.disabled = n === max; }; set(1);
  const msg = el('p', { class: 'say', role: 'status' }), done = card.status === 'complete';
  const act = el('button', { class: 'btn big' + (done ? '' : ' deep'), onclick: async () => {
    if (done && !await ask({ title: 'سلّمت الهدية للزبون؟', text: card.reward, yes: 'أيوه، اتسلمت', no: 'لسه' })) return;
    act.disabled = less.disabled = more.disabled = true; msg.textContent = '';
    const e = await (done ? redeem() : stamp(n)); if (!e || !act.isConnected) return;
    act.disabled = false; msg.className = 'say bad';
    if (e === 'net') { msg.textContent = 'النت قطع. وصّله ودوس تاني، ومش هيتسجل مرتين.'; } else { msg.textContent = say(e); if (e !== 'busy') act.hidden = true; }
  } }, done ? 'سلّم الهدية' : 'اختم');
  return el('section', { class: 'got' }, el('p', { class: 'who-is' }, el('bdi', {}, card.name || 'زبون من غير اسم'), card.code && el('span', {}, ' كود ' + card.code)), dots(card), el('p', { class: 'n' }, `${card.stamps} من ${card.goal}`), done && el('p', { class: 'sub' }, 'الهدية: ' + card.reward),
    done && !live ? el('p', { class: 'say' }, 'الكارت كمل. عشان تسلّم الهدية، امسح الكود من موبايل الزبون أو اكتب رقم الهدية اللي عنده. كده محدش ياخد هدية غيره.') : wait > 0 && !done ? el('p', { class: 'say' }, `الكارت اتختم من شوية. الختم الجاي بعد ${waitWords(wait)}.`) : [max > 1 && !done && el('div', { class: 'step' }, less, out, more), act, who && el('p', { class: 'by' }, 'هيتسجل باسم ', el('b', {}, who), notMe && el('button', { type: 'button', onclick: notMe }, 'مش أنا'))], msg, back && el('button', { class: 'btn quiet', onclick: back }, backText));
}
export const doneCard = (card, title, ...rest) => el('section', { class: 'got' }, el('p', { class: 'n', role: 'status' }, title), dots(card), el('p', { class: 'sub' }, card.status === 'complete' ? 'الكارت كمل. الهدية: ' + card.reward : `${card.stamps} من ${card.goal}`), rest);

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
  watchErrors('cashier');
  const slug = slugOf('s'), saved = 's_' + slug; let token = store.get(saved), shop, who = '', stream, last = null, turn = 0, close;
  const send = (p, b) => call('s/' + p, b, 'Staff ' + token);
  const stopCam = () => { stream?.getTracks().forEach(t => t.stop()); stream = null; };
  const out = text => { turn++; stopCam(); close?.(); close = null; token = null; who = ''; last = null; store.set(saved, null); login(text); };
  const gone = () => { turn++; stopCam(); close?.(); root.className = ''; root.replaceChildren(NO_SHOP()); };
  // true when the answer ended the session
  const ended = r => r.error === 'session' ? (out('اتخرجت من الصفحة. اكتب كود الكاشير عشان تدخل تاني.'), true) : r.error === 'no_shop' ? (gone(), true) : r.error === 'need_who' ? (name(scan), true) : false;

  // names used before on this device, one press each
  const known = () => { try { return JSON.parse(store.get(saved + '_n') || '[]').filter(x => typeof x === 'string').slice(0, 5); } catch { return []; } };
  const remember = n => { who = n; store.set(saved + '_n', JSON.stringify([n, ...known().filter(x => x !== n)].slice(0, 5))); };
  function whoField() {
    const input = el('input', { class: 'in', id: 'sw', required: true, maxlength: 20, autocomplete: 'off' }), names = known();
    return [input, el('div', { class: 'field' }, el('label', { for: 'sw' }, 'اسمك'), input, names.length > 0 && el('div', { class: 'names' }, names.map(n => el('button', { type: 'button', onclick: () => { input.value = n; } }, n))), el('small', {}, 'كل ختم بيتسجل عند صاحب المحل باسم اللي عمله.'))];
  }
  // somebody else is at the till now
  function name(then) {
    const my = ++turn, [input, box] = whoField(), msg = el('p', { class: 'say bad', role: 'status' }), btn = el('button', { class: 'btn big deep' }, 'كمّل');
    root.className = 'till'; root.replaceChildren(top(), net, el('form', { class: 'till-in', novalidate: true, onsubmit: async e => {
      e.preventDefault(); btn.disabled = true; msg.textContent = ''; const r = await send('who', { who: input.value }); if (my !== turn || ended(r)) return; btn.disabled = false;
      if (!r.who) { msg.textContent = r.error === 'net' ? 'مفيش إنترنت. وصّل النت وجرّب تاني.' : say(r.error); return; } remember(r.who); then();
    } }, el('h1', {}, 'مين على الكاشير؟'), box, btn, msg, who && el('button', { class: 'btn quiet', type: 'button', onclick: () => then() }, 'رجوع'))); input.focus();
  }
  function login(text = '') {
    root.className = 'till'; const msg = el('p', { class: 'say bad', role: 'status' }, text), btn = el('button', { class: 'btn big deep' }, 'ادخل');
    const pin = el('input', { class: 'in', id: 'sp', type: 'password', required: true, inputmode: 'numeric', autocomplete: 'current-password', maxlength: 12 }), [me, meBox] = whoField();
    root.replaceChildren(el('form', { class: 'till-in', novalidate: true, onsubmit: async e => {
      e.preventDefault(); if (!pin.value.trim()) { msg.textContent = 'اكتب كود الكاشير.'; return pin.focus(); } if (me.value.trim().length < 2) { msg.textContent = say('bad_staff'); return me.focus(); }
      btn.disabled = true; msg.textContent = '';
      const r = await call('s/login', { slug, pin: digits(pin.value), who: me.value }); btn.disabled = false;
      if (r.token) { token = r.token; store.set(saved, token); shop = r.shop; remember(r.who); return open(); }
      if (r.error === 'no_shop') return gone();
      msg.textContent = r.error === 'bad_pin' ? 'الكود غلط. راجعه، أو اطلب كود جديد من صاحب المحل.' : r.error === 'stopped' ? 'صاحب المحل وقّف الكود ده. كلّمه.' : r.error === 'too_many' ? 'محاولات كتير غلط. استنى 10 دقايق، أو اطلب كود جديد من صاحب المحل.' : r.error === 'net' ? 'مفيش إنترنت. وصّل النت وجرّب تاني.' : say(r.error); (r.error === 'bad_staff' ? me : pin).select();
    } }, el('h1', {}, shop?.name || 'دخول الكاشير'), el('div', { class: 'field' }, el('label', { for: 'sp' }, 'كود الكاشير'), pin, el('small', {}, '6 أرقام، بتاخدهم من صاحب المحل.')), meBox, btn, msg));
    pin.focus();
  }
  const top = () => el('header', { class: 'till-top' }, el('strong', {}, shop.name), who && el('button', { class: 'who', onclick: async () => { let swap; if (await ask({ title: who, text: 'لو حد تاني هيقف مكانك، يغيّر الاسم الأول.', yes: 'اخرج', body: el('button', { class: 'btn', value: 'swap', onclick: () => { swap = true; } }, 'غيّر الاسم') })) { send('out'); out(); } else if (swap) name(scan); } }, el('bdi', {}, who), ' ▾'));
  const net = el('p', { class: 'net', role: 'alert' }, 'مفيش إنترنت. مش هينفع تختم غير لما النت يرجع.'); const seeNet = () => { net.hidden = navigator.onLine; }; addEventListener('online', seeNet); addEventListener('offline', seeNet); seeNet();

  function open() { close?.(); close = live('s.' + token, m => { if (m.kind === 'out') out('صاحب المحل خرّجك. كلّمه لو محتاج تدخل.'); }); document.title = 'كاشير ' + shop.name; navigator.wakeLock?.request('screen').catch(() => {}); scan(); }

  async function scan(text = '') {
    const my = ++turn; root.className = 'till';
    const video = el('video', { playsinline: true, muted: true, autoplay: true }), hint = el('p', {}, 'بنفتح الكاميرا…'), cam = el('div', { class: 'cam', hidden: true }, video, hint), eye = el('button', { class: 'btn line', type: 'button', onclick: () => { store.set('cam', '1'); look(); } }, 'امسح بالكاميرا'), msg = el('p', { class: 'say bad', role: 'status' }, text);
    const found = el('ul', { class: 'found' }); let wait, asked = 0;
    const input = el('input', { class: 'in', id: 'q', autocomplete: 'off', enterkeyhint: 'search', maxlength: 30, oninput: () => {
      clearTimeout(wait); asked++; msg.textContent = ''; found.replaceChildren(); if (!input.value.trim()) return look4(''); const v = input.value.trim(), d = digits(v), num = d && !/\p{L}/u.test(v);
      if (num ? d.length < 4 : v.length < 2) return;
      if (num && d.length === 6) return read(d); // the changing number on the customer's phone
      wait = setTimeout(() => look4(v, num), 300);
    } });
    async function look4(v, num) {
      const mine = ++asked, r = await send('find', { q: v }); if (my !== turn || mine !== asked || ended(r)) return;
      if (r.error) { msg.className = 'say bad'; msg.textContent = r.error === 'net' ? 'مفيش إنترنت. وصّل النت وجرّب تاني.' : say(r.error); return found.replaceChildren(); }
      found.replaceChildren(...r.list.map(c => el('li', {}, el('button', { type: 'button', onclick: () => pick(c.code) }, el('bdi', {}, c.name || 'من غير اسم'), el('span', { class: 'cd4' }, c.code), el('small', {}, c.status === 'complete' ? 'كمل، ليه هدية' : `${c.stamps} من ${c.goal}`)))));
      msg.className = 'say'; msg.textContent = r.list.length ? '' : !v ? 'لسه مفيش زباين. دوس "زبون جديد".' : num ? 'مفيش زبون بالكود ده.' : 'مفيش زبون بالاسم ده.';
    }
    async function pick(code) {
      if (busy) return; busy = true; const r = await send('pick', { code }); if (my !== turn || ended(r)) return; busy = false;
      if (r.ticket) return card(r); msg.className = 'say bad'; msg.textContent = say(r.error);
    }
    let busy = false, lastBad = '';
    async function read(code) {
      if (busy || my !== turn || code === lastBad) return; busy = true; msg.className = 'say'; msg.textContent = 'ثانية…';
      const r = await send('scan', { code }); if (my !== turn || ended(r)) return;
      if (r.ticket) { navigator.vibrate?.(40); return card(r); }
      if (code.length > 6 && r.error !== 'net') lastBad = code; // the same dead picture is not sent again and again
      msg.className = 'say bad'; msg.textContent = say(r.error); if (code.length === 6) input.select(); busy = false;
    }
    const undoBar = last && Date.now() < last.until && el('div', { class: 'last' }, el('span', {}, `آخر ختم: ${last.card.stamps} من ${last.card.goal}`), el('button', { class: 'btn quiet', onclick: undo }, 'إلغاء الختم'));
    root.replaceChildren(top(), net, el('div', { class: 'find' }, el('label', { for: 'q' }, 'كود الزبون أو اسمه'), el('div', { class: 'find-b' }, input, el('button', { class: 'btn', type: 'button', onclick: newOne }, 'زبون جديد'))), msg, found, ...undoBar ? [undoBar] : [], eye, cam);
    if (!text) look4('');
    if (matchMedia('(pointer:fine)').matches) input.focus();
    if (store.get('cam')) look();
    async function look() { eye.hidden = true; cam.hidden = false; try {
      if (!stream?.active) stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 } } });
      if (my !== turn) return; video.srcObject = stream; await video.play().catch(() => {}); cam.classList.add('on'); hint.textContent = 'أو وجّه الكاميرا على كود الزبون';
      const see = await reader();
      while (my === turn) { if (!busy && !document.hidden && video.readyState >= 2) { const t = await see(video).catch(() => null); if (t && my === turn) await read(t); } await new Promise(r => setTimeout(r, 120)); }
    } catch (e) {
      if (my !== turn) return; stopCam(); cam.classList.remove('on'); video.remove();
      hint.textContent = e?.name === 'NotAllowedError' ? 'الكاميرا مقفولة على الصفحة دي. اسمح بيها من إعدادات المتصفح، أو اكتب كود الزبون.' : 'مفيش كاميرا هنا. اكتب كود الزبون أو اسمه.';
    } }
  }
  function card(r) {
    const my = ++turn; const act = async (path, body, ok) => { const x = await send(path, { ticket: r.ticket, ...body }); if (my !== turn || ended(x)) return; if (x.error) return x.error; ok(x); };
    root.replaceChildren(top(), net, gotCard(r, { back: () => scan(), who, notMe: () => name(() => card(r)),
      stamp: count => act('stamp', { count }, x => { last = { event: x.event, card: x.card, until: Date.now() + x.undo_seconds * 1000 }; finish(x.card, 'تم ✓', el('button', { class: 'btn line', onclick: undo }, 'إلغاء الختم')); }),
      redeem: () => act('redeem', {}, x => { last = null; finish(x.card, 'الهدية اتسلمت ✓'); }) }));
  }
  // a card by name only. Its private link is shown once, for the customer to keep
  function newOne() {
    const my = ++turn; const msg = el('p', { class: 'say bad', role: 'status' }), btn = el('button', { class: 'btn big deep' }, 'اعمل الكارت'), name = el('input', { class: 'in', id: 'nn', maxlength: 30, autocomplete: 'off' });
    root.replaceChildren(top(), net, el('form', { class: 'till-in', novalidate: true, onsubmit: async e => {
      e.preventDefault(); if (name.value.trim().length < 2) { msg.textContent = say('bad_who'); return; } btn.disabled = true; msg.textContent = '';
      const r = await send('new', { name: name.value }); if (my !== turn || ended(r)) return; btn.disabled = false;
      if (r.card) return made(r); msg.textContent = r.error === 'net' ? 'مفيش إنترنت. وصّل النت وجرّب تاني.' : say(r.error);
    } }, el('h1', {}, 'زبون جديد'), el('div', { class: 'field' }, el('label', { for: 'nn' }, 'اسم الزبون'), name, el('small', {}, 'الاسم بس كفاية. لو فيه اتنين بنفس الاسم، زوّد اسم تاني.')), btn, msg, el('button', { class: 'btn quiet', type: 'button', onclick: () => scan() }, 'رجوع')));
    name.focus();
  }
  async function made({ token: key, card: c }) {
    const my = ++turn, link = `${HOME}/c/${slug}#${key}`, qr = el('div', { class: 'made-qr' });
    root.replaceChildren(top(), net, el('section', { class: 'got' }, el('p', { class: 'n', role: 'status' }, 'كارت ', el('bdi', {}, c.name), ' جاهز'), el('p', { class: 'who-is' }, 'كوده ', el('b', {}, c.code)), qr, el('p', { class: 'sub' }, 'خلي الزبون يمسح الكود ده بموبايله دلوقتي ويحفظ الكارت، أو ابعتله الرابط.'),
      el('a', { class: 'btn line', target: '_blank', rel: 'noopener', href: 'https://wa.me/?text=' + encodeURIComponent(`كارتك في ${shop.name}، كودك ${c.code}:\n${link}`) }, 'ابعته واتساب'),
      el('button', { class: 'btn big deep', onclick: async e => { const b = e.currentTarget; b.disabled = true; const r = await send('pick', { code: c.code }); if (my !== turn || ended(r)) return; b.disabled = false; r.ticket ? card(r) : toast(say(r.error)); } }, 'اختم له'), el('button', { class: 'btn quiet', onclick: () => scan() }, 'الزبون اللي بعده')));
    if (!window.qrcode) await new Promise(ok => document.head.append(el('script', { src: '/menu/vendor/qrcode.js', onload: ok, onerror: ok })));
    if (window.qrcode && my === turn) qr.innerHTML = qrSvg(link);
  }
  function finish(c, title, extra) { const my = ++turn; navigator.vibrate?.(80); root.replaceChildren(top(), net, doneCard(c, title, el('button', { class: 'btn big deep', onclick: () => scan() }, 'الزبون اللي بعده'), extra)); setTimeout(() => { if (my === turn && !$('dialog[open]')) scan(); }, 6000); }
  async function undo(e) {
    const b = e.currentTarget; b.disabled = true; const my = ++turn, r = await send('undo', { event: last.event }); if (my !== turn || ended(r)) return;
    if (r.error === 'net' || r.error === 'busy') { b.disabled = false; return scan(r.error === 'net' ? 'النت قطع والختم ما اتلغاش. وصّله ودوس إلغاء تاني.' : say(r.error)); }
    last = null; if (r.error) return scan(say(r.error)); finish(r.card, 'الختم اتلغى');
  }

  root.replaceChildren(el('section', { class: 'wait' }, el('p', { role: 'status' }, 'ثانية…')));
  const r = token ? await send('me') : await call('s/shop', { slug });
  if (r.error === 'no_shop') return gone();
  if (r.error === 'net' || r.error === 'busy') return root.replaceChildren(el('section', { class: 'wait' }, el('p', {}, say(r.error)), el('button', { class: 'btn', onclick: () => location.reload() }, 'جرّب تاني')));
  shop = r.shop; if (token && shop) { if (r.who) { who = r.who; return open(); } return name(open); }
  if (token) { const s = await call('s/shop', { slug }); if (s.error === 'no_shop') return gone(); shop = s.shop; return out('الجلسة خلصت. اكتب كود الكاشير عشان تدخل تاني.'); }
  login();
}
