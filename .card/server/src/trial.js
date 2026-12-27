// The trial only: the server plus the pages, answering addresses the way GitHub Pages does.
import worker, { Room } from './worker.js'; import files from '../../dist/site.mjs';
export { Room };
const has = p => Object.hasOwn(files, p), head = { 'x-robots-tag': 'noindex, nofollow', 'cache-control': 'no-cache', 'x-content-type-options': 'nosniff' };
function page(url) {
  let p; try { p = decodeURIComponent(url.pathname); } catch { p = '/404.html'; }
  if (p === '/robots.txt') return new Response('User-agent: *\nDisallow: /\n', { headers: head });
  if (p === '/') return Response.redirect(url.origin + '/card', 302);
  if (/^\/menu(\/|$)/.test(p) && !has(p)) return Response.redirect('https://matal-menu-trial.matal-studio0.workers.dev' + url.pathname + url.search, 302); // the other trial, never the real one
  if (!p.endsWith('/') && has(p + '/index.html')) return new Response(null, { status: 301, headers: { location: p + '/' + url.search } });
  const f = [p, p + '.html', p.endsWith('/') ? p + 'index.html' : ''].find(x => x && has(x)), [type, body, bin] = files[f || '/404.html'];
  return new Response(bin ? Uint8Array.from(atob(body), c => c.charCodeAt(0)) : body, { status: f ? 200 : 404, headers: { ...head, 'content-type': type } });
}
export default { fetch: (req, env, ctx) => { const url = new URL(req.url); return url.pathname.startsWith('/api/') ? worker.fetch(req, env, ctx) : page(url); }, scheduled: worker.scheduled };
