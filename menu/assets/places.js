// الأماكن في ملف واحد: القايمة، والجيران، ومين يظهر لمين. ضيف منطقة هنا بس.
// [id, الاسم, المجموعة, كلمات تانية الناس بتكتبها, الجيران, نص المنطقة على الخريطة]
// لو ضفت منطقة: المطاعم اللي محددة كيلومترات بتاخدها أول ما صاحبها يحفظ بياناته تاني
const Z = [
  ['nasr', 'مدينة نصر', 'القاهرة', ['نصر', 'عباس العقاد', 'مكرم عبيد', 'زهراء مدينة نصر'], ['heliopolis', 'newcairo', 'abbasia', 'mokattam'], [30.056,31.345]],
  ['heliopolis', 'مصر الجديدة والنزهة', 'القاهرة', ['مصر الجديدة', 'النزهة', 'روكسي', 'الكوربة', 'شيراتون', 'هليوبوليس', 'منشية البكري', 'ألماظة', 'جسر السويس'], ['nasr', 'ainshams', 'abbasia'], [30.1,31.34]],
  ['newcairo', 'التجمع والرحاب', 'القاهرة', ['التجمع', 'التجمع الخامس', 'التجمع الاول', 'القاهرة الجديدة', 'الرحاب'], ['nasr', 'mokattam', 'shorouk'], [30.03,31.47]],
  ['shorouk', 'الشروق ومدينتي', 'القاهرة', ['الشروق', 'مدينتي'], ['newcairo', 'obour', 'badr'], [30.12,31.62]],
  ['badr', 'بدر والعاصمة الإدارية', 'القاهرة', ['مدينة بدر', 'العاصمة الادارية', 'العاصمة'], ['shorouk'], [30.08,31.73]],
  ['maadi', 'المعادي', 'القاهرة', ['زهراء المعادي', 'دجلة', 'البساتين', 'طرة'], ['oldcairo', 'mokattam', 'helwan'], [29.96,31.26]],
  ['helwan', 'حلوان و15 مايو', 'القاهرة', ['حلوان', '15 مايو', 'التبين', 'المعصرة'], ['maadi'], [29.845,31.33]],
  ['mokattam', 'المقطم', 'القاهرة', ['منشية ناصر', 'الدويقة'], ['nasr', 'newcairo', 'maadi'], [30.02,31.3]],
  ['oldcairo', 'مصر القديمة والمنيل', 'القاهرة', ['مصر القديمة', 'المنيل', 'السيدة زينب', 'دار السلام', 'الملك الصالح', 'المنيرة'], ['downtown', 'maadi', 'giza'], [30.01,31.23]],
  ['downtown', 'وسط البلد', 'القاهرة', ['التحرير', 'جاردن سيتي', 'عابدين', 'الحسين', 'العتبة', 'الازبكية', 'باب الشعرية', 'باب اللوق', 'الموسكي', 'الدرب الأحمر', 'رمسيس', 'غمرة', 'الجمالية', 'بولاق أبو العلا'], ['zamalek', 'oldcairo', 'shobra', 'abbasia', 'dokki'], [30.045,31.24]],
  ['zamalek', 'الزمالك', 'القاهرة', [], ['downtown', 'dokki'], [30.061,31.22]],
  ['shobra', 'شبرا', 'القاهرة', ['روض الفرج', 'الساحل', 'الشرابية', 'الزاوية الحمراء'], ['downtown', 'abbasia', 'shobrakheima'], [30.08,31.245]],
  ['abbasia', 'العباسية وحدائق القبة', 'القاهرة', ['العباسية', 'حدائق القبة', 'الزيتون', 'حدائق الزيتون', 'سراي القبة', 'كوبري القبة', 'الأميرية', 'الوايلي'], ['downtown', 'nasr', 'heliopolis', 'shobra', 'ainshams'], [30.075,31.285]],
  ['ainshams', 'عين شمس والمطرية', 'القاهرة', ['عين شمس', 'المطرية', 'المرج', 'عزبة النخل'], ['heliopolis', 'abbasia', 'salam'], [30.13,31.32]],
  ['salam', 'مدينة السلام', 'القاهرة', ['النهضة'], ['ainshams', 'obour'], [30.165,31.42]],
  ['zayed', 'الشيخ زايد', 'الجيزة', ['زايد', 'شيخ زايد', 'بيفرلي هيلز'], ['october'], [30.04,30.98]],
  ['october', '6 أكتوبر', 'الجيزة', ['اكتوبر', 'السادس من اكتوبر', 'ستة اكتوبر', 'حدائق اكتوبر', 'الحصري'], ['zayed', 'hadayek'], [29.96,30.93]],
  ['hadayek', 'حدائق الأهرام', 'الجيزة', ['هضبة الاهرام'], ['october', 'haram'], [29.97,31.1]],
  ['haram', 'الهرم وفيصل', 'الجيزة', ['الهرم', 'فيصل', 'الطالبية', 'المريوطية', 'كرداسة'], ['hadayek', 'giza', 'dokki'], [29.99,31.16]],
  ['giza', 'ميدان الجيزة والمنيب', 'الجيزة', ['ميدان الجيزة', 'المنيب', 'العمرانية'], ['haram', 'dokki', 'oldcairo'], [30.005,31.21]],
  ['dokki', 'الدقي والمهندسين والعجوزة', 'الجيزة', ['الدقي', 'المهندسين', 'العجوزة', 'ميت عقبة', 'أرض اللواء', 'بولاق الدكرور'], ['zamalek', 'downtown', 'giza', 'haram', 'imbaba'], [30.045,31.205]],
  ['imbaba', 'إمبابة والوراق', 'الجيزة', ['امبابة', 'الوراق', 'الكيت كات'], ['dokki'], [30.08,31.205]],
  ['shobrakheima', 'شبرا الخيمة', 'القليوبية', [], ['shobra', 'qalyub'], [30.125,31.255]],
  ['qalyub', 'قليوب والقناطر', 'القليوبية', ['قليوب', 'القناطر'], ['shobrakheima'], [30.18,31.205]],
  ['obour', 'العبور', 'القليوبية', [], ['shorouk', 'salam'], [30.21,31.47]],
  ['banha', 'بنها', 'القليوبية', [], [], [30.466,31.185]],
];
// المدن دي كل واحدة مكان واحد لحد ما يبقى فيها مطاعم كتير
const EG = ['الإسكندرية', 'المنصورة', 'طنطا', 'المحلة الكبرى', 'الزقازيق', 'العاشر من رمضان', 'دمنهور', 'كفر الشيخ', 'شبين الكوم', 'دمياط', 'بورسعيد', 'الإسماعيلية', 'السويس', 'الفيوم', 'بني سويف', 'المنيا', 'أسيوط', 'سوهاج', 'قنا', 'الأقصر', 'أسوان', 'الغردقة', 'شرم الشيخ', 'العريش', 'مرسى مطروح', 'الوادي الجديد'];
const SA = ['الرياض', 'جدة', 'مكة', 'المدينة المنورة', 'الدمام', 'الخبر', 'الطائف'];
const AT = [[31.2, 29.92], [31.04, 31.38], [30.79, 31], [30.97, 31.17], [30.59, 31.5], [30.3, 31.74], [31.04, 30.47], [31.11, 30.94], [30.55, 31.01], [31.42, 31.81], [31.26, 32.3], [30.6, 32.27], [29.97, 32.55], [29.31, 30.84], [29.07, 31.1], [28.1, 30.75], [27.18, 31.18], [26.56, 31.69], [26.16, 32.72], [25.69, 32.64], [24.09, 32.9], [27.26, 33.81], [27.91, 34.33], [31.13, 33.8], [31.35, 27.24], [25.44, 30.55]];
const SA_AT = [[24.71, 46.68], [21.54, 39.17], [21.39, 39.86], [24.47, 39.61], [26.43, 50.1], [26.22, 50.2], [21.27, 40.42]];
const ALIAS = { 'الإسكندرية': ['اسكندرية', 'سموحة', 'سيدي بشر', 'ميامي', 'المنتزه', 'العجمي', 'سيدي جابر', 'محرم بك', 'العصافرة', 'ستانلي', 'المندرة'], 'المحلة الكبرى': ['المحلة'], 'الدمام': ['دمام'], 'مرسى مطروح': ['مطروح'], 'العاشر من رمضان': ['العاشر'] };
const NEAR = { 'الدمام': ['الخبر'], 'الخبر': ['الدمام'] };

export const norm = (t) => String(t || '').toLowerCase()
  .replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d))
  .replace(/[ـ\u064b-\u0652]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/ة/g, 'ه').replace(/[ىئ]/g, 'ي')
  .replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/(^|\s)ال(?=\S{2})/g, '$1').replace(/\s+/g, ' ').trim();

export const ZONES = [
  ...Z.map(([id, name, group, words, near, at]) => ({ id, name, group, words, near, at, metro: 'cairo', country: 'EG', currency: 'EGP' })),
  ...EG.map((n, i) => ({ id: 'eg' + (i + 1), name: n, group: n, words: ALIAS[n] || [], near: [], at: AT[i], metro: n, country: 'EG', currency: 'EGP' })),
  ...SA.map((n, i) => ({ id: 'sa' + (i + 1), name: n, group: n, words: ALIAS[n] || [], near: NEAR[n] || [], at: SA_AT[i], metro: n, country: 'SA', currency: 'SAR' })),
];
const byName = new Map(ZONES.map((z) => [z.name, z.id]));
for (const z of ZONES) z.near = z.near.map((n) => byName.get(n) || n);
export const zone = (id) => ZONES.find((z) => z.id === id) || null;
// المسافة بين نص منطقتين بالكيلو، خط مستقيم. وكل المناطق اللي جوه عدد كيلومترات من منطقة، الأقرب الأول
export function km(a, b) {
  const [p, q] = [zone(a)?.at, zone(b)?.at]; if (!p || !q) return Infinity;
  const r = Math.PI / 180, h = Math.sin((q[0] - p[0]) * r / 2) ** 2 + Math.cos(p[0] * r) * Math.cos(q[0] * r) * Math.sin((q[1] - p[1]) * r / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}
export const within = (id, far) => { const c = zone(id)?.country; return ZONES.filter((z) => z.country === c && km(id, z.id) <= far).sort((a, b) => km(id, a.id) - km(id, b.id)).map((z) => z.id); };
export const GROUPS = [...new Set(ZONES.map((z) => z.group))];

const words = ZONES.flatMap((z) => [z.name, ...z.words].map((w) => [norm(w), z.id])).sort((a, b) => b[0].length - a[0].length);
const wide = ['القاهرة', 'الجيزة', 'القليوبية'].map((g) => [norm(g), g]);

// كلام الزبون عن مكانه (الجزء بتاع المكان بس، مش الرسالة كلها) => منطقة، أو محافظة واسعة، أو null
// "بزايد" و"للمعادي" و"وأكتوبر" نفس الكلمة من غير الحرف اللي لازق فيها
const at = new Map(), like = (w) => at.get(w) || at.set(w, new RegExp(`(?<= )[وف]?(?:[بلف]|بال|فال|لل)?${w}(?= )`, 'g')).get(w);
// أماكن اسمها فيه كلمة من القايمة وهي مش منها
const NOT = ['ساحل شمالي'];
// غلطة كتابة واحدة في اسم المكان (اتنين لو الاسم طويل): حرف زيادة أو ناقص أو متبدّل. الكلام العادي اللي شبه مكان مابيتحسبش
// في الأسماء القصيرة الحرف المتبدّل بحرف تاني مش غلطة: "شوربة" مش الكوربة، و"مصرية" مش المطرية
const PLAIN = new Set(['الوان', 'دمياطي']);
function off(a, b, max) { // عدد الغلطات بين كلمتين، أو أكبر من max
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let p, r = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) { const n = [i]; for (let j = 1; j <= b.length; j++) { n[j] = Math.min(r[j] + 1, n[j - 1] + 1, r[j - 1] + (a[i - 1] === b[j - 1] ? 0 : b.length < 7 ? 2 : 1)); if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) n[j] = Math.min(n[j], p[j - 2] + 1); } p = r; r = n; }
  return r[b.length];
}
const once = (x) => x.replace(/(.)\1+/g, '$1'), SOFT = words.filter(([w]) => w.length > 3).map(([w, id]) => ({ w, id, k: w.split(' ').length, max: w.length > 8 ? 2 : 1, flat: once(w) }));
function guess(t) {
  const ws = t.trim().split(' ').slice(0, 12), said = {}; let best = 3, ids = [];
  for (let k = 1; k < 5; k++) { said[k] = new Set(); for (let i = 0; i + k <= ws.length; i++) { const x = ws.slice(i, i + k).join(' '); for (const y of [x, x.replace(/^[وف]?(?:بال|فال|لل|[بلف])/, '')]) if (y.length > 4 && !PLAIN.has(y)) said[k].add(y); } }
  for (const { w, id, k, max, flat } of SOFT) for (const y of said[k] || []) {
    const n = once(y) === flat ? 1 : w.length < 5 ? 9 : off(y, w, max); if (n > max || n > best) continue;
    if (n < best) { best = n; ids = []; } if (!ids.includes(id)) ids.push(id);
  }
  return !ids.length ? null : ids.length === 1 ? { zone: ids[0], guess: true } : { choose: ids.slice(0, 3), guess: true };
}
export function resolve(text, soft = true) {
  let t = ` ${norm(text)} `;
  for (const w of NOT) t = t.replace(like(w), ' ');
  const found = [];
  for (const [w, id] of words) if (t.search(like(w)) >= 0) { if (!found.includes(id)) found.push(id); t = t.replace(like(w), ' '); }
  if (found.length === 1) return { zone: found[0] };
  if (found.length > 1) return { choose: found };
  const g = wide.find(([w]) => t.search(like(w)) >= 0);
  if (g) return { group: g[1], choose: ZONES.filter((z) => z.group === g[1]).map((z) => z.id) };
  if (!soft) return null;
  const h = t.replace(/(\S{3})ا(?= )/g, '$1ه'); // "القاهرا" و"الجيزا"
  return (h !== t && resolve(h, false)) || guess(t);
}

// علاقة مطعم بمكان الزبون. r = { zone, group, service: [], delivers: [] | ['*'], cloud }
// way: 'delivery' توصيل بس، 'dine' أو 'pickup' هيروح بنفسه، null الاتنين ينفعوا
// here في نفس المنطقة، delivers بيوصّل لها، near في منطقة جارة، vague نفس المحافظة ومنطقته مش مكتوبة،
// far نفس المدينة الكبيرة بس بعيد، unknown مكانه مش مكتوب خالص، null مايظهرش
export function relation(dinerId, r, way = null) {
  const d = zone(dinerId), z = zone(r.zone), svc = r.service || [], wantsDelivery = way === true || way === 'delivery', goes = way === 'dine' || way === 'pickup';
  if (!d) return null;
  if (!z) {
    if (wantsDelivery) return null;
    return r.group ? (r.group === d.group ? 'vague' : null) : 'unknown';
  }
  const list = r.delivers?.length ? r.delivers : [z.id];
  const brings = !goes && svc.includes('delivery') && (list.includes(d.id) || (list.includes('*') && z.metro === d.metro));
  if (wantsDelivery) return brings ? 'delivers' : null;
  const canGo = !svc.length || svc.includes('dine') || svc.includes('pickup');
  if (z.id === d.id) return canGo || brings ? 'here' : null;
  if (brings) return 'delivers';
  if (!canGo) return null;
  if (d.near.includes(z.id)) return 'near';
  return z.metro === d.metro ? 'far' : null;
}
export const RANK = { here: 1, delivers: 1, near: 2, vague: 3, far: 4, unknown: 5 };

/* ---------- نفس الحساب بالكلام: ورقة الطلب، ومعاينة صاحب المطعم، والخانات القديمة ---------- */
export const nameOf = (id) => zone(id)?.name || '';
export const currencyOf = (id) => zone(id)?.currency || 'EGP';
export const metroOf = (id) => { const z = zone(id); return z ? ZONES.filter((x) => x.metro === z.metro).map((x) => x.id) : []; };
export function placeText(r, dinerId, rel) {
  const z = zone(r.zone), d = zone(dinerId);
  if (r.cloud && z) return d && ['here', 'delivers'].includes(rel) ? `مطعم سحابي، بيوصّل ${d.name}` : `مطعم سحابي، بيوصّل ${r.radius ? `لحد ${r.radius} كيلو من` : 'في'} ${z.name}`;
  if (!z) return r.group ? `في ${r.group}، المنطقة مش مكتوبة` : 'المكان مش مكتوب';
  if (d && z.id !== d.id && rel === 'delivers') return `في ${z.name}، وبيوصّل ${d.name}`;
  if (d && rel === 'near') return `في ${z.name}، جنب ${d.name}`;
  return `في ${z.name}`;
}
// مين هيشوف المطعم ده، محسوبة من relation نفسها
export function reach(r) {
  const out = { first: [], next: [], brings: [] };
  for (const d of ZONES) {
    const rel = relation(d.id, r);
    if (rel === 'here') out.first.push(d.name); else if (rel === 'near') out.next.push(d.name);
    if (relation(d.id, r, true)) out.brings.push(d.name);
  }
  return out;
}
// المدينة والحي زي ما الكود القديم بيعرفهم، عشان الرجوع للنسخة القديمة يفضل شغال
const TOWNS = ['zayed', 'october'];
export function legacy({ zone: id, group, note }) {
  const z = zone(id);
  if (z) return z.group === z.name || TOWNS.includes(z.id) ? { city: z.name, area: '' } : { city: z.group, area: z.name };
  return group ? { city: group, area: note || '' } : { city: note || '', area: '' };
}
// البحث بالكتابة: أي اسم أو كلمة فيها اللي اتكتب
export function find(q) {
  const f = norm(q); if (!f) return ZONES;
  const exact = resolve(q), first = exact?.zone ? [zone(exact.zone)] : [];
  return [...new Set([...first, ...ZONES.filter((z) => [z.name, ...z.words].some((w) => norm(w).includes(f)))])];
}
