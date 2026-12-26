// Everything about "على كيفك" that may change later: its name, its line, its address, and the lists it offers.
// build.mjs also puts NAME, LINE and SHORT into the HTML pages wherever {{NAME}}, {{LINE}} or {{SHORT}} is written.
export const NAME = 'على كيفك';
export const LINE = 'قول معاك كام ونفسك في إيه، وإحنا نختارلك الأكل';
export const SHORT = 'نختارلك الأكل';
export const PATH = '/kefak';

export const KINDS = { main: 'طبق رئيسي', side: 'طبق جانبي', drink: 'مشروب', dessert: 'حلو', sauce: 'صوص وإضافات' };
export const SPICY = { none: 'عادي', medium: 'وسط', hot: 'حار' };
export const SERVICE = { dine: 'في المكان', pickup: 'استلام', delivery: 'توصيل' };
export const TAGS = ['لحمة', 'فراخ', 'سمك', 'جبنة', 'لبن', 'بيض', 'مكسرات', 'سمسم', 'قمح', 'خل', 'توم', 'بصل', 'شطة'];
// the owner's explicit "none of these". Kept as the only content of the item, so the item counts as complete
export const NONE = 'ولا حاجة من دول';
// asked in this order, by the talk and by the page itself when the AI is down
export const ASK = { place: 'إنتوا فين؟ عشان ماأرشحلكش أكل في آخر الدنيا.', people: 'إنتوا كام واحد؟', budget: 'ومعاكم كام للأكل كله؟' };
export const askFor = (k, people, service) => k === 'budget' && people === 1 ? 'ومعاك كام للأكل كله؟' : k === 'place' && service === 'delivery' ? 'التوصيل لفين؟ اكتب اسم المنطقة.' : ASK[k];
// the talk opens with what they want and how they want it. The place is asked every time and never assumed.
export const OPEN = 'نفسك في إيه؟ وعايزه توصيل ولا هتاكل في المطعم؟';
export const WAYS = [{ t: 'توصيل', set: { service: 'delivery' } }, { t: 'هاكل في المطعم', set: { service: 'dine' } }, { t: 'هستلمه بنفسي', set: { service: 'pickup' } }, { t: 'مش فارقة', set: { service: null } }];
export const WAIT = 'ثواني أشوف.';
export const WANTS = ['لحمة', 'فراخ', 'سمك', 'مشويات', 'بيتزا', 'برجر', 'كشري', 'فول وطعمية', 'حلو'];
export const AVOIDS = ['الحار', 'لحمة', 'فراخ', 'سمك', 'جبنة', 'لبن', 'خل', 'توم', 'بصل'];
export const ALLERGENS = ['مكسرات', 'سمسم', 'لبن', 'بيض', 'سمك', 'قمح', 'فول سوداني', 'صويا'];

const EG = ['القاهرة', 'الجيزة', '6 أكتوبر', 'الشيخ زايد', 'القليوبية', 'الإسكندرية', 'المنصورة', 'طنطا', 'المحلة الكبرى', 'الزقازيق', 'العاشر من رمضان', 'دمنهور', 'كفر الشيخ', 'شبين الكوم', 'دمياط', 'بورسعيد', 'الإسماعيلية', 'السويس', 'الفيوم', 'بني سويف', 'المنيا', 'أسيوط', 'سوهاج', 'قنا', 'الأقصر', 'أسوان', 'الغردقة', 'شرم الشيخ', 'العريش', 'مرسى مطروح', 'الوادي الجديد'];
const SA = ['الرياض', 'جدة', 'مكة', 'المدينة المنورة', 'الدمام', 'الخبر', 'الطائف'];
export const CITIES = [...EG, ...SA];
export const cityCurrency = c => SA.includes(c) ? 'SAR' : 'EGP';
export const MONEY = { EGP: 'جنيه', SAR: 'ريال', AED: 'درهم', KWD: 'دينار', QAR: 'ريال', BHD: 'دينار', OMR: 'ريال', JOD: 'دينار', USD: 'دولار' };

// what is still empty on an item. Nothing here stops it from being recommended: the search estimates the rest
export const missing = i => [!i.kind && 'نوعه', !i.serves && 'يكفّي كام فرد', !i.contains?.length && !i.auto && 'فيه إيه'].filter(Boolean);
