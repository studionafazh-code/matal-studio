// Speaks just enough of Supabase for the local tests: the database calls, the sign-in, and the mail function.
import http from 'node:http'; import { randomInt, randomUUID } from 'node:crypto'; import pg from 'pg';
const pool = new pg.Pool({ host: '127.0.0.1', user: 'postgres', password: 'x', database: 'card_test', max: 20 }), codes = new Map(), calls = {};
const GATE = process.env.GATE || 'test-gate', cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*', 'content-type': 'application/json' };
const session = (id, email) => ({ access_token: `h.${Buffer.from(JSON.stringify({ sub: id, exp: 4e9 })).toString('base64url')}.${id}`, token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, refresh_token: id, user: { id, email, aud: 'authenticated', app_metadata: {}, user_metadata: {}, created_at: '2026-01-01' } });
http.createServer(async (req, res) => {
  const send = (o, s = 200) => { res.writeHead(s, cors); res.end(JSON.stringify(o)); }, url = new URL(req.url, 'http://x'); if (req.method === 'OPTIONS') return send({});
  let t = ''; for await (const c of req) t += c; const b = t ? JSON.parse(t) : {};
  try {
    const fn = url.pathname.match(/^\/rest\/v1\/rpc\/(card_\w+)$/)?.[1];
    if (fn) {
      calls[fn] = (calls[fn] || 0) + 1; const uid = (req.headers.authorization || '').match(/^Bearer h\.[^.]+\.([0-9a-f-]{36})$/)?.[1], c = await pool.connect();
      try { await c.query('begin'); await c.query("select set_config('test.uid',$1,true)", [uid || '']); await c.query("select set_config('request.headers',$1,true)", [JSON.stringify(req.headers)]); const k = Object.keys(b), r = await c.query(`select public.${fn}(${k.map((x, i) => `${x}=>$${i + 1}`).join(',')}) r`, k.map(x => Array.isArray(b[x]) ? JSON.stringify(b[x]) : b[x])); await c.query('commit'); return send(r.rows[0].r); }
      catch (e) { await c.query('rollback'); return send({ message: e.message, code: e.code }, 400); } finally { c.release(); }
    }
    if (url.pathname === '/functions/v1/card-send-code') { if (req.headers['x-gate'] !== GATE) return send({ error: 'forbidden' }, 403); const g = (await pool.query('select public.card_otp_gate($1,$2,$3) r', [GATE, b.email, b.ip])).rows[0].r; if (g.error) return send(g, 429); codes.set(b.email, String(randomInt(1e7, 1e8))); return send({ ok: true, digits: 8 }); }
    if (url.pathname === '/auth/v1/verify') { if (!b.token || codes.get(b.email) !== b.token) return send({ code: 403, error_code: 'otp_expired', msg: 'Token has expired or is invalid' }, 403); codes.delete(b.email); const have = await pool.query('select id from auth.users where email=$1', [b.email]), id = have.rows[0]?.id || (await pool.query('insert into auth.users(email) values($1) returning id', [b.email])).rows[0].id; return send(session(id, b.email)); }
    if (url.pathname === '/auth/v1/logout') return send({});
    if (url.pathname === '/test/code') return send({ code: codes.get(url.searchParams.get('email')) });
    if (url.pathname === '/test/calls') { const c = { ...calls }; for (const k in calls) delete calls[k]; return send(c); }
    if (url.pathname === '/test/sql') return send((await pool.query(b.q, b.a)).rows);
    send({ error: 'nothing here' }, 404);
  } catch (e) { send({ message: e.message }, 500); }
}).listen(54999, () => console.log('ready'));
