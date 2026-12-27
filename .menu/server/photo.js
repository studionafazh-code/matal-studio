// Reads one photo of a paper menu. The phone sends it already small, as base64 text; it is passed on to the reader and never written anywhere.
// A price that is not clear comes back empty and marked. Nothing here fills one in.
const SYS = `You copy a restaurant menu from a photo into JSON. Copy only what is printed. Never translate, complete, correct or invent.
Return {"sections":[{"name":"section title as printed, or empty","items":[{"name":"","desc":"","price":"","sure":1}]}]}.
- One item for each dish, in the order of the page. Read Arabic from right to left and match each price to the dish on its own line.
- If a dish has several sizes or prices, make one item for each and put the size after the name in brackets.
- "price" is digits only, as printed. If the price is missing, cut, blurred, covered, crossed out or could be read in two ways, return "" and "sure":0. Do not guess a price from other dishes.
- "sure" is 1 only when every digit is clearly readable.
- "name" is only the short name of the dish. Everything printed after it that explains it (ingredients, how it is cooked, weight, what comes with it), on the same line, under it or in brackets, goes in "desc" and never in "name". Example: "كفتة على الفحم لحم ضاني متبل ومشوي على الفحم" is name "كفتة على الفحم" and desc "لحم ضاني متبل ومشوي على الفحم".
- "desc" is only printed text, or "". Leave out phone numbers, addresses, social accounts and offers without a dish.
- If the photo is not a menu, return {"sections":[]}.`;
const digits = s => String(s ?? '').replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).replace(/٫/g, '.').trim();
const line = (s, n) => (typeof s === 'string' ? s : '').replace(/[<>\u0000-\u001f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);

// what the reader said, made safe: at most 15 sections and 100 items, and a price only when it is a plain number it was sure of
export function tidy(j) {
  const out = []; let n = 0;
  for (const s of (Array.isArray(j?.sections) ? j.sections : []).slice(0, 15)) {
    const items = [];
    for (const i of Array.isArray(s?.items) ? s.items : []) {
      let name = line(i?.name, 140); if (!name || ++n > 100) continue;
      const p = digits(i.price), ok = (i.sure === 1 || i.sure === true) && /^\d{1,6}(\.\d{1,2})?$/.test(p) && +p > 0;
      // brackets left in the name: a size of a word or two stays, a description moves to its place
      let desc = line(i.desc, 140); if (!desc) { const m = name.match(/^(.{2,}?)\s*\(([^()]*)\)?$/); if (m && m[2].trim().split(' ').length > 2) { name = m[1]; desc = m[2].trim(); } }
      items.push({ name: name.slice(0, 60).trim(), desc, price: ok ? +p : '', ...(!ok && { odd: true }) });
    }
    if (items.length) out.push({ name: line(s.name, 40), items });
  }
  return out;
}

const READERS = [
  { test: k => k.startsWith('AQ.') || k.startsWith('AIza'), models: ['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite'],
    // the photo is put between two ready pieces of text, so a big string is never taken apart and rebuilt
    call: (env, key, model, photo, signal) => fetch(`${env.AI_URL || 'https://generativelanguage.googleapis.com'}/v1beta/models/${model}:generateContent`, { method: 'POST', signal, headers: { 'content-type': 'application/json', 'x-goog-api-key': key },
      body: `{"systemInstruction":{"parts":[{"text":${JSON.stringify(SYS)}}]},"contents":[{"role":"user","parts":[{"inlineData":{"mimeType":"image/jpeg","data":"${photo}"}},{"text":"Copy this menu."}]}],"generationConfig":{"maxOutputTokens":9000,"temperature":0,"responseMimeType":"application/json"}}` }),
    read: j => (j.candidates?.[0]?.content?.parts || []).filter(p => !p.thought).map(p => p.text || '').join(''),
    used: j => ({ in: j.usageMetadata?.promptTokenCount, out: (j.usageMetadata?.candidatesTokenCount || 0) + (j.usageMetadata?.thoughtsTokenCount || 0) }) },
  { test: k => k.startsWith('sk-or-'), models: ['google/gemini-3.5-flash-lite'],
    call: (env, key, model, photo, signal) => fetch('https://openrouter.ai/api/v1/chat/completions', { method: 'POST', signal, headers: { 'content-type': 'application/json', authorization: 'Bearer ' + key },
      body: `{"model":"${model}","max_tokens":9000,"temperature":0,"response_format":{"type":"json_object"},"messages":[{"role":"system","content":${JSON.stringify(SYS)}},{"role":"user","content":[{"type":"image_url","image_url":{"url":"data:image/jpeg;base64,${photo}"}},{"type":"text","text":"Copy this menu."}]}]}` }),
    read: j => j.choices?.[0]?.message?.content || '',
    used: j => ({ in: j.usage?.prompt_tokens, out: j.usage?.completion_tokens, cost: j.usage?.cost }) },
];

export async function readMenu(req, env, { json, welcome, rpc, log, url }) {
  if (req.method !== 'POST' || !welcome(req, url, env)) return json({ error: 'forbidden' }, 403);
  const auth = req.headers.get('authorization') || ''; if (!/^Bearer \S{20,}$/.test(auth)) return json({ error: 'not_signed_in' }, 401);
  if (Number(req.headers.get('content-length')) > 2e6) return json({ error: 'too_big' }, 413);
  const photo = await req.text(); if (photo.length > 2e6) return json({ error: 'too_big' }, 413);
  if (photo.length < 400 || !photo.startsWith('/9j/') || !/^[A-Za-z0-9+/]+={0,2}$/.test(photo)) return json({ error: 'bad_photo' }, 400);
  const keys = String(env.AI_KEYS || '').split(',').map(s => s.trim()).filter(Boolean).map(key => ({ key, r: READERS.find(r => r.test(key)) })).filter(x => x.r);
  if (!keys.length) return json({ error: 'down' }, 503);
  let st; try { st = await rpc(env, 'photo_start', { p_gate: env.GATE_SECRET }, auth); } catch (e) { if (['not_signed_in', 'banned'].includes(e.code)) return json({ error: e.code }, 401); log('photo', e.code || e.name); return json({ error: 'down' }, 503); }
  if (st !== 'ok') return json({ error: st }, 429);
  const end = Date.now() + 40e3;
  for (const model of [0, 1]) for (const { key, r } of keys) {
    const left = end - Date.now(); if (!r.models[model] || left < 2e3) continue;
    try {
      const a = await r.call(env, key, r.models[model], photo, AbortSignal.timeout(Math.min(left, 25e3)));
      if (!a.ok) { log('photo', 'ai ' + a.status); continue; }
      const all = await a.json(), t = r.read(all), i = t.indexOf('{'), j = t.lastIndexOf('}'); if (i < 0 || j < i) { log('photo', 'ai bad_json'); continue; }
      let d; try { d = JSON.parse(t.slice(i, j + 1)); } catch { log('photo', 'ai bad_json'); continue; }
      return json({ sections: tidy(d), ...(env.SHOW_USE && { used: { model: r.models[model], ...r.used(all) } }) }); // SHOW_USE: the trial only, to count what a photo costs
    } catch (e) { log('photo', 'ai ' + (e?.name === 'TimeoutError' ? 'timeout' : 'network')); }
  }
  return json({ error: 'down' }, 503);
}
