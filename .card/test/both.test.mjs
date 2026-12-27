// Matal Menu and the loyalty card open side by side in one browser, against a stand-in that keeps one living code for each account, as Supabase does.
//   SITE=<folder with card/ and menu/> node --test both.test.mjs
import { test, before, after, beforeEach } from 'node:test'; import assert from 'node:assert/strict'; import { createRequire } from 'node:module'; import { readFileSync, existsSync, statSync } from 'node:fs'; import { join, dirname } from 'node:path'; import { fileURLToPath } from 'node:url';
const { chromium } = createRequire(import.meta.url)('playwright'), SITE = process.env.SITE || join(dirname(fileURLToPath(import.meta.url)), '../..'), B = 'https://matal-studio.work.gd', MAIL = 'owner@example.com';
const TYPE = { html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', woff2: 'font/woff2', webp: 'image/webp', png: 'image/png' };
let b, c, code, mails, asked; const jwt = 'h.' + Buffer.from('{"sub":"u1","exp":4000000000}').toString('base64url') + '.s', cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
const session = { access_token: jwt, token_type: 'bearer', expires_in: 3600, expires_at: 4e9, refresh_token: 'r', user: { id: 'u1', email: MAIL, aud: 'authenticated', app_metadata: {}, user_metadata: {}, created_at: '2026-01-01' } };
before(async () => { b = await chromium.launch(); }); after(() => b.close());
async function browser() {
  const x = await b.newContext({ viewport: { width: 390, height: 844 } });
  await x.route('**/*', r => {
    const q = r.request(), u = new URL(q.url()), say = (o, status = 200) => r.fulfill({ status, headers: cors, contentType: 'application/json', body: JSON.stringify(o) });
    if (q.method() === 'OPTIONS') return r.fulfill({ status: 204, headers: cors });
    if (u.pathname === '/api/challenge') return say({ ts: 1, sig: 's', bits: 1 });
    if (u.pathname === '/api/send-code') { code = String(10000000 + mails.length * 1111111); mails.push(code); return say({ ok: true, digits: 8 }); }
    if (u.pathname === '/auth/v1/verify') { const d = q.postDataJSON(); if (d.token !== code) return say({ code: 403, error_code: 'otp_expired', msg: 'Token has expired or is invalid' }, 403); code = null; return say(session); }
    if (u.origin !== B) { asked.push(u.host + u.pathname); return say({ error: 'server' }, 500); }
    let f = join(SITE, u.pathname); f = [f, f + '.html', join(f, 'index.html')].find(p => existsSync(p) && statSync(p).isFile()); return f ? r.fulfill({ status: 200, contentType: TYPE[f.split('.').pop()] || 'text/plain', body: readFileSync(f) }) : r.fulfill({ status: 404, body: '' });
  });
  return x;
}
beforeEach(async () => { await c?.close(); code = null; mails = []; asked = []; c = await browser(); });
const open = async (u, x = c) => { const p = await x.newPage(); await p.goto(B + u); await p.waitForSelector('.auth input[type=email], .auth .code'); return p; };
const ask = async p => { await p.fill('.auth input[type=email]', MAIL); await p.click('.auth .btn'); await p.waitForSelector('.auth .code', { timeout: 15000 }); };
const inside = p => p.waitForFunction(() => !document.querySelector('.auth .code'), null, { timeout: 8000 });
const MENU = '/menu/app', CARD = '/card/app';
for (const [one, two] of [[MENU, CARD], [CARD, MENU]]) test(`${one} ثم ${two}: كود واحد يدخّل الاتنين`, async () => {
  const p = await open(one), q = await open(two); await ask(p); await ask(q); assert.equal(mails.length, 1, 'رسالة واحدة'); assert.match(await q.textContent('.auth .msg'), /نفس الكود/);
  await q.fill('.auth .code', mails[0]); await inside(q); await inside(p); assert.ok(asked.length >= 2, 'الصفحتين كمّلوا'); });
test('الكود المكتوب في الصفحة الأولى يدخّل التانية كمان', async () => { const p = await open(MENU), q = await open(CARD); await ask(p); await ask(q); await p.fill('.auth .code', mails[0]); await inside(p); await inside(q); });
test('صفحة اتفتحت بعد الكود بتكمّل عليه', async () => { const p = await open(MENU); await ask(p); const q = await open(CARD); await q.waitForSelector('.auth .code'); await q.fill('.auth .code', mails[0]); await inside(q); assert.equal(mails.length, 1); });
test('كود جديد بطلب صاحبه: القديم يترفض برسالة واضحة، والجديد يدخّل', async () => {
  const x = await browser(), p = await open(MENU), q = await open(CARD, x); await ask(p); await ask(q); assert.equal(mails.length, 2); // two devices: they cannot see each other
  await p.fill('.auth .code', mails[0]); await p.waitForFunction(() => /آخر رسالة/.test(document.querySelector('.auth .msg').textContent)); await p.fill('.auth .code', mails[1]); await inside(p); await x.close(); });
test('إيميل تاني ياخد كود لوحده', async () => { const p = await open(MENU), q = await open(CARD); await ask(p); await q.fill('.auth input[type=email]', 'other@example.com'); await q.click('.auth .btn'); await q.waitForSelector('.auth .code', { timeout: 15000 }); assert.equal(mails.length, 2); });
