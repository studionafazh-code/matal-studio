// The only door to the card's data. The database checks every rule again; this file only carries, hides and notifies.
import * as wallet from './wallet.js';
const enc = new TextEncoder();
const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' } });
const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
const sha = async s => hex(await crypto.subtle.digest('SHA-256', enc.encode(s)));
const fresh = () => btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
// a customer's private link. It is worked out from the card's seed and our secret, so it is never stored anywhere
const linkOf = async (env, seed) => { const k = await crypto.subtle.importKey('raw', enc.encode(env.GATE_SECRET), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']); return btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.sign('HMAC', k, enc.encode('link:' + seed))))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
const made = async env => { const seed = crypto.randomUUID(), token = await linkOf(env, seed); return { seed, token, hash: await sha(token) }; };
const TOKEN = /^[A-Za-z0-9_-]{43}$/, UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/, SLUG = /^[a-z0-9-]{3,32}$/;
const str = (v, n) => typeof v === 'string' ? v.slice(0, n) : '';
class Bad extends Error { constructor(code, status = 400) { super(code); this.code = code; this.status = status; } }

// what the database may say out loud. Anything else is logged and answered with "busy"
const KNOWN = { session: 401, not_signed_in: 401, banned: 403, forbidden: 403, locked: 403, not_yours: 403, no_shop: 404, bad_request: 400, ticket_old: 409, complete: 409, cooldown: 409, too_much: 409, not_complete: 409, undo_late: 409, undo_gift: 409,
  shops_full: 409, no_client: 404, owner_blocked: 409, admin_ban: 409, bad_name: 400, bad_reward: 400, bad_who: 400, bad_staff: 400, need_who: 409, need_live: 409, slug_taken: 409, suspended: 403, paused: 409 };
const SOFT = { no_shop: 404, no_card: 404, too_many: 429, bad_pin: 401, bad_admin: 401, stopped: 403, code_old: 409, other_shop: 409 };

async function rpc(env, fn, args = {}, auth) {
  let r, t;
  try {
    r = await fetch(`${env.SUPABASE_URL}/rest/v1/rpc/${fn}`, { method: 'POST', signal: AbortSignal.timeout(9000), headers: { 'content-type': 'application/json', apikey: env.SUPABASE_KEY, ...typeof auth === 'object' ? auth : auth && { authorization: auth } }, body: JSON.stringify({ p_gate: env.GATE_SECRET, ...args }) });
    t = await r.text();
  } catch { throw new Bad('db_down', 503); }
  let j = null; try { j = t ? JSON.parse(t) : null; } catch {}
  if (r.ok) return j;
  if (r.status === 401) throw new Bad('not_signed_in', 401);
  const m = j?.message; throw Object.hasOwn(KNOWN, m) ? new Bad(m, KNOWN[m]) : new Bad('db_' + (j?.code || r.status), 503);
}
const open = o => { if (!o || typeof o !== 'object' || Array.isArray(o)) return o; const c = {}; for (const k in o) if (k[0] !== '_') c[k] = o[k]; return c; };
const answer = o => o?.error ? json(open(o), SOFT[o.error] || 400) : json(open(o));

const origins = (env, url) => [url.origin, ...(env.SITES || '').split(' ').filter(Boolean)];
const visitor = (req, env) => sha(`${env.GATE_SECRET}:${req.headers.get('cf-connecting-ip') || 'local'}`).then(h => h.slice(0, 32));

// ===== live updates: one small room for each card, and one for each cashier =====
export class Room {
  constructor(state, env) { this.state = state; this.env = env; state.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong')); }
  async fetch(req) {
    const to = new URL(req.url).pathname;
    if (to === '/wallet') { const at = Date.now() + 1500, set = await this.state.storage.getAlarm(); if (!set || set > at) await this.state.storage.setAlarm(at); return new Response('ok'); } // a moment later, so stamps in a row leave as one
    if (to === '/push') { const m = await req.text(); for (const w of this.state.getWebSockets()) try { w.send(m); } catch {} return new Response('ok'); }
    const all = this.state.getWebSockets(); if (all.length > 9) all[0].close(1000, 'many');
    const [a, b] = Object.values(new WebSocketPair()); this.state.acceptWebSocket(b);
    return new Response(null, { status: 101, webSocket: a, headers: { 'sec-websocket-protocol': 'card' } });
  }
  // the wallets' own room: it wakes up, sends what is waiting, and sets the time of its next try
  async alarm() { let next = 60; try { next = await wallet.drain(this.env, rpc); } catch (e) { console.error('wallet', e.code || e.name); } if (next !== null) await this.state.storage.setAlarm(Date.now() + Math.max(1, next) * 1000); }
  webSocketMessage() {}
  webSocketClose(w) { try { w.close(); } catch {} }
}
const room = (env, name) => env.ROOM.get(env.ROOM.idFromName(name));
const tell = (env, ctx, name, msg) => name && ctx.waitUntil(room(env, name).fetch('https://room/push', { method: 'POST', body: JSON.stringify(msg) }).catch(() => {}));

const kick = (env, ctx) => (env.APPLE_CERT || env.GOOGLE_KEY) && ctx.waitUntil(room(env, 'wallets').fetch('https://room/wallet').catch(() => {}));
const MOVES = /^(c\/name|[so]\/(stamp|press|undo|set|redeem|remove)|o\/(save|pause|back)|a\/(do|client))$/; // the calls that can change what a wallet card shows

async function live(req, env, url) {
  if (req.headers.get('upgrade') !== 'websocket' || !origins(env, url).includes(req.headers.get('origin'))) return json({ error: 'forbidden' }, 403);
  // the secret travels in this header, so it never shows in an address or a log
  const p = (req.headers.get('sec-websocket-protocol') || '').split(',').map(s => s.trim())[1] || '', kind = p.slice(0, 2), token = p.slice(2);
  if (!TOKEN.test(token)) return json({ error: 'bad_request' }, 400);
  const h = await sha(token);
  const name = kind === 'c.' ? 'c:' + h : kind === 's.' ? 's:' + (await rpc(env, 'card_staff_me', { p_session: h }))._staff : null;
  return name ? room(env, name).fetch(new Request('https://room/join', { headers: req.headers })) : json({ error: 'bad_request' }, 400);
}

// ===== sign-in code: the same small puzzle the menu uses, then the mail =====
const BITS = 15;
async function sign(env, s) { const k = await crypto.subtle.importKey('raw', enc.encode(env.GATE_SECRET), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']); return hex(await crypto.subtle.sign('HMAC', k, enc.encode(s))); }
async function sendCode(b, req, env) {
  const email = str(b.email, 121).trim().toLowerCase();
  if (email.length > 120 || !/^[^\s@<>"',;:]+@[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(email)) throw new Bad('bad_email');
  if (b.website) return json({ ok: true, digits: 6 });
  const age = Date.now() - Number(b.ts);
  if (!(age > 1200 && age < 15 * 6e4) || b.sig !== await sign(env, 'card:' + b.ts)) throw new Bad('expired');
  if (parseInt((await sha(`${b.ts}:${email}:${b.nonce}`)).slice(0, 8), 16) >>> (32 - BITS)) throw new Bad('expired');
  const r = await fetch(`${env.SUPABASE_URL}/functions/v1/card-send-code`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-gate': env.GATE_SECRET }, body: JSON.stringify({ email, ip: await visitor(req, env) }) });
  const d = await r.json().catch(() => ({ error: 'server' }));
  if (d.error === 'server' || !d.ok && !d.error) throw new Bad('mail_down', 503);
  return json(d, r.status);
}

// ===== daily copy, kept encrypted for two weeks =====
const lock = env => crypto.subtle.importKey('raw', Uint8Array.from(env.BACKUP_KEY.match(/../g), h => parseInt(h, 16)), 'AES-GCM', false, ['encrypt', 'decrypt']);
async function backup(env) {
  const data = JSON.stringify(await rpc(env, 'card_backup')), zip = await new Response(new Blob([data]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer();
  const iv = crypto.getRandomValues(new Uint8Array(12)), box = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await lock(env), zip)), out = new Uint8Array(12 + box.length);
  out.set(iv); out.set(box, 12); const day = new Date().toISOString().slice(0, 10);
  await env.BACKUPS.put('card:' + day, out, { expirationTtl: 14 * 86400 }); return day;
}
async function copyOf(env, day) {
  const b = await env.BACKUPS.get('card:' + day, 'arrayBuffer'); if (!b) throw new Bad('no_copy', 404);
  const zip = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b.slice(0, 12) }, await lock(env), b.slice(12));
  return new Response(new Blob([zip]).stream().pipeThrough(new DecompressionStream('gzip')), { headers: { 'content-type': 'application/json', 'content-disposition': `attachment; filename="card-${day}.json"`, 'cache-control': 'no-store' } });
}

const latin = s => str(s, 40).replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).replace(/\D/g, '');
const query = v => { const q = str(v, 60), n = latin(q); return n && !/\p{L}/u.test(q) ? n : q; }; // a number however it is typed, or a name
const id = v => { if (!UUID.test(v || '')) throw new Bad('bad_request'); return v; };
const picture = async v => { const q = /^MATAL1\.([A-Za-z0-9_-]{24})$/.exec(str(v, 60).trim()); return q && sha(q[1]); }; // the changing picture on a customer's phone
const had = v => Number.isInteger(v) ? v : -1;
// the customer sees it at once. "code": the picture on their screen has just been used
const seen = (x, r) => { const to = r._room && 'c:' + r._room; if (r.did === 'stamp') tell(x.env, x.ctx, to, { kind: 'stamp', card: r.card }); if (r.ticket) tell(x.env, x.ctx, to, { kind: 'code' }); return r; };
const left = (x, r) => { tell(x.env, x.ctx, r._room && 'c:' + r._room, { kind: 'gone' }); return r; }; // the customer's open page says so at once
const gone = (x, r) => { tell(x.env, x.ctx, r._room && 'c:' + r._room, { kind: 'undo', card: r.card }); return r; };
const event = v => { if (!Number.isSafeInteger(v) || v < 1) throw new Bad('bad_request'); return v; };
const design = b => ({ name: str(b.name, 80), kind: str(b.kind, 20), color: str(b.color, 7), stamp: str(b.stamp, 20), logo: str(b.logo, 90001), goal: Number(b.goal) | 0, reward: str(b.reward, 80), cooldown: Number(b.cooldown) | 0, max: Number(b.max) | 0 });

// each call: [who is asking, what to do]. b = body, h = sha256 of the secret in the header, x = everything else
const ROUTES = {
  'c/open': [null, async (b, h, { env, req }) => { if (!SLUG.test(b.slug || '')) return { error: 'no_shop' }; const { seed, token, hash } = await made(env), r = await rpc(env, 'card_open', { p_ip: await visitor(req, env), p_slug: b.slug, p_hash: hash, p_name: str(b.name, 60), p_seed: seed }); return r.error ? r : { token, ...r }; }],
  'c/state': ['Card', async (b, h, { env }) => { const r = await rpc(env, 'card_state', { p_hash: h }), w = wallet.walletOpen(env); return w.length && r.card ? { ...r, wallets: w } : r; }],
  'c/wallet': ['Card', (b, h, { env, req }) => wallet.add(env, rpc, h, b.kind === 'google' ? 'google' : 'apple', [req.headers.get('origin')])],
  'c/code': ['Card', (b, h, { env }) => rpc(env, 'card_code', { p_hash: h })],
  'c/name': ['Card', (b, h, { env }) => rpc(env, 'card_name', { p_hash: h, p_name: str(b.name, 60) })],
  's/shop': [null, (b, h, { env }) => SLUG.test(b.slug || '') ? rpc(env, 'card_shop', { p_slug: b.slug }) : { error: 'no_shop' }],
  's/login': [null, async (b, h, { env, req }) => { if (!SLUG.test(b.slug || '')) return { error: 'no_shop' }; const token = fresh(), r = await rpc(env, 'card_staff_login', { p_ip: await visitor(req, env), p_slug: b.slug, p_pin: latin(b.pin), p_session: await sha(token), p_who: str(b.who, 40) }); return r.error ? r : { token, ...r }; }],
  's/me': ['Staff', (b, h, { env }) => rpc(env, 'card_staff_me', { p_session: h })],
  's/who': ['Staff', (b, h, { env }) => rpc(env, 'card_staff_who', { p_session: h, p_who: str(b.who, 40) })],
  's/out': ['Staff', (b, h, { env }) => rpc(env, 'card_staff_logout', { p_session: h })],
  's/scan': ['Staff', async (b, h, { env, ctx }) => { const w = await wallet.qrHash(b.code); if (w) return rpc(env, 'card_till_wallet', { p_session: h, p_qr_hash: w }); const q = /^MATAL1\.([A-Za-z0-9_-]{24})$/.exec(str(b.code, 60).trim()), n = q ? null : latin(b.code); if (!q && n.length !== 6) return { error: 'code_old' }; const r = await rpc(env, 'card_scan', { p_session: h, p_qr_hash: q ? await sha(q[1]) : null, p_num: n }); tell(env, ctx, r._room && 'c:' + r._room, { kind: 'code' }); return r; }],
  's/stamp': ['Staff', async (b, h, x) => { const q = await picture(b.code); return q ? seen(x, await rpc(x.env, 'card_till_stamp', { p_session: h, p_qr_hash: q })) : { error: 'code_old' }; }],
  's/press': ['Staff', async (b, h, x) => seen(x, await rpc(x.env, 'card_till_press', { p_session: h, p_code: str(b.code, 5), p_had: had(b.had) }))],
  's/undo': ['Staff', async (b, h, x) => gone(x, await rpc(x.env, 'card_till_undo', { p_session: h, p_event: event(b.event) }))],
  's/people': ['Staff', (b, h, { env }) => rpc(env, 'card_till_people', { p_session: h, p_q: query(b.q) })],
  's/person': ['Staff', async (b, h, { env }) => { const r = await rpc(env, 'card_till_person', { p_session: h, p_code: str(b.code, 5) }); return r._seed ? { ...r, token: await linkOf(env, r._seed) } : r; }],
  's/set': ['Staff', async (b, h, x) => { const r = await rpc(x.env, 'card_till_set', { p_session: h, p_code: str(b.code, 5), p_do: str(b.do, 5), p_had: Number.isInteger(b.had) ? b.had : -1 }); if (!r.changed) tell(x.env, x.ctx, r._room && 'c:' + r._room, { kind: b.do === 'add' ? 'stamp' : 'undo', card: r.card }); return r; }],
  's/add': ['Staff', async (b, h, { env }) => { const { seed, token, hash } = await made(env), r = await rpc(env, 'card_new', { p_session: h, p_hash: hash, p_name: str(b.name, 60), p_seed: seed }); return r.error ? r : { token, ...r }; }],
  's/remove': ['Staff', async (b, h, x) => left(x, await rpc(x.env, 'card_till_remove', { p_session: h, p_code: str(b.code, 5) }))],
  's/redeem': ['Staff', async (b, h, x) => { const r = await rpc(x.env, 'card_redeem', { p_session: h, p_ticket: id(b.ticket) }); tell(x.env, x.ctx, r._room && 'c:' + r._room, { kind: 'reward', card: r.card, reward: r.reward }); return r; }],
  'o/me': ['Bearer', (b, h, { env, auth }) => rpc(env, 'card_owner', {}, auth)],
  'o/board': ['Bearer', (b, h, { env, auth }) => rpc(env, 'card_board', { p_shop: id(b.shop) }, auth)],
  'o/people': ['Bearer', (b, h, { env, auth }) => rpc(env, 'card_people', { p_shop: id(b.shop), p_q: query(b.q) }, auth)],
  'o/person': ['Bearer', async (b, h, { env, auth }) => { const r = await rpc(env, 'card_person', { p_shop: id(b.shop), p_code: str(b.code, 5) }, auth); return r._seed ? { ...r, token: await linkOf(env, r._seed) } : r; }],
  'o/add': ['Bearer', async (b, h, { env, auth }) => { const { seed, token, hash } = await made(env), r = await rpc(env, 'card_person_new', { p_shop: id(b.shop), p_hash: hash, p_seed: seed, p_name: str(b.name, 60) }, auth); return r.error ? r : { ...r, token }; }],
  'o/set': ['Bearer', async (b, h, x) => { const r = await rpc(x.env, 'card_person_set', { p_shop: id(b.shop), p_code: str(b.code, 5), p_do: str(b.do, 5) }, x.auth); tell(x.env, x.ctx, r._room && 'c:' + r._room, { kind: b.do === 'add' ? 'stamp' : 'undo', card: r.card }); return r; }],
  'o/stamp': ['Bearer', async (b, h, x) => { const q = await picture(b.code); return q ? seen(x, await rpc(x.env, 'card_owner_stamp', { p_shop: id(b.shop), p_qr_hash: q }, x.auth)) : { error: 'code_old' }; }],
  'o/press': ['Bearer', async (b, h, x) => seen(x, await rpc(x.env, 'card_owner_press', { p_shop: id(b.shop), p_code: str(b.code, 5), p_had: had(b.had) }, x.auth))],
  'o/scan': ['Bearer', async (b, h, x) => { const w = await wallet.qrHash(b.code); if (w) return rpc(x.env, 'card_owner_wallet', { p_shop: id(b.shop), p_qr_hash: w }, x.auth); const n = latin(b.code); return n.length === 6 ? seen(x, await rpc(x.env, 'card_owner_look', { p_shop: id(b.shop), p_num: n }, x.auth)) : { error: 'code_old' }; }],
  'o/remove': ['Bearer', async (b, h, x) => left(x, await rpc(x.env, 'card_person_remove', { p_shop: id(b.shop), p_code: str(b.code, 5) }, x.auth))],
  'o/back': ['Bearer', (b, h, { env, auth }) => rpc(env, 'card_person_back', { p_shop: id(b.shop), p_event: event(b.event) }, auth)],
  'o/redeem': ['Bearer', async (b, h, x) => { const r = await rpc(x.env, 'card_owner_redeem', { p_shop: id(b.shop), p_ticket: id(b.ticket) }, x.auth); tell(x.env, x.ctx, r._room && 'c:' + r._room, { kind: 'reward', card: r.card, reward: r.reward }); return r; }],
  'o/menu-name': ['Bearer', async (b, h, { env, auth }) => ({ name: await rpc(env, 'card_menu_name', {}, auth) || '' })],
  'o/history': ['Bearer', (b, h, { env, auth }) => rpc(env, 'card_history', { p_shop: id(b.shop), p_before: b.before ? event(b.before) : null, p_who: str(b.who, 40) }, auth)],
  'o/slug': ['Bearer', async (b, h, { env, auth }) => ({ free: await rpc(env, 'card_slug_free', { p_slug: str(b.slug, 40) }, auth) })],
  'o/create': ['Bearer', (b, h, { env, auth }) => rpc(env, 'card_create', { d: { ...design(b), slug: str(b.slug, 40), tz: str(b.tz, 60) } }, auth)],
  'o/save': ['Bearer', (b, h, { env, auth }) => rpc(env, 'card_save', { p_shop: id(b.shop), d: design(b) }, auth)],
  'o/pause': ['Bearer', (b, h, { env, auth }) => rpc(env, 'card_pause', { p_shop: id(b.shop), p_on: b.on === true }, auth)],
  'o/staff': ['Bearer', async (b, h, x) => { const r = await rpc(x.env, 'card_staff_set', { p_shop: id(b.shop), p_staff: id(b.staff), p_do: str(b.do, 5) }, x.auth); tell(x.env, x.ctx, r._out && 's:' + r._out, { kind: 'out' }); return r; }],
  'o/undo': ['Bearer', async (b, h, x) => { const r = await rpc(x.env, 'card_owner_undo', { p_shop: id(b.shop), p_event: event(b.event) }, x.auth); tell(x.env, x.ctx, r._room && 'c:' + r._room, { kind: 'undo', card: r.card }); return r; }],
  'a/info': ['Bearer', async (b, h, { env, auth }) => ({ ...await rpc(env, 'card_admin_panel', {}, auth), wallet: wallet.walletInfo(env), copies: (await env.BACKUPS.list({ prefix: 'card:' })).keys.map(k => k.name.slice(5)).reverse() })],
  'a/open': ['Bearer', async (b, h, { env, auth }) => { const key = fresh(), r = await rpc(env, 'card_admin_unlock', { p_code: latin(b.code), p_key: await sha(key) }, auth); return r.error ? r : { key }; }],
  'a/code': ['Bearer', (b, h, { env, auth }) => rpc(env, 'card_admin_code', { p_code: latin(b.code) }, auth)],
  'a/shop': ['Bearer', (b, h, { env, auth }) => rpc(env, 'card_admin_shop', { p_shop: id(b.shop) }, auth)],
  'a/people': ['Bearer', (b, h, { env, auth }) => rpc(env, 'card_admin_people', { p_q: query(b.q) }, auth)],
  'a/log': ['Bearer', (b, h, { env, auth }) => rpc(env, 'card_admin_log', { p_before: b.before ? event(b.before) : null }, auth)],
  'a/do': ['Bearer', (b, h, { env, auth }) => rpc(env, 'card_admin_do', { p_shop: id(b.shop), p_do: str(b.do, 6), p_why: str(b.why, 300) }, auth)],
  'a/client': ['Bearer', (b, h, { env, auth }) => rpc(env, 'card_admin_client', { p_owner: id(b.owner), p_do: str(b.do, 6), p_max: Number.isInteger(b.max) ? b.max : null }, auth)],
  'a/copy-now': ['Bearer', async (b, h, { env, auth }) => { await rpc(env, 'card_admin_check', {}, auth); return { day: await backup(env) }; }],
  'a/copy': ['Bearer', async (b, h, { env, auth }) => { await rpc(env, 'card_admin_check', {}, auth); if (!/^\d{4}-\d\d-\d\d$/.test(b.day || '')) throw new Bad('bad_request'); return copyOf(env, b.day); }],
  'send-code': [null, (b, h, { env, req }) => sendCode(b, req, env)],
  oops: [null, async (b, h, { env }) => { const c = s => str(s, 80).replace(/[^\w .:/-]/g, ''); await rpc(env, 'card_log', { p_place: 'page:' + c(b.place), p_code: c(b.code) }); return { ok: true }; }],
};

async function api(req, env, ctx, url) {
  const path = url.pathname.slice(5);
  if (path === 'live') return live(req, env, url);
  if (path === 'challenge') { const ts = Date.now(); return json({ ts, sig: await sign(env, 'card:' + ts), bits: BITS }); }
  if (path === 'slugs' && req.method === 'GET') return json(await rpc(env, 'card_slugs')); // for the page of each shop
  if (path.startsWith('wallet/')) { const r = await wallet.phones(req, env, rpc, path.slice(6)); if (r.made) kick(env, ctx); return r.res || r; } // phones, with their own proof
  const route = Object.hasOwn(ROUTES, path) && ROUTES[path]; if (!route) throw new Bad('not_found', 404);
  if (req.method !== 'POST' || !origins(env, url).includes(req.headers.get('origin'))) throw new Bad('forbidden', 403);
  const big = /^o\/(create|save)$/.test(path) ? 1e5 : 2000, t = Number(req.headers.get('content-length')) > big ? '' : await req.text();
  let b; try { b = JSON.parse(t.length > big ? '' : t); } catch {} if (!b || typeof b !== 'object' || Array.isArray(b)) throw new Bad('bad_request');
  const auth = req.headers.get('authorization') || '', [kind, secret = ''] = auth.split(' '); let h = null;
  if (route[0] === 'Bearer') { if (kind !== 'Bearer' || secret.length < 20) throw new Bad('not_signed_in', 401); }
  else if (route[0]) { if (kind !== route[0] || !TOKEN.test(secret)) throw new Bad(route[0] === 'Staff' ? 'session' : 'no_card', route[0] === 'Staff' ? 401 : 404); h = await sha(secret); }
  // the open panel's own key goes on to the database as a header, never as it is
  const who = route[0] === 'Bearer' ? { authorization: auth, ...TOKEN.test(b.admin || '') && { 'x-admin-key': await sha(b.admin) } } : auth;
  const r = await route[1](b, h, { env, ctx, req, auth: who }); if (MOVES.test(path) && !r?.error) kick(env, ctx); return r instanceof Response ? r : answer(r);
}

const log = (env, ctx, place, code) => ctx.waitUntil(rpc(env, 'card_log', { p_place: place, p_code: String(code) }).catch(() => console.error(place, code)));
export default {
  async fetch(req, env, ctx) {
    const url = new URL(req.url);
    if (!url.pathname.startsWith('/api/')) return Response.redirect((env.SITES || '').split(' ')[0] + '/card', 302);
    const from = req.headers.get('origin'), ok = from && origins(env, url).includes(from), cors = ok ? { 'access-control-allow-origin': from, vary: 'Origin' } : { vary: 'Origin' };
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: { ...cors, 'access-control-allow-headers': 'content-type, authorization', 'access-control-allow-methods': 'GET, POST', 'access-control-max-age': '86400' } });
    let r;
    try { r = await api(req, env, ctx, url); }
    catch (e) {
      const own = e instanceof Bad; if (!own || e.status >= 500) log(env, ctx, url.pathname.slice(5), own ? e.code : e.name);
      r = json({ error: own && e.status < 500 ? e.code : e.code === 'mail_down' ? 'mail_down' : 'busy' }, own ? e.status : 500);
    }
    if (r.status === 101) return r;
    r = new Response(r.body, r); for (const k in cors) r.headers.set(k, cors[k]); return r;
  },
  async scheduled(_, env, ctx) { kick(env, ctx); for (const [n, f] of [['clean', () => rpc(env, 'card_clean')], ['backup', () => backup(env)]]) try { await f(); } catch (e) { log(env, ctx, 'daily:' + n, e.code || e.name); } },
};
