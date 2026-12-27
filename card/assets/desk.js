// The shop's own pages: stamping, the customers, one customer. The owner and the cashier open these very same ones: app.js and till.js only add what is theirs.
import { HOME } from './config.js';
import { el, $, ask, toast, digits, stamps, stampsWord, personCard, qrSvg } from './kit.js';
import { camera } from './camera.js';

export const SAY = {
  bad_who: 'اكتب اسم الزبون، حرفين على الأقل.', no_card: 'مفيش زبون بالكود ده.', complete: 'الكارت كمل. سلّم الهدية.', too_many: 'محاولات كتير. استنى شوية وجرّب تاني.', net: 'مفيش إنترنت. وصّل النت وجرّب تاني.', busy: 'السيرفر مشغول. جرّب تاني كمان شوية.',
  code_old: 'الكود ده قديم. خلي الزبون يوريك الكود اللي على موبايله دلوقتي.', other_shop: 'ده كارت محل تاني. خلي الزبون يفتح كارت المحل ده.', other_card: 'الرقم ده بتاع زبون تاني. اكتب الرقم اللي على موبايل الزبون ده.', ticket_old: 'عدى وقت على الرقم. اكتب الرقم الجديد من موبايل الزبون.',
  cooldown: 'الزبون أخد أختام الزيارة دي.', not_complete: 'الكارت لسه ما كملش.', cut: 'النت قطع. وصّله ودوس تاني، ومش هيتسجل مرتين.', bad_num: 'اكتب الـ 6 أرقام اللي على موبايل الزبون.', undo_late: 'الختم ده مايتلغيش دلوقتي.', undo_gift: 'الهدية اتسلمت، فالختم ده مايتلغيش.', paused: 'المحل واقف. شغّله من الإعدادات الأول.',
};
export const waitWords = s => { const m = Math.max(1, Math.ceil(s / 60)), h = Math.floor(m / 60), r = m % 60, hw = h === 1 ? 'ساعة' : h === 2 ? 'ساعتين' : h + ' ساعات', mw = r === 1 ? 'دقيقة' : r === 2 ? 'دقيقتين' : r > 10 ? r + ' دقيقة' : r + ' دقايق'; return h ? hw + (r ? ' و' + mw : '') : mw; };
export const copy = (t, done) => el('button', { class: 'btn line', type: 'button', onclick: async () => { try { await navigator.clipboard.writeText(t); toast(done); } catch { toast('المتصفح منع النسخ. دوس مطوّل على اللينك وانسخه.'); } } }, 'انسخ');
export const field = (label, input, hint) => el('div', { class: 'field' }, el('label', { for: input.id }, label), input, hint && el('small', {}, hint));
const people = n => n === 1 ? 'زبون واحد' : n === 2 ? 'زبونين' : n <= 10 ? `${n} زباين` : `${n} زبون`;
const plain = t => t.trim().toLowerCase().replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/\s+/g, ' ');
const named = c => el('bdi', {}, c.name || `زبون ${c.code}`);

// one customer: more, less, start over. set(what, card) asks the server; gift(card) hands over a full card
export function personBox(shop, card, { set, say, gift }) {
  const n = el('p', { class: 'n', role: 'status' }), dots = el('div', { class: 'big-dots' }), prize = el('p', { class: 'sub' }), rest = el('p', { class: 'state', role: 'status' });
  const run = async job => {
    busy = true; [plus, less, again].forEach(x => { x.disabled = true; }); const r = await job(); busy = false; if (!box.isConnected) return;
    if (r?.error) toast(say(r.error)); else if (r) { if (r.changed) toast('عدد الأختام اتغير قبل ما تدوس. ده العدد دلوقتي.'); take({ ...r.card, wait: r.wait }); } draw();
  };
  const plus = el('button', { class: 'btn big deep', onclick: () => run(() => set('add', card)) }, 'زوّد ختم'), less = el('button', { class: 'btn line', onclick: () => run(() => set('take', card)) }, 'شيل ختم');
  const again = el('button', { class: 'btn line', onclick: async () => {
    const full = card.status === 'complete'; if (full && gift) return run(() => gift(card));
    if (await ask(full ? { title: 'سلّمت الهدية؟', text: card.reward, yes: 'أيوه، ابدأ من الأول', no: 'لسه' } : { title: 'تبدأ من الأول؟', text: `هيرجع صفر، والـ ${card.stamps} اللي معاه هيتشالوا.`, yes: 'ابدأ من الأول' })) run(() => set('fresh', card));
  } });
  let end = 0, busy = false; const take = r => { card = r; end = Date.now() + (r.wait || 0) * 1000; };
  function draw() {
    const full = card.status === 'complete', left = Math.max(0, end - Date.now()) / 1000, wait = !full && left > 0;
    n.textContent = `${card.stamps} من ${card.goal}`; prize.textContent = (full ? 'الكارت كمل. الهدية: ' : 'الهدية: ') + card.reward; dots.replaceChildren(stamps(shop, card));
    rest.hidden = !wait; rest.textContent = wait ? `أخد أختام الزيارة دي. الختم الجاي بعد ${waitWords(left)}.` : '';
    plus.hidden = full; plus.disabled = wait; less.disabled = again.disabled = !card.stamps; again.textContent = full ? 'سلّم الهدية' : 'ابدأ من الأول'; again.className = full ? 'btn big deep' : 'btn line';
  }
  const box = el('section', { class: 'one box' }, el('header', { class: 'head' }, el('h1', {}, el('bdi', {}, card.name || 'زبون من غير اسم')), el('p', { class: 'who-is' }, 'كوده ', el('b', {}, card.code))), dots, n, prize, rest, plus, el('div', { class: 'two' }, less, again));
  box.put = r => { if (!busy) { take({ ...r.card, wait: r.wait }); draw(); } }; take(card); draw();
  const tick = setInterval(() => { if (!box.isConnected) clearInterval(tick); else if (end && !busy) draw(); }, 20000); return box;
}

// shop(): the shop on screen. send(path, body): the server. nav: what the top bar holds. above: shown over every tab. extra: tabs that are one side's own, [id, name, draw]
export function desk({ root, shop, send, say, nav, above = () => [], extra = [] }) {
  let timer, fresh, cam, now = 'stamp', ticket; const bar = kid => $('#nav').replaceChildren(kid), stop = () => { clearInterval(timer); cam?.stop(); cam = null; };
  const TABS = [['stamp', 'اختم', stamp], ['people', 'الزباين', list], ...extra], tabs = el('nav', { class: 'tabs', 'aria-label': 'صفحات المحل', hidden: true }, TABS.map(([id, t]) => el('button', { type: 'button', 'data-tab': id, onclick: () => go(id) }, t))); $('#nav').before(tabs);
  function go(id = now) { stop(); now = id; tabs.hidden = false; tabs.querySelectorAll('button').forEach(b => b.dataset.tab === id ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current')); if (history.state?.in) history.replaceState(null, ''); bar(nav()); TABS.find(t => t[0] === id)[2](); scrollTo(0, 0); }
  const draw = (...kids) => root.replaceChildren(...[...above(), ...kids].filter(Boolean));
  // one place for the way back: the top bar. The phone's own back button does the same
  function page(...kids) { stop(); if (!history.state?.in) history.pushState({ in: 1 }, ''); bar(el('button', { class: 'btn line', type: 'button', onclick: () => history.state?.in ? history.back() : go() }, 'رجوع')); root.replaceChildren(...kids); scrollTo(0, 0); }
  const quiet = (...kids) => { stop(); tabs.hidden = true; bar(''); root.replaceChildren(...kids); scrollTo(0, 0); }; // a page before the shop's own: no tabs
  addEventListener('popstate', () => { if (shop() && !tabs.hidden) go(); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) fresh?.(); });

  // a name or a number can be overheard, so a gift also needs the changing number from the customer's own phone
  async function gift(card) {
    let t = ticket?.code === card.code && ticket.id;
    if (t) { if (!await ask({ title: 'سلّمت الهدية؟', text: card.reward, yes: 'أيوه، سلّمتها', no: 'لسه' })) return; }
    else {
      const input = el('input', { class: 'in', id: 'gn', inputmode: 'numeric', autocomplete: 'off', maxlength: 9 });
      if (!await ask({ title: 'سلّم الهدية', text: card.reward, yes: 'سلّمتها', no: 'لسه', body: field('رقم الهدية اللي على موبايل الزبون', input, '6 أرقام بيتغيروا كل دقيقة. كده محدش ياخد هدية غيره.') })) return;
      const v = digits(input.value); if (v.length !== 6) return { error: 'bad_num' };
      const r = await send('scan', { code: v }); if (!r.ticket) return r; if (r.card.code !== card.code) return { error: 'other_card' }; t = r.ticket; ticket = { id: t, code: card.code };
    }
    const r = await send('redeem', { ticket: t }); if (r.error === 'net') return { error: 'cut' }; ticket = null; return r;
  }

  // ===== stamping: the scan is the stamp =====
  function stamp() {
    let clear, asked = 0, wait; const out = el('div', { class: 'out', role: 'status' }), q = el('input', { class: 'in', id: 'pq', autocomplete: 'off', maxlength: 30, enterkeyhint: 'search', oninput: () => { clearTimeout(wait); wait = setTimeout(look, 250); } });
    const ready = () => { clearTimeout(clear); out.replaceChildren(); }, later = ms => { clearTimeout(clear); clear = setTimeout(ready, ms); };
    const tell = (text, ms = 7000) => { out.replaceChildren(el('p', { class: 'state' }, text)); later(ms); }, bad = r => tell(say(r.error === 'net' ? 'cut' : r.error));
    const wipe = () => { q.value = ''; asked++; };
    const btn = (t, cls, job) => { const b = el('button', { class: 'btn ' + cls, type: 'button', onclick: async () => { clearTimeout(clear); const all = [...out.querySelectorAll('button')]; all.forEach(x => { x.disabled = true; }); const r = await job(); if (!out.isConnected) return; if (!r) return all.forEach(x => { x.disabled = false; }); r.error ? bad(r) : show(r); } }, t); return b; };
    // what just happened, for a few seconds. A full card stays until it is dealt with or the next customer comes
    function show(r) {
      const c = r.card, full = c.status === 'complete', just = r.did === 'stamp' || r.did === 'again' && r.ago < 60; if (r.ticket) ticket = { id: r.ticket, code: c.code }; if (r.did === 'changed') toast('عدد الأختام اتغير قبل ما تدوس. ده العدد دلوقتي.');
      const title = r.reward ? ['الهدية اتسلمت لـ ', named(c)] : r.did === 'undo' ? ['اتلغى الختم. ', named(c)] : full ? ['كارت ', named(c), ' كمل'] : just ? ['اتختم لـ ', named(c)] : r.did === 'again' ? [named(c), ` اتختم له من ${waitWords(r.ago)}`] : [named(c)];
      const press = () => send('press', { code: c.code, had: c.stamps }), found = !r.did || r.did === 'changed';
      const undo = r.event && btn('إلغاء', 'line', async () => { const u = await send('undo', { event: r.event }); return u.error ? u : { ...u, did: 'undo' }; });
      out.replaceChildren(el('section', { class: 'done' + (just || r.reward ? ' yes' : '') }, el('h2', {}, title), el('p', { class: 'n' }, r.reward ? 'بدأ كارت جديد' : full ? 'الهدية: ' + c.reward : `${c.stamps} من ${c.goal}`), stamps(shop(), c),
        full && r.wallet && el('p', { class: 'sub' }, 'خلي الزبون يفتح الكارت من المحفظة ويوريك رقم الهدية.'),
        !full && r.wait > 0 && !just && el('p', { class: 'sub' }, `أخد أختام الزيارة دي. الختم الجاي بعد ${waitWords(r.wait)}.`),
        r.reward || r.did === 'undo' ? '' : el('div', { class: 'two' }, full ? [btn('سلّم الهدية', 'big deep', () => gift(c)), undo] : found ? !(r.wait > 0) && btn('اختم', 'big deep', press) : [undo, r.more && btn('+ ختم كمان', 'line', press)])));
      if (just && cam) cam.flash(); if (just) navigator.vibrate?.(60); clearTimeout(clear); if (!full && !found || r.reward) later(just ? 7000 : 9000); out.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
    async function scanned(code) {
      // the fixed picture inside Apple or Google Wallet only finds the customer, like their 4 digits: one press stamps
      if (/^MATAL2\./.test(code)) { const r = await send('scan', { code }); if (!out.isConnected) return; if (r.error) { bad(r); return r.error !== 'net' && r.error !== 'busy'; } wipe(); return show(r); }
      if (!/^MATAL1\./.test(code)) { tell(/\/card\/c\//.test(code) ? 'ده كود المحل. امسح الكود اللي على كارت الزبون.' : SAY.code_old); return; }
      const r = await send('stamp', { code }); if (!out.isConnected) return; if (r.error) { bad(r); return r.error !== 'net' && r.error !== 'busy'; } wipe(); show(r);
    }
    // typed by hand, so it may be a slip: the customer shows first, then one press stamps
    async function look() {
      const v = plain(q.value), d = digits(v), num = d && !/\p{L}/u.test(v), mine = ++asked; clearTimeout(clear); if (!v || num && d.length < 4 || !num && v.length < 2) return ready();
      const r = num && d.length === 6 ? await send('scan', { code: d }) : await send('people', { q: q.value }); if (mine !== asked || !out.isConnected) return; if (r.error) return bad(r);
      if (r.card) return show(r); if (!r.list.length) return tell('مفيش زبون بالاسم أو الكود ده.', 60000);
      const pick = async c => { const p = await send('person', { code: c.code }); if (mine !== asked || !out.isConnected) return; p.error ? bad(p) : show({ card: p.card, wait: p.wait }); };
      if (r.list.length === 1) return pick(r.list[0]); out.replaceChildren(el('ul', { class: 'found' }, r.list.slice(0, 6).map(c => personCard(shop(), c, () => pick(c)))));
    }
    const typed = field('أو كود الزبون أو اسمه', q); cam = camera(scanned, () => { typed.firstChild.textContent = 'كود الزبون أو اسمه'; }); draw(el('h1', { class: 'sr' }, 'اختم'), el('div', { class: 'till' }, cam.root, typed, out)); navigator.wakeLock?.request('screen').catch(() => {});
  }

  // ===== the customers =====
  function list() {
    const ul = el('ul', { class: 'found' }), msg = el('p', { class: 'msg', role: 'status' }, 'ثانية…'), count = el('p', { class: 'count' }); let wait, asked = 0, all = false, known = [], total = 0;
    const rest = el('button', { class: 'btn line', type: 'button', hidden: true, onclick: () => { all = true; look(); } }), whole = () => known.length === total;
    const q = el('input', { class: 'in', id: 'pq', type: 'search', placeholder: 'اكتب الاسم أو الكود', autocomplete: 'off', maxlength: 30, oninput: () => { clearTimeout(wait); wait = setTimeout(look, whole() ? 0 : 300); } }), find = el('div', { class: 'field', hidden: true }, el('label', { for: 'pq' }, 'دوّر على زبون بالاسم أو الكود'), q);
    const show = l => {
      const v = q.value.trim(), some = all || v ? l : l.slice(0, 12); rest.hidden = some.length === l.length; rest.textContent = `اعرض الباقي (${l.length - some.length})`; find.hidden = !total;
      count.textContent = total ? people(total) : ''; msg.textContent = l.length ? '' : v ? 'مفيش زبون بالاسم أو الكود ده.' : 'لسه مفيش زباين. أول ما زبون يمسح كود المحل هيظهر هنا.'; ul.replaceChildren(...some.map(c => personCard(shop(), c, () => person(c))));
    };
    // a name in any part, a code from its first number. Past the first hundred customers the server looks too
    const look = async () => {
      const v = plain(q.value), d = digits(v), num = d && !/\p{L}/u.test(v), here = known.filter(c => num ? c.code.startsWith(d) : plain(c.name).includes(v)); asked++;
      if (!v || here.length && whole() || num && d.length < 4) return show(v ? here : known); // nobody here: they may have opened a card a moment ago
      const mine = asked, r = await send('people', { q: q.value }); if (mine !== asked || !ul.isConnected) return; r.error ? msg.textContent = say(r.error) : show(r.list);
    };
    const fill = async () => { const mine = ++asked, r = await send('people', { q: '' }); if (mine !== asked || !ul.isConnected) return; if (r.error) { if (!known.length) msg.textContent = say(r.error); return; } known = r.list; total = r.total; look(); };
    draw(el('header', { class: 'head' }, el('div', {}, el('h1', {}, 'الزباين'), count), el('button', { class: 'btn line', onclick: add }, '+ ضيف زبون')), el('section', { class: 'people' }, find, msg, ul, rest));
    fill(); fresh = () => { if (ul.isConnected && !q.value) fill(); }; timer = setInterval(() => { if (!document.hidden) fresh(); }, 20000);
  }
  function add() {
    const name = el('input', { class: 'in', id: 'pn', maxlength: 30, autocomplete: 'off' }), msg = el('p', { class: 'msg', role: 'status' }), btn = el('button', { class: 'btn big deep' }, 'ضيف');
    const form = el('form', { class: 'one box', novalidate: true, onsubmit: async e => { e.preventDefault(); if (name.value.trim().length < 2) { msg.textContent = say('bad_who'); return name.focus(); } btn.disabled = true; const r = await send('add', { name: name.value }); if (!form.isConnected) return; btn.disabled = false; if (r.error) { msg.textContent = say(r.error); return; } person(r.card, r.token); } }, el('h1', {}, 'زبون جديد'), field('اسم الزبون', name), btn, msg);
    page(form); name.focus();
  }
  async function person(card, token) {
    const code = card.code, links = el('ul', { class: 'lines' }), qr = el('div', { class: 'made-qr' }), box = personBox(shop(), card, { say, gift, set: (what, c) => send('set', { code, do: what, had: c.stamps }) });
    page(el('div', { class: 'desk2 even' }, box, el('section', { class: 'box' }, links, qr, el('p', { class: 'sub' }, 'الزبون يمسح الصورة دي بموبايله، والكارت يفتح عنده.'))));
    if (!token) { const r = await send('person', { code }); if (!box.isConnected) return; if (r.error) return toast(say(r.error)); token = r.token; box.put(r); }
    const link = `${HOME}/c/${shop().slug}#${token}`;
    links.replaceChildren(el('li', {}, el('div', {}, el('b', {}, 'رابط الزبون'), el('a', { href: link, target: '_blank' }, 'افتح كارت الزبون')), el('span', { class: 'shops', style: 'margin:0' }, copy(link, 'رابط الزبون اتنسخ.'), el('a', { class: 'btn line', target: '_blank', rel: 'noopener', href: 'https://wa.me/?text=' + encodeURIComponent(`كارتك في ${shop().name}، كودك ${code}:\n${link}`) }, 'واتساب'))));
    if (window.qrcode) qr.innerHTML = qrSvg(link);
  }
  return { go, draw, add, person, page, quiet, stop };
}
