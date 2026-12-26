// 404.html hands over here for any address under /card. A shop without a page of its own yet still opens.
import { el, html, MARK } from './kit.js';
export async function route() {
  const at = location.pathname, own = at.toLowerCase().match(/^\/card\/([cs])\/[a-z0-9-]{3,32}\/?$/);
  if (!own && at !== '/card/' && at.endsWith('/')) return location.replace(at.replace(/\/+$/, '') + location.search + location.hash);
  document.title = 'مطل لويلتي كارد';
  await new Promise(ok => { const l = el('link', { rel: 'stylesheet', href: '/card/assets/card.css', onload: ok, onerror: ok }); document.head.append(l); });
  document.querySelectorAll('link[href$="/menu.css"],link[href$="/matal.css"]').forEach(l => l.remove());
  const main = el('main', { id: 'app' }); document.getElementById('menu').replaceWith(main);
  if (own) { if (own[1] === 'c') await new Promise(ok => document.head.append(el('script', { src: '/menu/vendor/qrcode.js', onload: ok, onerror: ok }))); return (await import(own[1] === 'c' ? './customer.js' : './till.js')).start(main); }
  document.title = 'الصفحة مش موجودة'; main.replaceWith(el('main', { class: 'gone' }, html(MARK), el('h1', {}, 'الصفحة دي مش موجودة'), el('p', {}, 'راجع اللينك، أو ارجع لأول صفحة.'), el('a', { class: 'btn', href: '/card' }, 'ارجع لمطل لويلتي كارد')));
}
