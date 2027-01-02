// Adds ordering to a copy of the menu's server, which is not kept in this public repo:
//   node patch-orders.mjs <worker.js, the one that runs now or patch.mjs's> <where to write>
// Like patch.mjs, it stops if the line it changes is not found exactly once. photo.js, if it is beside the first file, goes along.
import { readFileSync, writeFileSync, copyFileSync, existsSync } from 'node:fs'; import { dirname, join, resolve } from 'node:path'; import { fileURLToPath } from 'node:url';
const [from, to] = process.argv.slice(2); let s = readFileSync(from, 'utf8');
const put = (a, b) => { if (s.split(a).length !== 2) throw new Error('not the server this was written for: ' + a.slice(0, 60)); s = s.replace(a, () => b); };
put('  if (url.pathname === "/api/suggest") return suggest(req, env, ctx, url);', '  if (/^\\/api\\/order(\\/state|\\/cancel)?$/.test(url.pathname)) return orders(req, env, ctx, url, { json, body, gated, visitor, log: logger(env, ctx) });\n  if (url.pathname === "/api/suggest") return suggest(req, env, ctx, url);');
writeFileSync(to, "import { orders } from './orders.js';\n" + s);
const go = (a, b) => { if (existsSync(a) && resolve(a) !== resolve(b)) copyFileSync(a, b); };
go(join(dirname(fileURLToPath(import.meta.url)), 'orders.js'), join(dirname(to), 'orders.js')); go(join(dirname(from), 'photo.js'), join(dirname(to), 'photo.js'));
