// Builds .menu/demo: ordering to try by hand, with no server and no database. The customer's page and the shop's screen are the real code,
// each in its own frame, and index.html plays the server between them in memory. Needs .card/node_modules (esbuild comes with wrangler).
import { readFileSync, writeFileSync, rmSync, mkdirSync } from 'node:fs'; import { dirname, join } from 'node:path'; import { fileURLToPath } from 'node:url'; import { createRequire } from 'node:module';
const here = dirname(fileURLToPath(import.meta.url)), A = join(here, '../menu/assets'), out = join(here, 'demo'), { buildSync } = createRequire(createRequire(join(here, '../.card/package.json')).resolve('wrangler'))('esbuild');
rmSync(out, { recursive: true, force: true }); mkdirSync(out);
const css = (...f) => f.map(x => readFileSync(join(A, x), 'utf8')).join('\n').replace(/url\((plex-[\w-]+\.woff2)\)/g, (_, f) => `url(data:font/woff2;base64,${readFileSync(join(A, f)).toString('base64')})`);
const js = code => buildSync({ stdin: { contents: code, resolveDir: A }, bundle: true, write: false, format: 'esm', charset: 'utf8', legalComments: 'none' }).outputFiles[0].text.replace(/<\/script/g, '<\\/script');
const MENU = [
  { name: 'مشويات', items: [{ id: 'd000000001', name: 'كفتة على الفحم', desc: 'ربع كيلو مع عيش وسلطة', price: 27 }, { id: 'd000000002', name: 'شيش طاووق', desc: 'سيخين مع توم وبطاطس', price: 31 }, { id: 'd000000003', name: 'ريش ضاني', desc: '', price: 58, available: false }] },
  { name: 'ساندوتشات', items: [{ id: 'd000000004', name: 'حواوشي بلدي', desc: '', price: 16 }, { id: 'd000000005', name: 'كبدة إسكندراني', desc: 'بالفلفل والتوم', price: 14 }] },
  { name: 'مشروبات', items: [{ id: 'd000000006', name: 'عصير لمون بالنعناع', desc: '', price: 9.5 }, { id: 'd000000007', name: 'مياه', desc: '', price: 2 }] }];
const live = { state: 'live', slug: 'tagroba', name: 'مشويات التجربة', tagline: 'محل مش حقيقي، للتجربة بس', place: '', currency: 'SAR', menu: MENU, contact: '966500000000', kefak: false, kefak_here: false, orders: { ways: ['dine', 'pickup'], wa: true } };
// every request of the page goes to index.html, and a change there makes the page look again at once
const BRIDGE = `let n=0;const wait={};addEventListener('message',e=>{if(e.source!==parent)return;const m=e.data;if(m.re){wait[m.re]?.(m.out);delete wait[m.re]}else if(m.changed)document.dispatchEvent(new Event('visibilitychange'))});
const askServer=(fn,args)=>new Promise(ok=>{const id=++n;wait[id]=ok;parent.postMessage({id,fn,args},'*')});
addEventListener('click',e=>{const a=e.target.closest?.('a[href]');if(!a)return;e.preventDefault();if(/^https:\\/\\/wa\\.me/.test(a.href))parent.postMessage({wa:decodeURIComponent(a.href.split('text=')[1])},'*')},true);`;
const page = (title, style, body, script) => `<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title><style>${style}</style></head><body>${body}<script type="module">${script}</script></body></html>`;
writeFileSync(join(out, 'customer.html'), page('موبايل الزبون', css('base.css', 'menu.css', 'cart.css', 'matal.css'), `<main id="menu" class="mnu"></main><script type="application/json" id="data">${JSON.stringify(live)}</script>`,
  BRIDGE + `window.fetch=async(u,o)=>{const out=await askServer(new URL(u).pathname,JSON.parse(o.body));return{ok:true,json:async()=>out}};` + js(`import './menu.js'`)));
writeFileSync(join(out, 'shop.html'), page('شاشة المحل', css('base.css', 'app.css', 'orders.css', 'matal.css') + '\n#app{padding:1.2rem clamp(1rem,3vw,1.8rem) 3rem;width:auto;max-width:none;margin:0}.ord-h .acts-b a{display:none}', `<main id="app"></main><div id="toast" role="status"></div>`,
  `${BRIDGE}window.askServer=askServer;` + js(`import { ordersPage } from './orders.js'; let t; const toast = m => { const e = document.getElementById('toast'); e.textContent = m; e.classList.add('on'); clearTimeout(t); t = setTimeout(() => e.classList.remove('on'), 3000); };
  ordersPage(document.getElementById('app'), { r: { id: '1', name: 'مشويات التجربة', currency: 'SAR', order_contact: '966500000000' }, call: (f, a) => window.askServer(f, a), toast, menuUrl: '#' });`)));
writeFileSync(join(out, 'index.html'), readFileSync(join(here, 'demo.tpl.html'), 'utf8').replace('/*FONTS*/', () => css('base.css').split('\n').filter(l => l.startsWith('@font-face')).join('\n')).replace('/*MENU*/', () => JSON.stringify(MENU)));
console.log('demo ready');
