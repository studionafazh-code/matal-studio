// For the local tests: the database calls, the sign-in and the photo reader, all on this machine.
import http from 'node:http'; import { randomInt } from 'node:crypto'; import { createRequire } from 'node:module';
const pg = createRequire(new URL('../../.card/package.json', import.meta.url))('pg'), pool = new pg.Pool({ host: '127.0.0.1', user: 'postgres', password: 'x', database: 'menu_test', max: 20 }), codes = new Map(), cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*', 'content-type': 'application/json' };
let ai = { menus: [], down: false, wait: 0 }, seen = [];
const session = (id, email) => ({ access_token: `h.${Buffer.from(JSON.stringify({ sub: id, exp: 4e9 })).toString('base64url')}.${id}`, token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, refresh_token: id, user: { id, email, aud: 'authenticated', app_metadata: {}, user_metadata: {}, created_at: '2026-01-01' } });
http.createServer(async (req, res) => {
  const send = (o, s = 200) => { res.writeHead(s, cors); res.end(JSON.stringify(o)); }, url = new URL(req.url, 'http://x'); if (req.method === 'OPTIONS') return send({});
  let t = ''; for await (const c of req) t += c; const b = t ? JSON.parse(t) : {};
  try {
    const fn = url.pathname.match(/^\/rest\/v1\/rpc\/(\w+)$/)?.[1];
    if (fn) {
      const uid = (req.headers.authorization || '').match(/^Bearer h\.[^.]+\.([0-9a-f-]{36})$/)?.[1], c = await pool.connect(), v = (k, x) => k === 'p_menu' || k === 'p_items' || (x && typeof x === 'object' && !Array.isArray(x)) ? JSON.stringify(x) : x;
      try { await c.query('begin'); await c.query("select set_config('test.uid',$1,true)", [uid || '']); await c.query(`set local role ${uid ? 'authenticated' : 'anon'}`); const k = Object.keys(b), r = await c.query(`select public.${fn}(${k.map((x, i) => `${x}=>$${i + 1}`).join(',')}) r`, k.map(x => v(x, b[x]))); await c.query('commit'); return send(r.rows[0].r); }
      catch (e) { await c.query('rollback'); return send({ message: e.message, code: e.code }, 400); } finally { c.release(); }
    }
    if (/:generateContent$/.test(url.pathname)) {
      if (ai.wait) await new Promise(r => setTimeout(r, ai.wait)); if (ai.down) return send({ error: 'down' }, 503);
      const p = b.contents[0].parts, photo = p.find(x => x.inlineData); if (photo) seen.push(photo.inlineData.data.length);
      const text = photo ? JSON.stringify(ai.menus.length > 1 ? ai.menus.shift() : ai.menus[0] || { sections: [] }) : JSON.stringify({ rows: JSON.parse(p[0].text.replace(/^ITEMS: /, '')).map(i => [i.n, 'main', 2, ['لحمة'], 0]) });
      return send({ candidates: [{ content: { parts: [{ text }] } }], usageMetadata: { promptTokenCount: 1, candidatesTokenCount: 1 } });
    }
    if (url.pathname === '/functions/v1/send-code') { codes.set(b.email, String(randomInt(1e5, 1e6))); return send({ ok: true, digits: 6 }); }
    if (url.pathname === '/auth/v1/verify') { if (!b.token || codes.get(b.email) !== b.token) return send({ code: 403, error_code: 'otp_expired', msg: 'Token has expired or is invalid' }, 403); codes.delete(b.email); const have = await pool.query('select id from auth.users where email=$1', [b.email]), id = have.rows[0]?.id || (await pool.query('insert into auth.users(email) values($1) returning id', [b.email])).rows[0].id; return send(session(id, b.email)); }
    if (url.pathname === '/auth/v1/logout') return send({});
    if (url.pathname === '/test/code') return send({ code: codes.get(url.searchParams.get('email')) });
    if (url.pathname === '/test/ai') { ai = { menus: [], down: false, wait: 0, ...b }; const s = seen; seen = []; return send(s); }
    if (url.pathname === '/test/sql') return send((await pool.query(b.q, b.a)).rows);
    send({ error: 'nothing here' }, 404);
  } catch (e) { send({ message: e.message }, 500); }
}).listen(54998, () => console.log('ready'));
