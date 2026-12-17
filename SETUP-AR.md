# دليل تشغيل موقع مَطَل ستوديو

## الملفات
- `public/index.html`: الموقع الحالي بتصميمه العربي والإنجليزي.
- `public/admin.html` و`public/admin.js`: لوحة الإدارة.
- `functions/api/[[path]].js`: التحقق من كلمة المرور والجلسة والاتصال الآمن بقاعدة Firebase ورفع الصور.
- `wrangler.toml`: ربط المشروع بمخزن الصور R2.

## قبل رفع المشروع
1. افتح Firebase Console ثم Realtime Database ثم Rules.
2. استبدل القواعد القديمة بالقواعد الموجودة في `firebase-database.rules.json` ثم اضغط Publish.
3. من Project settings → Service accounts → Generate new private key نزّل ملف JSON. احتفظ به عندك فقط؛ لا ترفعه على GitHub ولا ترسله لأي شخص.
4. ملاحظة: مشروع Firebase ظاهر على خطة Spark، وخدمة Firebase Storage تتطلب خطة Blaze حاليًا. لذلك الصور في هذا المشروع محفوظة في Cloudflare R2 بدل Firebase Storage، مع بقاء نصوص الموقع في Realtime Database.

## رفع المشروع على GitHub
1. فك ضغط ملف المشروع على جهازك.
2. أنشئ Repository جديدًا على GitHub (يفضل Private).
3. ارفع محتويات المجلد كما هي، بحيث يكون `wrangler.toml` و`functions` و`public` في جذر المستودع.
4. تأكد أن ملف Service Account غير موجود ضمن الملفات المرفوعة.

## نشر الموقع على Cloudflare
1. افتح Cloudflare Dashboard → Workers & Pages وأنشئ Pages project مرتبطًا بمستودع GitHub.
2. Build command: اتركه فارغًا. Build output directory: `public`.
3. من R2 أنشئ Bucket باسم `matal-studio-images`.
4. في إعدادات Pages → Settings → Bindings (أو R2 bucket bindings) أضف R2 binding بالاسم `MATAL_IMAGES` واربطه بالـ bucket `matal-studio-images`.
5. في Settings → Variables and Secrets أضف الأسرار التالية في Production:
   - `ADMIN_PASSWORD`: كود دخول لوحة الإدارة الذي اخترته.
   - `SESSION_SECRET`: قيمة عشوائية طويلة جدًا (32 بايت عشوائي على الأقل).
   - `FIREBASE_SERVICE_ACCOUNT`: افتح ملف JSON الذي نزّلته من Firebase وانسخ محتواه كاملًا كقيمة Secret. لا تضعه في GitHub أو في أي ملف بالمشروع.
6. أعد نشر المشروع بعد إضافة الأسرار والـ R2 binding.

## حماية محاولات الدخول
من Cloudflare Security / WAF أنشئ Rate Limiting Rule على المسار `/api/login` لتحد من المحاولات المتكررة من نفس عنوان IP (مثلًا 5 محاولات في الدقيقة ثم حظر مؤقت أو Challenge). لا تترك نقطة الدخول دون تحديد للمحاولات.

## التجربة
- افتح رابط Cloudflare Pages ثم أضف `/admin`.
- سجّل الدخول بكود `ADMIN_PASSWORD` الذي أضفته كـ Secret.
- أول دخول يستورد الخدمات الثلاثة ونماذج الأعمال الخمسة الموجودة حاليًا في الموقع تلقائيًا إلى Firebase/R2.
- جرّب تعديل خدمة، وإضافة نموذج عمل بصورته الرئيسية وصوره الداخلية، وإضافة رابط تواصل.
- افتح الموقع في نافذة خاصة للتأكد من ظهور التغييرات للزوار.

## ربط الدومين الحالي
بعد اختبار رابط `pages.dev`، أضف الدومين من Pages → Custom domains واتبع تعليمات DNS. لا تحذف إعدادات الاستضافة الحالية قبل التأكد من أن النسخة الجديدة تعمل.

## حدود الأمان
كود الدخول لا يُرسل إلى المتصفح ولا يُحفظ في Firebase؛ التحقق يتم على السيرفر. ملف Service Account و`SESSION_SECRET` يظلان أسرارًا في Cloudflare. لا توجد حماية مطلقة ضد كل أنواع الاختراق، لذلك حدّث الأسرار عند الاشتباه بتسريبها، واستخدم مستودع GitHub خاصًا، وفعّل Rate Limiting، ولا تنشر مفاتيح الخدمة مطلقًا.
