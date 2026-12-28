// Everything soft (paper grain, washes, splats, seals, brush slashes, feibai) is painted ONCE here
// onto offscreen canvases. Per-frame code only drawImage()s these: no blur state, no canvas filters.
import { INK } from '../config.js';

export function mk(w, h) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h));
  return c;
}
export function free(c) { if (c) { c.width = 0; c.height = 0; } }

function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function rgba(hex, a) { const n = parseInt(hex.slice(1), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`; }
export { rgba };

// Warm rice paper tile: fibres + specks + soft mottling. 256px, tiled with createPattern.
export function bakePaper() {
  const S = 256, c = mk(S, S), x = c.getContext('2d'), r = rng(11);
  x.fillStyle = INK.paper; x.fillRect(0, 0, S, S);
  for (let i = 0; i < 26; i++) { // mottling
    const cx = r() * S, cy = r() * S, rad = 20 + r() * 60;
    const g = x.createRadialGradient(cx, cy, 0, cx, cy, rad);
    g.addColorStop(0, rgba(INK.clear, 0.35)); g.addColorStop(1, rgba(INK.clear, 0));
    for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) { x.save(); x.translate(ox, oy); x.fillStyle = g; x.fillRect(cx - rad, cy - rad, rad * 2, rad * 2); x.restore(); }
  }
  x.lineCap = 'round';
  for (let i = 0; i < 160; i++) { // fibres
    const x0 = r() * S, y0 = r() * S, a = r() * Math.PI * 2, l = 4 + r() * 22;
    x.strokeStyle = rgba(r() < 0.5 ? INK.pale : INK.heavy, 0.05 + r() * 0.09);
    x.lineWidth = 0.5 + r() * 0.8;
    x.beginPath(); x.moveTo(x0, y0);
    x.quadraticCurveTo(x0 + Math.cos(a + 0.4) * l * 0.5, y0 + Math.sin(a + 0.4) * l * 0.5, x0 + Math.cos(a) * l, y0 + Math.sin(a) * l);
    x.stroke();
  }
  for (let i = 0; i < 220; i++) { x.fillStyle = rgba(INK.heavy, 0.05 + r() * 0.08); x.fillRect(r() * S, r() * S, 1, 1); }
  return c;
}

// Ink splat (po-mo): wet core + darker broken rim baked in + flicked droplets.
export function bakeSplat(seed, size = 160, color = INK.charred) {
  const c = mk(size, size), x = c.getContext('2d'), r = rng(seed), m = size / 2;
  const blob = (rad, col, a) => {
    x.fillStyle = rgba(col, a);
    for (let i = 0; i < 9; i++) {
      const ang = r() * Math.PI * 2, d = r() * rad * 0.55, rr = rad * (0.35 + r() * 0.45);
      x.beginPath(); x.arc(m + Math.cos(ang) * d, m + Math.sin(ang) * d * 0.8, rr, 0, Math.PI * 2); x.fill();
    }
  };
  blob(size * 0.26, INK.heavy, 0.55);   // wet bleed halo
  blob(size * 0.2, color, 0.9);         // core
  for (let i = 0; i < 22; i++) {        // flicked drops + streaks
    const ang = r() * Math.PI * 2, d = size * (0.22 + r() * 0.24), rr = 1 + r() * size * 0.03;
    x.fillStyle = rgba(color, 0.7 + r() * 0.3);
    x.beginPath(); x.arc(m + Math.cos(ang) * d, m + Math.sin(ang) * d, rr, 0, Math.PI * 2); x.fill();
    if (r() < 0.4) { x.strokeStyle = rgba(color, 0.6); x.lineWidth = rr; x.beginPath(); x.moveTo(m + Math.cos(ang) * d * 0.6, m + Math.sin(ang) * d * 0.6); x.lineTo(m + Math.cos(ang) * d, m + Math.sin(ang) * d); x.stroke(); }
  }
  return c;
}

// Feather silhouette (the Screaming Chicken calling card on every KO).
export function bakeFeather(seed) {
  const c = mk(120, 44), x = c.getContext('2d'), r = rng(seed);
  x.translate(8, 22); x.strokeStyle = INK.charred; x.lineCap = 'round';
  x.lineWidth = 2; x.beginPath(); x.moveTo(0, 0); x.quadraticCurveTo(52, -4, 104, 2); x.stroke();
  for (let i = 0; i < 34; i++) {
    const t = i / 34, px = 8 + t * 92, py = -t * 2, len = 15 * Math.sin(Math.PI * Math.min(1, t * 1.1 + 0.08));
    x.globalAlpha = 0.65 + r() * 0.35; x.lineWidth = 1 + r() * 1.2;
    x.beginPath(); x.moveTo(px, py); x.lineTo(px + 6, py - len * (0.8 + r() * 0.3)); x.stroke();
    if (r() < 0.9) { x.beginPath(); x.moveTo(px, py); x.lineTo(px + 7, py + len * (0.7 + r() * 0.3)); x.stroke(); }
  }
  return c;
}

// Pure martial-arts seal mark (geometric chop lines, no lettering, no rooster in combat seals).
function sealGlyph(x, s, col, lw) {
  x.save(); x.scale(s, s); x.strokeStyle = col; x.fillStyle = col; x.lineWidth = lw / s; x.lineJoin = 'miter'; x.lineCap = 'square';
  x.strokeRect(0.18, 0.18, 0.64, 0.64);
  x.beginPath();
  x.moveTo(0.50, 0.18); x.lineTo(0.50, 0.82);
  x.moveTo(0.28, 0.38); x.lineTo(0.72, 0.38);
  x.moveTo(0.32, 0.62); x.lineTo(0.68, 0.62);
  x.stroke();
  x.restore();
}

// Square chop seal. style 'zhu' = red lines on paper (zhuwen); 'bai' = paper lines cut out of red (baiwen).
export function bakeSeal(size, style = 'zhu', seed = 5, color = INK.verm) {
  const c = mk(size, size), x = c.getContext('2d'), r = rng(seed), p = size * 0.06;
  const rough = () => { // eroded square
    x.beginPath();
    const n = 10, s = size - p * 2;
    for (let i = 0; i <= n; i++) x.lineTo(p + s * i / n, p + (r() - 0.5) * size * 0.025);
    for (let i = 0; i <= n; i++) x.lineTo(p + s + (r() - 0.5) * size * 0.025, p + s * i / n);
    for (let i = n; i >= 0; i--) x.lineTo(p + s * i / n, p + s + (r() - 0.5) * size * 0.025);
    for (let i = n; i >= 0; i--) x.lineTo(p + (r() - 0.5) * size * 0.025, p + s * i / n);
    x.closePath();
  };
  if (style === 'bai') {
    rough(); x.fillStyle = color; x.fill();
    x.globalCompositeOperation = 'destination-out';
    x.save(); x.translate(size * 0.14, size * 0.12); sealGlyph(x, size * 0.74, '#000', size * 0.075); x.restore();
  } else {
    rough(); x.strokeStyle = color; x.lineWidth = size * 0.07; x.stroke();
    x.save(); x.translate(size * 0.14, size * 0.12); sealGlyph(x, size * 0.74, color, size * 0.07); x.restore();
  }
  // worn paste: knock out speckles
  x.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < size * 0.9; i++) { x.globalAlpha = 0.4 + r() * 0.6; const s = 1 + r() * size * 0.018; x.fillRect(r() * size, r() * size, s, s); }
  return c;
}

// Giant crimson calligraphy slash with flying-white gaps (CLUTCH freeze-cut).
export function bakeSlash(w = 1024, h = 180, color = INK.vermOnBlack, seed = 9) {
  // One decisive sumi-e cut: needle-sharp entry, full belly at ~30%, long razor taper to a hairline exit.
  // Edges are smooth curves (no jitter), a few clean parallel bristle gaps, zero spatter.
  const c = mk(w, h), x = c.getContext('2d'), r = rng(seed), m = h / 2;
  const prof = (t) => Math.pow(Math.sin(Math.PI * Math.min(1, t / 0.3) / 2), 0.6) * Math.pow(1 - t, 1.25); // 0 at both ends
  const bow = (t) => -Math.sin(Math.PI * t) * h * 0.06; // slight arc
  const N = 64, top = [], bot = [];
  for (let i = 0; i <= N; i++) {
    const t = i / N, px = 6 + t * (w - 12), th = h * 0.46 * prof(t) / prof(0.3);
    top.push([px, m + bow(t) - th * 0.58]); bot.push([px, m + bow(t) + th * 0.42]);
  }
  x.fillStyle = color; x.beginPath(); x.moveTo(top[0][0], top[0][1]);
  for (let i = 1; i < top.length - 1; i++) { const [ax, ay] = top[i], [bx, by] = top[i + 1]; x.quadraticCurveTo(ax, ay, (ax + bx) / 2, (ay + by) / 2); }
  x.lineTo(...top[N]);
  for (let i = N - 1; i > 0; i--) { const [ax, ay] = bot[i], [bx, by] = bot[i - 1]; x.quadraticCurveTo(ax, ay, (ax + bx) / 2, (ay + by) / 2); }
  x.lineTo(...bot[0]); x.closePath(); x.fill();
  x.globalCompositeOperation = 'destination-out'; x.lineCap = 'butt'; // feibai: a few long, clean bristle gaps in the tail
  for (let i = 0; i < 7; i++) {
    const t0 = 0.42 + r() * 0.2, t1 = Math.min(0.98, t0 + 0.25 + r() * 0.3), off = (r() - 0.5) * 0.5;
    x.lineWidth = 1 + r() * 1.6; x.globalAlpha = 0.85;
    x.beginPath();
    for (let j = 0; j <= 12; j++) { const t = t0 + (t1 - t0) * j / 12, th = h * 0.46 * prof(t) / prof(0.3), px = 6 + t * (w - 12), py = m + bow(t) + off * th; j ? x.lineTo(px, py) : x.moveTo(px, py); }
    x.stroke();
  }
  x.globalCompositeOperation = 'source-over'; x.globalAlpha = 1;
  return c;
}

// Dry-brush stroke for attack trails (feibai). Charred, tapered, streaked.
export function bakeFeibai(seed = 3, color = INK.charred) {
  const w = 220, h = 48, c = mk(w, h), x = c.getContext('2d'), r = rng(seed), m = h / 2;
  x.fillStyle = color; x.beginPath(); x.moveTo(4, m);
  for (let i = 0; i <= 24; i++) { const t = i / 24; x.lineTo(4 + t * (w - 8), m - h * 0.4 * Math.sin(Math.PI * Math.pow(t, 0.5))); }
  for (let i = 24; i >= 0; i--) { const t = i / 24; x.lineTo(4 + t * (w - 8), m + h * 0.34 * Math.sin(Math.PI * Math.pow(t, 0.5))); }
  x.fill();
  x.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 30; i++) {
    const y = m + (r() - 0.5) * h * 0.7, x0 = r() * w * 0.4;
    x.lineWidth = 0.6 + r() * 2.2; x.beginPath(); x.moveTo(x0, y); x.lineTo(x0 + w * (0.3 + r() * 0.6), y); x.stroke();
  }
  return c;
}

// Goon-shaped ink silhouette punched through a shoji (hat + sprawled limbs) with splatter.
export function bakeShojiSilhouette(seed = 21) {
  const c = mk(200, 220), x = c.getContext('2d'), r = rng(seed);
  x.translate(100, 112); x.fillStyle = INK.charred; x.strokeStyle = INK.charred; x.lineCap = 'round';
  x.beginPath(); x.moveTo(-46, -62); x.lineTo(0, -86); x.lineTo(46, -62); x.closePath(); x.fill(); // hat
  x.beginPath(); x.arc(0, -52, 14, 0, Math.PI * 2); x.fill();
  x.beginPath(); x.moveTo(-22, -40); x.lineTo(22, -40); x.lineTo(18, 18); x.lineTo(-18, 18); x.closePath(); x.fill();
  x.lineWidth = 13;
  for (const [ax, ay, bx, by] of [[-18, -34, -64, -64], [18, -34, 66, -48], [-10, 16, -40, 76], [10, 16, 46, 70]]) { x.beginPath(); x.moveTo(ax, ay); x.lineTo(bx, by); x.stroke(); }
  for (let i = 0; i < 40; i++) { const a = r() * Math.PI * 2, d = 50 + r() * 50; x.globalAlpha = 0.5 + r() * 0.5; x.beginPath(); x.arc(Math.cos(a) * d, Math.sin(a) * d, 1 + r() * 4, 0, Math.PI * 2); x.fill(); }
  return c;
}

// Far plate tile: pale shan shui ridges fading into mist, mi-dots, lots of reserved paper.
export function bakeFar(wLogical, hLogical, scale, horizon) {
  const W = Math.ceil(wLogical * scale), H = Math.ceil(hLogical * scale);
  const c = mk(W, H), x = c.getContext('2d'), r = rng(77);
  x.scale(scale, scale);
  const ridge = (baseY, amp, col, alpha, seedOff, mistTo) => {
    const pts = []; const n = 28;
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      // wrap-safe: sum of integer-frequency sines so the tile seams cleanly
      const y = baseY - amp * (0.55 * Math.abs(Math.sin(Math.PI * 2 * t * 2 + seedOff)) + 0.3 * Math.sin(Math.PI * 2 * t * 5 + seedOff * 2) + 0.15 * Math.sin(Math.PI * 2 * t * 11));
      pts.push([t * wLogical, y]);
    }
    const g = x.createLinearGradient(0, baseY - amp, 0, mistTo);
    g.addColorStop(0, rgba(col, alpha)); g.addColorStop(1, rgba(col, 0));
    x.fillStyle = g; x.beginPath(); x.moveTo(0, mistTo);
    for (const [px, py] of pts) x.lineTo(px, py);
    x.lineTo(wLogical, mistTo); x.closePath(); x.fill();
    x.strokeStyle = rgba(col, alpha * 0.9); x.lineWidth = 1.4; x.beginPath(); // dry ridge line
    pts.forEach(([px, py], i) => (i ? x.lineTo(px, py) : x.moveTo(px, py))); x.stroke();
    for (let i = 0; i < 40; i++) { const [px, py] = pts[Math.floor(r() * n)]; x.fillStyle = rgba(col, alpha * 0.8); x.beginPath(); x.ellipse(px + (r() - 0.5) * 30, py + 4 + r() * 18, 2 + r() * 3, 1.5 + r() * 2, 0, 0, Math.PI * 2); x.fill(); } // mi-dots
  };
  ridge(horizon - 150, 120, INK.pale, 0.55, 0.3, horizon - 40);
  ridge(horizon - 80, 90, INK.pale, 0.75, 1.7, horizon + 10);
  ridge(horizon - 20, 60, INK.heavy, 0.45, 2.9, horizon + 50);
  // mist bands (paper laid back over the wash)
  for (let i = 0; i < 4; i++) {
    const y = horizon - 130 + i * 45, g = x.createLinearGradient(0, y - 14, 0, y + 14);
    g.addColorStop(0, rgba(INK.paper, 0)); g.addColorStop(0.5, rgba(INK.paper, 0.7)); g.addColorStop(1, rgba(INK.paper, 0));
    x.fillStyle = g; x.fillRect(0, y - 14, wLogical, 28);
  }
  return c;
}

// Soft steam puff: a few overlapping radial washes in paper + a pale dry-brush edge. Baked once.
export function bakeSteam(seed = 1) {
  const S = 128, c = mk(S, S), x = c.getContext('2d'), r = rng(seed);
  for (let i = 0; i < 6; i++) {
    const cx = S / 2 + (r() - 0.5) * 40, cy = S / 2 + (r() - 0.5) * 30, rad = 22 + r() * 24;
    const g = x.createRadialGradient(cx, cy, 0, cx, cy, rad);
    g.addColorStop(0, rgba(INK.paper, 0.95)); g.addColorStop(0.7, rgba(INK.clear, 0.6)); g.addColorStop(1, rgba(INK.clear, 0));
    x.fillStyle = g; x.beginPath(); x.arc(cx, cy, rad, 0, Math.PI * 2); x.fill();
  }
  x.strokeStyle = rgba(INK.pale, 0.8); x.lineWidth = 1.4; x.lineCap = 'round';
  for (let i = 0; i < 3; i++) { const a = r() * 6; x.beginPath(); x.arc(S / 2 + (r() - 0.5) * 20, S / 2 + (r() - 0.5) * 20, 26 + r() * 14, a, a + 1.4); x.stroke(); }
  return c;
}

// Touch layouts only: the band under the fighters' foot line (where the transparent P/K/J and ◀ ▶ rings sit)
// is a static stone floor seen in perspective, painted once per resize, so the controls sit on the map itself.
export function bakeUnderfloor(wLogical, hLogical, scale) {
  const W = Math.ceil(wLogical * scale), H = Math.ceil(hLogical * scale);
  const c = mk(W, H), x = c.getContext('2d'), r = rng(31);
  x.scale(scale, scale);
  const w = wLogical, h = hLogical;
  const g = x.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, rgba(INK.pale, 0.62)); g.addColorStop(0.35, rgba(INK.clear, 0.75)); g.addColorStop(1, rgba(INK.clear, 0.5));
  x.fillStyle = g; x.fillRect(0, 0, w, h);
  x.strokeStyle = rgba(INK.heavy, 0.32); x.lineWidth = 1.4;
  const rows = [];
  for (let k = 1, y = 18; y < h; k++, y += 16 + k * 9) rows.push(y); // joints widen toward the viewer
  for (const y of rows) { x.beginPath(); x.moveTo(0, y); x.lineTo(w, y); x.stroke(); }
  const vx = w / 2, vy = -h * 1.6; // vanishing point above the floor line
  for (let i = -14; i <= 14; i++) {
    const bx = vx + i * (w / 9);
    x.beginPath(); x.moveTo(vx + (bx - vx) * (0 - vy) / (h - vy), 0); x.lineTo(bx, h); x.stroke();
  }
  for (let i = 0; i < 70; i++) { // worn ink specks + a few hairline cracks
    x.fillStyle = rgba(INK.heavy, 0.06 + r() * 0.08);
    x.beginPath(); x.ellipse(r() * w, r() * h, 1 + r() * 4, 0.6 + r() * 1.5, 0, 0, Math.PI * 2); x.fill();
  }
  x.strokeStyle = rgba(INK.thick, 0.18); x.lineWidth = 0.9;
  for (let i = 0; i < 6; i++) { const cx = r() * w, cy = 20 + r() * (h - 20); x.beginPath(); x.moveTo(cx, cy); x.lineTo(cx + 12 + r() * 20, cy + 3 + r() * 6); x.lineTo(cx + 26 + r() * 24, cy - 2 + r() * 6); x.stroke(); }
  return c;
}
