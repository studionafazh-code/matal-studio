// Builds .menu/dist: the menu's pages pointed at the trial. Usage: node build-trial.mjs [supabase-url] [publishable-key]
import { cpSync, rmSync, readFileSync, writeFileSync, readdirSync, statSync, mkdirSync } from 'node:fs'; import { dirname, join, relative } from 'node:path'; import { fileURLToPath } from 'node:url';
const here = dirname(fileURLToPath(import.meta.url)), site = join(here, '..'), out = join(here, 'dist'), cfg = readFileSync(join(here, 'server/wrangler.jsonc'), 'utf8');
const SB = process.argv[2] || cfg.match(/"SUPABASE_URL": "([^"]+)"/)[1], PK = process.argv[3] || cfg.match(/"SUPABASE_KEY": "([^"]+)"/)[1], REAL = 'https://uozhjhdulsllldgihyzb.supabase.co';
if (SB === REAL) throw new Error('the trial must never use the real database');
rmSync(out, { recursive: true, force: true }); mkdirSync(out);
for (const f of ['404.html', 'matal-menu-3d.webp', 'menu']) cpSync(join(site, f), join(out, f), { recursive: true });
const edit = (f, ...pairs) => { const p = join(out, f); let s = readFileSync(p, 'utf8'); for (const [re, v] of pairs) { if (!re.test(s)) throw new Error('missing ' + re + ' in ' + f); s = s.replace(re, v); } writeFileSync(p, s); };
edit('menu/assets/base.js', [/HOME = '[^']+'/, "HOME = location.origin + '/menu'"], [/API = '[^']+'/, 'API = location.origin'], [/KEY = '[^']+'/, "KEY = 'matalmenu_trial_'"]);
edit('menu/assets/auth.js', [/SB_URL = '[^']+'/, `SB_URL = '${SB}'`], [/SB_KEY = '[^']+'/, `SB_KEY = '${PK}'`]);
cpSync(join(out, 'menu/m/page.tpl'), join(out, 'menu/m/page.html')); for (const f of readdirSync(join(out, 'menu/m'))) if (f !== 'page.html') rmSync(join(out, 'menu/m', f));
for (const f of ['menu/app.html', 'menu/matam.html', 'menu/kefak.html', 'menu/m/page.html']) edit(f, [new RegExp(REAL, 'g'), SB]);
const TYPE = { html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', css: 'text/css; charset=utf-8', svg: 'image/svg+xml', png: 'image/png', webp: 'image/webp', woff2: 'font/woff2', txt: 'text/plain; charset=utf-8' }, files = {};
(function walk(d) { for (const f of readdirSync(d)) { const p = join(d, f), t = TYPE[f.split('.').pop()]; if (statSync(p).isDirectory()) walk(p); else if (t) files['/' + relative(out, p)] = /^(text|image\/svg)/.test(t) ? [t, readFileSync(p, 'utf8')] : [t, readFileSync(p).toString('base64'), 1]; } })(out);
// nothing in a trial may point at the real database or the real servers
for (const f in files) if (!files[f][2]) { files[f][1] = files[f][1].replaceAll('https://uozhjhdulsllldgihyzb.supabase.co', SB).replaceAll('matal-card.matal-studio0.workers.dev', 'matal-card-trial.matal-studio0.workers.dev'); if (/uozhjhdulsllldgihyzb/.test(files[f][1])) throw new Error('real database in ' + f); }
writeFileSync(join(out, 'site.mjs'), 'export default ' + JSON.stringify(files)); console.log(Object.keys(files).length + ' files');
