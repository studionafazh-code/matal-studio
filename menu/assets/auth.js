import { BASE, API, KEY } from './base.js';
import { el } from './render.js';
export const SB_URL = 'https://uozhjhdulsllldgihyzb.supabase.co';
export const SB_KEY = 'sb_publishable_B6n59E98iGICLJsReZkz_w_rdBn9SL_';

let client;
export async function db() {
  if (client) return client;
  if (!window.supabase) await new Promise((ok, no) => document.head.append(el('script', { src: BASE + '/vendor/supabase.js', onload: ok, onerror: no })));
  return client = window.supabase.createClient(SB_URL, SB_KEY, { auth: { detectSessionInUrl: false, storageKey: KEY + 'auth' } });
}
// the signed-in email, or '' when nobody is signed in on this device
export const sessionEmail = () => { try { return JSON.parse(localStorage[KEY + 'auth'] || '{}').user?.email || ''; } catch { return ''; } };

const SAY = {
  bad_email: 'الإيميل ناقص حاجة، راجعه.', disposable: 'الإيميلات المؤقتة مش مقبولة. اكتب إيميل المطعم الحقيقي.',
  bad_domain: 'الدومين ده مش بيستقبل إيميلات، راجع الجزء اللي بعد @.', too_many: 'طلبت أكواد كتير. جرّب تاني بعد ساعة.',
  busy: 'الأكواد خلصت النهارده. العيب مش من إيميلك، جرّب بكرة.', mail_not_ready: 'إرسال الأكواد لسه بيتجهّز. جرّب تاني بعد شوية.',
  banned: 'الحساب ده محظور من إدارة الموقع. كلّم مطل استوديو.',
  expired: 'الصفحة مفتوحة من فترة. دوس ابعت الكود تاني.',
};
const digits = s => s.replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/\D/g, '');

let ch;
const challenge = () => ch ||= fetch(API + '/api/challenge').then(r => r.json()).catch(() => { ch = null; throw new Error('net'); });
async function solve(email) {
  const c = await challenge(), enc = new TextEncoder();
  const wait = 1300 - (Date.now() - c.got); if (c.got && wait > 0) await new Promise(r => setTimeout(r, wait));
  for (let n = 0; ; n += 256) {
    const hs = await Promise.all(Array.from({ length: 256 }, (_, i) => crypto.subtle.digest('SHA-256', enc.encode(`${c.ts}:${email}:${n + i}`))));
    const i = hs.findIndex(h => new DataView(h).getUint32(0) >>> (32 - c.bits) === 0);
    if (i >= 0) return { ts: c.ts, sig: c.sig, nonce: n + i };
  }
}

// a phone may drop the page while its owner reads the mail: the code step is still here when they come back.
// One account has one living code: a new one ends the one before it. So the loyalty card's page shares this line, and neither asks for a code while the other's is on its way
const SENT = KEY + 'code', sent = { get: () => { try { const m = JSON.parse(localStorage[SENT] || 'null'); return m && Date.now() - m.at < 6e5 ? m : null; } catch { return null; } }, set: m => { try { m ? localStorage[SENT] = JSON.stringify(m) : localStorage.removeItem(SENT); } catch {} } };
export function mountAuth(root, { onDone, cta = 'ابعت الكود', label = 'إيميل المطعم' }) {
  let email = '', len = 6, timer, over = false;
  const done = () => { if (over) return; over = true; clearInterval(timer); removeEventListener('storage', other); sent.set(null); onDone(); };
  // signed in from another tab: go on from here without a code
  const other = e => { if (!root.isConnected) return removeEventListener('storage', other); if (e.key === KEY + 'auth' && sessionEmail()) done(); }; addEventListener('storage', other);
  const id = 'e' + Math.random().toString(36).slice(2, 7);
  const say = (m, t) => { m.textContent = t; };

  // no codes left today: the email is kept and told once they open again. Offered only when the server can really send that mail
  const later = msg => { const b = el('button', { class: 'btn line', type: 'button', onclick: async () => { b.disabled = true; let d = {}; try { const c = await challenge(); c.got ||= Date.now(); d = await (await fetch(API + '/api/send-code', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, wait: true, ...await solve(email) }) })).json(); } catch {} ch = null; if (d.waiting) msg.replaceChildren('تمام، هنبعتلك على ', el('bdi', {}, email), ' أول ما تفتح.'); else { b.disabled = false; b.textContent = 'ما اتسجلش. جرّب تاني'; } } }, 'ابعتولي أول ما تفتح'); msg.replaceChildren('الأكواد خلصت النهارده، سيب إيميلك ونبعتلك أول ما تفتح.', el('br'), b); };
  async function send(msg, btn) {
    btn.disabled = true; say(msg, 'بنبعت الكود…');
    try {
      const c = await challenge(); c.got ||= Date.now();
      const body = { email, website: root.querySelector('.hp input')?.value || '', ...await solve(email) };
      const r = await fetch(API + '/api/send-code', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
      const d = await r.json(); ch = null;
      if (d.ok) { len = d.digits; sent.set({ email, len, at: Date.now() }); return true; }
      if (d.error === 'busy' && d.can_wait) { later(msg); return false; }
      say(msg, d.error === 'wait' ? `الكود اتبعت من شوية. تقدر تطلب غيره بعد ${d.seconds} ثانية.` : SAY[d.error] || 'الكود ما اتبعتش. جرّب تاني.');
      return d.error === 'wait' ? 'wait' : false;
    } catch { ch = null; say(msg, 'مفيش اتصال بالإنترنت. راجعه وجرّب تاني.'); return false; }
    finally { btn.disabled = false; }
  }

  function emailStep() {
    clearInterval(timer); sent.set(null);
    const msg = el('p', { class: 'msg', role: 'status' }), btn = el('button', { class: 'btn' }, cta);
    const input = el('input', { class: 'in', id, type: 'email', dir: 'ltr', autocomplete: 'email', inputmode: 'email', required: true, maxlength: 120, placeholder: 'name@restaurant.com', value: email, onfocus: () => challenge().then(c => c.got ||= Date.now()).catch(() => {}) });
    root.replaceChildren(el('form', { novalidate: true, onsubmit: async e => {
      e.preventDefault(); email = input.value.trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { input.setAttribute('aria-invalid', 'true'); say(msg, SAY.bad_email); input.focus(); return; }
      input.removeAttribute('aria-invalid'); const m = sent.get(); if (m && m.email === email) { len = m.len; db().catch(() => {}); return codeStep(m.at); }
      if (await send(msg, btn) === true) { db().catch(() => {}); codeStep(); }
    } }, el('label', { for: id }, label), el('div', { class: 'row' }, input, btn),
      el('div', { class: 'hp', 'aria-hidden': 'true' }, el('input', { name: 'website', tabindex: -1, autocomplete: 'off' })), msg));
  }

  function codeStep(at) {
    const msg = el('p', { class: 'msg', role: 'status' }), btn = el('button', { class: 'btn' }, 'ادخل');
    let busy = false;
    const input = el('input', { class: 'in code', id: id + 'c', inputmode: 'numeric', autocomplete: 'one-time-code', maxlength: len + 4, oninput: () => { input.value = digits(input.value).slice(0, len); if (input.value.length === len) check(); } });
    const again = el('button', { class: 'txt', type: 'button', onclick: async () => { if (await send(msg, again) === true) { say(msg, 'بعتنا كود جديد.'); count(); } } });
    const count = at => { let s = at ? Math.max(0, 90 - Math.floor((Date.now() - at) / 1000)) : 90; clearInterval(timer); const tick = () => { again.disabled = s > 0; again.textContent = s > 0 ? `ابعت كود تاني بعد ${s}` : 'ابعت كود تاني'; if (s-- <= 0) clearInterval(timer); }; tick(); timer = setInterval(tick, 1000); };
    async function check() {
      if (busy) return; if (input.value.length < len) { say(msg, `الكود ${len} أرقام.`); return; }
      busy = btn.disabled = true; say(msg, 'بنراجع الكود…');
      try {
        const { error } = await (await db()).auth.verifyOtp({ email, token: input.value, type: 'email' });
        if (!error) return done();
        say(msg, error.status === 429 ? 'محاولات كتير. استنى خمس دقايق وجرّب تاني.' : 'الكود ده غلط أو اتبعت بعده كود أحدث. اكتب الكود اللي في آخر رسالة وصلتك.'); input.select();
      } catch { say(msg, 'مفيش اتصال بالإنترنت. راجعه وجرّب تاني.'); }
      busy = btn.disabled = false;
    }
    root.replaceChildren(el('form', { onsubmit: e => { e.preventDefault(); check(); } },
      el('label', { for: id + 'c' }, 'اكتب الكود اللي وصل على ', el('bdi', {}, email)), el('div', { class: 'row' }, input, btn), msg,
      el('div', { class: 'links' }, again, el('button', { class: 'txt', type: 'button', onclick: emailStep }, 'غيّر الإيميل')),
      el('p', {}, 'الرسالة ممكن تاخد دقيقة. مش لاقيها؟ بص في الرسائل غير المرغوبة.')));
    if (at) say(msg, 'بعتنالك كود من شوية، ونفس الكود بيدخلك هنا.'); count(at); input.focus();
  }
  const m = sent.get(); if (m) { email = m.email; len = m.len; db().catch(() => {}); codeStep(m.at); } else emailStep();
}
