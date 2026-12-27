// Google Wallet: one class for each shop, one object for each customer. Built on the REST API first; the save link then carries only the object's number.
import { face } from './pass.js';
const enc = new TextEncoder(), url64 = b => btoa(typeof b === 'string' ? String.fromCharCode(...enc.encode(b)) : String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const API = 'https://walletobjects.googleapis.com/walletobjects/v1', SCOPE = 'https://www.googleapis.com/auth/wallet_object.issuer'; let pass = null, seenClass = new Map();
async function jwt(who, claims) {
  const key = await crypto.subtle.importKey('pkcs8', Uint8Array.from(atob(who.private_key.replace(/-----[^-]+-----/g, '').replace(/\s+/g, '')), c => c.charCodeAt(0)), { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']);
  const s = url64(JSON.stringify({ alg: 'RS256', typ: 'JWT', kid: who.private_key_id })) + '.' + url64(JSON.stringify(claims)); return s + '.' + url64(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, enc.encode(s)));
}
const who = env => JSON.parse(env.GOOGLE_KEY), fail = (n, r) => { throw Object.assign(new Error('google'), { code: `google_${n}_${r.status}` }); };
async function ask(env, method, path, body) {
  const now = Date.now() / 1000 | 0, me = who(env);
  if (!pass || pass.ends < now + 60) { const r = await fetch(env.GOOGLE_TOKEN_URL || 'https://oauth2.googleapis.com/token', { method: 'POST', signal: AbortSignal.timeout(8000), headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: await jwt(me, { iss: me.client_email, scope: SCOPE, aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600 }) }) }); if (!r.ok) fail('login', r); const d = await r.json(); pass = { token: d.access_token, ends: now + d.expires_in }; }
  return fetch((env.GOOGLE_API_URL || API) + path, { method, signal: AbortSignal.timeout(8000), headers: { authorization: 'Bearer ' + pass.token, 'content-type': 'application/json' }, body: JSON.stringify(body) });
}
// changed if it is there, made if it is not. Two at the same moment: the second one finds it there
async function put(env, kind, id, body) { let r = await ask(env, 'PATCH', `/${kind}/${id}`, body); if (r.status === 404) { r = await ask(env, 'POST', '/' + kind, body); if (r.status === 409) r = await ask(env, 'PATCH', `/${kind}/${id}`, body); } if (!r.ok) fail(kind === 'loyaltyClass' ? 'shop' : 'card', r); }
const ar = value => ({ defaultValue: { language: 'ar', value } }), pic = (uri, text) => ({ sourceUri: { uri }, contentDescription: ar(text) });
export async function googlePut(env, x, { link, qr, base, site, loud }) {
  const { shop, card } = x, f = face(x), shopId = `${env.GOOGLE_ISSUER}.shop-${shop.id}`, id = `${env.GOOGLE_ISSUER}.card-${x.id}`, look = JSON.stringify([shop.name, f.color, shop.logo?.length, f.stamp]);
  if (seenClass.get(shopId) !== look) { await put(env, 'loyaltyClass', shopId, { id: shopId, issuerName: 'مطل ستوديو', programName: shop.name, programLogo: pic(`${base}/logo/${shop.id}`, shop.name), hexBackgroundColor: f.color, countryCode: 'EG', reviewStatus: 'UNDER_REVIEW' }); if (seenClass.size > 500) seenClass.clear(); seenClass.set(shopId, look); }
  await put(env, 'loyaltyObject', id, { id, classId: shopId, state: f.open ? 'ACTIVE' : 'INACTIVE', accountId: card.code, accountName: card.name || `زبون ${card.code}`, loyaltyPoints: { label: 'الأختام', balance: { string: f.count } }, secondaryLoyaltyPoints: { label: f.full ? 'مبروك!' : 'فاضل للهدية', balance: f.full ? { string: 'هديتك جاهزة' } : { int: f.left } },
    barcode: { type: 'QR_CODE', value: qr, alternateText: card.code }, heroImage: pic(`${base}/art/${f.tone}/${f.stamp}-${card.goal}-${card.stamps}-g.png`, `الأختام: ${f.count}`),
    textModulesData: [{ id: 'reward', header: f.prize, body: card.reward }, { id: 'terms', header: 'الشروط', body: f.terms }], linksModuleData: { uris: [{ id: 'web', uri: link, description: f.full ? 'مبروك! افتح الكارت واستلم هديتك' : 'افتح كارتك على الويب' }, { id: 'matal', uri: site, description: 'معمول بـ مطل' }] }, ...loud && { notifyPreference: 'NOTIFY_ON_UPDATE' } });
  return id;
}
export const googleLink = async (env, id, origins) => `https://pay.google.com/gp/v/save/${await jwt(who(env), { iss: who(env).client_email, aud: 'google', typ: 'savetowallet', iat: Date.now() / 1000 | 0, origins, payload: { loyaltyObjects: [{ id }] } })}`;
