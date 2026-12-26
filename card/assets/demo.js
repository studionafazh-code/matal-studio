// The same card and the same cashier screen, with nothing behind them: no shop, no data.
import { el, $, cardView, qrSvg, toast, watchErrors } from './kit.js';
import { gotCard, doneCard } from './till.js';
watchErrors('demo');
const shop = { name: 'كافيه الركن', color: '#6b3a2a', stamp: 'cup' }; let n = 1, before, card = { no: 'demo1', stamps: 3, goal: 6, reward: 'قهوة مجانًا', status: 'active', round: 1, name: 'أحمد', code: '4829' };
const view = cardView(shop, card), desk = $('#desk'), num = el('b'), qr = el('div', { class: 'code-qr' });
const code = () => { const v = String(100000 + Math.random() * 899999 | 0); num.textContent = v.replace(/(...)/, '$1 '); qr.innerHTML = qrSvg('MATAL-DEMO-' + v); };
const got4 = el('p', { class: 'code-s' }), box = el('section', { class: 'code' }, qr, el('div', {}, el('h2', {}, 'كودك'), el('p', { class: 'code-n' }, card.code), got4, el('small', { class: 'code-h' }, 'قوله للكاشير أو وريه الصورة.'), el('p', { class: 'code-g' }, 'رقم الهدية ', num, el('small', {}, 'بيتغير كل دقيقة'))));
const count = c => { got4.textContent = `معاك ${c.stamps} من ${c.goal}`; box.classList.toggle('full', c.status === 'complete'); }; count(card);
$('#mine').append(view.root, box); code(); setInterval(code, 60000);
const set = c => { card = c; view.set(c); count(c); };
const scan = () => desk.replaceChildren(el('section', { class: 'got' }, el('p', { class: 'n' }, 'زبون واقف قدامك'), el('p', { class: 'sub' }, 'في المحل، الكاشير بيكتب كود الزبون أو اسمه، أو يمسح الصورة بالكاميرا.'), el('button', { class: 'btn big navy', onclick: got }, 'افتح كارت أحمد')));
const got = () => desk.replaceChildren(gotCard({ card, max: Math.min(3, card.goal - card.stamps) }, {
  stamp: c => { before = card; const s = card.stamps + c; set({ ...card, stamps: s, status: s === card.goal ? 'complete' : 'active' }); code(); desk.replaceChildren(doneCard(card, 'تم ✓', el('button', { class: 'btn big deep', onclick: scan }, card.status === 'complete' ? 'سلّم الهدية' : 'الزيارة اللي بعدها'), el('button', { class: 'btn line', onclick: () => { set(before); scan(); } }, 'إلغاء الختم'))); },
  redeem: () => { set({ ...card, no: 'demo' + ++n, stamps: 0, status: 'active' }); code(); toast('الهدية اتسلمت، وبدأ كارت جديد.'); scan(); }, back: scan, backText: 'رجوع', who: 'سارة' }));
scan();
