// What an item is, how many it feeds and what is in it, read from its name, description and section. No AI and no network.
// The search uses it for any item the owner left empty, and the automatic fill uses it when the AI is away.
// It is always an estimate: an item filled this way is never offered to someone with an allergy.
const AR = '٠١٢٣٤٥٦٧٨٩';
export const plain = s => String(s ?? '').toLowerCase().replace(/[\u064b-\u065f\u0670\u0640]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/[٠-٩]/g, d => AR.indexOf(d)).replace(/٫/g, '.').replace(/½/g, ' نص ').replace(/¼/g, ' ربع ');
const words = s => plain(s).replace(/[^\p{L}\p{N}]+/gu, ' ').trim().split(' ').filter(Boolean).map(w => w.length > 3 ? w.replace(/^(?:[وبفك]?ال|لل)(?=.{2})/, '') : w);
const set = t => new Set(plain(t).split(' ')), hit = (ws, s) => ws.some(w => s.has(w) || s.has(w.replace(/^[وب]/, '')));

const SECTION = [['drink', /مشروب|عصير|عصاير|ساقع|سخن|كوكتيل|سموذي|قهوه|drink|juice|coffee/], ['dessert', /حلو|حلا(?!ل)|تحليه|ديزرت|dessert|sweet/], ['sauce', /صوص|صلص|اضاف|sauce|extra/], ['side', /سلط|مقبل|جانبي|شورب|جنبها|salad|side|starter/]];
const DRINK = set('شاي قهوه نسكافيه كابتشينو لاتيه اسبريسو موكا كركديه ينسون سحلب بيبسي كولا كوكاكولا سفن سبرايت فانتا ميرندا مياه ميه عصير سموذي ميلك شيك موهيتو لمون ليمون ليمونادا كانز صودا سوبيا عرقسوس عناب'), DESSERT = set('كنافه بسبوسه قطايف بقلاوه مهلبيه كيك كيكه تشيز ايس جيلاتي وافل كريب_حلو بان_كيك كراميل براونيز كوكيز تورته حلاوه مشلتت_بالعسل'), SAUCE = set('صوص تومايه توميه كاتشب مايونيز'), SIDE = set('سلطه بطاطس رز ارز مخلل مخللات طرشي طحينه بابا حمص عيش خبز شوربه كول ورق سمبوسك مقبلات بابغنوج');
const MEAT = set('لحمه لحم لحوم كفته كباب ضاني كندوز بتلو عجالي سجق كبده كوارع ممبار ستيك استيك ريش طرب نيفه برجر حواوشي هامبرجر بسطرمه شاورما موزه فخده'), BIRD = set('فراخ فرخه دجاج شيش طاووق بانيه زنجر كرسبي استربس ناجتس اجنحه وينجز حمام بط بطه ديك وراك صدور'), FISH = set('سمك اسماك جمبري تونه سالمون بلطي بوري سبيط كاليماري كابوريا فيليه رنجه فسيخ ماكريل'), BAKED = set('عيش خبز مكرونه بيتزا فطير فطيره برجر حواوشي ساندوتش سندوتش سندوتشات ساندوتشات توست كريب بانيه كيك كيكه بسبوسه كنافه بقلاوه رقاق باستا نجرسكو سبيط_مقلي بشاميل كشري زنجر كرسبي وافل');
const IN = [['لحمة', MEAT], ['فراخ', BIRD], ['سمك', FISH], ['جبنة', set('جبنه جبن موتزاريلا موزاريلا شيدر رومي بيتزا تشيز نجرسكو حلومي فيتا')], ['لبن', set('لبن حليب زبادي كريمه قشطه مهلبيه بشاميل لاتيه كابتشينو سحلب نجرسكو ايس')], ['بيض', set('بيض بيضه اومليت عجه شكشوكه مايونيز')], ['مكسرات', set('مكسرات لوز بندق فستق كاجو نوتيلا بقلاوه')], ['سمسم', set('سمسم طحينه حلاوه')], ['قمح', BAKED], ['خل', set('خل مخلل مخللات طرشي')], ['توم', set('توم ثوم توميه تومايه')], ['بصل', set('بصل')], ['شطة', set('شطه حار حاره سبايسي هريسه')]];

export function kindOf(i, section = '') {
  const w = words(i.name), first = w[0] || '', has = s => hit(w, s), food = has(MEAT) || has(BIRD) || has(FISH);
  if (has(DRINK) && !food) return 'drink';
  if (has(DESSERT) || /ام علي|(^| )ا?رز ب?لبن|بان كيك|ايس كريم/.test(plain(i.name))) return 'dessert';
  if (SAUCE.has(first)) return 'sauce';
  if (SIDE.has(first) && !food) return 'side';
  const c = plain(section); for (const [k, r] of SECTION) if (r.test(c) && !(food && k !== 'sauce')) return k;
  return 'main';
}

const NUM = { واحد: 1, فرد: 1, شخص: 1, نفر: 1, فردين: 2, شخصين: 2, نفرين: 2, اتنين: 2, تلاته: 3, ثلاثه: 3, تلات: 3, اربعه: 4, اربع: 4, خمسه: 5, خمس: 5, سته: 6, ست: 6, سبعه: 7, سبع: 7, تمانيه: 8, تمنيه: 8, تمن: 8, تسعه: 9, عشره: 10, عشر: 10 }, W = Object.keys(NUM).join('|'), num = t => NUM[t] || Number(t);
const clamp = n => Math.max(1, Math.min(20, n));
// two kilos of meat feed about three people: the studio's own measure. Change it here only.
export const PER_KILO = 1.5;
// how many it feeds when the text really says it. null: nothing about it is written
export function written(i) {
  const t = plain(`${i.name} ، ${i.desc || ''}`).replace(/\s+/g, ' '); let m;
  if (m = t.match(new RegExp(`(?:يكف|تكف|يقض|تقض|يشبع|تشبع)\\S*\\s+(?:حوالي |لحد |من \\d+ ل)?(\\d{1,2}|${W})(?![\\p{L}\\d])`, 'u')) || t.match(/(?<![\d.])(\d{1,2}) ?(?:افراد|فرد|اشخاص|شخص|انفار|نفر)/) || t.match(new RegExp(`(?:^|[ (،])(?:ل|لـ)? ?(${W}) (?:افراد|اشخاص|انفار)`)) || t.match(/(?:^|[ (،])ل(فردين|شخصين|نفرين|فرد|شخص|نفر)(?!\p{L})/u) || t.match(/(?:^|[ (،])(فردين|شخصين|نفرين)(?!\p{L})/u)) return clamp(num(m[1]));
  return null;
}
export function kilos(text) {
  const t = plain(text).replace(/\s+/g, ' '); let m;
  if (m = t.match(/(\d+(?:\.\d+)?) ?(?:جرام|جم|غرام|gm?(?![a-z]))/)) return +m[1] / 1000;
  const part = { نص: .5, نس: .5, نصف: .5, ربع: .25, تلت: .33, تمن: .125 };
  if (m = t.match(/(?<![\p{L}])(نصف|نص|نس|ربع|تلت|تمن) ?(?:ال)?ك(?:يلو|جم|ج)/u)) return part[m[1]];
  if (m = t.match(/(\d) ?\/ ?(\d) ?(?:كيلو|كجم)/)) return m[1] / m[2];
  if (m = t.match(new RegExp(`(?:(\\d+(?:\\.\\d+)?|${W}) ?)?(?:كيلو|كجم|kg)(ين)?(?: و ?(نصف|نص|نس|ربع|تلت))?`))) return (m[1] ? num(m[1]) : m[2] ? 2 : 1) + (part[m[3]] || 0);
  return null;
}
export function servesOf(i, kind = 'main') {
  const said = written(i); if (said) return said;
  if (kind !== 'main' && kind !== 'side') return 1;
  const t = plain(`${i.name} ، ${i.desc || ''}`), k = kilos(t); if (k) return clamp(Math.round(k * (kind === 'side' ? 4 : PER_KILO)));
  if (/عائلي|عائليه|عيله|فاميلي|family/.test(t)) return 4;
  if (/(نص|نصف|ربع) (فرخه|دجاجه|بطه)/.test(t)) return 1;
  if (/فرخه|دجاجه/.test(t)) return 3; if (/(^|\s)(بطه|ديك رومي)/.test(t)) return 4;
  const m = t.match(/(\d{1,2}) ?(?:قطع|قطعه|حته|حتت)/); if (m && +m[1] > 4) return clamp(Math.round(m[1] / 3));
  return 1;
}
export const inOf = i => { const w = words(`${i.name} ${i.desc || ''}`); return IN.filter(([, s]) => hit(w, s)).map(([t]) => t).slice(0, 6); };
export function guess(i, section = '') { const kind = kindOf(i, section); return { kind, serves: servesOf(i, kind), contains: inOf(i) }; }
