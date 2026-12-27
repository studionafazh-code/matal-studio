// Sign-in with a code by email. The same accounts as Matal Menu.
import { API, SB_URL, SB_KEY, AUTH } from './config.js';
import { el, call, digits, store } from './kit.js';

let client;
export async function db() {
  if (client) return client;
  if (!window.supabase) await new Promise((ok, no) => document.head.append(el('script', { src: '/menu/vendor/supabase.js', onload: ok, onerror: no })));
  return client = window.supabase.createClient(SB_URL, SB_KEY, { auth: { detectSessionInUrl: false, storageKey: AUTH } });
}
export const hasSession = () => { try { return !!JSON.parse(localStorage[AUTH] || '{}').access_token; } catch { return false; } };
export async function bearer() { const { data } = await (await db()).auth.getSession(); return data.session ? 'Bearer ' + data.session.access_token : ''; }

const SAY = { bad_email: 'الإيميل ناقص حاجة، راجعه.', bad_domain: 'الدومين ده مش بيستقبل إيميلات، راجع الجزء اللي بعد @.', disposable: 'الإيميلات المؤقتة مش مقبولة. اكتب إيميلك الحقيقي.', too_many: 'طلبت أكواد كتير. جرّب تاني بعد ساعة.',
  day_full: 'الإيميل ده خد 10 أكواد النهارده. جرّب تاني بكرة.', no_codes: 'الأكواد خلصت النهارده. العيب مش من إيميلك، جرّب بكرة.', busy: 'السيرفر مشغول. جرّب تاني كمان شوية.', mail_down: 'الكود ما اتبعتش، والعيب من عندنا. جرّب تاني بعد شوية.', banned: 'الحساب ده موقوف. كلّم مطل ستوديو.', expired: 'الصفحة مفتوحة من فترة. دوس ابعت الكود تاني.', net: 'مفيش إنترنت. وصّل النت وجرّب تاني.' };
// a small sum the browser solves before a mail goes out: nothing for a person, expensive for a robot
async function solve(email) {
  const c = await fetch(API + '/api/challenge').then(r => r.json()), enc = new TextEncoder(), at = Date.now();
  for (let n = 0; ; n += 256) {
    const hs = await Promise.all(Array.from({ length: 256 }, (_, i) => crypto.subtle.digest('SHA-256', enc.encode(`${c.ts}:${email}:${n + i}`)))), i = hs.findIndex(h => new DataView(h).getUint32(0) >>> (32 - c.bits) === 0);
    if (i >= 0) { const left = 1400 - (Date.now() - at); if (left > 0) await new Promise(r => setTimeout(r, left)); return { ts: c.ts, sig: c.sig, nonce: n + i }; }
  }
}

// a phone may drop the page while its owner reads the mail: the code step is still here when they come back
const sent = () => { try { const m = JSON.parse(store.get('mail') || '{}'); return Date.now() - m.at < 6e5 ? m : null; } catch { return null; } };
export const waiting = () => !!sent();
export function mountAuth(root, onDone, label = 'إيميلك') {
  let email = '', timer, len = 6;
  async function send(msg, btn) {
    btn.disabled = true; msg.textContent = 'بنبعت الكود…'; let d;
    try { d = await call('send-code', { email, website: root.querySelector('.hp input')?.value || '', ...await solve(email) }); } catch { d = { error: 'net' }; }
    btn.disabled = false; if (d.ok) { len = d.digits || 6; store.set('mail', JSON.stringify({ email, len, at: Date.now() })); return true; }
    msg.textContent = d.error === 'wait' ? `الكود اتبعت من شوية. تقدر تطلب غيره بعد ${d.seconds} ثانية.` : SAY[d.error] || SAY.mail_down;
  }
  function emailStep() {
    clearInterval(timer); store.set('mail', null); const msg = el('p', { class: 'msg', role: 'status' }), btn = el('button', { class: 'btn' }, 'ابعت الكود');
    const input = el('input', { class: 'in', id: 'em', type: 'email', dir: 'ltr', autocomplete: 'email', inputmode: 'email', maxlength: 120, placeholder: 'name@example.com', value: email });
    root.replaceChildren(el('form', { novalidate: true, onsubmit: async e => {
      e.preventDefault(); email = input.value.trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { input.setAttribute('aria-invalid', 'true'); msg.textContent = SAY.bad_email; return input.focus(); }
      input.removeAttribute('aria-invalid'); if (await send(msg, btn)) codeStep();
    } }, el('label', { for: 'em' }, label), el('div', { class: 'row' }, input, btn), el('div', { class: 'hp', 'aria-hidden': 'true' }, el('input', { name: 'website', tabindex: -1, autocomplete: 'off' })), msg));
  }
  function codeStep() {
    db().catch(() => {}); let busy = false; const msg = el('p', { class: 'msg', role: 'status' }), btn = el('button', { class: 'btn' }, 'ادخل');
    const input = el('input', { class: 'in code', id: 'cd', inputmode: 'numeric', autocomplete: 'one-time-code', maxlength: len + 4, oninput: () => { input.value = digits(input.value).slice(0, len); if (input.value.length === len) check(); } });
    const again = el('button', { class: 'txt', type: 'button', onclick: async () => { if (await send(msg, again)) { msg.textContent = 'بعتنا كود جديد.'; count(); } } });
    const count = () => { let s = 90; clearInterval(timer); const t = () => { again.disabled = s > 0; again.textContent = s > 0 ? `ابعت كود تاني بعد ${s}` : 'ابعت كود تاني'; if (s-- <= 0) clearInterval(timer); }; t(); timer = setInterval(t, 1000); };
    async function check() {
      if (busy) return; if (input.value.length < len) { msg.textContent = `الكود ${len} أرقام.`; return; }
      busy = btn.disabled = true; msg.textContent = 'بنراجع الكود…';
      try { const { error } = await (await db()).auth.verifyOtp({ email, token: input.value, type: 'email' }); if (!error) { clearInterval(timer); store.set('mail', null); return onDone(); }
        msg.textContent = error.status === 429 ? 'محاولات كتير. استنى خمس دقايق وجرّب تاني.' : error.status ? 'الكود غلط أو مدته خلصت. راجعه أو اطلب كود جديد.' : SAY.net; input.select(); } catch { msg.textContent = SAY.net; }
      busy = btn.disabled = false;
    }
    root.replaceChildren(el('form', { onsubmit: e => { e.preventDefault(); check(); } }, el('label', { for: 'cd' }, 'اكتب الكود اللي وصل على ', el('bdi', {}, email)), el('div', { class: 'row' }, input, btn), msg,
      el('div', { class: 'links' }, again, el('button', { class: 'txt', type: 'button', onclick: emailStep }, 'غيّر الإيميل')), el('p', {}, 'الرسالة ممكن تاخد دقيقة. مش لاقيها؟ بص في الرسايل غير المرغوبة.')));
    count(); input.focus();
  }
  const m = sent(); if (m) { email = m.email; len = m.len; codeStep(); } else emailStep();
}
