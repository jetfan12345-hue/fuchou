// Levels 5-8 (stage ids 6-9): Lantern Alley, Sunken Lotus Courtyard, Black-Ink Scroll Hall, Bell-Tower Foundry.
// Same rules as the other stages: flat ink values + cheap paths, washes are flat alpha fills, never blur or filters.
// No lettering anywhere in the set (scroll "writing" is abstract brush marks). Vermilion appears only in the Level 8
// furnace embers (a declared style-card exception) and in the renderer's danger tells.
import { INK } from '../config.js';
import { rgba } from './bake.js';

const ARENA = 2880;
const tiles = (L, step, off = 0) => { const a = []; for (let p = Math.floor(L.l / step) * step + off; p < L.r; p += step) a.push(p); return a; };
const span = (camX, viewW) => ({ l: camX - 120, r: camX + viewW + 120 });
const sway = (now, p, amp = 0.12) => Math.sin(now * 0.05 + p * 0.013) * amp;

function deck(x, camX, L, gy, fill, joint) { // floor slab + joints + edge line
  x.fillStyle = fill; x.fillRect(L.l - camX, gy, L.r - L.l, 44);
  x.fillStyle = joint; for (const p of tiles(L, 96)) x.fillRect(p - camX, gy, 2, 44);
  x.fillStyle = INK.thick; x.fillRect(L.l - camX, gy - 2, L.r - L.l, 4);
}
function hangLantern(x, sx, top, len, a, lit) { // a paper lantern on a cord, swinging by angle a
  const bx = sx + Math.sin(a) * len, by = top + Math.cos(a) * len;
  x.strokeStyle = INK.thick; x.lineWidth = 2; x.beginPath(); x.moveTo(sx, top); x.lineTo(bx, by); x.stroke();
  x.fillStyle = INK.charred; x.fillRect(bx - 9, by, 18, 4); x.fillRect(bx - 9, by + 30, 18, 4);
  x.fillStyle = lit ? INK.paper : INK.pale; x.beginPath(); x.ellipse(bx, by + 17, 14, 15, 0, 0, Math.PI * 2); x.fill();
  x.fillStyle = rgba(INK.heavy, 0.5); x.fillRect(bx - 1, by + 4, 2, 26);
}


// Respectful shape-only Chinese cultural homages (ink + paper, zero CJK, no glow)
function stoneLion(x, cx, gy, flip = 1) {
  x.save(); x.translate(cx, gy); x.scale(flip, 1);
  x.fillStyle = rgba(INK.thick, 0.78); x.fillRect(-26, -24, 52, 24);
  x.fillStyle = rgba(INK.charred, 0.78);
  x.beginPath(); x.arc(0, -52, 16, 0, Math.PI * 2); x.fill();
  x.beginPath(); x.arc(6, -74, 12, 0, Math.PI * 2); x.fill(); x.fillRect(-14, -46, 28, 22);
  x.restore();
}
function incenseBurner(x, cx, gy, now) {
  x.save();
  x.fillStyle = rgba(INK.charred, 0.82); x.fillRect(cx - 18, gy - 14, 36, 14);
  x.beginPath(); x.ellipse(cx, gy - 26, 22, 14, 0, 0, Math.PI * 2); x.fill();
  x.fillRect(cx - 26, gy - 34, 8, 6); x.fillRect(cx + 18, gy - 34, 8, 6);
  x.strokeStyle = rgba(INK.pale, 0.55); x.lineWidth = 2;
  for (let i = -1; i <= 1; i++) {
    x.beginPath(); x.moveTo(cx + i * 7, gy - 38);
    x.bezierCurveTo(cx + i * 7 + Math.sin(now * 0.04 + i) * 10, gy - 70, cx + i * 7 - Math.sin(now * 0.04 + i) * 10, gy - 105, cx + i * 5 + Math.sin(now * 0.03 + i) * 14, gy - 138);
    x.stroke();
  }
  x.restore();
}
function guqinStand(x, cx, gy) {
  x.save();
  x.fillStyle = rgba(INK.thick, 0.85); x.fillRect(cx - 38, gy - 36, 76, 6);
  x.fillRect(cx - 32, gy - 30, 6, 30); x.fillRect(cx + 26, gy - 30, 6, 30);
  x.fillStyle = INK.charred;
  x.beginPath(); x.roundRect ? x.roundRect(cx - 32, gy - 43, 64, 7, 3) : x.rect(cx - 32, gy - 43, 64, 7); x.fill();
  x.strokeStyle = rgba(INK.paper, 0.5); x.lineWidth = 1;
  x.beginPath(); x.moveTo(cx - 26, gy - 40); x.lineTo(cx + 26, gy - 40); x.stroke();
  x.restore();
}

// ---------------------------------------------------------------- L5 Lantern Alley Ambush: night rain
export function drawMid6(x, camX, vw, gy, now) {
  x.fillStyle = rgba(INK.charred, 0.38); x.fillRect(-40, -40, vw + 80, gy + 40); // night wash over the far plate
  const base = -camX * 0.3;
  x.fillStyle = rgba(INK.thick, 0.7);
  for (let i = -1; i < vw / 260 + 2; i++) { // roofline of the alley houses
    const px = ((base % 260) + 260) % 260 + i * 260 - 260, h = 230 + ((i * 71) & 63);
    x.fillRect(px + 20, gy - h, 210, h);
    x.beginPath(); x.moveTo(px, gy - h + 6); x.quadraticCurveTo(px + 125, gy - h - 30, px + 250, gy - h + 6); x.lineTo(px + 230, gy - h + 16); x.lineTo(px + 20, gy - h + 16); x.fill();
  }
}
export function drawStage6(x, camX, viewW, viewH, gy, now) {
  const L = span(camX, viewW);
  deck(x, camX, L, gy, rgba(INK.heavy, 0.75), rgba(INK.charred, 0.4));
  x.fillStyle = rgba(INK.pale, 0.25); for (const p of tiles(L, 150, 40)) x.fillRect(p - camX, gy + 8, 60, 3); // puddle glints
  for (const p of tiles(L, 420, 210)) { // cords strung across the alley with swaying lanterns
    const sx = p - camX; x.strokeStyle = INK.thick; x.lineWidth = 2;
    x.beginPath(); x.moveTo(sx - 210, gy - 330); x.quadraticCurveTo(sx, gy - 300, sx + 210, gy - 330); x.stroke();
    hangLantern(x, sx - 70, gy - 318, 26, sway(now, p, 0.18), true); hangLantern(x, sx + 80, gy - 316, 34, sway(now, p + 90, 0.2), p > ARENA);
  }
  for (const gx of [420, 2760]) { stoneLion(x, gx - camX - 70, gy, 1); stoneLion(x, gx - camX + 70, gy, -1); }
  x.strokeStyle = rgba(INK.paper, 0.32); x.lineWidth = 1.5; x.beginPath(); // slanted night rain
  for (let i = 0; i < 46; i++) {
    const rx = ((i * 97 + now * 5) % (viewW + 200)) - 100, ry = ((i * 131 + now * 14) % (viewH + 60)) - 60;
    x.moveTo(rx, ry); x.lineTo(rx - 7, ry + 22);
  }
  x.stroke();
}

// ---------------------------------------------------------------- L6 Sunken Lotus Courtyard: pillars over ink water
export function drawMid7(x, camX, vw, gy, now) {
  const base = -camX * 0.28;
  x.fillStyle = rgba(INK.pale, 0.6);
  for (let i = -1; i < vw / 480 + 2; i++) { // courtyard wall with a moon gate
    const px = ((base % 480) + 480) % 480 + i * 480 - 480;
    x.fillRect(px, gy - 190, 480, 150);
    x.fillStyle = rgba(INK.thick, 0.55); x.fillRect(px, gy - 202, 480, 14); x.fillStyle = rgba(INK.pale, 0.6);
    x.save(); x.fillStyle = rgba(INK.paper, 0.72); x.beginPath(); x.arc(px + 240, gy - 110, 74, 0, Math.PI * 2); x.fill(); x.strokeStyle = rgba(INK.charred, 0.68); x.lineWidth = 8; x.stroke(); x.restore();
  }
}
export function drawStage7(x, camX, viewW, viewH, gy, now) {
  const L = span(camX, viewW);
  x.fillStyle = INK.thick; x.fillRect(L.l - camX, gy, L.r - L.l, 60); // ink water
  x.fillStyle = rgba(INK.pale, 0.3);
  for (const p of tiles(L, 70)) x.fillRect(p - camX + Math.sin(now * 0.04 + p) * 8, gy + 14 + (p % 3) * 12, 26, 2); // ripples
  for (const ix of [620, 1740, 2860]) incenseBurner(x, ix - camX, gy, now);
  for (const p of tiles(L, 160, 30)) { // stone stepping-pillar tops
    const sx = p - camX;
    x.fillStyle = INK.pale; x.fillRect(sx - 52, gy - 2, 104, 12);
    x.fillStyle = rgba(INK.heavy, 0.8); x.fillRect(sx - 44, gy + 10, 88, 34);
  }
  x.fillStyle = INK.thick; x.fillRect(L.l - camX, gy - 2, L.r - L.l, 3);
  for (const p of tiles(L, 330, 110)) { // lotus leaves + a blossom between the pillars
    const sx = p - camX, b = Math.sin(now * 0.03 + p) * 2;
    x.fillStyle = rgba(INK.heavy, 0.85); x.beginPath(); x.ellipse(sx, gy + 30 + b, 26, 7, 0, 0, Math.PI * 2); x.fill();
    x.fillStyle = INK.paper; x.beginPath(); x.moveTo(sx - 9, gy + 26 + b); x.lineTo(sx - 4, gy + 12 + b); x.lineTo(sx, gy + 22 + b); x.lineTo(sx + 4, gy + 12 + b); x.lineTo(sx + 9, gy + 26 + b); x.closePath(); x.fill();
  }
  for (const p of tiles(L, 640, 320)) { // willow fronds hanging into view
    const sx = p - camX; x.strokeStyle = rgba(INK.thick, 0.7); x.lineWidth = 2; x.beginPath();
    for (let i = 0; i < 6; i++) { const fx = sx + i * 14 - 35, s = sway(now, p + i * 30, 10); x.moveTo(fx, gy - 520); x.quadraticCurveTo(fx + s, gy - 420, fx + s * 1.6, gy - 330 - i * 8); }
    x.stroke();
  }
}

// ---------------------------------------------------------------- L7 Black-Ink Scroll Hall: hanging scrolls, shelves
export function drawMid8(x, camX, vw, gy, now) {
  x.fillStyle = rgba(INK.heavy, 0.45); x.fillRect(-40, -40, vw + 80, gy + 40); // hall interior wall
  const base = -camX * 0.35;
  for (let i = -1; i < vw / 300 + 2; i++) { // shelving of rolled scrolls
    const px = ((base % 300) + 300) % 300 + i * 300 - 300;
    x.fillStyle = rgba(INK.thick, 0.75); x.fillRect(px + 20, gy - 260, 8, 230); x.fillRect(px + 250, gy - 260, 8, 230);
    for (let s = 0; s < 4; s++) {
      x.fillStyle = rgba(INK.thick, 0.75); x.fillRect(px + 20, gy - 250 + s * 56, 238, 5);
      x.fillStyle = rgba(INK.pale, 0.7); for (let r = 0; r < 7; r++) { x.beginPath(); x.arc(px + 44 + r * 30, gy - 260 + s * 56, 10, 0, Math.PI * 2); x.fill(); }
    }
  }
}
function scroll(x, sx, top, h, a) { // hanging scroll: rod, paper, abstract brush marks (no lettering), weight
  x.save(); x.translate(sx, top); x.rotate(a);
  x.fillStyle = INK.charred; x.fillRect(-36, 0, 72, 6);
  x.fillStyle = INK.paper; x.fillRect(-28, 6, 56, h);
  x.fillStyle = INK.thick;
  for (let i = 0; i < 3; i++) { x.beginPath(); x.ellipse(-6 + (i % 2) * 10, 30 + i * (h / 3.4), 5 + i, h / 10, 0.4 - i * 0.3, 0, Math.PI * 2); x.fill(); }
  x.fillStyle = INK.charred; x.fillRect(-32, 6 + h, 64, 7);
  x.restore();
}
export function drawStage8(x, camX, viewW, viewH, gy, now) {
  for (const qx of [540, 1640, 2740]) guqinStand(x, qx - camX, gy);
  const L = span(camX, viewW);
  deck(x, camX, L, gy, rgba(INK.thick, 0.65), rgba(INK.charred, 0.5)); // dark polished boards
  x.fillStyle = INK.charred; x.fillRect(L.l - camX, gy - 560, L.r - L.l, 26); // ceiling beam
  for (const p of tiles(L, 280, 140)) scroll(x, p - camX, gy - 534, 150 + (p % 3) * 30, sway(now, p, 0.05));
  for (const p of tiles(L, 760, 380)) { // brush stand + ink stone
    const sx = p - camX; x.fillStyle = INK.charred; x.fillRect(sx - 40, gy - 54, 80, 8); x.fillRect(sx - 34, gy - 46, 6, 46); x.fillRect(sx + 28, gy - 46, 6, 46);
    x.fillStyle = INK.thick; for (let i = 0; i < 4; i++) x.fillRect(sx - 24 + i * 14, gy - 100, 4, 46);
  }
  x.fillStyle = rgba(INK.charred, 0.55); // drifting ink drops
  for (let i = 0; i < 10; i++) { const px = (i * 173 + now * 0.6) % (viewW + 60) - 30, py = ((i * 89 + now * 1.2) % (gy - 40)); x.beginPath(); x.arc(px, py, 2.5, 0, Math.PI * 2); x.fill(); }
}

// ---------------------------------------------------------------- L8 Bell-Tower Foundry: the great bell, furnace embers
export function drawMid9(x, camX, vw, gy, now) {
  x.fillStyle = rgba(INK.charred, 0.45); x.fillRect(-40, -40, vw + 80, gy + 40); // smoke-dark foundry
  const base = -camX * 0.2;
  for (let i = -1; i < vw / 700 + 2; i++) { // great bells hanging in the tower
    const px = ((base % 700) + 700) % 700 + i * 700 - 700 + 350, top = gy - 470;
    x.fillStyle = rgba(INK.thick, 0.85); x.fillRect(px - 3, top - 200, 6, 200);
    x.beginPath(); x.moveTo(px - 50, top); x.quadraticCurveTo(px - 60, top + 120, px - 100, top + 170); x.lineTo(px + 100, top + 170); x.quadraticCurveTo(px + 60, top + 120, px + 50, top); x.closePath(); x.fill();
    x.fillStyle = rgba(INK.heavy, 0.9); x.fillRect(px - 92, top + 150, 184, 6);
  }
}
export function drawStage9(x, camX, viewW, viewH, gy, now) {
  for (const bx of [520, 1220, 2320]) { const sx = bx - camX; x.save(); x.fillStyle = rgba(INK.thick, 0.72); x.fillRect(sx - 2, gy - 320, 4, 70); x.beginPath(); x.moveTo(sx - 18, gy - 250); x.lineTo(sx + 18, gy - 250); x.lineTo(sx + 26, gy - 210); x.lineTo(sx - 26, gy - 210); x.closePath(); x.fill(); x.restore(); }
  const L = span(camX, viewW);
  deck(x, camX, L, gy, rgba(INK.heavy, 0.85), rgba(INK.charred, 0.5)); // iron floor plates
  for (const p of tiles(L, 640, 200)) { // furnace mouth + anvils
    const sx = p - camX;
    x.fillStyle = INK.charred; x.fillRect(sx - 70, gy - 170, 140, 170);
    x.fillStyle = rgba(INK.vermOnBlack, 0.55); x.beginPath(); x.arc(sx, gy - 50, 34, Math.PI, 0); x.lineTo(sx + 34, gy - 4); x.lineTo(sx - 34, gy - 4); x.fill(); // furnace glow (declared ember exception)
    x.fillStyle = INK.charred; x.fillRect(sx + 160, gy - 40, 70, 16); x.fillRect(sx + 180, gy - 24, 30, 24);
  }
  for (const p of tiles(L, 500, 60)) { const sx = p - camX; x.fillStyle = rgba(INK.thick, 0.8); for (let c = 0; c < 9; c++) x.fillRect(sx - 3 + (c % 2) * 2, gy - 560 + c * 26, 6, 18); } // hanging chains
  x.fillStyle = INK.vermOnBlack; // rising embers (declared Level 8 exception)
  for (let i = 0; i < 16; i++) {
    const px = ((i * 151 - camX * 0.6) % (viewW + 80) + viewW + 80) % (viewW + 80) - 40 + Math.sin(now * 0.07 + i) * 10;
    const py = gy - ((now * (1.4 + (i % 4) * 0.4) + i * 67) % (gy - 60));
    x.globalAlpha = 0.35 + (i % 3) * 0.2; x.fillRect(px, py, 3, 3);
  }
  x.globalAlpha = 1;
}
