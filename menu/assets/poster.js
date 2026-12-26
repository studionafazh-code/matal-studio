// QR code and the two printable A4 sheets, all as vector SVG.
const x = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export function qrPath(url) {
  const q = qrcode(0, 'Q'); q.addData(url); q.make();
  const n = q.getModuleCount(); let d = '';
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) { let w = 1; while (c + w < n && q.isDark(r, c + w)) w++; d += `M${c} ${r}h${w}v1h-${w}z`; c += w; }
  return { n, d };
}
export function qrSVG(url) {
  const { n, d } = qrPath(url), s = n + 8;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-4 -4 ${s} ${s}" width="1024" height="1024" shape-rendering="crispEdges" role="img" aria-label="QR"><path fill="#fff" d="M-4-4h${s}v${s}h-${s}z"/><path fill="#1f2633" d="${d}"/></svg>`;
}
const place = (url, X, Y, W) => { const { n, d } = qrPath(url), k = W / (n + 6); return `<rect x="${X}" y="${Y}" width="${W}" height="${W}" rx="${W * .05}" fill="#fff"/><g transform="translate(${X + 3 * k} ${Y + 3 * k}) scale(${k})" shape-rendering="crispEdges"><path fill="#1f2633" d="${d}"/></g>`; };
const arcs = (X, Y, r) => [1, 1.38].map((k, i) => `<circle cx="${X}" cy="${Y}" r="${r * k}" fill="none" stroke="#fff" stroke-opacity="${i ? .07 : .13}" stroke-width=".35"/>`).join('');
const fit = (t, max, size) => Math.min(size, max / (Math.max(4, t.length) * .62));
const grad = id => `<radialGradient id="${id}" cx=".5" cy=".18" r=".75"><stop offset="0" stop-color="#cca97d" stop-opacity=".2"/><stop offset="1" stop-color="#cca97d" stop-opacity="0"/></radialGradient>`;
const T = (t, X, Y, size, w, fill, more = '') => `<text x="${X}" y="${Y}" font-size="${size}" font-weight="${w}" fill="${fill}" text-anchor="middle" direction="rtl" ${more}>${x(t)}</text>`;
const open = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 210 297" font-family="'IBM Plex Sans Arabic',Tahoma,sans-serif">`;

const mark = (X, Y, w) => `<g transform="translate(${X} ${Y}) scale(${w / 120})"><path d="M5 95L32 22 60 95Z" fill="#415950"/><path d="M52 95L86 14 115 95Z" fill="#415950"/><circle cx="60" cy="18" r="9" fill="#cca97d"/><path d="M5 10V95H20V42L60 80 100 42V95H115V10L60 62Z" fill="#f3f0ea"/></g>`;
export function posterSVG(name, url, id = 'p') {
  return `${open}<defs>${grad(id)}</defs><rect width="210" height="297" fill="#1f2633"/><rect width="210" height="297" fill="url(#${id})"/><clipPath id="${id}k"><path d="M0 0h210v280H0z"/></clipPath><g clip-path="url(#${id}k)">${arcs(105, 282, 34)}</g>
  ${T(name, 105, 50, fit(name, 180, 25), 900, '#fff')}${T('امسح الكود وشوف المنيو', 105, 70, 10, 600, '#cca97d')}
  ${place(url, 43, 88, 124)}${T(url.replace(/^https?:\/\//, ''), 105, 227, 4.6, 600, '#fff', 'style="direction:ltr"')}
  ${mark(78, 237.2, 54)}<path d="M0 280h210" stroke="#cca97d" stroke-width=".5"/>${T('مشغّل بواسطة مطل استوديو', 105, 290.4, 4.6, 600, '#f3f0ea')}</svg>`;
}
export function cardsSVG(name, url, id = 'c') {
  const card = (X, Y, i) => `<g transform="translate(${X} ${Y})"><rect width="95" height="138.5" rx="5" fill="#1f2633"/><rect width="95" height="138.5" rx="5" fill="url(#${id})"/>${T(name, 47.5, 19, fit(name, 84, 11), 900, '#fff')}${T('امسح الكود وشوف المنيو', 47.5, 28.5, 4.6, 600, '#cca97d')}${place(url, 15, 35, 65)}${T(url.replace(/^https?:\/\//, ''), 47.5, 107, 2.5, 600, '#fff', 'style="direction:ltr"')}<path d="M8 124h79" stroke="#cca97d" stroke-width=".35"/>${T('مشغّل بواسطة مطل استوديو', 44.5, 134, 3, 600, '#fff')}${mark(67, 130.2, 5.4)}</g>`;
  return `${open}<defs>${grad(id)}</defs><rect width="210" height="297" fill="#fff"/><path d="M105 0v297M0 148.5h210" stroke="#b5c4b2" stroke-width=".25" stroke-dasharray="2 2"/>${[[6, 6], [109, 6], [6, 152.5], [109, 152.5]].map(([a, b], i) => card(a, b, i)).join('')}</svg>`;
}
