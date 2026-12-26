// The same card and the same cashier screen, with nothing behind them: no shop, no data.
import { el, $, cardView, qrSvg, toast, watchErrors } from './kit.js';
import { gotCard, doneCard } from './till.js';
watchErrors('demo');
const shop = { name: 'كافيه الركن', color: '#6b3a2a', stamp: 'cup' }; let n = 1, before, card = { no: 'demo1', stamps: 3, goal: 6, reward: 'قهوة مجانًا', status: 'active', round: 1, name: '' };
const view = cardView(shop, card), desk = $('#desk'), num = el('p', { class: 'code-n' }), qr = el('div', { class: 'code-qr' });
const code = () => { const v = String(100000 + Math.random() * 899999 | 0); num.textContent = v.replace(/(...)/, '$1 '); qr.innerHTML = qrSvg('MATAL-DEMO-' + v); };
$('#mine').append(view.root, el('section', { class: 'code' }, qr, el('h2', {}, 'وري الكود ده للكاشير'), num, el('small', {}, 'بيتغير كل دقيقة'))); code(); setInterval(code, 60000);
const set = c => { card = c; view.set(c); };
const scan = () => desk.replaceChildren(el('section', { class: 'got' }, el('p', { class: 'n' }, 'زبون واقف قدامك'), el('p', { class: 'sub' }, 'في المحل، الكاشير بيمسح الكود بالكاميرا أو يكتب الرقم.'), el('button', { class: 'btn big navy', onclick: got }, 'امسح كارت الزبون')));
const got = () => desk.replaceChildren(gotCard({ card, max: Math.min(3, card.goal - card.stamps) }, {
  stamp: c => { before = card; const s = card.stamps + c; set({ ...card, stamps: s, status: s === card.goal ? 'complete' : 'active' }); code(); desk.replaceChildren(doneCard(card, 'تم ✓', el('button', { class: 'btn big deep', onclick: scan }, card.status === 'complete' ? 'امسح تاني وسلّم الهدية' : 'الزيارة اللي بعدها'), el('button', { class: 'btn line', onclick: () => { set(before); scan(); } }, 'إلغاء الختم'))); },
  redeem: () => { set({ ...card, no: 'demo' + ++n, stamps: 0, status: 'active' }); code(); toast('الهدية اتسلمت، وبدأ كارت جديد.'); scan(); }, back: scan, backText: 'رجوع' }));
scan();
