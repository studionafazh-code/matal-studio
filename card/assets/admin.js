// The studio's panel at /card/admin: every shop, client, customer and move. The server checks who is asking on each call; this page only shows.
import { API } from './config.js';
import { el, $, ask, toast, personCard, digits } from './kit.js';
import { field } from './desk.js';
import { bearer } from './auth.js';

const people = n => !n ? 'لسه من غير زباين' : n === 1 ? 'زبون واحد' : n === 2 ? 'زبونين' : n > 2 && n <= 10 ? `${n} زباين` : `${n} زبون`;
const shops = n => n === 1 ? 'محل واحد' : n === 2 ? 'محلين' : n > 2 && n <= 10 ? `${n} محلات` : `${n} محل`;
const plain = s => String(s).toLowerCase().replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').trim();
const chip = (t, bad) => el('span', { class: 'chip' + (bad ? ' bad' : '') }, t);

export function studio({ mine, say, line, when, top, home, api, open, key }) {
  const TABS = [['shops', 'المحلات', shopsPage], ['clients', 'العملاء', clientsPage], ['people', 'الزباين', peoplePage], ['log', 'الحركات', logPage], ['system', 'النظام', systemPage]];
  const tabs = el('nav', { class: 'tabs', 'aria-label': 'أقسام الإدارة', hidden: true }, TABS.map(([id, t]) => el('button', { type: 'button', 'data-at': id, onclick: () => { if (at() === id) route(); else location.hash = id; } }, t))); $('#nav').before(tabs);
  const at = () => location.hash.slice(1).split('/')[0]; let turn = 0;
  addEventListener('hashchange', () => key() && route());
  const shut = () => { turn++; tabs.hidden = true; }; // the code page

  // #shops, #clients, #people, #log, #system, or #s/<shop>/<customer>
  async function route() {
    const mark = ++turn, [name, id, code] = location.hash.slice(1).split('/'), tab = TABS.find(t => t[0] === name) || TABS[0], inside = name === 's' && id;
    const show = (...kids) => { mine.quiet(...kids); top(home()); }; tabs.hidden = !!inside; show(el('p', { class: 'wait', role: 'status' }, 'ثانية…'));
    if (!inside) { tabs.hidden = false; tabs.querySelectorAll('button').forEach(b => b.dataset.at === tab[0] ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current')); }
    const r = inside ? await api('shop', { shop: id }) : /^(shops|clients|system)$/.test(tab[0]) ? await api('info') : {}; if (mark !== turn || /^(not_signed_in|locked)$/.test(r.error)) { if (mark === turn && r.error) tabs.hidden = true; return; }
    if (r.error) return show(el('section', { class: 'wait' }, el('p', {}, say(r.error)), el('button', { class: 'btn', onclick: () => route() }, 'جرّب تاني'), inside && el('a', { class: 'btn line', href: '#shops' }, 'الإدارة')));
    if (inside) return open(r, /^\d{4,5}$/.test(code || '') && code);
    show(...[tab[2](r)].flat().filter(Boolean));
  }
  const go = async (path, body, done) => { const r = await api(path, body); if (r.error) return toast(say(r.error)); toast(done); route(); };
  const btn = (t, f, cls = 'btn line') => el('button', { class: cls, type: 'button', onclick: async e => { const b = e.currentTarget; b.disabled = true; await f(); b.disabled = false; } }, t);
  const head = (t, n) => el('header', { class: 'head' }, el('div', {}, el('h1', {}, t), n && el('p', { class: 'count' }, n)));
  // a list with one box to search it
  function list(rows, words, row, hint, none) {
    const ul = el('ul', { class: 'lines adm' }), msg = el('p', { class: 'msg', role: 'status' }), q = el('input', { class: 'in', type: 'search', id: 'aq', placeholder: hint, autocomplete: 'off', oninput: () => draw() });
    const draw = () => { const v = plain(q.value), l = rows.filter(x => plain(words(x)).includes(v)); ul.hidden = !l.length; ul.replaceChildren(...l.map(row)); msg.textContent = l.length ? '' : rows.length ? 'مفيش حاجة بالكلام ده.' : none; };
    draw(); return el('section', { class: 'people' }, el('div', { class: 'field' }, el('label', { for: 'aq' }, 'دوّر'), q), msg, ul);
  }

  function shopsPage(d) {
    const live = d.shops.filter(s => !s.gone), gone = d.shops.filter(s => s.gone), off = new Set(d.clients.filter(c => c.blocked).map(c => c.id));
    return [head('إدارة مطل لويلتي كارد'), el('dl', { class: 'nums' }, [['محلات شغالة', d.totals.shops], ['زباين', d.totals.cards], ['أختام النهارده', d.totals.today]].map(([t, n]) => el('div', {}, el('dt', {}, t), el('dd', {}, String(n))))),
      list(live, s => [s.name, s.email, s.slug].join(' '), s => el('li', {}, el('div', {}, el('span', {}, el('b', {}, el('bdi', {}, s.name)), s.mine && chip('محلك انت'), off.has(s.owner) ? chip('صاحبه موقوف', true) : s.status === 'suspended' ? chip('موقوف', true) : s.status === 'paused' && chip('صاحبه موقّفه')),
        el('small', {}, el('bdi', {}, s.email)), el('small', {}, [people(s.cards), s.gifts > 0 && `هدايا اتسلمت: ${s.gifts}`, s.last && `آخر حركة ${when(s.last)}`].filter(Boolean).join('، '))),
        el('div', { class: 'do' }, el('a', { class: 'btn', href: '#s/' + s.id }, 'افتح'), !off.has(s.owner) && (s.status === 'suspended' ? btn('شغّله', () => go('do', { shop: s.id, do: 'start' }, 'المحل رجع يشتغل.')) : btn('وقّفه', () => stop(s))), btn('امسحه', () => remove(s), 'txt bad'))), 'اسم المحل أو إيميل صاحبه', 'لسه مفيش محلات.'),
      gone.length > 0 && el('section', { class: 'people' }, el('h2', {}, 'محلات اتمسحت'), el('ul', { class: 'lines adm' }, gone.map(s => el('li', {}, el('div', {}, el('b', {}, el('bdi', {}, s.name)), el('small', {}, el('bdi', {}, s.email), `، ${people(s.cards)}، اتمسح ${when(s.gone)}`)), !off.has(s.owner) && btn('رجّعه', () => go('do', { shop: s.id, do: 'back' }, 'المحل رجع بكل زباينه.'))))))];
  }
  async function stop(s) {
    const why = el('input', { class: 'in', id: 'why', maxlength: 200, autocomplete: 'off' });
    if (await ask({ title: `توقّف ${s.name}؟`, text: 'الزباين والكاشير مش هيقدروا يفتحوا، وصاحبه مش هيقدر يشغّله. الأختام محفوظة.', body: field('السبب (اختياري)', why, 'هيظهر لصاحب المحل في سجل الأحداث.'), yes: 'وقّفه' })) await go('do', { shop: s.id, do: 'stop', why: why.value }, 'المحل وقف.');
  }
  async function remove(s) { if (await ask({ title: `تمسح ${s.name}؟`, text: `هيختفي من عند صاحبه وكل الكروت هتقف (${people(s.cards)}). تقدر ترجّعه بكل حاجة من آخر الصفحة دي.`, yes: 'امسح المحل' })) await go('do', { shop: s.id, do: 'remove' }, 'المحل اتمسح.'); }

  function clientsPage(d) { return [head('العملاء', 'أصحاب المحلات'), list(d.clients, c => c.email, c => el('li', {}, el('div', {}, el('span', {}, el('b', {}, el('bdi', {}, c.email)), c.mine ? chip('انت') : c.admin && chip('أدمن'), c.blocked && chip('موقوف', true), c.menu_blocked && chip('محظور من مطل منيو', true)),
    el('small', {}, `${c.shops ? shops(c.shops) : 'من غير محلات'} من ${c.max}، ${people(c.cards)}`), el('small', {}, `سجّل ${when(c.created_at)}، آخر دخول ${c.last ? when(c.last) : 'لسه'}`)),
    el('div', { class: 'do' }, c.shops > 0 && btn('محلاته', async () => { location.hash = 'shops'; for (let i = 0; i < 60 && !document.querySelector('.nums'); i++) await new Promise(r => setTimeout(r, 100)); const q = $('#aq'); if (q) { q.value = c.email; q.dispatchEvent(new Event('input')); } }), btn('عدد المحلات', () => limit(c)),
      !c.mine && !c.admin && (c.blocked ? btn('شغّله', () => go('client', { owner: c.id, do: 'start' }, 'العميل رجع، ومحلاته رجعت زي ما كانت.')) : btn('وقّفه', () => block(c), 'txt bad')))), 'إيميل العميل', 'لسه مفيش عملاء.')]; }
  async function limit(c) {
    const n = el('input', { class: 'in', id: 'mx', inputmode: 'numeric', maxlength: 2, value: String(c.max) }); if (!await ask({ title: 'كام محل للعميل ده؟', text: c.email, body: field('أقصى عدد محلات', n, 'من 0 لـ 50. لو أقل من اللي عنده، محلاته هتفضل بس مش هيضيف جديد.'), yes: 'احفظ' })) return;
    const v = digits(n.value); if (!v || +v > 50) return toast('اكتب رقم من 0 لـ 50.'); await go('client', { owner: c.id, do: 'limit', max: +v }, 'اتحفظ.');
  }
  async function block(c) { if (await ask({ title: 'توقّف العميل ده؟', text: `${c.email} مش هيقدر يدخل، وكل محلاته هتقف عند الزباين والكاشير. مفيش حاجة بتتمسح، وتقدر ترجّعه في أي وقت. حسابه في مطل منيو مش بيتأثر.`, yes: 'وقّف العميل' })) await go('client', { owner: c.id, do: 'stop' }, 'العميل وقف.'); }

  function peoplePage() {
    const ul = el('ul', { class: 'found' }), count = el('p', { class: 'count' }), msg = el('p', { class: 'msg', role: 'status' }, 'ثانية…'); let wait, asked = 0;
    const q = el('input', { class: 'in', id: 'aq', type: 'search', placeholder: 'اسم الزبون أو كوده', autocomplete: 'off', maxlength: 30, oninput: () => { clearTimeout(wait); wait = setTimeout(look, 300); } });
    const look = async () => {
      const mark = ++asked, r = await api('people', { q: q.value }); if (mark !== asked || !ul.isConnected) return; if (r.error) { msg.textContent = say(r.error); return; }
      count.textContent = `${people(r.total)} في كل المحلات${r.list.length < r.total && !q.value ? `، دول آخر ${r.list.length}` : ''}`; msg.textContent = r.list.length ? '' : 'مفيش زبون بالاسم أو الكود ده.';
      ul.replaceChildren(...r.list.map(c => { const li = personCard(c, c, () => { location.hash = `s/${c.shop}/${c.code}`; }); li.firstChild.append(el('small', { class: 'of' }, el('bdi', {}, c.shop_name))); return li; }));
    };
    setTimeout(look); return [el('header', { class: 'head' }, el('div', {}, el('h1', {}, 'كل الزباين'), count)), el('section', { class: 'people' }, el('div', { class: 'field' }, el('label', { for: 'aq' }, 'دوّر على زبون في كل المحلات'), q), msg, ul)];
  }
  function logPage() {
    const ul = el('ul', { class: 'lines' }), msg = el('p', { class: 'msg', role: 'status' }, 'ثانية…'), more = btn('أقدم', () => load()); let last = null; more.hidden = true;
    const load = async () => { const r = await api('log', { before: last }); if (!ul.isConnected) return; msg.textContent = r.error ? say(r.error) : last || r.events.length ? '' : 'مفيش حركات لسه.'; more.hidden = !r.error && r.events.length < 40; for (const e of r.events || []) { const li = line(e); li.append(el('a', { href: '#s/' + e.shop }, el('bdi', {}, e.shop_name))); ul.append(li); last = e.id; } ul.hidden = !ul.children.length; };
    setTimeout(load); return [head('الحركات', 'مين عمل إيه وإمتى في كل المحلات'), ul, msg, more];
  }
  function systemPage(r) {
    const get = async day => { const x = await fetch(API + '/api/a/copy', { method: 'POST', headers: { 'content-type': 'application/json', authorization: await bearer() }, body: JSON.stringify({ day, admin: key() }) }).catch(() => null); if (!x?.ok) return toast('النسخة ما نزلتش. جرّب تاني.'); el('a', { href: URL.createObjectURL(await x.blob()), download: `card-${day}.json` }).click(); };
    return el('section', { class: 'box one-page wide' }, el('h1', {}, 'النظام'),
      el('div', {}, el('h2', {}, 'أخطاء آخر 30 يوم'), r.errors.length ? el('ul', { class: 'lines' }, r.errors.map(x => el('li', {}, el('bdi', { dir: 'ltr' }, `${x.place}: ${x.code}`), el('small', {}, `${x.n} مرة، آخرها ${when(x.at)}`)))) : el('p', {}, 'مفيش أخطاء.')),
      r.wallet?.apple_ends && Date.parse(r.wallet.apple_ends) - Date.now() < 30 * 864e5 && el('div', {}, el('h2', {}, 'شهادة Apple Wallet'), el('p', { class: 'state' }, `بتنتهي يوم ${r.wallet.apple_ends}. جدّدها قبلها، وإلا الكروت مش هتتحدّث. الخطوات في ملف wallet.md.`)),
      el('div', {}, el('h2', {}, 'النسخ الاحتياطية'), el('p', {}, 'نسخة كل يوم، بتفضل 14 يوم.'), el('ul', { class: 'lines' }, r.copies.map(day => el('li', {}, el('bdi', {}, day), btn('نزّلها', () => get(day))))), el('div', { class: 'go' }, btn('اعمل نسخة دلوقتي', async () => { const x = await api('copy-now'); toast(x.day ? 'النسخة اتعملت.' : say(x.error)); route(); }, 'btn'))),
      el('div', {}, el('h2', {}, 'كود الإدارة'), el('p', {}, 'بيتطلب كل مرة تفتح الصفحة دي.'), el('div', { class: 'go' }, btn('غيّر الكود', change))));
  }
  async function change() {
    const n = el('input', { class: 'in', id: 'nc', inputmode: 'numeric', autocomplete: 'off', maxlength: 12 }); if (!await ask({ title: 'كود إدارة جديد', body: field('الكود الجديد', n, 'أرقام بس، من 6 لـ 12 رقم. القديم هيقف.'), yes: 'احفظ' })) return;
    const v = digits(n.value); if (v.length < 6) return toast('الكود لازم 6 أرقام على الأقل.'); const r = await api('code', { code: v }); toast(r.error ? say(r.error) : 'الكود اتغير.');
  }
  return { route, shut };
}
