// The poster (A4) and the counter card (A5), drawn once and saved as a real PDF at 300 dpi.
// The words on paper never mention the number of stamps or the gift, so a printed code stays right when the shop changes them.
import { HOME } from './config.js';
import { SHAPES, paint } from './kit.js';

const load = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });
const svg = (body, box, color) => load('data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box}" width="800" height="${box.endsWith('100') ? 667 : 800}" color="${color}">${body}</svg>`));
const MARK = '<path d="M5 95L32 22 60 95Z" fill="#415950"/><path d="M52 95L86 14 115 95Z" fill="#415950"/><circle cx="60" cy="18" r="9" fill="#cca97d"/><path d="M5 10V95H20V42L60 80 100 42V95H115V10L60 62Z" fill="#1f2633"/>';

export async function draw(shop, kind) {
  await Promise.all([400, 600, 700].map(w => document.fonts.load(`${w} 40px "IBM Plex Sans Arabic"`, 'كارت Card 1')));
  const W = kind === 'poster' ? 2480 : 1748, H = kind === 'poster' ? 3508 : 2480, u = W / 1000, c = Object.assign(document.createElement('canvas'), { width: W, height: H }), x = c.getContext('2d'), k = paint(shop.color), h = H / u;
  x.scale(u, u); x.direction = 'rtl'; x.textAlign = 'center';
  const line = (t, y, size, weight, color, max = 860) => { do { x.font = `${weight} ${size}px "IBM Plex Sans Arabic"`; } while (x.measureText(t).width > max && (size -= 2) > 18); x.fillStyle = color; x.fillText(t, 500, y); };
  const box = (l, t, w, hh, r, color) => { x.fillStyle = color; x.beginPath(); x.roundRect(l, t, w, hh, r); x.fill(); };
  box(0, 0, 1000, h, 0, k['--c']);
  let y = 150;
  if (shop.logo) { const i = await load(shop.logo), s = Math.min(150 / i.width, 110 / i.height); box(410, 50, 180, 140, 28, '#fffcf6'); x.drawImage(i, 500 - i.width * s / 2, 120 - i.height * s / 2, i.width * s, i.height * s); y = 275; }
  line(shop.name, y, 82, 700, k['--on']);
  box(60, y + 50, 880, h - y - 50 - 60, 44, '#fffcf6'); const p = y + 50;
  line('امسح الكود وخد كارتك', p + 115, 68, 700, k['--ink']); line('كل زيارة ختم، ولما الكارت يكمل ليك هدية.', p + 180, 37, 600, '#1f2633');
  const q = qrcode(0, 'Q'); q.addData(`${HOME}/c/${shop.slug}`); q.make(); const n = q.getModuleCount(), S = 520, m = Math.floor(S * u / n), px = m / u, L = Math.round((500 - px * n / 2) * u) / u, T = Math.round((p + 225) * u) / u; // whole pixels: sharp edges scan better
  x.fillStyle = '#111'; for (let r = 0; r < n; r++) for (let j = 0; j < n; j++) if (q.isDark(r, j)) x.fillRect(L + j * px, T + r * px, px + .2 / u, px + .2 / u);
  const st = await svg(SHAPES[shop.stamp][1], '0 0 48 48', k['--ink']), sy = p + 225 + S + 75, tilt = [-9, 6, -4, 10, -7];
  if (sy + 190 < h - 60) tilt.forEach((a, i) => { const cx = 500 + (2 - i) * 135; x.save(); x.translate(cx, sy + 40); x.rotate(a * Math.PI / 180); x.strokeStyle = k['--ink']; x.lineWidth = 5; x.beginPath(); x.arc(0, 0, 54, 0, 7); x.stroke(); x.drawImage(st, -31, -31, 62, 62); x.restore(); });
  line('من غير تطبيق، ومن غير ما تكتب رقمك.', h - 150, 34, 600, '#1f2633');
  const mk = await svg(MARK, '0 0 120 100', '#1f2633'); x.font = '600 25px "IBM Plex Sans Arabic"'; const t = 'معمول بـ مطل', w = x.measureText(t).width; x.fillStyle = '#5d6470'; x.fillText(t, 500 - 26, h - 92); x.drawImage(mk, 500 + w / 2 - 14, h - 119, 40, 33);
  return c;
}
// one picture on one page is all a PDF needs here
export async function pdf(canvas, wmm, hmm) {
  const jpg = new Uint8Array(await (await new Promise(r => canvas.toBlob(r, 'image/jpeg', .93))).arrayBuffer()), W = (wmm / 25.4 * 72).toFixed(2), H = (hmm / 25.4 * 72).toFixed(2), enc = new TextEncoder(), parts = [], at = []; let len = 0;
  const put = d => { const b = typeof d === 'string' ? enc.encode(d) : d; parts.push(b); len += b.length; }, obj = (i, ...d) => { at[i] = len; put(i + ' 0 obj\n'); d.forEach(put); put('\nendobj\n'); };
  const draw = `q ${W} 0 0 ${H} 0 0 cm /P Do Q`;
  put('%PDF-1.4\n'); obj(1, '<</Type/Catalog/Pages 2 0 R>>'); obj(2, '<</Type/Pages/Kids[3 0 R]/Count 1>>'); obj(3, `<</Type/Page/Parent 2 0 R/MediaBox[0 0 ${W} ${H}]/Resources<</XObject<</P 4 0 R>>>>/Contents 5 0 R>>`);
  obj(4, `<</Type/XObject/Subtype/Image/Width ${canvas.width}/Height ${canvas.height}/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length ${jpg.length}>>\nstream\n`, jpg, '\nendstream'); obj(5, `<</Length ${draw.length}>>\nstream\n${draw}\nendstream`);
  const x = len; put('xref\n0 6\n0000000000 65535 f \n' + at.slice(1).map(o => String(o).padStart(10, '0') + ' 00000 n \n').join('') + `trailer<</Size 6/Root 1 0 R>>\nstartxref\n${x}\n%%EOF`);
  return new Blob(parts, { type: 'application/pdf' });
}
export async function save(shop, kind) {
  const file = await pdf(await draw(shop, kind), ...kind === 'poster' ? [210, 297] : [148, 210]), a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(file), download: `${shop.slug}-${kind === 'poster' ? 'poster-A4' : 'counter-A5'}.pdf` });
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}
