// Levels 9-12 (stage ids 10-13): Storm-Swept Cliff Walk, Vermilion Vault Corridor, Midnight Pagoda Roofs, Summit of
// the Black Pagoda. Same rules as stage6.js: flat ink values + cheap paths, washes are flat alpha fills, never blur or
// filters, no lettering. Vermilion: plain chop-seal squares on the vault doors (seal rule) and the reclaimed Vermilion
// Seal glowing on the L12 throne (declared story exception, style-card.json).
import { INK } from '../config.js';
import { rgba } from './bake.js';

const ARENA = 2880;
const tiles = (L, step, off = 0) => { const a = []; for (let p = Math.floor(L.l / step) * step + off; p < L.r; p += step) a.push(p); return a; };
const span = (camX, viewW) => ({ l: camX - 120, r: camX + viewW + 120 });
const sway = (now, p, amp = 0.12) => Math.sin(now * 0.05 + p * 0.013) * amp;
const wrap = (base, step, i) => ((base % step) + step) % step + i * step - step;

function deck(x, camX, L, gy, fill, joint, step = 96) {
  x.fillStyle = fill; x.fillRect(L.l - camX, gy, L.r - L.l, 44);
  x.fillStyle = joint; for (const p of tiles(L, step)) x.fillRect(p - camX, gy, 2, 44);
  x.fillStyle = INK.thick; x.fillRect(L.l - camX, gy - 2, L.r - L.l, 4);
}
function rain(x, viewW, viewH, now, n, a, slant, len) {
  x.strokeStyle = rgba(INK.paper, a); x.lineWidth = 1.5; x.beginPath();
  for (let i = 0; i < n; i++) {
    const rx = ((i * 97 + now * 6) % (viewW + 240)) - 120, ry = ((i * 131 + now * 17) % (viewH + 80)) - 80;
    x.moveTo(rx, ry); x.lineTo(rx - slant, ry + len);
  }
  x.stroke();
}

// ---------------------------------------------------------------- L9 Storm-Swept Cliff Walk: ledge, rope rail, storm
export function drawMid10(x, camX, vw, gy, now) {
  x.fillStyle = rgba(INK.charred, 0.34); x.fillRect(-40, -40, vw + 80, gy + 40); // storm wash
  const base = -camX * 0.32;
  x.fillStyle = rgba(INK.thick, 0.78);
  for (let i = -1; i < vw / 340 + 2; i++) { // the cliff face behind the ledge: axe-cut rock slabs
    const px = wrap(base, 340, i), h = 300 + ((i * 53) & 95);
    x.beginPath(); x.moveTo(px, gy); x.lineTo(px + 18, gy - h); x.lineTo(px + 120, gy - h - 40); x.lineTo(px + 210, gy - h + 10); x.lineTo(px + 340, gy - h - 20); x.lineTo(px + 340, gy); x.closePath(); x.fill();
  }
  x.strokeStyle = rgba(INK.heavy, 0.7); x.lineWidth = 2; x.beginPath(); // rock strata strokes
  for (let i = -1; i < vw / 340 + 2; i++) { const px = wrap(base, 340, i); x.moveTo(px + 40, gy - 120); x.lineTo(px + 150, gy - 160); x.moveTo(px + 200, gy - 70); x.lineTo(px + 300, gy - 100); }
  x.stroke();
}
export function drawStage10(x, camX, viewW, viewH, gy, now) {
  const L = span(camX, viewW);
  deck(x, camX, L, gy, rgba(INK.heavy, 0.8), rgba(INK.charred, 0.45), 130); // wet stone ledge
  x.fillStyle = rgba(INK.pale, 0.28); for (const p of tiles(L, 170, 60)) x.fillRect(p - camX, gy + 10, 50, 3); // puddles
  for (const p of tiles(L, 300, 150)) { // rope rail on the drop side: posts + a sagging rope that swings in the gale
    const sx = p - camX, s = sway(now, p, 10);
    x.fillStyle = INK.charred; x.fillRect(sx - 5, gy - 120, 10, 120);
    x.strokeStyle = INK.thick; x.lineWidth = 3; x.beginPath(); x.moveTo(sx, gy - 112); x.quadraticCurveTo(sx + 150 + s, gy - 70 + s * 0.5, sx + 300, gy - 112); x.stroke();
  }
  if (camX + viewW > ARENA - 200) { // the rope bridge planks across the arena
    x.fillStyle = rgba(INK.thick, 0.85);
    for (const p of tiles(L, 44)) if (p > ARENA - 100) x.fillRect(p - camX, gy + 4, 36, 10);
  }
  rain(x, viewW, viewH, now, 64, 0.34, 14, 26); // driving rain
}


function stoneLion10(x, cx, gy, flip = 1) {
  x.save(); x.translate(cx, gy); x.scale(flip, 1);
  x.fillStyle = rgba(INK.thick, 0.78); x.fillRect(-26, -24, 52, 24);
  x.fillStyle = rgba(INK.charred, 0.78); x.beginPath(); x.arc(0, -52, 16, 0, Math.PI * 2); x.fill();
  x.beginPath(); x.arc(6, -74, 12, 0, Math.PI * 2); x.fill(); x.fillRect(-14, -46, 28, 22);
  x.restore();
}
function incense10(x, cx, gy, now) {
  x.save(); x.fillStyle = rgba(INK.charred, 0.82); x.fillRect(cx - 18, gy - 14, 36, 14);
  x.beginPath(); x.ellipse(cx, gy - 26, 22, 14, 0, 0, Math.PI * 2); x.fill();
  x.strokeStyle = rgba(INK.pale, 0.55); x.lineWidth = 2;
  for (let i = -1; i <= 1; i++) {
    x.beginPath(); x.moveTo(cx + i * 7, gy - 38);
    x.bezierCurveTo(cx + i * 7 + Math.sin(now * 0.04 + i) * 10, gy - 70, cx + i * 7 - Math.sin(now * 0.04 + i) * 10, gy - 105, cx + i * 5 + Math.sin(now * 0.03 + i) * 14, gy - 138);
    x.stroke();
  }
  x.restore();
}

// ---------------------------------------------------------------- L10 Vermilion Vault Corridor: vault doors, pillars
export function drawMid11(x, camX, vw, gy, now) {
  x.fillStyle = rgba(INK.heavy, 0.5); x.fillRect(-40, -40, vw + 80, gy + 40); // corridor wall
  const base = -camX * 0.36;
  for (let i = -1; i < vw / 360 + 2; i++) { // studded vault doors, one plain vermilion chop seal on each
    const px = wrap(base, 360, i) + 60;
    x.fillStyle = rgba(INK.thick, 0.85); x.fillRect(px, gy - 330, 240, 300);
    x.fillStyle = rgba(INK.charred, 0.9); x.fillRect(px + 118, gy - 330, 4, 300);
    x.fillStyle = rgba(INK.pale, 0.55);
    for (let r = 0; r < 5; r++) for (let c = 0; c < 4; c++) { x.beginPath(); x.arc(px + 30 + c * 60, gy - 300 + r * 58, 4, 0, Math.PI * 2); x.fill(); }
    x.fillStyle = rgba(INK.verm, 0.8); x.fillRect(px + 104, gy - 200, 32, 32);
    x.fillStyle = rgba(INK.paper, 0.5); x.fillRect(px + 110, gy - 194, 20, 4); x.fillRect(px + 110, gy - 182, 20, 4);
  }
}
export function drawStage11(x, camX, viewW, viewH, gy, now) {
  const L = span(camX, viewW);
  deck(x, camX, L, gy, rgba(INK.thick, 0.7), rgba(INK.charred, 0.5), 120); // polished lacquer floor
  x.fillStyle = rgba(INK.pale, 0.2); for (const p of tiles(L, 120, 30)) x.fillRect(p - camX, gy + 6, 60, 2); // floor shine
  x.fillStyle = INK.charred; x.fillRect(L.l - camX, gy - 560, L.r - L.l, 30); // ceiling beam
  for (const p of tiles(L, 480, 240)) { // lacquered pillars with ink bands
    const sx = p - camX;
    x.fillStyle = INK.charred; x.fillRect(sx - 22, gy - 530, 44, 530);
    x.fillStyle = rgba(INK.heavy, 0.9); x.fillRect(sx - 26, gy - 420, 52, 10); x.fillRect(sx - 26, gy - 120, 52, 10);
    x.fillStyle = rgba(INK.paper, 0.14); x.fillRect(sx - 16, gy - 530, 4, 530);
  }
  for (const gx of [460, 2800]) { stoneLion10(x, gx - camX - 70, gy, 1); stoneLion10(x, gx - camX + 70, gy, -1); }
  for (const p of tiles(L, 960, 720)) { // hanging key rings
    const sx = p - camX, a = sway(now, p, 0.08);
    x.strokeStyle = INK.thick; x.lineWidth = 2; x.beginPath(); x.moveTo(sx, gy - 530); x.lineTo(sx + Math.sin(a) * 120, gy - 410); x.stroke();
    x.lineWidth = 3; x.beginPath(); x.arc(sx + Math.sin(a) * 124, gy - 400, 12, 0, Math.PI * 2); x.stroke();
  }
}

// ---------------------------------------------------------------- L11 Midnight Pagoda Roofs: tiles, eaves, the moon
export function drawMid12(x, camX, vw, gy, now) {
  x.fillStyle = rgba(INK.charred, 0.42); x.fillRect(-40, -40, vw + 80, gy + 40); // midnight wash
  const base = -camX * 0.3;
  x.fillStyle = rgba(INK.thick, 0.8);
  for (let i = -1; i < vw / 420 + 2; i++) { // neighbouring roofs below, upturned eaves
    const px = wrap(base, 420, i), top = gy - 140 - ((i * 37) & 63);
    x.beginPath(); x.moveTo(px - 20, top + 6); x.quadraticCurveTo(px + 30, top + 18, px + 70, top - 10); x.lineTo(px + 350, top - 10); x.quadraticCurveTo(px + 390, top + 18, px + 440, top + 6);
    x.lineTo(px + 400, top + 26); x.lineTo(px + 400, gy); x.lineTo(px + 20, gy); x.lineTo(px + 20, top + 26); x.closePath(); x.fill();
  }
}
export function drawStage12(x, camX, viewW, viewH, gy, now) {
  const L = span(camX, viewW);
  x.fillStyle = rgba(INK.thick, 0.9); x.fillRect(L.l - camX, gy, L.r - L.l, 44); // the roof slope we fight on
  x.strokeStyle = rgba(INK.heavy, 0.9); x.lineWidth = 3; x.beginPath(); // curved tile rows
  for (const p of tiles(L, 40)) { const sx = p - camX; x.moveTo(sx, gy + 2); x.quadraticCurveTo(sx + 20, gy + 14, sx + 40, gy + 2); x.moveTo(sx + 20, gy + 22); x.quadraticCurveTo(sx + 40, gy + 34, sx + 60, gy + 22); }
  x.stroke();
  x.fillStyle = INK.charred; x.fillRect(L.l - camX, gy - 4, L.r - L.l, 6); // ridge line
  for (const p of tiles(L, 700, 350)) { // ridge beasts + an upturned eave corner
    const sx = p - camX;
    x.fillStyle = INK.charred; x.beginPath(); x.moveTo(sx - 16, gy - 2); x.lineTo(sx - 10, gy - 30); x.lineTo(sx + 4, gy - 38); x.lineTo(sx + 14, gy - 24); x.lineTo(sx + 16, gy - 2); x.closePath(); x.fill();
    x.beginPath(); x.moveTo(sx + 120, gy - 2); x.quadraticCurveTo(sx + 200, gy - 4, sx + 236, gy - 40); x.lineTo(sx + 230, gy - 22); x.quadraticCurveTo(sx + 196, gy + 6, sx + 120, gy + 6); x.closePath(); x.fill();
  }
  x.fillStyle = rgba(INK.paper, 0.5); // drifting moonlit cloud wisps
  for (let i = 0; i < 6; i++) { const px = ((i * 263 + now * 0.4) % (viewW + 300)) - 150, py = 60 + (i * 47) % 180; x.fillRect(px, py, 90 + (i % 3) * 30, 3); }
}

// ---------------------------------------------------------------- L12 Summit of the Black Pagoda: ink sky, the throne
export function drawMid13(x, camX, vw, gy, now) {
  x.fillStyle = rgba(INK.charred, 0.5); x.fillRect(-40, -40, vw + 80, gy + 40); // ink sky
  const base = -camX * 0.12;
  x.fillStyle = rgba(INK.thick, 0.6);
  for (let i = -1; i < vw / 520 + 2; i++) { // slow ink clouds coiling round the summit
    const px = wrap(base + now * 0.15, 520, i), py = 90 + ((i * 41) & 63);
    x.beginPath(); x.ellipse(px + 140, py, 170, 34, 0, 0, Math.PI * 2); x.fill();
    x.beginPath(); x.ellipse(px + 300, py + 40, 120, 26, 0, 0, Math.PI * 2); x.fill();
  }
  x.fillStyle = rgba(INK.thick, 0.85); // the pagoda's own upper tiers falling away below the summit deck
  const b2 = -camX * 0.3;
  for (let i = -1; i < vw / 600 + 2; i++) { const px = wrap(b2, 600, i); x.fillRect(px + 60, gy - 90, 480, 90); x.beginPath(); x.moveTo(px + 20, gy - 84); x.quadraticCurveTo(px + 300, gy - 130, px + 580, gy - 84); x.lineTo(px + 540, gy - 70); x.lineTo(px + 60, gy - 70); x.closePath(); x.fill(); }
}
export function drawStage13(x, camX, viewW, viewH, gy, now) {
  for (const gx of [480, 2820]) { stoneLion10(x, gx - camX - 70, gy, 1); stoneLion10(x, gx - camX + 70, gy, -1); }
  for (const ix of [900, 2400]) incense10(x, ix - camX, gy, now);
  const L = span(camX, viewW);
  deck(x, camX, L, gy, rgba(INK.charred, 0.8), rgba(INK.thick, 0.6), 110); // black lacquer summit floor
  x.fillStyle = rgba(INK.charred, 0.9); // ink pools on the boards
  for (const p of tiles(L, 380, 90)) { x.beginPath(); x.ellipse(p - camX, gy + 14, 54, 6, 0, 0, Math.PI * 2); x.fill(); }
  for (const p of tiles(L, 640, 320)) { // braziers of black flame
    const sx = p - camX, f = Math.sin(now * 0.2 + p) * 6;
    x.fillStyle = INK.charred; x.fillRect(sx - 24, gy - 70, 48, 10); x.fillRect(sx - 6, gy - 60, 12, 60);
    x.beginPath(); x.moveTo(sx - 20, gy - 70); x.quadraticCurveTo(sx - 4 + f, gy - 120, sx, gy - 140 - f); x.quadraticCurveTo(sx + 6 - f, gy - 110, sx + 20, gy - 70); x.closePath(); x.fill();
  }
  const tx = 3540 - camX; // the throne dais at the back of the arena, the reclaimed Vermilion Seal on it
  if (tx > -200 && tx < viewW + 200) {
    x.fillStyle = INK.charred; x.fillRect(tx - 110, gy - 24, 220, 24); x.fillRect(tx - 70, gy - 210, 140, 190);
    x.fillRect(tx - 90, gy - 230, 180, 22);
    x.fillStyle = rgba(INK.verm, 0.85); x.fillRect(tx - 14, gy - 170, 28, 28); // the Seal (declared story exception)
    x.fillStyle = rgba(INK.paper, 0.55); x.fillRect(tx - 8, gy - 164, 16, 4); x.fillRect(tx - 8, gy - 154, 16, 4);
  }
  x.fillStyle = rgba(INK.charred, 0.6); // ink drops rising off the floor
  for (let i = 0; i < 12; i++) { const px = (i * 157 + 40) % (viewW + 40) - 20, py = gy - ((now * (0.8 + (i % 3) * 0.3) + i * 71) % (gy - 40)); x.beginPath(); x.arc(px, py, 2.5, 0, Math.PI * 2); x.fill(); }
}
