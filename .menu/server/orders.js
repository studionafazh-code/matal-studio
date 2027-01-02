// The customer's side of ordering. The shop's side asks the database itself, signed in.
//   POST /api/order         { r, key, way, table, name, note, items: [{ id, qty }], total }
//   POST /api/order/state   { key }      POST /api/order/cancel  { key }
// The key is made on the customer's phone and is the only way to see the order, so it travels in the body and never in an address.
// A refusal the customer can act on comes back as { error }. Anything else is written in the error log, by its code only.
export async function orders(req, env, ctx, url, { json, body, gated, visitor, log }) {
  const [b, no] = await body(req, url, env, 8e3); if (no) return no;
  const s = (v, n) => typeof v === 'string' ? v.slice(0, n) : '';
  if (!/^[0-9a-f]{32}$/.test(b.key)) return json({ error: 'bad_request' }, 400);
  try {
    if (url.pathname !== '/api/order') return json(await gated(env, url.pathname === '/api/order/cancel' ? 'order_cancel' : 'order_state', { p_key: b.key }));
    if (!Array.isArray(b.items) || !Number.isFinite(b.total) || !/^[a-z0-9-]{3,32}$/.test(b.r)) return json({ error: 'bad_request' }, 400);
    return json(await gated(env, 'order_place', { p_visitor: await visitor(req, env), p_slug: b.r, p_key: b.key, p_way: s(b.way, 10), p_table: s(b.table, 20), p_name: s(b.name, 60), p_note: s(b.note, 300), p_items: b.items.slice(0, 41), p_total: b.total }));
  } catch (e) {
    const known = e.code && !/^db_|^forbidden$/.test(e.code); if (!known) log('order', e.code || e.name);
    return json({ error: known ? e.code : 'busy' }, known ? 400 : 503);
  }
}
