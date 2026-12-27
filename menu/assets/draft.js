// A menu that is still being made: kept on this phone until it is saved to an account. The photos wait in the browser's own database and go once they are read.
import { KEY } from './base.js';
const K = KEY + 'new';
export const draft = {
  get: () => { try { return JSON.parse(localStorage[K] || 'null'); } catch { return null; } },
  set: d => { try { localStorage[K] = JSON.stringify({ ...draft.get(), ...d }); return true; } catch { return false; } },
  drop: () => { try { localStorage.removeItem(K); } catch {} photos.drop(); },
};
const open = () => new Promise((ok, no) => { const q = indexedDB.open(KEY + 'photos', 1); q.onupgradeneeded = () => q.result.createObjectStore('p'); q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error); });
const run = async (mode, fn) => { const d = await open(); try { return await new Promise((ok, no) => { const t = d.transaction('p', mode), r = fn(t.objectStore('p')); t.oncomplete = () => ok(r.result); t.onerror = t.onabort = () => no(t.error); }); } finally { d.close(); } };
export const photos = { put: a => run('readwrite', s => s.put(a, 'new')), get: () => run('readonly', s => s.get('new')).then(a => a || [], () => []), drop: () => run('readwrite', s => s.delete('new')).catch(() => {}) };

// a phone's photo is 4 to 12 MB. 1600 pixels on the long side keep the prices readable at a tenth of that. Returned as base64 text.
export async function small(file) {
  let im; try { im = await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch { const u = URL.createObjectURL(file); try { im = await new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error('photo')); i.src = u; }); } finally { setTimeout(() => URL.revokeObjectURL(u), 3e3); } }
  const w = im.width || im.naturalWidth, h = im.height || im.naturalHeight; if (!w || !h) throw new Error('photo');
  for (let side = 1600, q = .82; ; side -= 300, q -= .08) {
    const k = Math.min(1, side / Math.max(w, h)), c = document.createElement('canvas'); c.width = Math.round(w * k); c.height = Math.round(h * k); const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(im, 0, 0, c.width, c.height);
    const t = c.toDataURL('image/jpeg', q).split(',')[1]; if (t.length < 14e5 || side < 900) return t;
  }
}
