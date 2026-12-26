// Under matal-studio.work.gd only: whoever arrives at an address that has no file of its own.
import { BASE } from './base.js';
const at = location.pathname, page = at.slice(BASE.length).toLowerCase(), ours = (at + '/').startsWith(BASE + '/');
const own = page.match(/^\/m\/[a-z0-9-]{3,32}(\/?)$/);
if (/^\/card(\/|$)/i.test(at)) await (await import('/card/assets/lost.js')).route(); // مطل لويلتي كارد
else if (ours && own && !own[1]) await import('./menu.js');
else if (ours && at.length > BASE.length + 1 && at.endsWith('/')) location.replace(at.replace(/\/+$/, '') + location.search + location.hash);
else {
  const css = n => { const l = Object.assign(document.createElement('link'), { rel: 'stylesheet', href: `${BASE}/assets/${n}.css` }); document.head.querySelector('link[href$="/matal.css"]').before(l); return new Promise(ok => { l.onload = l.onerror = ok; }); };
  await Promise.all(['kefak', 'site'].map(css));
  document.body.className = 'lost'; document.title = 'الصفحة مش موجودة';
  document.getElementById('menu').remove(); document.body.prepend(document.getElementById('lost').content.cloneNode(true));
  if (!ours) document.querySelector('.two-ways').replaceChildren(Object.assign(document.createElement('a'), { className: 'btn', href: '/', textContent: 'ارجع لمطل ستوديو' }));
}
