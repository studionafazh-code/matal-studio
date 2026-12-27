// The card inside the phone's own wallet. It only shows: nothing here can give a stamp or a gift.
// Off until its secrets are there: APPLE_CERT, APPLE_KEY, APPLE_WWDR (and the APNS certificate binding), GOOGLE_KEY and GOOGLE_ISSUER.
import { applePass, readCert } from './pass.js'; import { googlePut, googleLink } from './google.js';
const enc = new TextEncoder(), UUID = '[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}', SITE = 'https://matal-studio.work.gd';
const url64 = b => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''), sha = async s => [...new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(s)))].map(x => x.toString(16).padStart(2, '0')).join('');
const mac = async (env, s) => url64(await crypto.subtle.sign('HMAC', await crypto.subtle.importKey('raw', enc.encode(env.GATE_SECRET), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']), enc.encode(s)));
const same = (a, b) => { if (a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return !d; };
let cert, from; const certOf = env => { if (from !== env.APPLE_CERT) { cert = readCert(env.APPLE_CERT); from = env.APPLE_CERT; } return cert; };
// open: which buttons customers see. A certificate that Apple did not give works in tests only, so WALLET_TEST has to say so
const has = { apple: env => !!(env.APPLE_CERT && env.APPLE_KEY && env.APPLE_WWDR), google: env => !!(env.GOOGLE_KEY && env.GOOGLE_ISSUER) };
export const walletOpen = env => ['apple', 'google'].filter(k => (env.WALLETS || '').split(' ').includes(k) && has[k](env));
export const walletInfo = env => has.apple(env) ? { apple_ends: certOf(env).ends } : {};
const base = env => env.WALLET_URL; // written inside every card. It must never change after the first real one
const parts = async (env, x) => ({ link: `${env.CARD_HOME || SITE + '/card'}/c/${x.shop.slug}#${await mac(env, 'link:' + x._seed)}`, qr: 'MATAL2.' + await mac(env, 'wallet-qr:' + x.id), site: SITE });
// the pictures drawn before the deploy, in bundles: one shape, one ink, one goal. The last few stay in memory
const packs = new Map();
async function art(env, p) {
  const [t, k, g] = p.replace(/@.*|\.png$|-g\.png$/, '').split(/[/-]/), key = g && t !== 'round' ? `art:1:${t}-${k}-${g}` : 'art:1:small'; let b = packs.get(key);
  if (!b) { b = await env.BACKUPS.get(key, { type: 'arrayBuffer', cacheTtl: 86400 }); if (!b) throw Object.assign(new Error('art'), { code: 'no_art' }); if (packs.size > 12) packs.delete(packs.keys().next().value); packs.set(key, b); }
  const n = new DataView(b).getUint32(0), at = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n)))[p]; if (!at) throw Object.assign(new Error('art'), { code: 'no_art' }); return new Uint8Array(b, 4 + n + at[0], at[1]);
}
const file = async (env, x) => applePass(x, { ...await parts(env, x), id: x.id, token: await mac(env, 'wallet-phone:' + x.id), service: base(env), cert: certOf(env), authority: env.APPLE_WWDR, key: env.APPLE_KEY }, p => art(env, p));
const send = async (env, x) => new Response(await file(env, x), { headers: { 'content-type': 'application/vnd.apple.pkpass', 'content-disposition': 'attachment; filename="matal.pkpass"', 'last-modified': new Date(x.updated).toUTCString(), 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' } });
export const qrHash = v => { const q = /^MATAL2\.([A-Za-z0-9_-]{43})$/.exec(typeof v === 'string' ? v.trim() : ''); return q && sha(q[1]); };

// the customer pressed the button on their own page. The answer is a link that works for ten minutes
export async function add(env, rpc, hash, kind, origins) {
  if (!walletOpen(env).includes(kind)) return { error: 'bad_request' };
  const id = crypto.randomUUID(), x = await rpc(env, 'card_wallet_add', { p_hash: hash, p_kind: kind, p_id: id, p_qr_hash: await sha(await mac(env, 'wallet-qr:' + id)) }); if (x.error) return x;
  if (kind === 'google') return { url: await googleLink(env, await googlePut(env, x, { ...await parts(env, x), base: base(env) }), origins) };
  const till = Date.now() + 6e5; return { url: `${base(env)}/get/${x.id}.${till}.${await mac(env, `wallet-get:${x.id}:${till}`)}` };
}

// ===== what phones ask for, exactly as Apple describes it. They send no Origin; their proof is the token inside the card =====
const R = { get: new RegExp(`^/get/(${UUID})\\.(\\d{13})\\.([\\w-]{43})$`), reg: new RegExp(`^/v1/devices/([\\w-]{1,100})/registrations/([\\w.-]{1,100})/(${UUID})$`), list: /^\/v1\/devices\/([\w-]{1,100})\/registrations\/([\w.-]{1,100})$/, pass: new RegExp(`^/v1/passes/([\\w.-]{1,100})/(${UUID})$`), logo: new RegExp(`^/logo/(${UUID})$`), art: /^\/art\/((?:light|dark)\/[a-z]+-\d+-\d+-g\.png|round-[a-z]+\.png)$/ };
const empty = status => new Response(null, { status, headers: { 'cache-control': 'no-store' } });
export async function phones(req, env, rpc, path) {
  const is = (m, k) => req.method === m && R[k].exec(path); let m;
  if (m = is('GET', 'art')) { let b; try { b = await art(env, m[1]); } catch { return empty(404); } return new Response(b, { headers: { 'content-type': 'image/png', 'cache-control': 'public, max-age=604800', 'x-content-type-options': 'nosniff' } }); }
  if (!has.apple(env) && !has.google(env)) return empty(404);
  if (m = is('GET', 'logo')) { const v = /^data:(image\/(?:png|webp|jpeg));base64,(.+)$/.exec(await rpc(env, 'card_wallet_logo', { p_shop: m[1] }) || ''); if (!v) return new Response(await art(env, 'round-star.png'), { headers: { 'content-type': 'image/png' } }); return new Response(Uint8Array.from(atob(v[2]), c => c.charCodeAt(0)), { headers: { 'content-type': v[1], 'cache-control': 'public, max-age=300', 'x-content-type-options': 'nosniff' } }); }
  if (!has.apple(env)) return empty(404);
  if (m = is('GET', 'get')) { if (+m[2] < Date.now() || !same(m[3], await mac(env, `wallet-get:${m[1]}:${m[2]}`))) return new Response('اللينك ده خلص وقته. افتح كارتك ودوس الزرار تاني.', { status: 410, headers: { 'content-type': 'text/plain; charset=utf-8' } }); const x = await rpc(env, 'card_wallet_data', { p_id: m[1] }); return x?.card ? send(env, x) : empty(404); }
  if (req.method === 'POST' && path === '/v1/log') { const t = (await req.text()).slice(0, 4000); let l; try { l = JSON.parse(t).logs; } catch {} if (Array.isArray(l) && l.length) await rpc(env, 'card_log', { p_place: 'wallet:phone', p_code: String(l[0]).replace(/[^\w .:/-]/g, '').replace(/[\w-]{30,}/g, '*').slice(0, 80) }); return empty(200); }
  if (m = is('GET', 'list')) {
    if (m[2] !== certOf(env).pass) return empty(204); const since = new URL(req.url).searchParams.get('passesUpdatedSince') || '', r = await rpc(env, 'card_wallet_list', { p_device: m[1], p_since: /^\d{1,15}$/.test(since) ? +since : null });
    return r.ids.length ? Response.json({ serialNumbers: r.ids, lastUpdated: String(r.tag) }, { headers: { 'cache-control': 'no-store' } }) : empty(204);
  }
  const reg = ['POST', 'DELETE'].includes(req.method) && R.reg.exec(path), get = !reg && is('GET', 'pass'); if (!reg && !get) return empty(404);
  const id = reg ? reg[3] : get[2], type = reg ? reg[2] : get[1], said = /^ApplePass ([\w-]{43})$/.exec(req.headers.get('authorization') || '')?.[1]; if (!said || type !== certOf(env).pass || !same(said, await mac(env, 'wallet-phone:' + id))) return empty(401);
  if (get) { const x = await rpc(env, 'card_wallet_data', { p_id: id }); if (!x?.card) return empty(404); const had = Date.parse(req.headers.get('if-modified-since') || ''); return had >= Math.floor(Date.parse(x.updated) / 1000) * 1000 ? empty(304) : send(env, x); }
  if (req.method === 'DELETE') { await rpc(env, 'card_wallet_off', { p_id: id, p_device: reg[1] }); return empty(200); }
  let push; try { push = JSON.parse((await req.text()).slice(0, 1000)).pushToken; } catch {} if (!/^[0-9A-Za-z]{16,200}$/.test(push || '')) return empty(400);
  const r = await rpc(env, 'card_wallet_on', { p_id: id, p_device: reg[1], p_push: push }); return r.error ? empty(404) : { made: r.new, res: empty(r.new ? 201 : 200) };
}

// ===== sending what changed. Runs apart from the stamp, a moment after it. Answers: seconds until there is more to do, or null =====
export async function drain(env, rpc) {
  const jobs = (await rpc(env, 'card_wallet_take', { p_n: 6 })).filter(x => x?.id); // six cards, five phones each: inside the free plan's limit of calls
  const done = await Promise.all(jobs.map(async x => {
    const o = { id: x.id, ver: x.ver, ok: true, dead: [] };
    try {
      if (x.kind === 'google') { if (!has.google(env)) throw { code: 'google_off' }; await googlePut(env, x, { ...await parts(env, x), base: base(env), loud: x.loud }); o.loud = x.loud; return o; }
      if (x.push.length && !has.apple(env)) throw { code: 'apple_off' };
      const push = env.APNS || (env.APNS_URL && globalThis); if (x.push.length && !push) throw { code: 'apple_no_push' };
      // an empty message: the phone then asks this server for the new card
      const rs = await Promise.all(x.push.map(t => push.fetch(`${env.APNS_URL || 'https://api.push.apple.com'}/3/device/${t}`, { method: 'POST', signal: AbortSignal.timeout(8000), headers: { 'apns-topic': certOf(env).pass }, body: '{}' }).then(async r => ({ t, s: r.status, why: r.ok ? '' : (await r.json().catch(() => ({}))).reason }), () => ({ t, s: 0 }))));
      for (const r of rs) if (r.s === 410 || r.s === 400 && r.why === 'BadDeviceToken') o.dead.push(r.t); else if (r.s !== 200) { o.ok = false; o.code = r.s ? `apple_${r.s}` : 'apple_down'; }
    } catch (e) { o.ok = false; o.code = e.code || 'wallet_down'; } return o;
  }));
  return (await rpc(env, 'card_wallet_done', { p_all: done })).next;
}
