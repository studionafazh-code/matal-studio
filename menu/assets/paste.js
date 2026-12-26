// A menu written somewhere else, pasted as text. No AI: a line with a price is an item, a line without one is a section,
// and whatever is not clear is marked for the owner to look at. Nothing is saved from here.
const AR = '٠١٢٣٤٥٦٧٨٩', CUR = '(?:(?:جنيهات|جنيه|جنية|ج\\.?م|ج|ريال|ر\\.?س|درهم|دينار|egp|le|l\\.e|sar|sr)\\.?)';
const plain = s => s.replace(/[٠-٩]/g, d => AR.indexOf(d)).replace(/٫/g, '.').replace(/٬/g, ',').replace(/[\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, '').replace(/[\t|]+/g, ' - ').replace(/\s+/g, ' ').trim();
const num = t => +(/^\d{1,3}(,\d{3})+(\.\d+)?$/.test(t) ? t.replace(/,/g, '') : t.replace(',', '.'));
const trim = s => s.replace(/^[\s\-–—_.:،,*•●▪=]+|[\s\-–—_.:،,*•●▪=(]+$/g, '').trim();
const N = '\\d+(?:[.,]\\d+)*', END = new RegExp(`^(.*?)(?:^|[\\s\\-–—_:.=(،]|(?<=[^\\d\\s.,/]))(${N})\\s*${CUR}?\\s*\\)?$`, 'i'), START = new RegExp(`^(${N})\\s*${CUR}?[\\s\\-–—:.=]+(\\D.*)$`, 'i');

// what stands between brackets is the description, unless it is only the price: "كفتة (نص كيلو مع عيش) 120"
const PRICE = new RegExp(`^${N}\\s*${CUR}?$`, 'i');
function split(line) {
  const desc = [], rest = line.replace(/[(\[（]([^()\[\]（）]*)[)\]）]/g, (m, t) => { t = t.trim(); if (!t || PRICE.test(t)) return ` ${t} `; desc.push(t); return ' '; });
  return [rest.replace(/\s+/g, ' ').trim(), desc.join('، ').slice(0, 140)];
}
export function parseMenu(text) {
  const out = []; let cat = null, prev = null; const into = () => cat || (out.push(cat = { name: '', items: [] }), cat);
  for (const raw of String(text || '').split(/\r?\n/).slice(0, 400)) {
    const [line, desc] = split(plain(raw).replace(/^(?:[-–—*•●▪]\s*|\d{1,2}\s*[).]\s+|\d{1,2}\s*-\s+(?=\D.*\d))/, ''));
    if (!/[\p{L}\d]/u.test(line)) { if (desc && prev) prev.desc = [prev.desc, desc].filter(Boolean).join('، ').slice(0, 140); continue; } // brackets alone on a line describe the item above
    const add = (name, price, why) => into().items.push(prev = { name: name.slice(0, 60), price: price == null ? '' : price, desc, ...(why && { why }), ...(why && { raw: plain(raw).slice(0, 120) }) });
    const m = line.match(END), s = !m && line.match(START);
    if (m) { const name = trim(m[1]), p = num(m[2]);
      if (/^\d{7,}$/.test(m[2]) || !(p < 1e6)) add(name, null, 'الرقم ده مش شكل سعر');
      else if (!/\p{L}/u.test(name)) add('', p, 'سعر من غير اسم');
      else if (name.length > 60) add(name, p, 'الاسم طويل، اختصره');
      else if (new RegExp(`(?:${N}\\s*${CUR}|\\d\\s*[/\\\\\\-–])$`, 'i').test(m[1].trim())) add(name, p, 'فيه أكتر من سعر في السطر');
      else add(name, p);
    } else if (s) add(trim(s[2]), num(s[1]), 'الرقم في أول السطر، اتأكد إنه السعر');
    else if (/\d/.test(line) || desc) add(trim(line), null, 'مالقيناش سعر');
    else if (trim(line).length > 40) add(trim(line), null, 'سطر طويل من غير سعر');
    else prev = null, out.push(cat = { name: trim(line), items: [] });
  }
  return out;
}
