// Builds .card/dist: the whole site as it would be after launch, pointed at the trial. Usage: node build-trial.mjs [supabase-url] [publishable-key]
import { cpSync, rmSync, readFileSync, writeFileSync, readdirSync, statSync, mkdirSync } from 'node:fs'; import { dirname, join, relative } from 'node:path'; import { fileURLToPath } from 'node:url';
const here = dirname(fileURLToPath(import.meta.url)), site = join(here, '..'), out = join(here, 'dist'), cfg = readFileSync(join(here, 'server/wrangler.jsonc'), 'utf8'), trial = cfg.slice(cfg.lastIndexOf('"trial"'));
const SB = process.argv[2] || trial.match(/"SUPABASE_URL": "([^"]+)"/)[1], KEY = process.argv[3] || trial.match(/"SUPABASE_KEY": "([^"]+)"/)[1];
if (/uozhjhdulsllldgihyzb/.test(SB)) throw new Error('the trial must never use the real database');
rmSync(out, { recursive: true, force: true }); mkdirSync(out);
for (const f of ['404.html', 'matal-menu-3d.webp', 'card', 'menu/assets', 'menu/vendor']) cpSync(join(site, f), join(out, f), { recursive: true });
const edit = (f, fn) => { const p = join(out, f), a = readFileSync(p, 'utf8'), b = fn(a); if (a === b) throw new Error('nothing to change in ' + f); writeFileSync(p, b); };
const one = (s, re, v) => { if (!re.test(s)) throw new Error('missing ' + re); return s.replace(re, v); };
edit('card/assets/config.js', s => one(one(one(one(one(s, /HOME = '[^']+'/, "HOME = location.origin + '/card'"), /API = '[^']+'/, 'API = location.origin'), /SB_URL = '[^']+'/, `SB_URL = '${SB}'`), /SB_KEY = '[^']+'/, `SB_KEY = '${KEY}'`), /AUTH = '[^']+'/, "AUTH = 'matalcard_trial_auth'"));

for (const f of ['card/app.html', 'card/admin.html', 'card/index.html']) edit(f, s => s.replaceAll('https://uozhjhdulsllldgihyzb.supabase.co', SB));
// The pages travel inside the server's own file, so one upload carries everything
const TYPE = { html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', css: 'text/css; charset=utf-8', svg: 'image/svg+xml', png: 'image/png', webp: 'image/webp', woff2: 'font/woff2', txt: 'text/plain; charset=utf-8' }, files = {};
(function walk(d) { for (const f of readdirSync(d)) { const p = join(d, f), t = TYPE[f.split('.').pop()]; if (statSync(p).isDirectory()) walk(p); else if (t) files['/' + relative(out, p)] = /^(text|image\/svg)/.test(t) ? [t, readFileSync(p, 'utf8')] : [t, readFileSync(p).toString('base64'), 1]; } })(out);
// nothing in a trial may point at the real database or the real servers
for (const f in files) if (!files[f][2]) { files[f][1] = files[f][1].replaceAll('https://uozhjhdulsllldgihyzb.supabase.co', SB).replaceAll('matal-card.matal-studio0.workers.dev', 'matal-card-trial.matal-studio0.workers.dev'); if (/uozhjhdulsllldgihyzb/.test(files[f][1])) throw new Error('real database in ' + f); }
writeFileSync(join(out, 'site.mjs'), 'export default ' + JSON.stringify(files)); console.log(Object.keys(files).length + ' files');
