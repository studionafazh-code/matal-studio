// One way to reach the restaurant from a meal: WhatsApp with the meal written in it, or a call when the number is not a mobile.
import { MONEY } from './kefak-config.js';
export const fmt = n => Number(n).toLocaleString('en-US', { maximumFractionDigits: 3 });
export const cash = (n, cur) => `${fmt(n)} ${MONEY[cur] || ''}`.trim();
const MOBILE = /^(201[0125]\d{8}|9665\d{8}|9715\d{8}|965[569]\d{7}|974[3567]\d{7}|973[36]\d{7}|968[79]\d{7}|9627\d{8})$/;
// x: { restaurant, contact, items: [{ qty, name }], total, ask }. ask: the restaurant did not write where it is
export function contact(x, cur) {
  const c = String(x.contact || ''), text = `السلام عليكم، عايز أطلب من منيو ${x.restaurant}:\n${x.items.map(i => `${i.qty} × ${i.name}`).join('\n')}\nالإجمالي في المنيو: ${cash(x.total, cur)}${x.ask ? '\nالمطعم فين بالظبط؟' : ''}`;
  const wa = c.match(/^https:\/\/(?:wa\.me|api\.whatsapp\.com\/send\?phone=)\/?(\d{8,15})/)?.[1] || (MOBILE.test(c) && c);
  if (wa) return { href: `https://wa.me/${wa}?text=${encodeURIComponent(text)}`, t: 'تواصل مع المطعم', out: true };
  if (/^https:/.test(c)) return { href: c, t: 'تواصل مع المطعم', out: true };
  return /^\d+$/.test(c) ? { href: 'tel:' + (c.length > 7 ? '+' : '') + c, t: 'كلّم المطعم' } : null;
}
