// Gives every restaurant that shows in "على كيفك" its own page, so a link sent on WhatsApp carries its name.
// The page holds the name and one line only. The menu and its prices are always read live. A restaurant without a page still opens, through 404.html.
import { readFileSync, writeFileSync, readdirSync, rmSync } from 'fs';
const root = process.argv[2] || '.', dir = root + '/menu/m/', API = readFileSync(root + '/menu/assets/base.js', 'utf8').match(/API = '([^']+)'/)[1], HOME = readFileSync(root + '/menu/assets/base.js', 'utf8').match(/HOME = '([^']+)'/)[1];
const get = async p => { const r = await fetch(API + p, { signal: AbortSignal.timeout(20000) }); if (!r.ok) throw new Error(p + ' ' + r.status); return r.json(); };
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const list = [{ slug: 'demo' }];
for (let p = 0; p < 200; p++) { const r = await get('/api/all?p=' + p); list.push(...r.items); if (!r.more) break; }
const tpl = readFileSync(dir + 'page.tpl', 'utf8'), keep = new Set(['page.tpl']); let changed = 0;
for (const { slug } of list) {
  if (!/^[a-z0-9-]{3,32}$/.test(slug)) continue;
  const d = await get('/api/menu?r=' + slug).catch(() => null); if (d?.state !== 'live') { if (!d) keep.add(slug + '.html'); continue; } // no answer: leave its page as it is
  const t = esc(`منيو ${d.name}`), s = esc(d.tagline || `أصناف وأسعار ${d.name}`), put = (h, re, v) => { if (!re.test(h)) throw new Error('template'); return h.replace(re, (_, a, b) => a + v + b); };
  let h = put(tpl, /(<title>)[^<]*(<\/title>)/, t); h = put(h, /(property="og:title" content=")[^"]*(")/, t); h = put(h, /(name="description" content=")[^"]*(")/, s); h = put(h, /(property="og:description" content=")[^"]*(")/, s);
  h = h.replace('<meta property="og:title"', `<meta property="og:url" content="${HOME}/m/${slug}"><meta property="og:image" content="${HOME}/assets/gate.png"><meta property="og:title"`);
  const f = slug + '.html'; keep.add(f); let was = ''; try { was = readFileSync(dir + f, 'utf8'); } catch {} if (was !== h) { writeFileSync(dir + f, h); changed++; }
}
for (const f of readdirSync(dir)) if (!keep.has(f)) { rmSync(dir + f); changed++; }
console.log(`${keep.size - 1} pages, ${changed} changed`);
