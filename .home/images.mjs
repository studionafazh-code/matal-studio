// يحوّل صور الخدمات الأصلية (اللي في أول الريبو) لـ WebP بمقاسات الموبايل والكمبيوتر
// التشغيل: npm run images
import sharp from "sharp";
const photos = {
  launch: "باقة افتتاح المشروع.jpg",
  print: "المطبوعات التجارية.jpg",
  menu: "المنيو الرقمي.jpg",
  identity: "تصميم الهوية البصرية والشعارات.jpg",
  web: "تصميم المواقع.jpg",
};
for (const [name, file] of Object.entries(photos)) {
  for (const width of [640, 960, 1200]) {
    const out = `../assets/services/${name}-${width}.webp`;
    const info = await sharp(`../${file}`).resize({ width }).webp({ quality: 80, effort: 6 }).toFile(out);
    console.log(out, `${info.width}x${info.height}`, `${Math.round(info.size / 1024)} KB`);
  }
}
