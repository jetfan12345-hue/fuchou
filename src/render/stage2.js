// Floor 2 - Bamboo Courtyard & Boiling Tea Hall. Same rules as stage.js: flat ink values + cheap paths,
// washes are gradients, never blur. Green-ink bamboo uses the jade wash at low alpha (story accent only).
import { INK, CFG2 } from '../config.js';
import { rgba } from './bake.js';
import { drawEntity } from './fighters.js';

const YARD_END = 1150, SCAF_END = 2150, PAV = [620, 900], BALC = [2960, 3400];
export const RAFTER_H = 400; // rafter beam height above the floor (boiled goons hang from it)

function grove(x, px, gy, s, a, now, seed) {
  x.lineCap = 'butt';
  for (let k = 0; k < 5; k++) {
    const bx = px + k * 15 * s + ((seed * 7 + k * 13) % 9), top = gy - (260 + ((k * 53 + seed * 11) % 90)) * s;
    const sway = Math.sin(now * 0.02 + k + seed) * 4 * s;
    x.strokeStyle = rgba(k % 2 ? INK.jade : INK.heavy, a); x.lineWidth = (5 + (k % 2)) * s;
    x.beginPath(); x.moveTo(bx, gy); x.quadraticCurveTo(bx, (gy + top) / 2, bx + sway, top); x.stroke();
    x.fillStyle = rgba(INK.thick, a);
    for (let n = gy - 38 * s; n > top + 10; n -= 38 * s) x.fillRect(bx - 4 * s + sway * (gy - n) / (gy - top), n, 8 * s, 2);
    x.fillStyle = rgba(k % 2 ? INK.jade : INK.heavy, a * 1.1);
    for (let l = 0; l < 4; l++) {
      const ly = top + 14 * s + l * 30 * s, dir = (l + k) % 2 ? 1 : -1, lx = bx + sway * (gy - ly) / (gy - top);
      x.beginPath(); x.moveTo(lx, ly); x.quadraticCurveTo(lx + dir * 20 * s, ly - 7 * s, lx + dir * 40 * s, ly + 7 * s); x.quadraticCurveTo(lx + dir * 18 * s, ly + 3 * s, lx, ly); x.fill();
    }
  }
}

export function drawMid2(x, camX, viewW, gy, now) {
  for (let i = -1; i < 22; i++) {
    const px = i * 230 + 60 - camX * 0.45;
    if (px < -200 || px > viewW + 200) continue;
    grove(x, px, gy - 30, 0.85 + (i % 3) * 0.08, 0.32, now, i);
  }
  const g = x.createLinearGradient(0, gy - 110, 0, gy - 10); // courtyard mist
  g.addColorStop(0, rgba(INK.paper, 0)); g.addColorStop(1, rgba(INK.paper, 0.85));
  x.fillStyle = g; x.fillRect(0, gy - 110, viewW, 100);
}

function lantern(x, lx, ly, sway) {
  x.save(); x.translate(lx, ly); x.rotate(sway);
  x.strokeStyle = INK.charred; x.lineWidth = 1.5; x.beginPath(); x.moveTo(0, 0); x.lineTo(0, 14); x.stroke();
  x.fillStyle = INK.paper; x.beginPath(); x.ellipse(0, 30, 13, 16, 0, 0, Math.PI * 2); x.fill();
  x.strokeStyle = INK.thick; x.lineWidth = 2.2; x.stroke();
  x.fillStyle = INK.charred; x.fillRect(-8, 13, 16, 4); x.fillRect(-8, 44, 16, 4); x.fillRect(-1, 48, 2, 12);
  x.restore();
}

function eaves(x, x0, x1, y, depth) {
  x.fillStyle = INK.charred;
  x.beginPath(); x.moveTo(x0 - 36, y + 8); x.quadraticCurveTo(x0, y + 2, x0 + 18, y - depth);
  x.lineTo(x1 - 18, y - depth); x.quadraticCurveTo(x1, y + 2, x1 + 36, y + 8); x.lineTo(x1, y + 14); x.lineTo(x0, y + 14); x.closePath(); x.fill();
}

function table(x, tx, gy) { // low tea-house ambush table + stools
  x.fillStyle = INK.thick; x.fillRect(tx - 46, gy - 40, 92, 7); x.fillRect(tx - 40, gy - 34, 6, 34); x.fillRect(tx + 34, gy - 34, 6, 34);
  x.fillStyle = INK.heavy; x.fillRect(tx - 78, gy - 22, 22, 5); x.fillRect(tx - 72, gy - 18, 4, 18); x.fillRect(tx + 56, gy - 22, 22, 5); x.fillRect(tx + 70, gy - 18, 4, 18);
  x.fillStyle = INK.charred; x.beginPath(); x.ellipse(tx - 10, gy - 46, 9, 6, 0, 0, Math.PI * 2); x.fill(); x.fillRect(tx + 8, gy - 52, 10, 12); // teapot + cup
}

export function drawStage2(x, camX, viewW, viewH, gy, now, game) {
  const L = camX - 80, R = camX + viewW + 80, sx = (wx) => wx - camX;
  // ---------- floor bands
  const yardR = Math.min(R, YARD_END), scL = Math.max(L, YARD_END), scR = Math.min(R, SCAF_END), hallL = Math.max(L, SCAF_END);
  if (L < SCAF_END) { // flagstones (courtyard + scaffold yard)
    const r1 = Math.min(R, SCAF_END);
    x.fillStyle = rgba(INK.pale, 0.5); x.fillRect(sx(L), gy, r1 - L, 44);
    x.strokeStyle = rgba(INK.heavy, 0.45); x.lineWidth = 1.5;
    for (let p = Math.floor(L / 80) * 80; p < r1; p += 80) { x.beginPath(); x.moveTo(sx(p), gy); x.lineTo(sx(p) - 18, gy + 44); x.stroke(); }
    x.beginPath(); x.moveTo(sx(L), gy + 20); x.lineTo(sx(r1), gy + 20); x.stroke();
    x.fillStyle = INK.thick; x.fillRect(sx(L), gy - 2, r1 - L, 4);
  }
  if (L < YARD_END) { // courtyard wall with a moon gate
    x.fillStyle = rgba(INK.clear, 0.7); x.fillRect(sx(L), gy - 112, yardR - L, 112);
    x.fillStyle = rgba(INK.heavy, 0.3);
    for (let p = Math.floor(L / 60) * 60; p < yardR; p += 60) x.fillRect(sx(p), gy - 110, 2, 110);
    x.fillStyle = INK.thick; x.fillRect(sx(L), gy - 118, yardR - L, 6); // tiled wall cap: thin, a value lighter
    x.fillStyle = rgba(INK.thick, 0.55); for (let p = Math.floor(L / 24) * 24; p < yardR; p += 24) x.fillRect(sx(p), gy - 124, 14, 6);
    const mg = sx(330);
    if (mg > -160 && mg < viewW + 160) {
      x.fillStyle = rgba(INK.paper, 0.95); x.beginPath(); x.arc(mg, gy - 78, 70, 0, Math.PI * 2); x.fill();
      x.strokeStyle = INK.charred; x.lineWidth = 9; x.beginPath(); x.arc(mg, gy - 78, 70, 0, Math.PI * 2); x.stroke();
      grove(x, mg - 40, gy - 8, 0.5, 0.55, now, 3);
    }
    // tea pavilion over the first cauldron: its crossbeam is the "rafter"
    const p0 = sx(PAV[0]), p1 = sx(PAV[1]);
    if (p1 > -60 && p0 < viewW + 60) {
      x.fillStyle = INK.charred; x.fillRect(p0 - 8, gy - RAFTER_H, 16, RAFTER_H); x.fillRect(p1 - 8, gy - RAFTER_H, 16, RAFTER_H);
      x.fillRect(p0 - 30, gy - RAFTER_H - 6, p1 - p0 + 60, 14);
      eaves(x, p0 - 20, p1 + 20, gy - RAFTER_H - 8, 26);
      lantern(x, p0 + 40, gy - RAFTER_H + 8, Math.sin(now * 0.04) * 0.07);
      lantern(x, p1 - 40, gy - RAFTER_H + 8, Math.sin(now * 0.04 + 2) * 0.07);
    }
  }
  if (scL < scR) { // scaffold yard: half-built hall wall behind, rope lines
    x.fillStyle = rgba(INK.clear, 0.55); x.fillRect(sx(scL), gy - 260, scR - scL, 260);
    x.strokeStyle = rgba(INK.heavy, 0.3); x.lineWidth = 2;
    for (let p = Math.floor(scL / 110) * 110; p < scR; p += 110) { x.beginPath(); x.moveTo(sx(p), gy); x.lineTo(sx(p), gy - 260); x.stroke(); }
    for (let yy = gy - 70; yy > gy - 260; yy -= 64) { x.beginPath(); x.moveTo(sx(scL), yy); x.lineTo(sx(scR), yy); x.stroke(); }
    x.strokeStyle = rgba(INK.thick, 0.6); x.lineWidth = 1.2; // sagging rope lines with drying cloths
    for (let p = Math.floor(scL / 260) * 260; p < scR; p += 260) {
      x.beginPath(); x.moveTo(sx(p), gy - 300); x.quadraticCurveTo(sx(p + 130), gy - 270, sx(p + 260), gy - 300); x.stroke();
      x.fillStyle = rgba(INK.paper, 0.9); x.fillRect(sx(p + 100), gy - 290, 26, 40); x.strokeRect(sx(p + 100), gy - 290, 26, 40);
    }
  }
  if (hallL < R) { // boiling tea hall interior
    const top = gy - RAFTER_H;
    x.fillStyle = rgba(INK.clear, 0.7); x.fillRect(sx(hallL), top, R - hallL, gy - top);
    x.fillStyle = rgba(INK.pale, 0.62); x.fillRect(sx(hallL), gy, R - hallL, 44); // plank floor
    x.fillStyle = rgba(INK.thick, 0.38);
    for (let p = Math.floor(hallL / 54) * 54; p < R; p += 54) x.fillRect(sx(p), gy, 2, 44);
    x.fillStyle = INK.thick; x.fillRect(sx(hallL), gy - 2, R - hallL, 4);
    for (let p = Math.floor(hallL / 240) * 240 + 20; p < R; p += 240) { // lattice panels + posts
      if (p < SCAF_END + 20) continue;
      x.strokeStyle = rgba(INK.heavy, 0.65); x.lineWidth = 2;
      const wx = sx(p) + 50, wy = gy - 250, ww = 130, wh = 120;
      x.strokeRect(wx, wy, ww, wh);
      x.lineWidth = 1; for (let k = 1; k < 5; k++) { x.beginPath(); x.moveTo(wx + k * ww / 5, wy); x.lineTo(wx + k * ww / 5, wy + wh); x.stroke(); }
      x.beginPath(); x.arc(wx + ww / 2, wy + wh / 2, 34, 0, Math.PI * 2); x.stroke();
      x.fillStyle = INK.heavy; x.fillRect(sx(p) - 8, top, 16, gy - top);
    }
    for (let p = Math.floor(hallL / 520) * 520 + 300; p < R; p += 520) if (p > SCAF_END + 120) if (p < BALC[0] - 120 || p > BALC[1] + 120) table(x, sx(p), gy);
    x.fillStyle = INK.charred; x.fillRect(sx(hallL), top - 6, R - hallL, 16); // the rafter beam
    for (let p = Math.floor(hallL / 90) * 90; p < R; p += 90) x.fillRect(sx(p) - 3, top + 8, 6, 10); // joists
    for (let p = Math.floor(hallL / 340) * 340 + 170; p < R; p += 340) {
      if (p < SCAF_END + 60 || (p > BALC[0] - 60 && p < BALC[1] + 60)) continue;
      lantern(x, sx(p), top + 10, Math.sin(now * 0.035 + p) * 0.06);
    }
  }
  // archway between the scaffold yard and the tea hall
  const ax = sx(SCAF_END);
  if (ax > -200 && ax < viewW + 200) {
    x.fillStyle = INK.charred; x.fillRect(ax - 14, gy - 340, 28, 340); x.fillRect(ax + 104, gy - 340, 22, 340); x.fillRect(ax - 30, gy - 350, 172, 18);
    eaves(x, ax - 40, ax + 156, gy - 362, 34);
  }
  drawBalcony(x, game, camX, gy, now);
}

function drawBalcony(x, game, camX, gy, now) {
  const b0 = BALC[0] - camX, b1 = BALC[1] - camX, fy = gy - 205;
  if (b1 < -80 || b0 > x.canvas.width) return;
  x.fillStyle = INK.charred; x.fillRect(b0, fy, b1 - b0, 12); // balcony floor slab
  x.fillRect(b0 + 10, fy + 12, 14, gy - fy - 12); x.fillRect(b1 - 24, fy + 12, 14, gy - fy - 12); // posts down to the floor
  x.fillStyle = INK.thick; // corbel brackets
  for (const p of [b0 + 24, b1 - 24]) { x.beginPath(); x.moveTo(p, fy + 12); x.lineTo(p + (p < (b0 + b1) / 2 ? 40 : -40), fy + 12); x.lineTo(p, fy + 52); x.closePath(); x.fill(); }
  // Mei-Lan, between the slab and the rail
  const m = game.meilan;
  if (m && m.state === 'show') {
    const k = Math.min(1, m.t / 14, (260 - m.t) / 14);
    const toss = m.t >= 40 && m.t <= 62 ? Math.min(1, (m.t - 40) / 10) : 0;
    x.save(); x.globalAlpha = Math.max(0, k); x.translate(m.x - camX, fy);
    drawEntity(x, 'meilan', { state: 'show', t: m.t, facing: -1, id: 3, toss }, now);
    x.restore();
  }
  x.fillStyle = INK.charred; x.fillRect(b0 - 6, fy - 62, b1 - b0 + 12, 7); x.fillRect(b0 - 6, fy - 28, b1 - b0 + 12, 4); // rail
  for (let p = b0; p <= b1; p += 34) x.fillRect(p - 2, fy - 58, 4, 58);
  eaves(x, b0 - 20, b1 + 20, fy - 182, 18);
}

export function drawCauldron(x, c, camX, gy, now, steam) {
  const px = c.x - camX;
  if (px < -140 || px > x.canvas.width + 140) return;
  x.save(); x.translate(px, gy);
  x.fillStyle = INK.charred; // fire-pit logs
  x.fillRect(-46, -10, 92, 8); x.save(); x.rotate(0.12); x.fillRect(-40, -18, 80, 7); x.restore();
  for (const lx of [-40, 0, 40]) x.fillRect(lx - 5, -34, 10, 30); // stubby legs
  x.fillStyle = INK.thick; // copper body (thick ink) with a heavy-ink sheen band
  x.beginPath(); x.moveTo(-62, -96); x.quadraticCurveTo(-66, -26, 0, -24); x.quadraticCurveTo(66, -26, 62, -96); x.closePath(); x.fill();
  x.fillStyle = rgba(INK.heavy, 0.9); x.beginPath(); x.moveTo(-50, -82); x.quadraticCurveTo(-52, -46, -18, -36); x.quadraticCurveTo(-40, -52, -40, -82); x.closePath(); x.fill();
  x.fillStyle = INK.charred; x.fillRect(-70, -104, 140, 12); // rim
  x.fillRect(-80, -94, 14, 6); x.fillRect(66, -94, 14, 6); // ring handles
  x.fillStyle = rgba(INK.pale, 0.9); x.beginPath(); x.ellipse(0, -104, 60, 7, 0, 0, Math.PI * 2); x.fill(); // boiling surface
  x.restore();
  // rising steam: baked wash sprites drifting up (no blur, just alpha)
  for (let i = 0; i < 3; i++) {
    const ph = ((now * 0.012 + i / 3 + c.x * 0.001) % 1), img = steam[i % steam.length];
    const s = 60 + ph * 70;
    x.globalAlpha = Math.sin(ph * Math.PI) * (c.cool > 0 ? 0.95 : 0.6);
    x.drawImage(img, px - s / 2 + Math.sin(ph * 6 + i) * 12, gy - 110 - ph * 150 - s / 2, s, s);
  }
  x.globalAlpha = 1;
}

export function drawScaffold(x, s, camX, gy, now) {
  const px = s.x - camX;
  if (px < -s.h - 100 || px > x.canvas.width + s.h + 100) return;
  const w = 46, h = s.h;
  x.save();
  const pivot = s.state === 'up' ? 0 : s.dir * w / 2;
  x.translate(px + pivot, gy);
  const ang = s.state === 'up' ? Math.sin(now * 0.03 + s.x) * 0.012 : s.dir * s.a * Math.PI / 2 * 0.98;
  x.rotate(ang); x.translate(-pivot, 0);
  x.fillStyle = INK.thick; x.fillRect(-w / 2 - 4, -h, 8, h); x.fillRect(w / 2 - 4, -h, 8, h); // poles
  x.fillStyle = rgba(INK.jade, 0.55); x.fillRect(-w / 2 - 1, -h, 2, h); x.fillRect(w / 2 - 1, -h, 2, h); // green-ink grain
  x.fillStyle = INK.thick;
  for (let yy = -40; yy > -h; yy -= 52) { x.fillRect(-w / 2 - 14, yy, w + 28, 6); x.fillStyle = INK.charred; x.fillRect(-w / 2 - 6, yy - 3, 8, 12); x.fillRect(w / 2 - 2, yy - 3, 8, 12); x.fillStyle = INK.thick; }
  x.strokeStyle = INK.heavy; x.lineWidth = 4; x.beginPath(); // diagonal braces
  for (let yy = -40; yy > -h + 52; yy -= 104) { x.moveTo(-w / 2, yy); x.lineTo(w / 2, yy - 52); x.moveTo(w / 2, yy - 52); x.lineTo(-w / 2, yy - 104); }
  x.stroke();
  x.fillStyle = INK.charred; x.fillRect(-w / 2 - 22, -h - 6, w + 44, 9); // plank deck on top
  x.fillStyle = INK.heavy; x.fillRect(-w / 2 - 10, -h - 26, 30, 20); // a crate of roof tiles
  x.restore();
}

export function drawGourd(x, o, camX, gy, now) {
  const px = o.x - camX, py = gy - o.y - 16;
  x.save(); x.translate(px, py); x.rotate(o.landed ? 0.2 : o.t * 0.25);
  x.fillStyle = INK.thick;
  x.beginPath(); x.arc(0, 4, 12, 0, Math.PI * 2); x.fill();
  x.beginPath(); x.arc(0, -11, 8, 0, Math.PI * 2); x.fill();
  x.fillStyle = INK.charred; x.fillRect(-2, -24, 4, 7);
  x.fillStyle = INK.jade; x.fillRect(-9, -4, 18, 3); // jade cord: it's from Mei-Lan
  x.restore();
  if (o.landed) { // gentle bob tell so it reads as a pickup
    const k = (Math.sin(now * 0.15) + 1) / 2;
    x.strokeStyle = rgba(INK.charred, 0.5 + k * 0.3); x.lineWidth = 2;
    x.beginPath(); x.arc(px, py, 22 + k * 5, 0, Math.PI * 2); x.stroke();
  }
}

export const FLOOR2_LAYOUT = { YARD_END, SCAF_END, PAV, BALC, worldLen: CFG2.worldLen };
