# الكارت في محفظة الموبايل

## القرارات
| السؤال | القرار | ليه |
|---|---|---|
| التوقيع فين | على سيرفر Cloudflare نفسه (`server/src/pass.js`) | قياس محلي: حوالي 1.1ms معالجة للكارت، والخطة المجانية 10ms. القياس على Cloudflare الحقيقي: متجربش |
| إشعارات Apple | من نفس السيرفر بشهادة الكارت (`mtls_certificates`، اسمه `APNS`). البديل لو ما نفعش: دالة Supabase | الرمز المتوصّل دلوقتي مالوش صلاحية رفع شهادات، فالخطوة دي **متجربتش على Apple الحقيقية** |
| مكان صور الأختام | في KV (`BACKUPS`، مفاتيح `art:1:*`)، 121 مجموعة، 32MB | مجاني، ومن غير رسم وقت الطلب. لو شكل ختم اتغير: زوّد الرقم `1` في `build-wallet.mjs` و`wallet.js` |
| التحديث | القاعدة بتكتب "الكارت ده اتغير" في نفس خطوة الختم، وغرفة منفصلة بتبعته بعد ثانية ونص | الختم مايستناش. كذا ختم = تحديث واحد. من غير cron زيادة |
| إعادة المحاولة | دقيقة، 5، 30، ساعتين، وبعد الخامسة يتسجل في `card_errors` وكل 6 ساعات لمدة أسبوع | |
| ربط الكارت | بالزبون (`shop_id` + `seed`) | بعد الهدية نفس الكارت يرجع صفر |
| كروت قديمة من غير `seed` | مايظهرش لها زرار (`no_card`). مفيش ولا كارت كده على القاعدة الحقيقية يوم 2026-12-27 | اختراع رمز ليها كان هيبوّظ لينك الزبون |
| الـ QR | `MATAL2.<43 حرف>`، محسوب من سر السيرفر، والقاعدة فيها hash بس | قوته = الأربع أرقام: يلاقي الزبون في محله بس |
| مشاركة الكارت | مقفولة (`sharingProhibited`) | ضهر الكارت فيه لينك الزبون الخاص |
| لوجو المحل | PNG يدخل زي ما هو. WebP أو JPG: شكل ختم المحل بداله في Apple | Apple بتقبل PNG بس |
| بيانات تواصل المحل | اسم المحل بس | مفيش خانة تواصل في الكارت، والمطلوب من غير خانات جديدة |
| عنوان خدمة التحديث | `https://matal-card.matal-studio0.workers.dev/api/wallet` | **مايتغيرش بعد أول كارت حقيقي** |
| `GATE_SECRET` | **مايتغيرش** بعد أول كارت حقيقي | رموز الكروت محسوبة منه |
| Pass Type ID | الاقتراح `pass.gd.work.matal-studio.card` | مايتغيرش بعد أول كارت. السيرفر بيقراه من الشهادة نفسها |
| خدمة زي WalletWallet | ما استخدمناهاش | موقعها مقفول من هنا، فعملنا صورة: `pictures/wallet-look.png` |

## تشغيل Apple (بعد "ادفع Apple")
1. صاحب الحساب يشترك في `developer.apple.com/programs/enroll`: الدخول والاسم والشروط والدفع بنفسه.
2. Certificates, Identifiers & Profiles ← Identifiers ← Pass Type IDs ← زي الاقتراح فوق.
3. على اللابتوب (الملفات تفضل عليه، ومتدخلش الريبو):
```bash
openssl req -new -newkey rsa:2048 -nodes -keyout pass.key -out pass.csr -subj "/CN=Matal Card"
```
4. ارفع `pass.csr`، نزّل `pass.cer`، ونزّل شهادة Apple WWDR ‏G4، وحوّلهم:
```bash
openssl x509 -inform DER -in pass.cer -out pass.pem && openssl x509 -inform DER -in AppleWWDRCAG4.cer -out wwdr.pem
```
5. الشهادة لإشعارات Apple (بيرد برقم، يتحط في `wrangler.jsonc` كـ `"mtls_certificates": [{ "binding": "APNS", "certificate_id": "..." }]`):
```bash
wrangler mtls-certificate upload --cert pass.pem --key pass.key --name matal-card-apns
```
6. الأسرار، على التجربة الأول (`--env trial`):
```bash
for n in CERT:pass.pem KEY:pass.key WWDR:wwdr.pem; do wrangler secret put APPLE_${n%%:*} --env trial -c .card/server/wrangler.jsonc < ${n#*:}; done
```
7. صور الأختام مرة واحدة: `node .card/build-wallet.mjs`، وبعدها `wrangler kv bulk put .card/dist-wallet/kv-0.json --binding BACKUPS --remote --env trial -c .card/server/wrangler.jsonc`، ونفسه `kv-1` و`kv-2`.
8. الزرار الرسمي بالعربي من `developer.apple.com/wallet/add-to-apple-wallet-guidelines` (زرار "Download badge files"، وفيه شروط يوافق عليها صاحب الحساب) ← `card/assets/wallet/apple-wallet-ar.svg`. من غير الملف ده الزرار مايظهرش.
9. `WALLETS` = `"apple"` في `wrangler.jsonc`، ونشر التجربة. بعد "انشر": نفس الخطوات من غير `--env trial`.

## تشغيل Google (بعد "ابدأ Google")
الكود جاهز ومتجرب على Google وهمي. الناقص: `GOOGLE_ISSUER` و`GOOGLE_KEY` (ملف JSON كما هو) كأسرار، والزرار `card/assets/wallet/google-wallet-ar.svg`، وموافقة Google على النشر، وبعدها `WALLETS` = `"apple google"`. مواصفات Google الحالية اتراجعت من البحث بس لأن موقعها مقفول من هنا، فلازم تتأكد أول ما الحساب يتفتح.

## التجديد كل سنة
"إدارة مطل" بتنبّه قبل الانتهاء بـ 30 يوم. كرر الخطوات 3 إلى 6 بنفس الـ Pass Type ID، وغيّر `certificate_id`. الكروت اللي عند الزباين تفضل شغالة.

## الرجوع
- **إيقاف الزرار:** `WALLETS` = `""` ونشر. الكروت الموجودة تفضل تتحدّث.
- **إيقاف كل المحفظة:** امسح أسرار `APPLE_*` و`GOOGLE_*` من السيرفر، ثم شغّل `sql/04_back.sql`. مفيش بيانات بتتمسح، و`04_wallet.sql` بيرجّعها.
- الختم والكارت على الويب مالهمش علاقة بكل ده.
