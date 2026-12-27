// The cashier: the owner's own customers page and nothing else. The shop's number and a name first, once, then straight to the customers.
// Every rule is checked again on the server.
import { el, $, call, live, store, digits, ask, html, MARK, NO_SHOP, slugOf, watchErrors } from './kit.js';
import { desk, field, SAY as DESK } from './desk.js';

const SAY = { ...DESK, bad_staff: 'اكتب اسمك إنت، من حرفين لـ 20 حرف.', need_live: 'الهدية محتاجة الرقم اللي على موبايل الزبون.', stopped: 'صاحب المحل وقّف الكود ده. كلّمه.', bad_pin: 'الكود غلط. راجعه، أو اطلبه من صاحب المحل.' };
const say = e => SAY[e] || SAY.busy;

export async function start(root) {
  watchErrors('cashier'); root.className = 'own';
  const slug = slugOf('s'), saved = 's_' + slug; let token = store.get(saved), shop, who = '', close;
  const net = el('p', { class: 'net', role: 'alert' }, 'مفيش إنترنت. مش هينفع تختم غير لما النت يرجع.'), seeNet = () => { net.hidden = navigator.onLine; }; addEventListener('online', seeNet); addEventListener('offline', seeNet); seeNet();
  const logo = html(MARK, 'span', 'logo'); logo.append('مطل لويلتي كارد'); const bar = el('header', { class: 'bar' }, logo, el('nav', { id: 'nav' })); root.before(bar, net);
  const out = text => { close?.(); close = null; token = null; who = ''; store.set(saved, null); login(text); };
  const gone = () => { d.stop(); close?.(); bar.remove(); net.remove(); root.className = ''; root.replaceChildren(NO_SHOP()); };
  // an answer that ends the session changes the page by itself, so whoever asked finds nothing left to update
  async function send(path, body) {
    const mine = token, r = await call('s/' + path, body, 'Staff ' + token); if (mine !== token) return { error: 'session' };
    if (r.error === 'session') out('اتخرجت من الصفحة. اكتب كود الكاشير عشان تدخل تاني.'); else if (r.error === 'no_shop') gone(); else if (r.error === 'need_who') name(); else if (r.error === 'net' && path === 'set') return { error: 'cut' };
    return r;
  }
  const d = desk({ root, say, send, shop: () => who && shop,
    nav: () => el('button', { class: 'btn line', id: 'who', type: 'button', onclick: async () => { let swap; if (await ask({ title: who, text: 'لو حد تاني هيقف مكانك، يغيّر الاسم الأول.', yes: 'اخرج', body: el('button', { class: 'btn', value: 'swap', onclick: () => { swap = true; } }, 'غيّر الاسم') })) { send('out'); out(); } else if (swap) name(); } }, el('bdi', {}, who), ' ▾') });

  // names used before on this device, one press each. The last one is already written
  const known = () => { try { return JSON.parse(store.get(saved + '_n') || '[]').filter(x => typeof x === 'string').slice(0, 5); } catch { return []; } };
  const remember = n => { who = n; store.set(saved + '_n', JSON.stringify([n, ...known().filter(x => x !== n)].slice(0, 5))); };
  function whoField(last = '') {
    const names = known(), input = el('input', { class: 'in', id: 'sw', required: true, maxlength: 20, autocomplete: 'off', value: last });
    return [input, el('div', { class: 'field' }, el('label', { for: 'sw' }, 'اسمك'), input, names.length > (last ? 1 : 0) && el('div', { class: 'names' }, names.map(n => el('button', { type: 'button', onclick: () => { input.value = n; } }, n))), el('small', {}, 'كل ختم بيتسجل عند صاحب المحل باسم اللي عمله.'))];
  }
  // somebody else is at the till now
  function name() {
    const [input, box] = whoField(), msg = el('p', { class: 'msg', role: 'status' }), btn = el('button', { class: 'btn big deep' }, 'كمّل');
    const form = el('form', { class: 'one box', novalidate: true, onsubmit: async e => {
      e.preventDefault(); btn.disabled = true; msg.textContent = ''; const r = await send('who', { who: input.value }); if (!form.isConnected) return; btn.disabled = false;
      if (!r.who) { msg.textContent = say(r.error); return; } remember(r.who); d.go();
    } }, el('h1', {}, 'مين على الكاشير؟'), box, btn, msg);
    who ? d.page(form) : d.quiet(form); input.focus();
  }
  function login(text = '') {
    const msg = el('p', { class: 'msg', role: 'status' }, text), btn = el('button', { class: 'btn big deep' }, 'ادخل');
    const pin = el('input', { class: 'in', id: 'sp', type: 'password', required: true, inputmode: 'numeric', autocomplete: 'current-password', maxlength: 12 }), [me, meBox] = whoField(known()[0]);
    d.quiet(el('form', { class: 'one box', novalidate: true, onsubmit: async e => {
      e.preventDefault(); if (!pin.value.trim()) { msg.textContent = 'اكتب كود الكاشير.'; return pin.focus(); } if (me.value.trim().length < 2) { msg.textContent = say('bad_staff'); return me.focus(); }
      btn.disabled = true; msg.textContent = '';
      const r = await call('s/login', { slug, pin: digits(pin.value), who: me.value }); btn.disabled = false;
      if (r.token) { token = r.token; store.set(saved, token); shop = r.shop; remember(r.who); return open(); }
      if (r.error === 'no_shop') return gone();
      msg.textContent = r.error === 'too_many' ? 'محاولات كتير غلط. استنى 10 دقايق، أو اطلب كود جديد من صاحب المحل.' : say(r.error); (r.error === 'bad_staff' ? me : pin).select();
    } }, el('h1', {}, shop?.name || 'دخول الكاشير'), field('كود الكاشير', pin, '6 أرقام، بتاخدهم من صاحب المحل.'), meBox, btn, msg)); pin.focus();
  }
  function open() { close?.(); close = live('s.' + token, m => { if (m.kind === 'out') out('صاحب المحل خرّجك. كلّمه لو محتاج تدخل.'); }); document.title = 'كاشير ' + shop.name; d.go('people'); }

  root.replaceChildren(el('section', { class: 'wait' }, el('p', { role: 'status' }, 'ثانية…')));
  const r = token ? await call('s/me', {}, 'Staff ' + token) : await call('s/shop', { slug });
  if (r.error === 'no_shop') return gone();
  if (r.error === 'net' || r.error === 'busy') return root.replaceChildren(el('section', { class: 'wait' }, el('p', {}, say(r.error)), el('button', { class: 'btn', onclick: () => location.reload() }, 'جرّب تاني')));
  shop = r.shop; if (token && shop) { who = r.who || ''; return who ? open() : name(); }
  if (token) { const s = await call('s/shop', { slug }); if (s.error === 'no_shop') return gone(); shop = s.shop; return out('الجلسة خلصت. اكتب كود الكاشير عشان تدخل تاني.'); }
  login();
}
