// Gives every working shop its own page in card/c/ (customer) and card/s/ (cashier), so a shared link carries its name.
// The page holds the name only; the card is always read live. A shop without a page yet still opens, through 404.html.
import { readFileSync, writeFileSync, readdirSync, rmSync } from 'fs';
const root = process.argv[2] || '.', API = process.argv[3] || readFileSync(root + '/card/assets/config.js', 'utf8').match(/API = '([^']+)'/)[1];
const r = await fetch(API + '/api/slugs', { signal: AbortSignal.timeout(20000) }); if (!r.ok) throw new Error('slugs ' + r.status);
const shops = await r.json(), esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`); if (!Array.isArray(shops)) throw new Error('slugs'); let changed = 0;
for (const [kind, title] of [['c', n => 'كارت ' + n], ['s', n => 'كاشير ' + n]]) {
  const dir = `${root}/card/${kind}/`, tpl = readFileSync(dir + 'page.tpl', 'utf8'), keep = new Set(['page.tpl']);
  for (const { slug, name } of shops) {
    if (!/^[a-z0-9-]{3,32}$/.test(slug)) continue; const t = esc(title(name));
    const h = tpl.replace(/(<title>)[^<]*/, (_, a) => a + t).replace(/(property="og:title" content=")[^"]*/, (_, a) => a + t), f = slug + '.html'; keep.add(f); let was = ''; try { was = readFileSync(dir + f, 'utf8'); } catch {} if (was !== h) { writeFileSync(dir + f, h); changed++; }
  }
  for (const f of readdirSync(dir)) if (!keep.has(f)) { rmSync(dir + f); changed++; }
}
console.log(`${shops.length} shops, ${changed} changed`);
