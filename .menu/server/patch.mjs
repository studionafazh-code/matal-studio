// The menu's server is kept in Cloudflare, not in this public repo. This takes a copy of it and adds the simpler start to it:
//   node patch.mjs <the worker.js downloaded from Cloudflare> <where to write>
// It stops if any of the lines it changes is not found exactly once, so it never edits a version it does not know.
import { readFileSync, writeFileSync, copyFileSync } from 'node:fs'; import { dirname, join } from 'node:path'; import { fileURLToPath } from 'node:url';
const [from, to] = process.argv.slice(2); let s = readFileSync(from, 'utf8');
const put = (a, b) => { if (s.split(a).length !== 2) throw new Error('not the server this was written for: ' + a.slice(0, 60)); s = s.replace(a, () => b); };
// a restaurant with no place and no service yet: made and edited as it is, and never recommended until they are given
put('  if (b.zone && !z || make && !z && (!group2 || note.length < 2)) return json({ error: "need_zone" }, 400);',
  '  const quiet = !b.zone && !b.zone_group && !b.zone_note && b.cloud !== true && !(Array.isArray(b.service) && b.service.length);\n  if (!quiet && (b.zone && !z || make && !z && (!group2 || note.length < 2))) return json({ error: "need_zone" }, 400);');
put('  if (!service.length) return json({ error: "need_service" }, 400);', '  if (!quiet && !service.length) return json({ error: "need_service" }, 400);');
put('  const extra = { ...(z || group2) && {', '  const extra = quiet ? { ...make && { listed: false, slug_open: true }, ...Number.isInteger(b.rev) && { rev: b.rev } } : { ...(z || group2) && {');
put('  if (url.pathname === "/api/suggest") return suggest(req, env, ctx, url);', '  if (url.pathname === "/api/read-menu") return readMenu(req, env, { json, welcome, rpc, log: logger(env, ctx), url });\n  if (url.pathname === "/api/suggest") return suggest(req, env, ctx, url);');
writeFileSync(to, "import { readMenu } from './photo.js';\n" + s); copyFileSync(join(dirname(fileURLToPath(import.meta.url)), 'photo.js'), join(dirname(to), 'photo.js'));
