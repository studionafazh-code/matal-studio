import { $, el, cardView, watchErrors } from './kit.js';
watchErrors('intro');
const SHOPS = {
  cafe: [{ name: 'كافيه الركن', color: '#6b3a2a', stamp: 'cup' }, 'قهوة مجانًا'], laundry: [{ name: 'مغسلة النور', color: '#1f5f8b', stamp: 'shirt' }, 'غسلة قميصين هدية'],
  barber: [{ name: 'صالون عادل', color: '#8c2f39', stamp: 'scissors' }, 'حلاقة مجانًا'], restaurant: [{ name: 'مطعم السفرة', color: '#3f5d3a', stamp: 'plate' }, 'وجبة هدية'],
};
let view, card; const box = $('#live'), btn = $('#stamp');
const label = () => { btn.textContent = card.status === 'complete' ? 'ابدأ كارت جديد' : 'اختم'; };
function pick(k) { const [shop, reward, goal = 6] = SHOPS[k]; card = { no: k, stamps: Math.min(4, goal - 1), goal, reward, status: 'active', round: 1 }; view = cardView(shop, card); box.replaceChildren(view.root); label(); document.querySelectorAll('.kinds button').forEach(b => b.setAttribute('aria-pressed', b.dataset.k === k)); }
btn.onclick = () => { card = card.status === 'complete' ? { ...card, no: card.no + '+', stamps: 0, status: 'active' } : { ...card, stamps: card.stamps + 1 }; if (card.stamps === card.goal) card.status = 'complete'; view.set(card); label(); };
const wire = () => document.querySelectorAll('.kinds button').forEach(b => { b.onclick = () => { pick(b.dataset.k); turn(b.dataset.k); }; }); let turn = () => {}; wire(); pick('cafe');
// the owner's own shops in place of the examples. onPick hears which one is showing
export function own(shops, onPick) {
  turn = onPick; for (const s of shops) SHOPS[s.slug] = [s, s.reward, s.goal]; const kinds = $('.kinds'); kinds.hidden = shops.length < 2; kinds.setAttribute('aria-label', 'محلاتك');
  kinds.replaceChildren(...shops.map(s => el('button', { 'data-k': s.slug }, s.name))); btn.after(el('p', { class: 'count' }, 'ده شكل كارتك عند الزبون. الختم هنا تجربة، مابيتحسبش.')); wire(); pick(shops[0].slug); onPick(shops[0].slug);
}
