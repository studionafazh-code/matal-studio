import { BASE, HOME, API, KEY } from './base.js';
import { el } from './render.js';
import { NAME, WAIT, askFor, OPEN, WAYS } from './kefak-config.js';
import { sheets, recall, link, isAny, whereOf } from './kefak-form.js';
import { contact, cash, fmt } from './order.js';

// "كيفك" himself: the talk, the questions, the meals. The same one lives on the page of whoever came to eat, and beside any menu.
// at: null on the page, or { slug, name } beside a menu. on: place(s) when the place is known, shown() when meals arrive, talk() before a turn, mark(slip) to point at a meal in the menu beside
export async function mountTalk(root, { at = null, on = {} } = {}) {
const s = recall(at ? '?r=' + at.slug : undefined);
let tt; const toast = m => { let t = document.getElementById('toast'); if (!t) root.append(t = el('div', { id: 'toast', role: 'status', 'aria-live': 'polite' })); t.textContent = m; t.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => t.classList.remove('on'), 3200); };
const post = async (path, b) => { let r; try { r = await fetch(API + path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ...b, s: key }) }); } catch { return { error: 'net' }; } const j = await r.json().catch(() => ({ error: 'busy' })); if (Number.isInteger(j.s)) key = j.s; return j; };
let info = { zones: [] }, key = null, busy = 0, last = null, thinking = false;
const any = a => a[Math.random() * a.length | 0];
const SAY = { limited: ['دوّرت كتير ورا بعض', 'استنى عشر دقايق وجرّب تاني. اللي قولته لسه محفوظ.'], off: ['الخدمة متوقفة دلوقتي', 'هترجع قريب. لحد ما ترجع، افتح منيو المطعم اللي تحبه.'], net: ['مفيش إنترنت', 'راجع الاتصال وجرّب تاني.'], busy: ['ما عرفناش نوصل للمنيوهات', 'جرّب تاني كمان لحظة.'], incomplete: ['لسه ناقصنا حاجة', 'قولي إنتوا فين، وكام واحد، ومعاكم كام.'] };
const HELLO = ['يا أهلًا. شكلها معدتك اللي بعتتك.', 'أهلًا بالجعان.', 'نوّرت. سيب الحيرة عليا.', 'أخيرًا حد جه، كنت لسه بكلم التلاجة ومابتردش.', 'أهلًا يا صاحبي.'];
const INSIDE = [n => `حافظ منيو ${n} صم، ولسه ماكلتش منه لقمة. قولي نفسك في إيه وأنا أختارلك.`, n => `نوّرت منيو ${n}. جاي عارف إنت عايز إيه، ولا نحتار سوا؟`, n => `أهلًا بالجعان. قولي معاك كام ونفسك في إيه، وسيب منيو ${n} عليا.`, n => `إنت قدام منيو ${n} وأنا جنبك. ابدأ إنت: جعان عادي ولا جعان جد؟`];

/* ---------- what is known so far ---------- */
// what was picked in a sheet is said in the talk like any other answer, and the next step follows by itself
const TOLD = { place: () => whereOf(s), people: () => s.people === 1 ? 'لوحدي' : `إحنا ${s.people}`, budget: () => `معا${s.people === 1 ? 'يا' : 'نا'} ${fmt(s.budget)}`, allergy: () => s.allergy.length ? `عندنا حساسية من ${s.allergy.join(' و')}` : 'مفيش حساسية' };
const say = sheets(s, { zones: () => info.zones || [], changed: k => { if (thinking) return; stale(); if (k === 'place') on.place?.(s); send(TOLD[k](), true); } });
const note = el('p', { class: 'only-n' }), ask = k => askFor(k, s.people, s.service);
function stale() { if (last) last.node.classList.add('old'); store(); }

/* ---------- the talk ---------- */
const talk = el('div', { class: 'talk', role: 'log', 'aria-live': 'polite', 'aria-label': 'الكلام' }), chips = el('div', { class: 'chips' }), lines = [];
const box = el('textarea', { rows: 1, maxlength: 300, id: 'say', placeholder: 'اكتب أي حاجة…', enterkeyhint: 'send', oninput: () => grow(), onkeydown: e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); send(box.value); } } });
const grow = () => { box.style.height = '48px'; box.style.height = Math.min(140, box.scrollHeight) + 'px'; };
const sendB = el('button', { type: 'submit', 'aria-label': 'ابعت' }); sendB.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20V4M5 11l7-7 7 7"/></svg>';
const dock = el('div', { class: 'dock' }, chips, el('small', {}, 'ذكاء اصطناعي وممكن يغلط. مش بنحفظ كلامك عندنا.'), el('form', { class: 'write', onsubmit: e => { e.preventDefault(); send(box.value); } }, el('label', { class: 'sr', for: 'say' }, 'اكتب رسالتك'), box, sendB));
// after the meals the box steps aside until it is touched
const mini = on => { dock.classList.toggle('mini', on); box.placeholder = on ? 'اكتب تعديل…' : 'اكتب أي حاجة…'; if (on) box.style.height = ''; };
box.addEventListener('focus', () => { mini(false); grow(); }); box.addEventListener('blur', () => { if (!box.value && last?.data?.slips?.length && !last.node.classList.contains('old')) mini(true); });
const bubble = (text, me) => el('p', { class: 'say-b ' + (me ? 'me' : 'it') }, el('span', { class: 'sr' }, me ? 'إنت: ' : 'كيفك: '), text);
// the talk scrolls inside its own box: to the end, or to the head of something taller than the box
const down = (n, head) => requestAnimationFrame(() => { const r = n.getBoundingClientRect(), b = talk.getBoundingClientRect(); talk.scrollTo({ top: talk.scrollTop + (head || r.height > b.height - 24 ? r.top - b.top - 8 : r.bottom - b.bottom + 16) }); });
const add = n => { talk.append(n); down(n); return n; };
function line(text, me, keepIt = true) { lines.push({ me: !!me, text }); if (keepIt) store(); const b = bubble(text, me); if (lines.length === 1) talk.append(b); else add(b); return b; }
// a button is a line to say, something to change in the order, or somewhere to go
const ACT = { allergy: () => say.open.allergy(), place: () => say.open.place(), people: () => say.open.people(), budget: () => say.open.budget(), share: () => share(HOME + '/matam', 'مطل منيو', 'اعمل منيو لمطعمك ببلاش، وخلّي الزباين تلاقي أكلك.'), demo: () => { location.href = link({ ...s, r: 'demo' }); }, all: () => at ? scope(null) : location.href = link({ ...s, r: null }), list: () => list(), send: c => shareMeal(c) };
function tap(c) {
  if (typeof c === 'string') return send(c); if (c.act) return ACT[c.act](c);
  if (thinking) return; if (c.line !== false) line(c.t, true);
  if (c.set.zone) Object.assign(s, { also: null, far: false, just: false }); Object.assign(s, c.set); if (last) last.node.classList.add('old'); store(); offer([]);
  if (c.go) return say.ready() ? run() : next(); if (c.set.zone) on.place?.(s); send(c.t, true, c.line !== false);
}
const pill = (c, cls = 'chp') => el('button', { class: cls, type: 'button', onclick: () => tap(c) }, typeof c === 'string' ? c : c.t), offer = a => chips.replaceChildren(...a.filter(Boolean).map(c => pill(c)));
const PICK = { place: [{ t: 'اختار المنطقة', act: 'place' }, { t: 'أي مكان', set: { zone: '*' } }], people: ['لوحدي', 'إحنا اتنين', { t: 'اختار العدد', act: 'people' }], budget: [{ t: 'اكتب الميزانية', act: 'budget' }] };
// the next missing piece in its order, or the search
const quick = k => k === 'people' ? [1, 2, 3, 4].map(n => ({ t: n === 1 ? 'لوحدي' : n === 2 ? 'اتنين' : String(n), set: { people: n } })).concat(PICK.people.at(-1)) : k === 'budget' ? [200, 300, 500, 800].map(n => ({ t: String(n), set: { budget: n } })).concat(PICK.budget) : PICK.place;
function next() { const k = say.lack(); if (!k) return run(); line(ask(k)); offer(quick(k)); }
// the visit stays in this tab only, so coming back from a menu finds it. With an allergy in it, not even there.
const TAB = KEY + (at ? 'side' : 'talk');
function store() { try { if (s.allergy.length || lines.some(l => /حساسي|تحسس/.test(l.text))) return sessionStorage.removeItem(TAB); sessionStorage[TAB] = JSON.stringify({ r: s.r, home: at?.slug, at: location.search, lines: lines.slice(-30), s: { people: s.people, budget: s.budget, zone: s.zone, also: s.also, far: s.far, just: s.just, want: s.want, avoid: s.avoid, service: s.service, skip: s.skip }, last: last?.data?.slips?.length || last?.data?.unknown?.length ? last.data : null }); } catch {} }

// told: a button or a sheet already changed what is known, so the same questions follow by themselves if the AI is away
async function send(text, told, said) {
  text = text.replace(/\s+/g, ' ').trim(); if (!text || thinking) return;
  on.talk?.(); thinking = true; sendB.disabled = true; box.value = ''; grow(); offer([]); if (!said) line(text, true);
  const wait = add(el('p', { class: 'say-b it', role: 'status' }, el('span', { class: 'sr' }, 'بيكتب'), el('span', { class: 'dots', 'aria-hidden': 'true' }, el('i'), el('i'), el('i'))));
  const r = await post('/api/chat', { chat: lines.slice(-14), state: { people: s.people, budget: s.budget, zone: s.zone || undefined, also: s.also || undefined, want: s.want, avoid: s.avoid, allergy: s.allergy, service: s.service }, r: s.r || undefined, only: info.menu?.name, shown: (last?.data?.slips || []).map(x => ({ restaurant: x.restaurant, items: x.items.map(i => `${i.qty} ${i.name}`), total: x.total, where: x.where, map: x.map })) });
  wait.remove(); thinking = false; sendB.disabled = false;
  if (r.error) {
    if (r.error === 'net') { line('النت فصل عندك. راجعه وابعتها تاني.', false, false); lines.pop(); box.value = text; return; }
    if (r.error === 'off') { line(SAY.off.join('. '), false, false); lines.pop(); return; }
    // no talk now, but the choosing itself needs no AI: the same questions, answered with buttons
    line(r.error === 'limited' ? 'اتكلمنا كتير، ومحتاج عشر دقايق راحة من الكلام. بس لسه بعرف أختار.' : 'مش عارف أدردش دلوقتي، بس لسه بعرف أختار.', false, false); lines.pop();
    if (say.lack()) next(); else offer([{ t: 'اختارلنا', set: {}, go: true, line: false }]); return;
  }
  if (r.set.zone && r.set.zone !== s.zone) Object.assign(s, { also: null, far: false, just: false });
  Object.assign(s, r.set); if (r.skip) { const x = last?.data?.slips.find(x => x.restaurant === r.skip); if (x && !s.skip.includes(x.slug)) s.skip.push(x.slug); }
  if (Object.keys(r.set).length) { if (r.set.zone) on.place?.(s); if (last) last.node.classList.add('old'); }
  if (r.meals) { const b = line(r.reply); show({ ...r.meals, chips: r.chips, free: true }); return down(b, true); } // what he says is read first, the card is under it
  if (r.do === 'search') return run();
  if (told && r.plain) return next();
  const k = r.plain && r.do === 'talk' && r.chips.length < 2 && say.lack(); // without the AI, the quick answers are offered too
  line(r.reply); offer(k ? [...quick(k), ...r.chips.filter(c => c.act === 'place' && k !== 'place')] : r.chips); if (r.do === 'menus') await list(r.name);
  if (matchMedia('(hover:hover)').matches) box.focus({ preventScroll: true });
}
// beside a menu: look in this menu only, or in every restaurant
function scope(slug) {
  if (thinking || s.r === slug) return; s.r = slug; s.skip = []; Object.assign(s, { far: false, just: false }); if (last) last.node.classList.add('old');
  line(slug ? `رجعنا لمنيو ${at.name}.` : 'تمام، هدوّر في كل المطاعم.'); on.scope?.(slug); next();
}
async function list(name) {
  const r = await post('/api/menus', { zone: s.zone || '*', also: s.also || undefined, name }), n = el('div', { class: 'res' });
  if (r.error) { const [h, p] = SAY[r.error] || SAY.busy; n.append(el('div', { class: 'none' }, el('h2', {}, h), el('p', {}, p))); }
  else if (!r.menus.length) { line(r.say); return offer(r.chips || []); }
  else n.append(...[r.missed && el('p', { class: 'say-b it' }, `«${name}» مش عندنا لسه، بس دول الموجودين عندنا.`), el('div', { class: 'lists' }, r.menus.map(m => el('a', { href: `${BASE}/m/${m.slug}` }, el('strong', {}, m.name), el('span', {}, m.where), el('u', {}, 'افتح المنيو'))))].filter(Boolean));
  add(n);
}

const button = (t, fn, cls = 'btn line') => el('button', { class: cls, type: 'button', onclick: fn }, t);
const redo = (change, msg) => () => { change(); if (msg) toast(msg); run(); };
const share = async (url, title, text) => { try { if (navigator.share) return await navigator.share({ title, text, url }); } catch (e) { if (e.name === 'AbortError') return; } try { await navigator.clipboard.writeText(url); toast('اللينك اتنسخ'); } catch { prompt('انسخ اللينك:', url); } };
const shareMeal = () => share(new URL(link(s, { go: 1 }), HOME).href, NAME, 'بص الأكل ده:');

function slip(x, i, { demo, cur }) {
  const ROLE = { best: 'الأنسب ليكم', cheaper: 'أوفر', other: 'من مطعم تاني', also: 'اختيار كمان' }, none = x.role === 'unknown', here = at?.slug === x.slug, menu = `${BASE}/m/${x.slug}?i=${x.items.map(t => `${t.id}*${t.qty}`).join()}&k=1`, call = contact({ ...x, ask: none }, cur);
  // a drink or a dessert is the person's own choice: one tap adds it and the total follows
  const more = t => { x.items.push(t); x.total = Math.round((x.total + t.line) * 1000) / 1000; x.left = Math.round((x.left - t.line) * 1000) / 1000; x.each = Math.ceil(x.total / s.people); x.adds = x.adds.filter(a => a !== t && a.line <= x.left); const n = slip(x, i, { demo, cur }); n.style.animation = 'none'; node.replaceWith(n); store(); };
  const node = el('article', { class: 'slip' + (i ? '' : ' first') + (none ? ' lost' : ''), style: `--d:${i * 90}ms` }, el('div', { class: 'sheet' },
    !none && el('p', { class: 'role' }, x.role === 'best' && !(s.people > 1) ? 'الأنسب ليك' : ROLE[x.role], demo && el('b', { class: 'try-b' }, 'تجريبي')), el('h3', {}, x.restaurant), none ? el('p', { class: 'where ask-w' }, 'اسأله على المكان قبل ما تتحرك') : x.where && el('p', { class: 'where' + (isAny(s) ? ' big' : '') }, x.where),
    el('ul', {}, x.items.map(t => el('li', {}, el('span', { class: 'q' }, `${t.qty} ×`), el('span', { class: 'n' }, t.name), el('i', { 'aria-hidden': 'true' }), el('span', { class: 'p' }, fmt(t.line))))),
    x.adds?.length > 0 && el('div', { class: 'adds' }, x.adds.map(t => el('button', { class: 'chp', type: 'button', onclick: () => more(t) }, `زوّد ${t.qty} ${t.name} بـ${fmt(t.line)}`))),
    el('dl', {}, el('div', { class: 'sum' }, el('dt', {}, 'الإجمالي'), el('dd', {}, cash(x.total, cur))), s.people > 1 && el('div', {}, el('dt', {}, 'للفرد'), el('dd', {}, fmt(x.each))), x.left !== null && el('div', {}, el('dt', {}, 'فاضل معاك'), el('dd', {}, fmt(x.left))), el('div', {}, el('dt', {}, 'يكفّي'), el('dd', {}, x.est ? `${x.serves} تقريبًا` : x.serves))),
    x.why && el('p', { class: 'why' }, x.why),
    el('div', { class: 'acts' }, call && el('a', { class: 'btn', href: call.href, ...(call.out && { target: '_blank', rel: 'noopener noreferrer' }) }, call.t), here ? el('button', { class: call ? 'btn line' : 'btn', type: 'button', onclick: () => on.mark?.(x) }, 'علّمها في المنيو') : el('a', { class: call ? 'btn line' : 'btn', href: menu }, 'افتح المنيو'))));
  return node;
}

const echo = () => `${s.people} ومعا${s.people === 1 ? 'ك' : 'كم'} ${fmt(s.budget)}${s.r ? '' : ` في ${whereOf(s)}`}. ${WAIT}`;
async function run() {
  if (!say.ready()) return next();
  const me = ++busy; if (!at) history.replaceState(null, '', link(s)); on.talk?.(); if (s.zone) on.place?.(s); offer([]); if (last) last.node.classList.add('old');
  const wait = add(el('p', { class: 'say-b it', role: 'status' }, echo() + ' ', el('span', { class: 'dots', 'aria-hidden': 'true' }, el('i'), el('i'), el('i'))));
  const r = await post('/api/pick', { people: s.people, budget: s.budget, zone: s.r ? undefined : s.zone, also: s.also || undefined, far: s.far, just: s.just, r: s.r || undefined, want: s.want, avoid: s.avoid, allergy: s.allergy, spicy_max: s.spicy_max, service: s.service, skip: s.skip });
  wait.remove(); if (me !== busy) return; // a newer search is already on its way
  if (r.say) line(r.say); show(r);
}
function show(r, back) {
  const node = el('section', { class: 'res', 'aria-label': 'الأكلات', tabindex: -1 }); if (last) last.node.classList.add('old'); last = { data: r, node };
  if (r.error) { const [h, p] = SAY[r.error] || SAY.busy; node.append(el('div', { class: 'none' }, el('h2', {}, h), el('p', {}, p))); last.data = null; add(node); return offer([{ t: 'جرّب تاني', set: {}, go: true, line: false }]); }
  const kids = [], lost = r.unknown || [], o = { demo: r.demo, cur: r.cur };
  if (r.demo) kids.push(el('p', { class: 'demo-n' }, 'دي تجربة على مطعم تجريبي. الأصناف والأسعار للعرض بس.'));
  if (r.allergy && (r.slips.length || lost.length)) kids.push(el('p', { class: 'warn', role: 'note' }, `طلبت من غير: ${s.allergy.join('، ') || 'مكوّن معيّن'}. المكونات دي كاتبها المطعم، وممكن تكون ناقصة أو الأكل اتلامس مع المكوّن ده. لازم تتأكد من المطعم بنفسك قبل ما تاكل.`));
  if (r.slips.length) {
    const top = r.slips[0], t = r.slips.map(x => x.tag).find(x => x && !s.avoid.includes(x));
    kids.push(el('h2', { class: 'sr' }, 'الأكلات اللي اخترناها'));
    if (s.skip.length) kids.push(el('p', { class: 'skip' }, 'شايلين المطاعم اللي غيّرتها. ', el('button', { class: 'txt', type: 'button', onclick: redo(() => { s.skip = []; }) }, 'رجّعها')));
    kids.push(el('div', { class: `slips n${r.slips.length}` }, el('div', { class: 'col' }, slip(top, 0, o)), r.slips.length > 1 && el('div', { class: 'col' }, r.slips.slice(1).map((x, i) => slip(x, i + 1, o)))));
    const less = Math.max(1, Math.floor(Math.min(...r.slips.map(x => x.total)) * .9 / 5) * 5 || Math.floor(top.total * .8));
    offer(r.free ? [...r.chips, { t: 'حد عنده حساسية', act: 'allergy' }, !s.r && { t: 'غيّر المكان', act: 'place' }] : [{ t: 'أرخص شوية', set: { budget: less }, go: true }, !s.r && !s.service && { t: 'توصيل بس', set: { service: 'delivery' }, go: true }, !s.r && { t: 'غيّر المطعم', set: { skip: [...s.skip, top.slug] }, go: true }, t && { t: `من غير ${t}`, set: { avoid: [...s.avoid, t] }, go: true }, ...(r.chips || []), !s.r && !r.chips?.some(c => c.act === 'place') && { t: 'غيّر المكان', act: 'place' }, { t: 'حد عنده حساسية', act: 'allergy' }, s.people < 50 && { t: 'أكل أكتر', set: { people: s.people + 1 }, go: true }, { t: 'شارك الاختيار', act: 'send' }]);
  } else if (r.chips?.length) kids.push(el('div', { class: 'acts fix' }, r.chips.map((c, i) => pill(c, i ? 'btn line' : 'btn'))));
  if (lost.length) kids.push(el('section', { class: 'lost-s' }, el('h3', {}, 'أكلهم مناسب، بس ماكتبوش مكانهم'), el('div', { class: 'lost-g' }, lost.map((x, i) => slip(x, i + 1, o)))));
  if (r.near?.length) kids.push(el('div', { class: 'near' }, el('h3', {}, 'أصناف قريبة من طلبك، والمطعم ماكتبش كل بياناتها'), el('ul', {}, r.near.map(x => el('li', {}, el('a', { href: `${BASE}/m/${x.slug}?i=${x.id}` }, x.name), ` من ${x.restaurant}`)))));
  if (!kids.length) return store();
  node.append(...kids); if (innerWidth <= 760) box.blur(); mini(r.slips.length > 0 && document.activeElement !== box); talk.append(node); store();
  const first = node.querySelector('.slip.first'); on.shown?.(back); down(first && !r.allergy && !r.demo ? first : node, true);
}

  try { const r = await fetch(API + '/api/kefak' + (s.r ? '?r=' + s.r : '')); info = r.ok ? await r.json() : info; } catch {}
  const api = { s, scope, box }, off = info.on === false;
  if (off) { root.replaceChildren(el('div', { class: 'none' }, el('h2', {}, SAY.off[0]), el('p', {}, SAY.off[1]))); return { ...api, off }; }
  if (s.r && info.menu === null) { s.r = null; note.textContent = 'المنيو ده مش متاح للاختيار دلوقتي، فهندوّر في كل المطاعم.'; }
  else if (s.r && !at) note.replaceChildren(s.r === 'demo' ? 'مطعم تجريبي للتجربة بس. ' : 'الاختيار من المنيو ده بس. ', el('a', { href: link({ ...s, r: null }) }, 'دوّر في كل المطاعم'));
  let old = null; try { old = JSON.parse(sessionStorage[TAB]); } catch {}
  const fresh = at ? old?.home !== at.slug : (location.search && location.search !== old?.at) || old?.r !== s.r;
  root.replaceChildren(...[note.textContent && note, talk, dock].filter(Boolean));
  if (old?.lines?.length && !fresh) { s.r = old.r; Object.assign(s, old.s); on.scope?.(s.r); lines.push(...old.lines); talk.append(...lines.map(l => bubble(l.text, l.me))); if (old.last) show(old.last, true); else if (say.lack()) offer(PICK[say.lack()]); if (s.zone) on.place?.(s); talk.scrollTop = 1e6; }
  else if (say.ready()) run(); // everything came with the link
  else if (s.people || s.budget) { const k = say.lack(); line([s.people && (s.people === 1 ? 'لوحدك' : `إنتوا ${s.people}`), s.budget && `معاكم ${fmt(s.budget)}`].filter(Boolean).join(' و') + '. ' + ask(k), false, false); offer(PICK[k]); }
  else if (s.r) { line(any(INSIDE)(at?.name || info.menu?.name || 'المطعم ده'), false, false); offer(['محتار، اختارلي إنت', 'أحسن حاجة عندكم إيه؟', 'معايا 200 بس']); }
  else { line(`${any(HELLO)} ${OPEN}`, false, false); offer(WAYS); }
  return api;
}
