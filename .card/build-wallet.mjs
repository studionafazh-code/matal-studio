// Draws every stamp row once, before the deploy: 6 shapes, goals 4 to 12, every count, for dark cards (light ink) and light cards (dark ink).
// See-through PNGs, so the shop's own colour is the background. The same shapes, tilt and rings as the card on the web. No words inside the pictures.
// Output: .card/dist-wallet/w/ (to look at) and .card/dist-wallet/kv-*.json: the same pictures in small bundles, one for each shape, ink and goal, for the server's own storage.
// Usage: node build-wallet.mjs   then: wrangler kv bulk put dist-wallet/kv-N.json -c server/wrangler.jsonc [--env trial] --binding BACKUPS --remote
import { mkdirSync, rmSync, writeFileSync, existsSync, readFileSync } from 'node:fs'; import { createHash } from 'node:crypto'; import { dirname, join } from 'node:path'; import { fileURLToPath } from 'node:url'; import { crc32, deflateSync } from 'node:zlib'; import sharp from 'sharp';
import { SHAPES, shape } from '../card/assets/kit.js';
const here = dirname(fileURLToPath(import.meta.url)), out = join(here, 'dist-wallet/w'), TILT = [-9, 6, -4, 11, -7, 3, 8, -11, 5, -3, 9, -6];
export const INK = { light: '#ffffff', dark: '#1f2633' };
const inner = k => shape(k).replace(/^<svg[^>]*>|<\/svg>$/g, '');
// goal stamps, then the gift after them: five stamps and then the gift, so nobody reads the fifth as the free one
export function row(kind, goal, n, ink, W = 375, H = 144) {
  const all = goal + 1, rows = all <= 6 ? [all] : [Math.ceil(all / 2), Math.floor(all / 2)], cols = rows[0], gap = rows.length > 1 ? 9 : 10, d = Math.min((W - 28 - gap * (cols - 1)) / cols, (H - 16 - 10 * (rows.length - 1)) / rows.length, 62); let s = '', i = 0;
  rows.forEach((c, r) => {
    const w = c * d + (c - 1) * gap, y = H / 2 + (r - (rows.length - 1) / 2) * (d + 10);
    for (let k = 0; k < c; k++, i++) { // from the right, the way it is read
      const x = W / 2 + w / 2 - d / 2 - k * (d + gap), R = d / 2, gift = i === goal, full = gift ? n === goal : i < n, pic = (f, z) => `<g transform="translate(${-d * z / 2} ${-d * z / 2}) scale(${d * z / 48})" color="${ink}">${inner(f)}</g>`;
      s += `<g transform="translate(${x.toFixed(2)} ${y.toFixed(2)})${full && !gift ? ` rotate(${TILT[i % 12]})` : ''}">` + (gift ? `<g opacity="${full ? 1 : .6}">${pic('gift', full ? .92 : .74)}</g>`
        : full ? `<g opacity=".96"><circle r="${(R - d * .02).toFixed(2)}" fill="none" stroke="${ink}" stroke-width="${(d * .042).toFixed(2)}"/><circle r="${(R - d * .083).toFixed(2)}" fill="none" stroke="${ink}" stroke-width="${(d * .017).toFixed(2)}"/>${pic(kind, .58)}</g>`
          : `<circle r="${(R - 1).toFixed(2)}" fill="none" stroke="${ink}" stroke-opacity=".5" stroke-width="1.5" stroke-dasharray="4 3.2"/>`) + '</g>';
    }
  });
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">${s.replaceAll('currentColor', ink)}</svg>`;
}
// one ink and sixteen steps of see-through: four bits a dot, a fifth of the usual size
async function oneInk(svg, width, ink) {
  const { data, info: { width: w, height: h } } = await sharp(svg.buf, { density: svg.density }).resize({ width }).ensureAlpha().raw().toBuffer({ resolveWithObject: true }), line = Math.ceil(w / 2) + 1, raw = Buffer.alloc(line * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const a = Math.round(data[(y * w + x) * 4 + 3] / 17); raw[y * line + 1 + (x >> 1)] |= x & 1 ? a : a << 4; }
  const chunk = (t, d) => { const b = Buffer.concat([Buffer.from(t), d]), n = Buffer.alloc(4), c = Buffer.alloc(4); n.writeUInt32BE(d.length); c.writeUInt32BE(crc32(b)); return Buffer.concat([n, b, c]); }, head = Buffer.alloc(13); head.writeUInt32BE(w); head.writeUInt32BE(h, 4); head.set([4, 3, 0, 0, 0], 8);
  const rgb = [1, 3, 5].map(i => parseInt(ink.slice(i, i + 2), 16)); return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('PLTE', Buffer.from(Array(16).fill(rgb).flat())), chunk('tRNS', Buffer.from(Array.from({ length: 16 }, (_, i) => i * 17))), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}
const icon = (k, bg, ink) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" width="48" height="48">${bg ? `<path fill="${bg}" d="M0 0h48v48H0z"/>` : ''}<g transform="translate(7 7) scale(.7083)" color="${ink}">${inner(k).replaceAll('currentColor', ink)}</g></svg>`;
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const sign = createHash('sha1').update(readFileSync(fileURLToPath(import.meta.url))).update(JSON.stringify(SHAPES)).digest('hex'), mark = join(here, 'dist-wallet/made');
  if (existsSync(mark) && readFileSync(mark, 'utf8') === sign) { console.log('stamps: already drawn'); process.exit(); }
  rmSync(join(here, 'dist-wallet'), { recursive: true, force: true }); const jobs = [], packs = {}; let bytes = 0;
  const put = (f, svg, width, ink) => jobs.push(async () => { const buf = Buffer.from(svg), density = 72 * width / +svg.match(/width="(\d+)"/)[1], b = ink ? await oneInk({ buf, density }, width, ink) : await sharp(buf, { density }).resize({ width }).png({ compressionLevel: 9 }).toBuffer(); bytes += b.length; writeFileSync(join(out, f), b); const [t, k, g] = f.replace(/@.*|\.png$|-g\.png$/, '').split(/[/-]/), key = g ? `${t}-${k}-${g}` : 'small'; (packs[key] ||= {})[f] = b; });
  for (const tone in INK) { mkdirSync(join(out, tone), { recursive: true }); for (const k in SHAPES) {
    for (let g = 4; g <= 12; g++) for (let n = 0; n <= g; n++) { const a = row(k, g, n, INK[tone]); put(`${tone}/${k}-${g}-${n}@2x.png`, a, 750, INK[tone]); put(`${tone}/${k}-${g}-${n}@3x.png`, a, 1125, INK[tone]); put(`${tone}/${k}-${g}-${n}-g.png`, row(k, g, n, INK[tone], 442, 144), 1032, INK[tone]); }
    for (const [x, w] of [['', 50], ['@2x', 100], ['@3x', 150]]) put(`${tone}/logo-${k}${x}.png`, icon(k, '', INK[tone]), w, INK[tone]); } }
  for (const k in SHAPES) { for (const [x, w] of [['', 38], ['@2x', 76], ['@3x', 114]]) put(`icon-${k}${x}.png`, icon(k, '#1f2633', '#cca97d'), w); put(`round-${k}.png`, icon(k, '#1f2633', '#cca97d'), 660); }
  await Promise.all(Array.from({ length: 8 }, async () => { while (jobs.length) await jobs.pop()(); })); 
  const list = Object.entries(packs).map(([k, fs]) => { const at = {}; let n = 0; const names = Object.keys(fs).sort(); for (const f of names) { at[f] = [n, fs[f].length]; n += fs[f].length; } const h = Buffer.from(JSON.stringify(at)), l = Buffer.alloc(4); l.writeUInt32BE(h.length); return { key: `art:1:${k}`, value: Buffer.concat([l, h, ...names.map(f => fs[f])]).toString('base64'), base64: true }; });
  const three = [[], [], []]; list.forEach((x, i) => three[i % 3].push(x)); three.forEach((x, i) => writeFileSync(join(here, `dist-wallet/kv-${i}.json`), JSON.stringify(x))); console.log('bundles:', list.length);
  writeFileSync(mark, sign); console.log('stamps:', (bytes / 1e6).toFixed(1) + ' MB');
}
