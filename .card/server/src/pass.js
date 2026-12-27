// Makes one Apple Wallet card: the words, the pictures, the signature and the file. Knows nothing about the database.
import { contrast, stampsWord } from '../../../card/assets/kit.js';
const enc = new TextEncoder(), cat = (...a) => { const o = new Uint8Array(a.reduce((n, x) => n + x.length, 0)); let i = 0; for (const x of a) { o.set(x, i); i += x.length; } return o; };
const b64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0)), hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
const pem = s => b64(s.replace(/-----[^-]+-----/g, '').replace(/\s+/g, ''));

// ===== the certificate, read just enough to sign with it =====
function der(b, at = 0) { let n = b[at + 1], s = at + 2; if (n & 128) { let k = n & 127; n = 0; while (k--) n = n * 256 + b[s++]; } return { tag: b[at], from: at, body: s, end: s + n, all: b.subarray(at, s + n), in: b.subarray(s, s + n) }; }
const kids = (b, x) => { const o = []; for (let i = x.body; i < x.end;) { const k = der(b, i); o.push(k); i = k.end; } return o; };
export function readCert(text) {
  const b = pem(text), t = kids(b, kids(b, der(b))[0]).filter(x => x.tag !== 0xa0), [serial, , issuer, dates, subject] = t, names = {};
  for (const set of kids(b, subject)) { const [oid, v] = kids(b, kids(b, set)[0]); names[hex(oid.in)] = new TextDecoder().decode(v.in); }
  const d = kids(b, dates)[1], s = new TextDecoder().decode(d.in), y = d.tag === 0x17 ? (+s.slice(0, 2) < 50 ? '20' : '19') + s : s;
  return { der: b, serial: serial.all, issuer: issuer.all, self: hex(issuer.all) === hex(subject.all), ends: `${y.slice(0, 4)}-${y.slice(4, 6)}-${y.slice(6, 8)}`, pass: names['0992268993f22c640101'], team: names['55040b'] };
}
const tlv = (tag, ...body) => { const x = cat(...body), n = x.length, len = n < 128 ? [n] : n < 256 ? [129, n] : n < 65536 ? [130, n >> 8, n & 255] : [131, n >> 16, n >> 8 & 255, n & 255]; return cat(Uint8Array.of(tag, ...len), x); };
const oid = h => tlv(6, Uint8Array.from(h.match(/../g), x => parseInt(x, 16))), NULL = Uint8Array.of(5, 0), seq = (...x) => tlv(0x30, ...x), set = (...x) => tlv(0x31, ...x);
const DATA = '2a864886f70d010701', SHA256 = '608648016503040201', RSA = '2a864886f70d010101';
let keys = {}; const keyOf = async text => keys[text] ||= await crypto.subtle.importKey('pkcs8', pem(text), { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']);
// a detached PKCS #7 signature with the signing time, the way Apple asks for it
export async function sign(data, cert, authority, key, now = new Date()) {
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', data)), time = enc.encode(now.toISOString().replace(/[-:T]/g, '').slice(2, 14) + 'Z');
  const attrs = [seq(oid('2a864886f70d010903'), set(oid(DATA))), seq(oid('2a864886f70d010905'), set(tlv(0x17, time))), seq(oid('2a864886f70d010904'), set(tlv(4, digest)))];
  const sig = new Uint8Array(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', await keyOf(key), set(...attrs)));
  const signer = seq(tlv(2, Uint8Array.of(1)), seq(cert.issuer, cert.serial), seq(oid(SHA256), NULL), tlv(0xa0, ...attrs), seq(oid(RSA), NULL), tlv(4, sig));
  return seq(oid('2a864886f70d010702'), tlv(0xa0, seq(tlv(2, Uint8Array.of(1)), set(seq(oid(SHA256), NULL)), seq(oid(DATA)), tlv(0xa0, cert.der, pem(authority)), set(signer))));
}

// ===== the file: a zip that keeps the pictures as they are, because PNG is already packed =====
const CRC = Uint32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ n >>> 1 : n >>> 1; return n >>> 0; }), crc = b => { let c = ~0; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ c >>> 8; return ~c >>> 0; };
export function zip(files) {
  const out = [], list = []; let at = 0;
  for (const [name, body] of Object.entries(files)) {
    const n = enc.encode(name), h = new DataView(new ArrayBuffer(30)), c = crc(body); [[0, 0x04034b50], [14, c], [18, body.length], [22, body.length]].forEach(([p, v]) => h.setUint32(p, v, true)); [[4, 20], [6, 0x800], [12, 0x21], [26, n.length]].forEach(([p, v]) => h.setUint16(p, v, true));
    const d = new DataView(new ArrayBuffer(46)); [[0, 0x02014b50], [16, c], [20, body.length], [24, body.length], [42, at]].forEach(([p, v]) => d.setUint32(p, v, true)); [[4, 20], [6, 20], [8, 0x800], [14, 0x21], [28, n.length]].forEach(([p, v]) => d.setUint16(p, v, true));
    out.push(new Uint8Array(h.buffer), n, body); list.push(new Uint8Array(d.buffer), n); at += 30 + n.length + body.length;
  }
  const dir = cat(...list), e = new DataView(new ArrayBuffer(22)), k = Object.keys(files).length; e.setUint32(0, 0x06054b50, true); e.setUint16(8, k, true); e.setUint16(10, k, true); e.setUint32(12, dir.length, true); e.setUint32(16, at, true);
  return cat(...out, dir, new Uint8Array(e.buffer));
}

// ===== what is written on it. The same words feed both wallets =====
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
export function face({ shop, card, open }) {
  const c = rgb(/^#[0-9a-f]{6}$/i.test(shop.color) ? shop.color : '#1f2633'), white = contrast(c, [255, 255, 255]), light = white >= 4.5 || white > contrast(c, [31, 38, 51]), full = card.status === 'complete', left = card.goal - card.stamps;
  return { light, tone: light ? 'light' : 'dark', color: '#' + c.map(v => v.toString(16).padStart(2, '0')).join(''), bg: `rgb(${c.join(', ')})`, on: light ? 'rgb(255, 255, 255)' : 'rgb(31, 38, 51)', full, left, open,
    count: `${card.stamps} من ${card.goal}`, prize: `الهدية بعد ${stampsWord(card.goal)}`, done: 'افتح الكارت واستلم هديتك', stamp: /^(cup|shirt|scissors|plate|car|star)$/.test(shop.stamp) ? shop.stamp : 'star',
    terms: `كل ${stampsWord(card.goal)} الهدية: ${card.reward}. الختم عند الكاشير بس. الهدية بتتسلم مرة واحدة، وبعدها الكارت يبدأ من الأول.` };
}
export function passJson(x, { id, link, qr, token, service, cert, site }) {
  const f = face(x), { shop, card } = x, said = card.stamps || card.round === 1 ? 'بقى معاك %@' : 'بدأت كارت جديد: %@';
  return { formatVersion: 1, passTypeIdentifier: cert.pass, teamIdentifier: cert.team, serialNumber: id, organizationName: shop.name, description: `كارت ${shop.name}، معاك ${f.count}`, logoText: shop.name, backgroundColor: f.bg, foregroundColor: f.on, labelColor: f.on, sharingProhibited: true, voided: !f.open,
    webServiceURL: service, authenticationToken: token, barcodes: [{ format: 'PKBarcodeFormatQR', message: qr, messageEncoding: 'iso-8859-1', altText: card.code }],
    storeCard: {
      headerFields: [{ key: 'stamps', label: 'الأختام', value: f.count, ...!f.full && { changeMessage: said } }],
      secondaryFields: [f.open ? f.full ? { key: 'left', label: 'مبروك!', value: f.done, changeMessage: 'مبروك! %@' } : { key: 'left', label: 'فاضل للهدية', value: f.left } : { key: 'left', label: 'الكارت', value: 'واقف دلوقتي. أختامك محفوظة' }, ...card.name && !f.full ? [{ key: 'name', label: 'أهلًا', value: card.name }] : []],
      auxiliaryFields: [{ key: 'reward', label: f.prize, value: card.reward }],
      backFields: [{ key: 'web', label: f.full ? 'استلم هديتك من هنا' : 'كارتك على الويب، ومنه رقم الهدية', value: link, attributedValue: `<a href="${link}">افتح الكارت</a>` }, { key: 'code', label: 'كودك', value: card.code }, { key: 'terms', label: 'الشروط', value: f.terms }, { key: 'shop', label: 'المحل', value: shop.name }, { key: 'matal', label: 'معمول بـ مطل', value: site, attributedValue: `<a href="${site}">${site.replace('https://', '')}</a>` }],
    } };
}
// art(name): one of the pictures drawn before the deploy
export async function applePass(x, o, art) {
  const f = face(x), k = f.stamp, row = `${f.tone}/${k}-${x.card.goal}-${x.card.stamps}`, own = /^data:image\/png;base64,(.+)$/.exec(x.shop.logo || '')?.[1]; // Apple takes PNG only; a logo in any other form gives way to the shop's stamp
  const names = { 'strip@2x.png': row + '@2x.png', 'strip@3x.png': row + '@3x.png', 'icon.png': `icon-${k}.png`, 'icon@2x.png': `icon-${k}@2x.png`, 'icon@3x.png': `icon-${k}@3x.png`, ...!own && { 'logo.png': `${f.tone}/logo-${k}.png`, 'logo@2x.png': `${f.tone}/logo-${k}@2x.png`, 'logo@3x.png': `${f.tone}/logo-${k}@3x.png` } };
  const files = { 'pass.json': enc.encode(JSON.stringify(passJson(x, o))) }; await Promise.all(Object.entries(names).map(async ([n, a]) => { files[n] = await art(a); })); if (own) files['logo@2x.png'] = files['logo@3x.png'] = b64(own);
  const list = {}; await Promise.all(Object.entries(files).map(async ([n, b]) => { list[n] = hex(await crypto.subtle.digest('SHA-1', b)); }));
  files['manifest.json'] = enc.encode(JSON.stringify(list)); files.signature = await sign(files['manifest.json'], o.cert, o.authority, o.key); return zip(files);
}
