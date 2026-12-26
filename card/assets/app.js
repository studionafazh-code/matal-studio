// The owner: make a card in a few short steps, then watch it work.
import { HOME, API } from './config.js';
import { el, $, call, ask, toast, html, shape, SHAPES, cardView, qrSvg, stampsWord, store, watchErrors, digits, personCard, stamps } from './kit.js';
import { mountAuth, bearer, hasSession, db } from './auth.js';
import { save as print } from './print.js';

watchErrors('owner');
const root = $('#own');
const KINDS = { cafe: ['كافيه', 'cup'], restaurant: ['مطعم', 'plate'], laundry: ['مغسلة', 'shirt'], barber: ['حلاق', 'scissors'], carwash: ['غسيل عربيات', 'car'], other: ['نشاط تاني', 'star'] };
const COLORS = ['#6b3a2a', '#8c2f39', '#b3541e', '#d9a441', '#3f5d3a', '#1f6f66', '#1f5f8b', '#3d3a78', '#8a4b73', '#1f2633'];
const REWARDS = { cafe: 'قهوة مجانًا', restaurant: 'وجبة هدية', laundry: 'غسلة قميصين هدية', barber: 'حلاقة مجانًا', carwash: 'غسلة هدية', other: 'هدية من المحل' };
const SAY = { bad_who: 'اكتب اسم الزبون، حرفين على الأقل.', no_card: 'الزبون ده مش موجود.', complete: 'الكارت كمل. سلّم الهدية وابدأ من الأول.', too_many: 'محاولات كتير. استنى شوية وجرّب تاني.', net: 'مفيش إنترنت. وصّل النت وجرّب تاني.', busy: 'السيرفر مشغول. جرّب تاني كمان شوية.', bad_name: 'اسم المحل من حرفين لـ 40 حرف.', bad_reward: 'اكتب الهدية، من حرفين لـ 50 حرف.', slug_taken: 'اللينك ده محجوز، اختار غيره.', shops_full: 'وصلت لأقصى عدد محلات (3).', suspended: 'الكارت ده موقوف من مطل ستوديو. كلّمنا.', undo_late: 'الختم ده اتلغى قبل كده.', undo_gift: 'الهدية اتسلمت، فالختم ده مايتلغيش.', banned: 'الحساب ده موقوف. كلّم مطل ستوديو.', bad_request: 'فيه خانة محتاجة مراجعة.' };
const say = e => SAY[e] || SAY.busy;
let me, shop, timer;
const nav = kid => $('#nav').replaceChildren(kid), homeLink = () => el('a', { class: 'btn line', href: '/card' }, 'الرئيسية');
async function api(path, body) { const r = await call('o/' + path, body, await bearer().catch(() => '')); if (r.error === 'not_signed_in') { signIn(); return { error: 'not_signed_in' }; } return r; }

function signIn() { clearInterval(timer); nav(el('a', { class: 'btn line', href: '/card' }, 'رجوع')); const box = el('div', { class: 'auth' }); root.replaceChildren(el('section', { class: 'enter box' }, el('h1', {}, 'سجّل دخولك'), el('p', {}, 'اكتب إيميلك ونبعتلك كود تدخل بيه، وبعدها اعمل محلك وضيف زباينك.'), box)); mountAuth(box, load); }
async function load() {
  root.replaceChildren(el('p', { class: 'wait', role: 'status' }, 'ثانية…')); const r = await api('me');
  if (r.error === 'not_signed_in') return; if (r.error) return root.replaceChildren(el('section', { class: 'wait' }, el('p', {}, say(r.error)), el('button', { class: 'btn', onclick: load }, 'جرّب تاني')));
  me = r; const last = store.get('shop'); shop = r.shops.find(s => s.id === last) || r.shops[0]; const at = location.hash.slice(1); if (at) history.replaceState(history.state, '', location.pathname);
  if (!shop) return wizard(); if (at === 'new' && me.can_create) return wizard(() => board()); board();
  if (at === 'add') add(); else if (/^c\d{4,5}$/.test(at)) { const x = await api('person', { shop: shop.id, code: at.slice(1) }); x.error ? toast(say(x.error)) : person(x.card, x.token); }
}

// ===== the fields, shared by the first setup and by editing =====
const field = (label, input, hint) => el('div', { class: 'field' }, el('label', { for: input.id }, label), input, hint && el('small', {}, hint));
const text = (d, k, max, extra = {}) => el('input', { class: 'in', id: 'f-' + k, maxlength: max, autocomplete: 'off', value: d[k], ...extra });
const radios = (name, legend, items, now, pick) => el('fieldset', { class: 'pick' }, el('legend', {}, legend), items.map(([v, span]) => el('label', {}, el('input', { type: 'radio', name, value: v, checked: v === now, onchange: () => pick(v) }), span)));
function fields(d, see) { // each returns its part of the form and keeps d and the preview in step
  const up = (k, v) => { d[k] = v; see(); };
  return {
    name: () => { const i = text(d, 'name', 40, { placeholder: 'كافيه الركن', oninput: () => up('name', i.value) }); return field('اسم المحل', i); },
    kind: () => radios('kind', 'نوع المحل', Object.entries(KINDS).map(([k, [t]]) => [k, el('span', {}, t)]), d.kind, v => { if (!d.reward || Object.values(REWARDS).includes(d.reward)) d.reward = REWARDS[v]; d.stamp = KINDS[v][1]; up('kind', v); }),
    color: () => { const any = el('input', { type: 'color', value: d.color, 'aria-label': 'لون تاني', oninput: () => { root.querySelectorAll('[name=color]').forEach(r => r.checked = false); up('color', any.value); } }), f = radios('color', 'لون المحل', COLORS.map(c => [c, el('span', { class: 'sw', style: '--s:' + c, title: c })]), d.color, v => up('color', v)); f.append(el('span', { class: 'any', title: 'لون تاني' }, '+', any)); return f; },
    stamp: () => radios('stamp', 'شكل الختم', Object.entries(SHAPES).map(([k, [t]]) => { const s = html(shape(k), 'span', 'shp'); s.title = t; s.setAttribute('aria-label', t); return [k, s]; }), d.stamp, v => up('stamp', v)),
    logo: () => { const msg = el('small', { role: 'status' }), off = el('button', { class: 'btn quiet', type: 'button', hidden: !d.logo, onclick: () => { off.hidden = true; up('logo', ''); } }, 'شيل اللوجو'); const i = el('input', { type: 'file', accept: 'image/*', onchange: async () => { try { up('logo', await small(i.files[0])); off.hidden = false; msg.textContent = ''; } catch { msg.textContent = 'الصورة دي ما فتحتش. جرّب صورة PNG أو JPG.'; } i.value = ''; } }); return el('div', { class: 'field' }, el('span', {}, 'اللوجو (اختياري)'), el('div', { class: 'file' }, el('label', {}, i, el('span', { class: 'btn line' }, 'اختار صورة')), off), msg); },
    goal: () => { const out = el('output', {}, stampsWord(d.goal)), i = el('input', { type: 'range', id: 'f-goal', min: 4, max: 12, value: d.goal, oninput: () => { out.textContent = stampsWord(+i.value); up('goal', +i.value); } }); return el('div', { class: 'field' }, el('label', { for: 'f-goal' }, 'الكارت يكمل بعد كام ختم؟'), el('div', { class: 'goal' }, i, out)); },
    reward: () => { const i = text(d, 'reward', 50, { oninput: () => up('reward', i.value) }); return field('الهدية، بكلامك إنت', i, 'زي: قهوة مجانًا، أو غسلة قميصين هدية.'); },
  };
}
async function small(file) { // resized here, so the card opens fast on a weak connection
  const b = await createImageBitmap(file), s = Math.min(1, 200 / Math.max(b.width, b.height)), c = Object.assign(document.createElement('canvas'), { width: Math.max(1, b.width * s | 0), height: Math.max(1, b.height * s | 0) }); c.getContext('2d').drawImage(b, 0, 0, c.width, c.height);
  for (const [t, q] of [['image/png'], ['image/webp', .85], ['image/webp', .6]]) { const u = c.toDataURL(t, q); if (u.length < 88000) return u; }
  const j = c.toDataURL('image/jpeg', .7); if (j.length < 88000) return j; throw 0;
}
function preview(d) { const v = cardView({ name: '', color: d.color, stamp: d.stamp }), draw = () => { v.dress({ name: d.name || 'اسم المحل', color: d.color, stamp: d.stamp, logo: d.logo }); v.set({ no: 'see', stamps: Math.min(2, d.goal - 1), goal: d.goal, reward: d.reward || 'الهدية', status: 'active' }, { still: true }); }; draw(); return [v.root, draw]; }

// ===== first setup =====
const LAT = { ا: 'a', أ: 'a', إ: 'e', آ: 'a', ب: 'b', ت: 't', ث: 'th', ج: 'g', ح: 'h', خ: 'kh', د: 'd', ذ: 'z', ر: 'r', ز: 'z', س: 's', ش: 'sh', ص: 's', ض: 'd', ط: 't', ظ: 'z', ع: 'a', غ: 'gh', ف: 'f', ق: 'q', ك: 'k', ل: 'l', م: 'm', ن: 'n', ه: 'h', ة: 'a', و: 'o', ي: 'y', ى: 'a', ئ: 'e', ؤ: 'o', ء: '' };
const latin = s => [...s.toLowerCase()].map(c => LAT[c] ?? (/[a-z0-9]/.test(c) ? c : /\s|-|_/.test(c) ? '-' : '')).join('').replace(/-+/g, '-').replace(/^-|-$/g, '').slice(0, 26).replace(/-$/, '');
async function freeSlug(name) { const b = (latin(name) || 'shop').padEnd(3, 'x'); for (const s of [b, `${b}-2`, `${b}-${10 + Math.random() * 89 | 0}`, `${b}-${1000 + Math.random() * 8999 | 0}`]) { const r = await api('slug', { slug: s }); if (r.error) return r; if (r.free) return { slug: s }; } return { error: 'busy' }; }
function wizard(cancel) {
  clearInterval(timer); let d = { name: '', kind: 'cafe', color: COLORS[0], stamp: 'cup', logo: '', goal: 6, reward: REWARDS.cafe, slug: '' }; try { d = { ...d, ...JSON.parse(store.get('draft') || '{}') }; } catch {}
  const [card, draw] = preview(d), see = () => { draw(); store.set('draft', JSON.stringify(d)); }, f = fields(d, see), form = el('form', { novalidate: true }), msg = el('p', { class: 'msg', role: 'status' });
  const btn = el('button', { class: 'btn' }, 'اعمل المحل');
  form.append(el('h1', {}, 'اعمل محلك'), f.name(), f.kind(), f.goal(), f.reward(), msg, el('div', { class: 'go' }, btn)); nav(cancel ? el('button', { class: 'btn line', type: 'button', onclick: cancel }, 'رجوع') : homeLink());
  form.addEventListener('change', e => { if (e.target.name === 'kind') form.querySelector('#f-reward').value = d.reward; });
  const make = async () => {
    if (d.name.trim().length < 2) return 'bad_name'; if (d.reward.trim().length < 2) return 'bad_reward';
    if (!d.slug) { const s = await freeSlug(d.name); if (s.error) return s.error; d.slug = s.slug; }
    const r = await api('create', { ...d, tz: Intl.DateTimeFormat().resolvedOptions().timeZone }); if (r.error) { if (r.error === 'slug_taken') d.slug = ''; return r.error; }
    store.set('draft', null); me.shops.push(shop = r.shop); me.can_create = me.shops.length < 3; board(r.staff);
  };
  form.onsubmit = async e => { e.preventDefault(); btn.disabled = true; msg.textContent = 'ثانية…'; const x = await make(); btn.disabled = false; if (x) msg.textContent = say(x); };
  root.replaceChildren(el('div', { class: 'make wiz' }, form, el('div', { class: 'see', 'aria-hidden': 'true' }, card))); see(); scrollTo(0, 0);
}

const url = kind => `${HOME}/${kind}/${shop.slug}`, show = u => u.replace(/^https?:\/\//, '');
const copy = (t, done) => el('button', { class: 'btn line', type: 'button', onclick: async () => { try { await navigator.clipboard.writeText(t); toast(done); } catch { toast('المتصفح منع النسخ. دوس مطوّل على اللينك وانسخه.'); } } }, 'انسخ');
const pinBox = f => el('div', { class: 'pin' }, el('span', {}, 'كود الكاشير'), el('b', {}, f.pin), el('span', {}, 'اللي معاه الكود ده بس يقدر يختم. اكتبه دلوقتي، مش هيظهر تاني. لو ضاع، اعمل كود جديد من "كود الكاشير".'));
const printer = (kind, label, cls = 'btn') => { const b = el('button', { class: cls, type: 'button', onclick: async () => { b.disabled = true; b.textContent = 'بنجهّز الملف…'; try { await print(shop, kind); toast('الملف نزل على جهازك.'); } catch { toast('الملف ما اتعملش. جرّب تاني.'); } b.disabled = false; b.textContent = label; } }, label); return b; };
const prints = () => el('div', { class: 'go' }, printer('poster', 'بوستر A4 للحيطة'), printer('counter', 'كارت A5 للكاونتر', 'btn line'));
const cashierLink = () => el('li', {}, el('div', {}, el('b', {}, 'رابط الكاشير'), el('a', { href: url('s'), target: '_blank', dir: 'ltr' }, show(url('s')))), copy(url('s'), 'رابط الكاشير اتنسخ.'));
const links = () => el('ul', { class: 'lines' }, el('li', {}, el('div', {}, el('b', {}, 'رابط فتح كارت جديد'), el('a', { href: url('c'), target: '_blank', dir: 'ltr' }, show(url('c')))), copy(url('c'), 'لينك الكارت اتنسخ.')), cashierLink());
// ===== the board =====
const when = t => { const d = new Date(t), today = new Date().toDateString() === d.toDateString(); return d.toLocaleString('ar-EG-u-nu-latn', today ? { hour: 'numeric', minute: '2-digit' } : { day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit' }); };
// the shop: add a customer, or open one
const people = n => n === 1 ? 'زبون واحد' : n === 2 ? 'زبونين' : n <= 10 ? `${n} زباين` : `${n} زبون`;
function board(pin) {
  clearInterval(timer); nav(homeLink()); store.set('shop', shop.id); const paused = shop.status !== 'active', list = el('ul', { class: 'found' }), msg = el('p', { class: 'msg', role: 'status' }, 'ثانية…'); let wait, asked = 0, all = false;
  const rest = el('button', { class: 'btn line', type: 'button', hidden: true, onclick: () => { all = true; fill(); } });
  const q = el('input', { class: 'in', id: 'pq', type: 'search', placeholder: 'اكتب الاسم أو الكود', autocomplete: 'off', maxlength: 30, oninput: () => { clearTimeout(wait); wait = setTimeout(look, whole() ? 0 : 300); } }), find = el('div', { class: 'field', hidden: true }, el('label', { for: 'pq' }, 'دوّر على زبون بالاسم أو الكود'), q);
  let known = [], total = 0; const whole = () => known.length === total, plain = t => t.trim().toLowerCase().replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/\s+/g, ' ');
  const show = l => {
    const v = q.value.trim(), some = all || v ? l : l.slice(0, 12); rest.hidden = some.length === l.length; rest.textContent = `اعرض الباقي (${l.length - some.length})`; find.hidden = !total;
    count.textContent = total ? people(total) : ''; msg.textContent = l.length ? '' : v ? 'مفيش زبون بالاسم أو الكود ده.' : 'لسه مفيش زباين. دوس "ضيف زبون".'; list.replaceChildren(...some.map(c => personCard(shop, c, () => person(c))));
  };
  // a name in any part, a code from its first number. Past the first hundred customers the server looks too
  const look = async () => {
    const v = plain(q.value), d = digits(v), num = d && !/\p{L}/u.test(v), here = known.filter(c => num ? c.code.startsWith(d) : plain(c.name).includes(v)); asked++; if (!v || whole() || num && d.length < 4) return show(v ? here : known);
    const mine = asked, r = await api('people', { shop: shop.id, q: q.value }); if (mine !== asked || !list.isConnected) return; r.error ? msg.textContent = say(r.error) : show(r.list);
  };
  const fill = async () => { const mine = ++asked, r = await api('people', { shop: shop.id, q: '' }); if (mine !== asked || !list.isConnected) return; if (r.error) { msg.textContent = say(r.error); return; } known = r.list; total = r.total; look(); };
  const act = (t, f, why) => el('button', { type: 'button', onclick: f }, el('b', {}, t), why && el('small', {}, why)), count = el('p', { class: 'count' });
  root.replaceChildren(...[me.shops.length > 1 && el('div', { class: 'shops kinds' }, me.shops.map(s => el('button', { 'aria-pressed': String(s === shop), onclick: () => { shop = s; board(); } }, s.name))),
    el('header', { class: 'head' }, el('div', {}, el('h1', {}, shop.name), count), el('button', { class: 'btn deep', onclick: add }, '+ ضيف زبون')), shop.status === 'paused' && el('p', { class: 'state' }, 'المحل واقف: الزباين والكاشير مش هيقدروا يفتحوا. الأختام محفوظة.'), shop.status === 'suspended' && el('p', { class: 'state' }, SAY.suspended),
    pin?.pin && pinBox(pin), el('div', { class: 'desk2' }, el('section', { class: 'people' }, find, msg, list, rest), el('aside', {}, el('ul', { class: 'lines' }, cashierLink()),
    el('details', { class: 'fold', open: matchMedia('(min-width:900px)').matches }, el('summary', {}, 'إعدادات المحل'), el('div', { class: 'acts' }, act('كود الكاشير', () => staff(), 'اعمل كود جديد أو وقّفه'), act('سجل الأحداث', () => log(), 'مين عمل إيه وإمتى'), act('تعديل الكارت', edit, 'الاسم واللون والأختام والهدية'), act('اطبع كود المحل', paper, 'الزبون يمسحه ويفتح كارت'),
      shop.status !== 'suspended' && act(paused ? 'شغّل المحل' : 'وقّف المحل', async () => { if (!paused && !await ask({ title: 'توقّف المحل؟', text: 'الزباين والكاشير مش هيقدروا يفتحوا لحد ما تشغّله تاني. الأختام مش بتضيع.', yes: 'وقّف' })) return; const r = await api('pause', { shop: shop.id, on: !paused }); if (r.error) return toast(say(r.error)); swap(r.shop); board(); }, paused ? 'الكروت ترجع تشتغل' : 'الكروت تقف مؤقتًا والأختام محفوظة'), me.can_create && act('محل جديد', () => wizard(() => board())), me.admin && act('إدارة مطل', studio))))),
    el('div', { class: 'foot' }, el('bdi', {}, me.email), el('button', { class: 'txt', onclick: async () => { clearInterval(timer); await (await db()).auth.signOut({ scope: 'local' }).catch(() => {}); signIn(); } }, 'اخرج'))].filter(Boolean)); scrollTo(0, 0);
  fill(); board.fresh = () => { if (list.isConnected && !q.value) fill(); }; timer = setInterval(() => { if (!document.hidden) board.fresh(); }, 20000);
}
function add() {
  const name = el('input', { class: 'in', id: 'pn', maxlength: 30, autocomplete: 'off' }), msg = el('p', { class: 'msg', role: 'status' }), btn = el('button', { class: 'btn big deep' }, 'ضيف');
  page(el('form', { class: 'one box', novalidate: true, onsubmit: async e => { e.preventDefault(); if (name.value.trim().length < 2) { msg.textContent = say('bad_who'); return name.focus(); } btn.disabled = true; const r = await api('add', { shop: shop.id, name: name.value }); btn.disabled = false; if (r.error) { msg.textContent = say(r.error); return; } person(r.card, r.token); } },
    el('h1', {}, 'زبون جديد'), field('اسم الزبون', name), btn, msg)); name.focus();
}
// one customer: more, less, start over, and the link to send
async function person(card, token) {
  const n = el('p', { class: 'n', role: 'status' }), dots = el('div', { class: 'big-dots' }), gift = el('p', { class: 'sub' }), code = card.code, links = el('ul', { class: 'lines' }), qr = el('div', { class: 'made-qr' });
  const go = async (what, b) => { [plus, less, again].forEach(x => x.disabled = true); const r = await api('set', { shop: shop.id, code, do: what }); if (r.error) toast(say(r.error)); else card = r.card; draw(); };
  const plus = el('button', { class: 'btn big deep', onclick: () => go('add') }, 'زوّد ختم'), less = el('button', { class: 'btn line', onclick: () => go('take') }, 'شيل ختم');
  const again = el('button', { class: 'btn line', onclick: async () => { const full = card.status === 'complete'; if (await ask(full ? { title: 'سلّمت الهدية؟', text: card.reward, yes: 'أيوه، ابدأ من الأول', no: 'لسه' } : { title: 'تبدأ من الأول؟', text: `هيرجع صفر، والـ ${card.stamps} اللي معاه هيتشالوا.`, yes: 'ابدأ من الأول' })) go('fresh'); } });
  const draw = () => { const full = card.status === 'complete'; n.textContent = `${card.stamps} من ${card.goal}`; gift.textContent = (full ? 'الكارت كمل. الهدية: ' : 'الهدية: ') + card.reward; dots.replaceChildren(stamps(shop, card)); plus.hidden = full; again.textContent = full ? 'سلّم الهدية وابدأ من الأول' : 'ابدأ من الأول'; again.className = full ? 'btn big deep' : 'btn line'; plus.disabled = false; less.disabled = !card.stamps; again.disabled = !card.stamps; };
  draw(); page(el('div', { class: 'desk2 even' }, el('section', { class: 'one box' }, el('header', { class: 'head' }, el('h1', {}, el('bdi', {}, card.name || 'زبون من غير اسم')), el('p', { class: 'who-is' }, 'كوده ', el('b', {}, code))), dots, n, gift, plus, el('div', { class: 'two' }, less, again)), el('section', { class: 'box' }, links, qr, el('p', { class: 'sub' }, 'الزبون يمسح الصورة دي بموبايله، والكارت يفتح عنده.'))));
  if (!token) { const r = await api('person', { shop: shop.id, code }); if (r.error) return toast(say(r.error)); card = r.card; token = r.token; if (!links.isConnected) return; draw(); }
  const link = `${url('c')}#${token}`;
  links.replaceChildren(el('li', {}, el('div', {}, el('b', {}, 'رابط الزبون'), el('a', { href: link, target: '_blank' }, 'افتح كارت الزبون')), el('span', { class: 'shops', style: 'margin:0' }, copy(link, 'رابط الزبون اتنسخ.'), el('a', { class: 'btn line', target: '_blank', rel: 'noopener', href: 'https://wa.me/?text=' + encodeURIComponent(`كارتك في ${shop.name}، كودك ${code}:\n${link}`) }, 'واتساب'))), cashierLink());
  if (window.qrcode) qr.innerHTML = qrSvg(link);
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) board.fresh?.(); });
// ===== the log: who did what, this shop only =====
const DID = { stamp: e => stampsWord(e.count) + ' لـ ', undo: e => 'إلغاء ' + stampsWord(e.count) + ' من كارت ', reward: () => 'تسليم الهدية لـ ', new: () => 'كارت جديد لـ ', in: () => 'دخول صفحة الكاشير', out: () => 'خروج من صفحة الكاشير', shop: () => 'إنشاء المحل', edit: () => 'تعديل الكارت', code: () => 'كود كاشير جديد', stop: () => 'إيقاف كود الكاشير', start: () => 'تشغيل كود الكاشير', pause: () => 'إيقاف المحل', resume: () => 'تشغيل المحل', take: () => 'شال ختم من ', zero: () => 'بدأ من الأول لـ ' };
function line(e) {
  const more = [when(e.at), e.till && 'كاشير', e.kind === 'stamp' && (e.via === 'code' ? 'بالكود أو الاسم' : 'من موبايل الزبون'), e.undone && 'اتلغى', e.note].filter(Boolean).join('، ');
  return el('li', {}, el('div', { class: 'ev' }, el('span', { class: e.undone ? 'un' : '' }, el('b', {}, el('bdi', {}, e.who || 'مش معروف')), ': ', (DID[e.kind] || (() => e.kind))(e), e.card && [el('bdi', {}, e.customer || 'زبون من غير اسم'), ` (${e.card})`]), el('small', {}, more)));
}
async function log(who = '') {
  const box = el('div', { class: 'log' }), more = el('button', { class: 'btn line', hidden: true }, 'أقدم'), msg = el('p', { class: 'msg', role: 'status' }, 'ثانية…'), pick = el('select', { class: 'in', id: 'lw', onchange: () => log(pick.value) }, el('option', { value: '' }, 'كل الناس')); let last = null, day = '', ul;
  page(el('section', { class: 'box one-page' }, el('h1', {}, 'سجل الأحداث'), el('p', {}, 'مين عمل إيه وإمتى في ', el('bdi', {}, shop.name), '.'), el('div', { class: 'field' }, el('label', { for: 'lw' }, 'اعرض حركات'), pick), box, msg, more));
  const load = async () => {
    more.disabled = true; const r = await api('history', { shop: shop.id, before: last, who }); if (!box.isConnected) return; more.disabled = false; msg.textContent = r.error ? say(r.error) : ''; if (r.error) { more.hidden = false; more.textContent = 'جرّب تاني'; return; }
    more.textContent = 'أقدم'; if (last === null) { pick.append(...r.people.map(n => el('option', { value: n }, n))); pick.value = who; if (!r.events.length) msg.textContent = 'مفيش حركات لسه.'; }
    for (const e of r.events) { const d = new Date(e.at).toLocaleDateString('ar-EG-u-nu-latn', { weekday: 'long', day: 'numeric', month: 'long' }); if (d !== day) { day = d; box.append(el('h2', {}, d), ul = el('ul', { class: 'lines' })); } ul.append(line(e)); last = e.id; }
    more.hidden = r.events.length < 40;
  };
  more.onclick = load; load();
}
const swap = s => { me.shops[me.shops.findIndex(x => x.id === s.id)] = shop = s; };
// one place for the way back: the top bar. The phone's own back button does the same.
const home = () => shop ? board() : load(), back = () => el('button', { class: 'btn line', type: 'button', onclick: () => history.state?.in ? history.back() : home() }, 'رجوع');
addEventListener('popstate', () => { if (me) home(); });
function page(...kids) { clearInterval(timer); if (!history.state?.in) history.pushState({ in: 1 }, ''); nav(back()); root.replaceChildren(...kids); scrollTo(0, 0); }

function edit() {
  const d = { name: shop.name, kind: shop.kind, color: shop.color, stamp: shop.stamp, logo: shop.logo, goal: shop.goal, reward: shop.reward, cooldown: shop.cooldown, max: shop.max }, note = el('p', { class: 'state', hidden: true }, 'الكروت اللي بدأت هتكمل بالشروط القديمة. الجديد للكروت الجديدة بس.');
  const [card, draw] = preview(d), f = fields(d, () => { draw(); note.hidden = d.goal === shop.goal && d.reward.trim() === shop.reward; }), msg = el('p', { class: 'msg', role: 'status' }), btn = el('button', { class: 'btn' }, 'احفظ');
  const sel = (id, label, items, now, set, hint) => field(label, el('select', { class: 'in', id, onchange: e => set(+e.target.value) }, items.map(([v, t]) => el('option', { value: v, selected: v === now }, t))), hint);
  const waits = [[0, 'من غير انتظار'], [30, 'نص ساعة'], [60, 'ساعة'], [120, 'ساعتين'], [240, '4 ساعات'], [720, '12 ساعة'], [1440, 'يوم كامل']];
  page(el('div', { class: 'make' }, el('form', { novalidate: true, onsubmit: async e => { e.preventDefault(); btn.disabled = true; msg.textContent = ''; const r = await api('save', { shop: shop.id, ...d }); btn.disabled = false; if (r.error) { msg.textContent = say(r.error); return; } swap(r.shop); board(); toast('اتحفظ.'); } }, el('h1', {}, 'تعديل الكارت'), f.name(), f.kind(), f.color(), f.stamp(), f.logo(), f.goal(), f.reward(), note,
    sel('f-cool', 'أقل وقت بين ختم والتاني لنفس الكارت', waits, d.cooldown, v => d.cooldown = v), sel('f-max', 'أقصى أختام في المرة الواحدة', Array.from({ length: 12 }, (_, i) => [i + 1, stampsWord(i + 1)]), d.max, v => d.max = v, 'لو الزبون اشترى 3 قهوة، الكاشير يختار 3 قبل ما يختم.'), msg, el('div', { class: 'go' }, btn)), el('div', { class: 'see', 'aria-hidden': 'true' }, card)));
}
function staff(fresh) {
  const set = async (f, act) => { const r = await api('staff', { shop: shop.id, staff: f.id, do: act }); if (r.error) return toast(say(r.error)); f.status = r.staff.status; staff(r.staff.pin ? r.staff : null); if (act === 'stop') toast('الكود وقف، وأي حد فاتح الصفحة خرج.'); };
  page(el('section', { class: 'box one-page' }, el('h1', {}, 'كود الكاشير'), el('p', {}, 'كود واحد لكل اللي بيختموا في المحل، وكل واحد بيكتب اسمه لما يدخل. لو حد ساب الشغل أو الكود اتعرف، اعمل كود جديد والقديم يقف في ساعتها.'), fresh?.pin && pinBox(fresh),
    el('ul', { class: 'lines' }, shop.staff.map(f => el('li', {}, el('span', {}, f.status === 'stopped' ? 'الكود واقف، محدش يقدر يختم' : 'الكود شغال'), el('span', { class: 'shops', style: 'margin:0' }, el('button', { class: 'btn line', onclick: async () => { if (await ask({ title: 'تعمل كود جديد؟', text: 'الكود القديم هيقف، واللي فاتح الصفحة هيخرج منها.', yes: 'اعمل كود جديد' })) set(f, 'pin'); } }, 'كود جديد'), f.status === 'active' ? el('button', { class: 'btn line', onclick: async () => { if (await ask({ title: 'توقّف كود الكاشير؟', text: 'محدش هيقدر يختم لحد ما تشغّله تاني.', yes: 'وقّف' })) set(f, 'stop'); } }, 'وقّف') : el('button', { class: 'btn line', onclick: () => set(f, 'start') }, 'شغّل'))))),
    el('ul', { class: 'lines' }, cashierLink())));
}
const paper = () => page(el('section', { class: 'box one-page' }, el('h1', {}, 'اطبع الكود'), el('p', {}, 'الكود ده بيفتح كارت جديد بس. الختم بيطلع من صفحة الكاشير، فمحدش يقدر يختم لنفسه.'), prints(), links()));

// ===== the studio's own view =====
async function studio() {
  const auth = await bearer(), r = await call('a/info', {}, auth); if (r.error) return toast(say(r.error));
  const get = async day => { const x = await fetch(API + '/api/a/copy', { method: 'POST', headers: { 'content-type': 'application/json', authorization: await bearer() }, body: JSON.stringify({ day }) }).catch(() => null); if (!x?.ok) return toast('النسخة ما نزلتش. جرّب تاني.'); const a = el('a', { href: URL.createObjectURL(await x.blob()), download: `card-${day}.json` }); a.click(); };
  page(el('section', { class: 'box one-page wide' }, el('h1', {}, 'إدارة مطل لويلتي كارد'),
    el('div', {}, el('h2', {}, 'أخطاء آخر 30 يوم'), r.errors.length ? el('ul', { class: 'lines' }, r.errors.map(x => el('li', {}, el('bdi', { dir: 'ltr' }, `${x.place}: ${x.code}`), el('small', {}, `${x.n} مرة، آخرها ${when(x.at)}`)))) : el('p', {}, 'مفيش أخطاء.')),
    el('div', {}, el('h2', {}, 'المحلات'), el('ul', { class: 'lines' }, r.shops.map(s => el('li', {}, el('span', {}, el('bdi', {}, s.name), ` (${s.cards} كارت)`), el('button', { class: 'btn line', onclick: async () => { const on = s.status !== 'suspended'; if (!await ask({ title: `${on ? 'توقف' : 'تشغّل'} ${s.name}؟`, yes: on ? 'وقّف' : 'شغّل' })) return; await call('a/suspend', { slug: s.slug, on }, await bearer()); studio(); } }, s.status === 'suspended' ? 'شغّل' : 'وقّف'))))),
    el('div', {}, el('h2', {}, 'النسخ الاحتياطية'), el('p', {}, 'نسخة كل يوم، بتفضل 14 يوم.'), el('ul', { class: 'lines' }, r.copies.map(day => el('li', {}, el('bdi', {}, day), el('button', { class: 'btn line', onclick: () => get(day) }, 'نزّلها')))), el('div', { class: 'go' }, el('button', { class: 'btn', onclick: async () => { const x = await call('a/copy-now', {}, await bearer()); toast(x.day ? 'النسخة اتعملت.' : say(x.error)); studio(); } }, 'اعمل نسخة دلوقتي')))));
}
hasSession() ? load() : signIn();
