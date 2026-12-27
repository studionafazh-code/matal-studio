// The camera on the stamping page. It reads one picture at a time, and reads the next one only after the last has left the frame,
// so a phone held still in front of it is one visit, however long it stays there.
import { el } from './kit.js';
let detector, jsqr;
async function reader() {
  if (detector === undefined) try { detector = 'BarcodeDetector' in window && (await BarcodeDetector.getSupportedFormats()).includes('qr_code') ? new BarcodeDetector({ formats: ['qr_code'] }) : null; } catch { detector = null; }
  if (detector) return async v => (await detector.detect(v))[0]?.rawValue;
  jsqr ||= new Promise((ok, no) => document.head.append(el('script', { src: '/card/assets/jsqr.js', onload: ok, onerror: no }))); await jsqr;
  const c = document.createElement('canvas'), x = c.getContext('2d', { willReadFrequently: true });
  return async v => { const s = Math.min(v.videoWidth, v.videoHeight), d = Math.min(480, s); c.width = c.height = d; x.drawImage(v, (v.videoWidth - s) / 2, (v.videoHeight - s) / 2, s, s, 0, 0, d, d); return jsQR(x.getImageData(0, 0, d, d).data, d, d, { inversionAttempts: 'dontInvert' })?.data; };
}
const GONE = 700; // ms without any picture before the next one counts
// onCode(text) gives back false when it should be tried again (no answer from the server)
export function camera(onCode, onNone = () => {}) {
  const video = el('video', { playsinline: true, muted: true, autoplay: true }), hint = el('p', { role: 'status' }, 'بنفتح الكاميرا…'), box = el('div', { class: 'cam' }, video, hint), off = el('p', { class: 'no-cam', hidden: true }), all = el('div', {}, box, off); let stream, dead = false;
  const stop = () => { stream?.getTracks().forEach(t => t.stop()); stream = null; };
  const none = (text, again) => { stop(); onNone(); box.hidden = true; off.hidden = !text; off.replaceChildren(text, again ? el('button', { class: 'txt', type: 'button', onclick: open }, 'جرّب تاني') : ''); };
  async function open() {
    if (dead || stream) return; box.hidden = false; off.hidden = true;
    try {
      const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 } } }); if (dead || stream) return s.getTracks().forEach(t => t.stop());
      stream = s; video.srcObject = s; await video.play().catch(() => {}); const see = await reader(); box.classList.add('on'); hint.textContent = 'الكاميرا شغالة. وجّهها على كود الزبون.';
      let last = '', seen = 0;
      while (!dead && stream === s) {
        if (s.getVideoTracks()[0].readyState === 'ended') { stop(); break; }
        if (video.readyState >= 2) {
          const code = await see(video).catch(() => null), now = Date.now();
          if (code) { if (now - seen > GONE) last = ''; seen = now; if (!last) { last = code; if (await onCode(code) === false) { last = ''; await new Promise(r => setTimeout(r, 1500)); } seen = Date.now(); } }
        }
        await new Promise(r => setTimeout(r, 100));
      }
    } catch (e) { if (!dead) none(e?.name === 'NotAllowedError' ? 'الكاميرا مقفولة على الصفحة دي. اسمح بيها من المتصفح، أو اكتب كود الزبون. ' : '', e?.name === 'NotAllowedError'); }
  }
  const eye = () => document.hidden ? stop() : open(); document.addEventListener('visibilitychange', eye);
  if (navigator.mediaDevices?.getUserMedia) open(); else none('');
  return { root: all, flash: () => { box.classList.remove('ok'); void box.offsetWidth; box.classList.add('ok'); }, stop: () => { dead = true; stop(); document.removeEventListener('visibilitychange', eye); } };
}
