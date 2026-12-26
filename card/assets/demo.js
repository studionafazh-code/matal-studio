// The same card and the same cashier screen, with nothing behind them: no shop, no data.
import { el, $, cardView, qrSvg, watchErrors } from './kit.js';
import { personBox, SAY } from './desk.js';
watchErrors('demo');
const shop = { name: 'كافيه الركن', color: '#6b3a2a', stamp: 'cup' }; let n = 1, card = { no: 'demo1', stamps: 3, goal: 6, reward: 'قهوة مجانًا', status: 'active', round: 1, name: 'أحمد', code: '4829' };
const view = cardView(shop, card), num = el('b'), qr = el('div', { class: 'code-qr' });
const code = () => { const v = String(100000 + Math.random() * 899999 | 0); num.textContent = v.replace(/(...)/, '$1 '); qr.innerHTML = qrSvg('MATAL-DEMO-' + v); };
const got4 = el('p', { class: 'code-s' }), box = el('section', { class: 'code' }, qr, el('div', {}, el('h2', {}, 'كودك'), el('p', { class: 'code-n' }, card.code), got4, el('small', { class: 'code-h' }, 'قوله للكاشير أو وريه الصورة.'), el('p', { class: 'code-g' }, 'رقم الهدية ', num, el('small', {}, 'بيتغير كل دقيقة'))));
const count = c => { got4.textContent = `معاك ${c.stamps} من ${c.goal}`; box.classList.toggle('full', c.status === 'complete'); }; count(card);
$('#mine').append(view.root, box); code(); setInterval(code, 60000);
const does = { add: c => ({ stamps: c.stamps + 1, status: c.stamps + 1 === c.goal ? 'complete' : 'active' }), take: c => ({ stamps: c.stamps - 1, status: 'active' }), fresh: () => ({ no: 'demo' + ++n, stamps: 0, status: 'active' }) };
$('#desk').append(personBox(shop, card, { say: e => SAY[e], set: async what => { card = { ...card, ...does[what](card) }; view.set(card); count(card); return { card }; } }));
