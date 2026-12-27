// A menu written somewhere else, pasted as text. No AI: a line with a price is an item, a line without one is a section,
// and whatever is not clear is marked for the owner to look at. Nothing is saved from here.
const AR = '٠١٢٣٤٥٦٧٨٩', CUR = '(?:(?:جنيهات|جنيه|جنية|ج\\.?م|ج|ريال|ر\\.?س|درهم|دينار|egp|le|l\\.e|sar|sr)\\.?)';
const plain = s => s.replace(/[٠-٩]/g, d => AR.indexOf(d)).replace(/٫/g, '.').replace(/٬/g, ',').replace(/[\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, '').replace(/[\t|]+/g, ' - ').replace(/\s+/g, ' ').trim();
const num = t => +(/^\d{1,3}(,\d{3})+(\.\d+)?$/.test(t) ? t.replace(/,/g, '') : t.replace(',', '.'));
const trim = s => s.replace(/^[\s\-–—_.:،,*•●▪=]+|[\s\-–—_.:،,*•●▪=(]+$/g, '').trim();
const N = '\\d+(?:[.,]\\d+)*', END = new RegExp(`^(.*?)(?:^|[\\s\\-–—_:.=(،]|(?<=[^\\d\\s.,/]))(${N})\\s*${CUR}?\\s*\\)?$`, 'i'), START = new RegExp(`^(${N})\\s*${CUR}?[\\s\\-–—:.=]+(\\D.*)$`, 'i');

// what stands between brackets is the description, unless it is only the price: "كفتة (نص كيلو مع عيش) 120"
const PRICE = new RegExp(`^${N}\\s*${CUR}?$`, 'i');
// any kind of bracket counts, written the wrong way round, one inside the other, or never closed
function split(line) {
  let s = line.replace(/[\[（{﴿]/g, '(').replace(/[\]）}﴾]/g, ')'); const desc = [], a = s.indexOf('('), b = s.indexOf(')');
  if (b >= 0 && a > b) s = s.replace(/[()]/g, c => c === '(' ? ')' : '('); // copied from a page that shows them turned
  const take = t => { t = t.replace(/\s*[()]+\s*/g, '، ').replace(/^[\s،]+|[\s،]+$/g, ''); if (!t || PRICE.test(t)) return ` ${t} `; desc.push(t); return ' '; };
  let out = '', from = 0, deep = 0;
  for (let i = 0; i < s.length; i++) { if (s[i] === '(' && !deep++) { out += s.slice(from, i); from = i + 1; } else if (s[i] === ')') { if (deep && !--deep) out += take(s.slice(from, i)); else if (!deep) out += s.slice(from, i) + ' '; else continue; from = i + 1; } }
  if (deep) { const t = s.slice(from), m = t.match(END); out += m && /\p{L}/u.test(m[1]) ? take(m[1]) + ' ' + t.slice(m[1].length) : /\p{L}/u.test(t) ? take(t) : t; } else out += s.slice(from);
  return [out.replace(/\s+/g, ' ').trim(), desc.join('، ').slice(0, 140)];
}
const wordsIn = s => s.split(' ').filter(w => /\p{L}/u.test(w)).length, HEAD = /^(?:#|م|رقم|ال)?(?:الصنف|صنف|الاسم|اسم الصنف|الوصف|وصف|المكونات|السعر|سعر|القسم|item|name|description|price)$/i;
// "كفتة: لحم ضاني متبل 260", "كفتة - لحم ضاني متبل - 260", or a row of a table: the second part is the description
function parts(name, table) {
  const m = name.match(/^(.{2,}?)\s*[:：]\s*(.+)$/) || name.match(/^(.{2,}?)\s+[-–—]+\s+(.+)$/); if (!m || !/\p{L}/u.test(m[1]) || /\d$/.test(m[1])) return [name, ''];
  return wordsIn(m[2]) >= (table ? 1 : /[:：]/.test(name) ? 2 : 3) ? [trim(m[1]), trim(m[2]).replace(/\s+[-–—]+\s+/g, '، ').slice(0, 140)] : [name, ''];
}
export function parseMenu(text) {
  const out = []; let cat = null, prev = null; const into = () => cat || (out.push(cat = { name: '', items: [] }), cat);
  for (const raw of String(text || '').split(/\r?\n/).slice(0, 400)) {
    const cells = raw.split(/[\t|]/).map(x => x.replace(/[*_]/g, '').trim()).filter(Boolean), table = cells.length > 1; if (table && cells.every(c => HEAD.test(c) || /^:?-+:?$/.test(c))) continue;
    let [line, desc] = split(plain(raw.replace(/^\s*\|+|\|+\s*$/g, '')).replace(/^(?:[-–—*•●▪]\s*|\d{1,2}\s*[).]\s+|\d{1,2}\s*-\s+(?=\D.*\d))/, ''));
    if (!/[\p{L}\d]/u.test(line)) { if (desc && prev) prev.desc = [prev.desc, desc].filter(Boolean).join('، ').slice(0, 140); continue; } // brackets alone on a line describe the item above
    const add = (name, price, why) => into().items.push(prev = { name: name.slice(0, 60), price: price == null ? '' : price, desc, ...(why && { why }), ...(why && { raw: plain(raw).slice(0, 120) }) });
    const m = line.match(END), s = !m && line.match(START);
    if (m) { let name = trim(m[1]); const p = num(m[2]); if (!desc) [name, desc] = parts(name, table);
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
