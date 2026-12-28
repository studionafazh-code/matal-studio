// يبني assets/home.css (الخط + الأيقونات + كلاسات Tailwind المستخدمة في index.html بس)
// لازم يتشغّل بعد أي كلاس أو أيقونة جديدة في index.html:  cd .home && npm i && npm run build
import { readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import postcss from "postcss";
import tailwind from "tailwindcss";
import cssnano from "cssnano";

const page = "../index.html";
let html = readFileSync(page, "utf8");

// كل أيقونة مكتوبة في الصفحة أو في الجافاسكريبت. اللي من غير نوع قبلها تبقى solid
const icons = new Set([...html.matchAll(/fa-(solid|regular) (fa-[a-z0-9-]+)/g)].map((m) => `${m[1]} ${m[2]}`));
for (const [name] of html.matchAll(/\bfa-[a-z0-9-]+/g)) {
  if (["fa-solid", "fa-regular", "fa-spin"].includes(name)) continue;
  if (![...icons].some((i) => i.endsWith(` ${name}`))) icons.add(`solid ${name}`);
}
const iconCss = [...icons].sort().map((icon) => {
  const [style, name] = icon.split(" ");
  const svg = readFileSync(`node_modules/@fortawesome/fontawesome-free/svgs/${style}/${name.slice(3)}.svg`, "utf8");
  const width = svg.match(/viewBox="0 0 (\d+) 512"/)[1];
  const path = svg.match(/<path d="([^"]+)"/)[1];
  return `.fa-${style}.${name}{--w:${width};--i:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 ${width} 512'%3E%3Cpath d='${path}'/%3E%3C/svg%3E")}`;
}).join("\n");

const source = [
  readFileSync("fonts.css", "utf8"),
  "@tailwind base;",
  readFileSync("icons.css", "utf8"),
  iconCss,
  "@tailwind components;@tailwind utilities;",
].join("\n");
const { css } = await postcss([tailwind("./tailwind.config.cjs"), cssnano({ preset: ["default", { svgo: false }] })]).process(source, { from: undefined });
writeFileSync("../assets/home.css", css);

// رقم نسخة في الرابط عشان المتصفح ما يستخدمش ملف قديم
const version = (file) => createHash("sha1").update(readFileSync(`../${file}`)).digest("hex").slice(0, 8);
html = html.replace(/(assets\/(?:home\.css|talloul\.js))\?v=\w*/g, (_, file) => `${file}?v=${version(file)}`);
writeFileSync(page, html);
console.log(`home.css ${(css.length / 1024).toFixed(1)} KB, ${icons.size} icons`);
