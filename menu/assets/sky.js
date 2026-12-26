// The living sky. It never repeats the same way: stars gather into the QR code, then into a random
// drawing or dish name, while random events (meteors, lanterns, fireworks, a moon…) pass behind.
const calm = matchMedia('(prefers-reduced-motion:reduce)');
const R = (a, b) => a + Math.random() * (b - a);
const pick = a => a[Math.random() * a.length | 0];
const clamp = x => Math.min(1, Math.max(0, x));
const ease = t => t < .5 ? 8 * t ** 4 : 1 - (-2 * t + 2) ** 4 / 2;
// hands out every option once in random order, then reshuffles, never twice in a row
export function bag(list) { let b = [], last; return () => { if (!b.length) { b = [...list].sort(() => Math.random() - .5); if (b.length > 1 && b.at(-1) === last) b.unshift(b.pop()); } return last = b.pop(); }; }

const W_ = '#ffffff', O_ = '#e0c49d', B_ = '#b5c4b2';
const P = (g, c, d) => { g.fillStyle = c; g.fill(new Path2D(d)); };
const L = (g, c, w, d) => { g.strokeStyle = c; g.lineWidth = w; g.lineCap = g.lineJoin = 'round'; g.stroke(new Path2D(d)); };
const cut = (g, f) => { g.globalCompositeOperation = 'destination-out'; f(); g.globalCompositeOperation = 'source-over'; };
const dot = (g, c, x, y, r) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, 6.3); g.fill(); };
const SHAPES = {
  logo: g => { g.save(); g.scale(.83, .83); g.translate(0, 10); P(g, B_, 'M5 95L32 22 60 95ZM52 95L86 14 115 95Z'); dot(g, O_, 60, 18, 10); cut(g, () => L(g, W_, 5, 'M5 10V95H20V42L60 80 100 42V95H115V10L60 62Z')); P(g, W_, 'M5 10V95H20V42L60 80 100 42V95H115V10L60 62Z'); g.restore(); },
  cup: g => { P(g, W_, 'M18 44H70V64Q70 82 54 82H34Q18 82 18 64Z'); L(g, W_, 6, 'M71 50Q88 50 86 60T70 71'); L(g, O_, 5, 'M10 91H80'); L(g, O_, 4, 'M32 34Q24 26 32 18T32 4M46 34Q38 26 46 18T46 4M60 34Q52 26 60 18T60 4'); },
  burger: g => { P(g, O_, 'M10 44Q10 14 50 14T90 44Z'); cut(g, () => [[34, 28], [50, 23], [66, 29], [42, 36], [59, 37]].forEach(([x, y]) => dot(g, W_, x, y, 2.6))); L(g, B_, 7, 'M11 54Q21 48 30 54T50 54T70 54T89 54'); P(g, W_, 'M10 62H90V71H10Z'); P(g, O_, 'M10 76H90Q90 90 76 90H24Q10 90 10 76Z'); },
  pizza: g => { P(g, W_, 'M14 26Q50 8 86 26L50 94Z'); L(g, O_, 10, 'M12 22Q50 4 88 22'); cut(g, () => { dot(g, W_, 40, 38, 9); dot(g, W_, 63, 41, 9); dot(g, W_, 50, 63, 8); }); dot(g, O_, 40, 38, 6); dot(g, O_, 63, 41, 6); dot(g, O_, 50, 63, 5); },
  fish: g => { P(g, B_, 'M8 50Q34 18 70 48L92 28Q86 50 92 72L70 52Q34 82 8 50Z'); cut(g, () => { dot(g, W_, 26, 45, 4); L(g, W_, 3, 'M42 36Q50 50 42 64M56 41Q61 50 56 59'); }); L(g, O_, 4, 'M36 26Q48 16 58 30'); },
  cloche: g => { P(g, W_, 'M12 70Q12 28 50 28T88 70Z'); dot(g, O_, 50, 20, 7); L(g, O_, 7, 'M6 80H94'); cut(g, () => L(g, W_, 4, 'M24 62Q26 42 42 37')); },
  kebab: g => { L(g, B_, 3.5, 'M8 92L92 8'); [[26, 74], [42, 58], [58, 42], [74, 26]].forEach(([x, y], i) => dot(g, i % 2 ? W_ : O_, x, y, 10.5)); },
  tea: g => { P(g, O_, 'M29 40H71L66 82Q65 88 58 88H42Q35 88 34 82Z'); L(g, W_, 4, 'M26 26L33 84Q34 92 43 92H57Q66 92 67 84L74 26Z'); L(g, W_, 3, 'M42 18Q36 12 42 4M56 18Q50 12 56 4'); },
};
function sample(draw, n) {
  const c = document.createElement('canvas'); c.width = c.height = 200; const g = c.getContext('2d', { willReadFrequently: true });
  g.scale(2, 2); draw(g); const d = g.getImageData(0, 0, 200, 200).data, all = [];
  for (let y = 0; y < 200; y += 3) for (let x = 0; x < 200; x += 3) { const i = (y * 200 + x) * 4; if (d[i + 3] > 120) all.push([x / 200, y / 200, `rgb(${d[i]},${d[i + 1]},${d[i + 2]})`]); }
  all.sort(() => Math.random() - .5);
  return Array.from({ length: n }, (_, i) => { const p = all[i % all.length]; return i < all.length ? p : [p[0] + R(-.008, .008), p[1] + R(-.008, .008), p[2]]; });
}

export function sky(canvas, { density = 1, floor = 1, events = null, words = null, qr = null } = {}) {
  const ctx = canvas.getContext('2d');
  let W, H, dpr, stars = [], live = [], nextEv = 1800, word = null, nextWord = 1200, raf = 0, last = 0, clock = 0, mx = 0, my = 0;
  let mods = [], box, mode = 'qr', t0 = 0, until = 0, leaving = 0;
  const nextWordText = words && bag(words.list);
  const nextShape = bag([...Object.keys(SHAPES), 'word', 'word2']);

  // where words are written over this sky. Whatever the sky draws there is wiped, so no star can look like a dot on a letter
  let quiet = [], nextLook = 0, moving = 0;
  new MutationObserver(() => { nextLook = 0; moving = clock + 1200; }).observe(canvas.parentElement, { subtree: true, childList: true, characterData: true });
  function look() {
    const a = canvas.getBoundingClientRect(), t = document.createTreeWalker(canvas.parentElement, NodeFilter.SHOW_TEXT), g = document.createRange(), out = [];
    while (t.nextNode()) if (t.currentNode.data.trim()) { g.selectNodeContents(t.currentNode); for (const b of g.getClientRects()) if (b.width > 2 && b.height > 2) out.push([b.left - a.left - 7, b.top - a.top - 4, b.width + 14, b.height + 8]); }
    quiet = out; nextLook = clock < moving ? 0 : clock + 400;
  }
  function wipe() { if (!quiet.length) return; ctx.globalCompositeOperation = 'destination-out'; ctx.fillStyle = '#000'; ctx.beginPath(); quiet.forEach(b => ctx.roundRect(...b, 10)); ctx.fill('nonzero'); ctx.globalCompositeOperation = 'source-over'; }
  function size() {
    dpr = Math.min(devicePixelRatio || 1, 2); W = canvas.clientWidth; H = canvas.clientHeight; if (!W || !H) return;
    canvas.width = W * dpr; canvas.height = H * dpr;
    stars = Array.from({ length: Math.min(420, W * H / 3400 * density) }, () => ({ x: R(0, W), y: R(0, H * floor), r: Math.random() < .09 ? R(1.5, 2.4) : R(.4, 1.2), p: R(0, 6.3), s: R(.5, 2.4), z: R(.2, 1), o: Math.random() < .12 }));
    if (qr) layout();
    if (calm.matches) draw(0);
  }

  /* ---- stars that draw ---- */
  const home = m => [box.x + (m.x + 3) * box.s, box.y + (m.y + 3) * box.s];
  function layout() {
    const a = canvas.getBoundingClientRect(), b = qr.stage.getBoundingClientRect(), n = qr.matrix.length, s = Math.floor(b.width / (n + 6)), w = s * (n + 6);
    box = { x: Math.round(b.left - a.left + (b.width - w) / 2), y: Math.round(b.top - a.top + (b.height - w) / 2), s, w };
    if (!mods.length) {
      qr.matrix.forEach((row, y) => row.forEach((on, x) => on && mods.push({ x, y, cx: R(0, W), cy: R(-40, H * .7), cs: 1.8, tw: R(0, 6.3), eye: (x < 7 && y < 7) || (x >= n - 7 && y < 7) || (x < 7 && y >= n - 7) })));
      go('qr', 13000, 500);
    } else if (mode === 'qr') mods.forEach(m => [m.tx, m.ty] = home(m));
  }
  function go(kind, hold, delay = 0) {
    leaving = mode === 'qr' && t0 ? clock : 0; mode = kind; t0 = clock + (calm.matches ? -9999 : delay + (leaving ? 350 : 0)); until = t0 + 2600 + hold;
    let pts = null;
    if (kind !== 'qr') {
      const text = kind.startsWith('word') ? pick(words.list) : null;
      pts = sample(text ? g => { g.direction = 'rtl'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = pick([W_, O_]); g.font = '900 60px "IBM Plex Sans Arabic"'; g.font = `900 ${Math.min(44, 60 * 92 / g.measureText(text).width)}px "IBM Plex Sans Arabic"`; g.fillText(text, 50, 50); } : SHAPES[kind], mods.length);
    }
    const swirl = pick([-1, 1]) * R(60, 260), wave = Math.random() < .5;
    mods.forEach((m, i) => {
      m.fx = m.cx; m.fy = m.cy; m.fs = m.cs; m.b = swirl * R(.3, 1); m.v = R(-90, 90);
      if (pts) { m.tx = box.x + pts[i][0] * box.w; m.ty = box.y + pts[i][1] * box.w; m.c = pts[i][2]; m.ts = R(.0095, .0165) * box.w; }
      else { [m.tx, m.ty] = home(m); m.c = Math.random() < .25 ? O_ : W_; m.ts = box.s; }
      m.d = wave ? (m.tx - box.x) / box.w * 900 + R(0, 200) : R(0, 1100);
    });
  }
  function drawShape() {
    const t = clock - t0, isQR = mode === 'qr', done = isQR ? clamp((t - 2300) / 450) : 0, out = leaving ? 1 - clamp((clock - leaving) / 350) : 0, plate = Math.max(done, out);
    if (plate > 0) {
      ctx.globalAlpha = plate; ctx.fillStyle = '#fff'; ctx.shadowColor = `rgba(224,196,157,${.45 + .2 * Math.sin(clock * .0016)})`; ctx.shadowBlur = 55 * dpr;
      ctx.beginPath(); ctx.roundRect(box.x, box.y, box.w, box.w, 24); ctx.fill(); ctx.shadowBlur = 0; ctx.globalAlpha = 1;
    }
    for (const m of mods) {
      const k = ease(clamp((t - m.d) / 1250)), a = Math.sin(k * Math.PI), settled = k === 1 && !isQR;
      m.cx = m.fx + (m.tx - m.fx) * k + a * m.b + (settled ? Math.sin(clock * .0011 + m.tw) * 1.3 : 0);
      m.cy = m.fy + (m.ty - m.fy) * k + a * m.v + (settled ? Math.cos(clock * .0013 + m.tw) * 1.3 : 0);
      m.cs = m.fs + (m.ts - m.fs) * k;
      if (plate < 1) {
        ctx.globalAlpha = isQR || k < 1 ? 1 : .8 + .2 * Math.sin(clock * .003 + m.tw); ctx.fillStyle = m.c;
        if (isQR && m.cs > 4.5) ctx.fillRect(m.cx, m.cy, m.cs, m.cs); else { ctx.beginPath(); ctx.arc(m.cx + m.cs / 2, m.cy + m.cs / 2, m.cs / 2 + .3, 0, 6.3); ctx.fill(); }
      }
      if (plate > 0) { ctx.globalAlpha = plate; ctx.fillStyle = m.eye ? '#415950' : '#1f2633'; ctx.fillRect(m.cx, m.cy, m.cs, m.cs); }
      ctx.globalAlpha = 1;
    }
    if (!calm.matches && clock > until) { if (isQR) go(nextShape(), R(3200, 5000)); else go('qr', R(9000, 13000)); }
  }

  /* ---- passing events: each returns a draw(age) that says when it is over ---- */
  const streak = (x, y, dx, dy, len, a, col = '255,255,255') => {
    const n = Math.hypot(dx, dy), ux = dx / n * len, uy = dy / n * len, g = ctx.createLinearGradient(x, y, x - ux, y - uy);
    g.addColorStop(0, `rgba(${col},${a})`); g.addColorStop(1, 'rgba(224,196,157,0)'); ctx.strokeStyle = g; ctx.lineWidth = 2.2; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - ux, y - uy); ctx.stroke();
  };
  const EV = {
    meteor() { const l = pick([-1, 1]), x = l < 0 ? R(W * .4, W * 1.05) : R(-W * .05, W * .6), y = R(0, H * .25), d = R(700, 1200), an = R(.25, .6), v = W * R(.4, .7); return t => { const k = t / d; streak(x + l * v * k, y + v * an * k, l, an, R(110, 130), 1 - k); return k >= 1; }; },
    shower() { const l = pick([-1, 1]), an = R(.35, .7), all = Array.from({ length: R(7, 14) }, () => ({ x: R(-.1, 1.1) * W, y: R(-.1, .35) * H, d: R(0, 2600), s: R(600, 1000) })); return t => { all.forEach(m => { const k = (t - m.d) / m.s; if (k > 0 && k < 1) streak(m.x + l * W * .3 * k, m.y + W * .3 * an * k, l, an, 90, Math.sin(k * Math.PI)); }); return t > 3700; }; },
    lanterns() { const all = Array.from({ length: R(6, 13) }, () => ({ x: R(.03, .97) * W, d: R(0, 5000), v: R(.024, .05), s: R(4, 8.5), p: R(0, 6) })), y0 = H * floor; return t => { let on = 0; all.forEach(q => { const a = t - q.d, y = y0 - a * q.v; if (a < 0) { on++; return; } if (y < -30) return; on++; const x = q.x + Math.sin(a * .0007 + q.p) * 16, al = clamp(a / 1500) * clamp((y + 30) / 140), s = q.s; const g = ctx.createRadialGradient(x, y, 0, x, y, s * 4.5); g.addColorStop(0, `rgba(204,169,125,${.5 * al})`); g.addColorStop(1, 'rgba(204,169,125,0)'); ctx.fillStyle = g; ctx.fillRect(x - s * 5, y - s * 5, s * 10, s * 10); ctx.globalAlpha = al; ctx.fillStyle = '#e0c49d'; ctx.beginPath(); ctx.moveTo(x - s * .65, y + s); ctx.lineTo(x - s, y - s * .6); ctx.quadraticCurveTo(x, y - s * 1.9, x + s, y - s * .6); ctx.lineTo(x + s * .65, y + s); ctx.fill(); ctx.globalAlpha = 1; }); return !on; }; },
    fireworks() { const all = Array.from({ length: R(3, 6) }, (_, i) => ({ x: R(.08, .92) * W, y: R(.12, .45) * H, d: i * R(500, 900), c: pick([O_, W_, B_, '#cca97d']), n: R(22, 40) | 0, r: R(55, 120), ring: Math.random() < .3 })); all.forEach(f => f.p = Array.from({ length: f.n }, (_, i) => [i / f.n * 6.283, f.ring ? 1 : R(.35, 1)])); return t => { all.forEach(f => { const a = t - f.d; if (a < 0 || a > 2300) return; if (a < 600) { const k = a / 600; streak(f.x, H * floor + (f.y - H * floor) * (1 - (1 - k) ** 2), 0, -1, 40, .8); return; } const k = (a - 600) / 1700, e = 1 - (1 - k) ** 3; ctx.fillStyle = f.c; ctx.globalAlpha = 1 - k; f.p.forEach(([an, q]) => { ctx.beginPath(); ctx.arc(f.x + Math.cos(an) * f.r * e * q, f.y + Math.sin(an) * f.r * e * q + 34 * k * k, 2 * (1 - k) + .5, 0, 6.3); ctx.fill(); }); ctx.globalAlpha = 1; }); return t > 7200; }; },
    moon() { const y = R(.1, .24) * H, l = pick([-1, 1]), r = R(16, 28), d = 26000; return t => { const k = t / d, x = l > 0 ? k * (W + 120) - 60 : W + 60 - k * (W + 120), yy = y - Math.sin(k * Math.PI) * 40; ctx.save(); ctx.globalAlpha = clamp(Math.sin(k * Math.PI) * 4) * .4; const g = ctx.createRadialGradient(x, yy, 0, x, yy, r * 4); g.addColorStop(0, 'rgba(241,227,203,.3)'); g.addColorStop(1, 'rgba(241,227,203,0)'); ctx.fillStyle = g; ctx.fillRect(x - r * 4, yy - r * 4, r * 8, r * 8); ctx.fillStyle = '#faf3e6'; ctx.beginPath(); ctx.arc(x, yy, r, .5, 4.9); ctx.bezierCurveTo(x - r * .75, yy - r * .35, x - r * .2, yy + r * .85, x + r * Math.cos(.5), yy + r * Math.sin(.5)); ctx.fill(); ctx.restore(); return k >= 1; }; },
    constellation() { const cx = R(.1, .9) * W, cy = R(.12, .5) * H, n = R(5, 9) | 0, pts = [[cx, cy]]; let an = R(0, 6.3); for (let i = 1; i < n; i++) { an += R(-1.2, 1.2); const p = pts[i - 1], q = R(38, 85); pts.push([p[0] + Math.cos(an) * q, p[1] + Math.sin(an) * q * .7]); } return t => { const al = clamp((6200 - t) / 1000), k = t / 330; ctx.strokeStyle = '#b5c4b2'; ctx.lineWidth = 1.2; ctx.globalAlpha = .7 * al; ctx.beginPath(); pts.forEach((p, i) => { if (!i) return ctx.moveTo(...p); const f = clamp(k - i + 1); if (f > 0) { const o = pts[i - 1]; ctx.lineTo(o[0] + (p[0] - o[0]) * f, o[1] + (p[1] - o[1]) * f); } }); ctx.stroke(); ctx.globalAlpha = al; pts.forEach((p, i) => k > i - .1 && dot(ctx, i % 3 ? W_ : O_, p[0], p[1], 2.6 + 3 * clamp(1 - (k - i) / 1.5))); ctx.globalAlpha = 1; return t > 6200; }; },
    birds() { const l = pick([-1, 1]), y = R(.3, .55) * H, all = Array.from({ length: R(4, 9) | 0 }, (_, i) => [-Math.ceil(i / 2) * R(20, 28), (i % 2 ? 1 : -1) * Math.ceil(i / 2) * R(9, 14), R(0, 6)]), v = R(.06, .1); return t => { const x = t * v - 40; ctx.strokeStyle = '#ece6da'; ctx.lineWidth = 2; ctx.lineCap = 'round'; ctx.globalAlpha = .85; all.forEach(([dx, dy, p]) => { const X = l > 0 ? x + dx : W - x - dx, Y = y + dy + Math.sin(t * .0008) * 18, f = Math.sin(t * .011 + p) * 5; ctx.beginPath(); ctx.moveTo(X - 8, Y - f); ctx.quadraticCurveTo(X - 3, Y - 3, X, Y); ctx.quadraticCurveTo(X + 3, Y - 3, X + 8, Y - f); ctx.stroke(); }); ctx.globalAlpha = 1; return x > W + 200; }; },
  };
  const nextEvent = events && bag(events);

  function draw(dt) {
    clock += dt; ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H);
    for (const s of stars) {
      s.x += dt * .0055 * s.z; if (s.x > W + 3) { s.x = -3; s.y = R(0, H * floor); }
      ctx.globalAlpha = (.3 + .7 * Math.abs(Math.sin(s.p + clock * .0006 * s.s))) * clamp(1.15 - s.y / (H * floor)); ctx.fillStyle = s.o ? O_ : W_;
      ctx.beginPath(); ctx.arc(s.x + mx * s.z * 16, s.y + my * s.z * 12, s.r, 0, 6.3); ctx.fill();
    }
    ctx.globalAlpha = 1;
    if (events && !calm.matches) {
      if ((nextEv -= dt) < 0) { live.push({ t: 0, f: EV[nextEvent()]() }); nextEv = R(2600, 6500); }
      live = live.filter(e => !e.f(e.t += dt));
    }
    if (clock >= nextLook) look(); wipe();
    if (words && !calm.matches) {
      if (!word && (nextWord -= dt) < 0) { const sp = words.spots(W, H); if (!sp.length) nextWord = 1500; else word = { t: 0, s: nextWordText(), p: pick(sp), z: R(.85, 1.35), r: R(-.09, .09), c: pick(['#ecd7b8', '#ffffff', '#cfdccb']), d: R(1500, 2600) }; }
      if (word) {
        word.t += dt; const k = word.t, a = Math.min(1, k / 140) * clamp(1 - (k - word.d) / 600), f = clamp(1 - k / 420);
        ctx.save(); ctx.translate(...word.p); ctx.rotate(word.r); ctx.direction = 'rtl'; ctx.textAlign = 'center'; ctx.font = `700 ${(W < 700 ? 14 : 20) * word.z}px "IBM Plex Sans Arabic"`;
        if (f) { ctx.globalAlpha = f; ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; const l = 46 * (1 - f) + 12; ctx.beginPath(); ctx.moveTo(-l, -7); ctx.lineTo(l, -7); ctx.moveTo(0, -7 - l); ctx.lineTo(0, l - 7); ctx.stroke(); }
        ctx.globalAlpha = a; ctx.fillStyle = word.c; ctx.fillText(word.s, 0, 0); ctx.restore();
        if (k > word.d + 600) { word = null; nextWord = R(200, 1100); }
      }
    }
    if (qr && box) drawShape();
  }
  const loop = t => { draw(Math.min(50, t - (last || t))); last = t; raf = requestAnimationFrame(loop); };
  const start = () => { if (!raf && !calm.matches) { last = 0; raf = requestAnimationFrame(loop); } };
  const stop = () => { cancelAnimationFrame(raf); raf = 0; };
  size(); document.fonts?.ready.then(() => { nextLook = 0; if (calm.matches) draw(0); }); new ResizeObserver(size).observe(canvas);
  new IntersectionObserver(e => e[0].isIntersecting ? start() : stop()).observe(canvas);
  if (matchMedia('(hover:hover)').matches) addEventListener('pointermove', e => { mx = e.clientX / innerWidth - .5; my = e.clientY / innerHeight - .5; }, { passive: true });
  // a tap brings the code back and holds it long enough to scan; a tap on the code draws something new
  return { tap: () => { if (!calm.matches && clock - t0 > 900) mode === 'qr' ? go(nextShape(), 4500) : go('qr', 30000); }, layout: () => qr && layout(), mode: () => mode };
}
