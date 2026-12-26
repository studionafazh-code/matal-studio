import { $, cardView, watchErrors } from './kit.js';
watchErrors('intro');
const SHOPS = {
  cafe: [{ name: 'كافيه الركن', color: '#6b3a2a', stamp: 'cup' }, 'قهوة مجانًا'], laundry: [{ name: 'مغسلة النور', color: '#1f5f8b', stamp: 'shirt' }, 'غسلة قميصين هدية'],
  barber: [{ name: 'صالون عادل', color: '#8c2f39', stamp: 'scissors' }, 'حلاقة مجانًا'], restaurant: [{ name: 'مطعم السفرة', color: '#3f5d3a', stamp: 'plate' }, 'وجبة هدية'],
};
let view, card; const box = $('#live'), btn = $('#stamp');
const label = () => { btn.textContent = card.status === 'complete' ? 'ابدأ كارت جديد' : 'اختم'; };
function pick(k) { const [shop, reward] = SHOPS[k]; card = { no: k, stamps: 4, goal: 6, reward, status: 'active', round: 1 }; view = cardView(shop, card); box.replaceChildren(view.root); label(); document.querySelectorAll('.kinds button').forEach(b => b.setAttribute('aria-pressed', b.dataset.k === k)); }
btn.onclick = () => { card = card.status === 'complete' ? { ...card, no: card.no + '+', stamps: 0, status: 'active' } : { ...card, stamps: card.stamps + 1 }; if (card.stamps === card.goal) card.status = 'complete'; view.set(card); label(); };
document.querySelectorAll('.kinds button').forEach(b => { b.onclick = () => pick(b.dataset.k); }); pick('cafe');
