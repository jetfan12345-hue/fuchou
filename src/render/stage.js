// Per-frame stage geometry: cheap paths + flat ink values only (washes are linear gradients, never blur).
import { INK, CFG } from '../config.js';
import { rgba } from './bake.js';

const BRIDGE_END = 1300, GATE_END = 2700;

export function drawPagoda(x, cx, base, h, col) {
  x.fillStyle = col;
  const tiers = 5, w0 = h * 0.42;
  let y = base;
  x.fillRect(cx - w0 * 0.08, y - h, w0 * 0.16, h); // spire core
  for (let i = 0; i < tiers; i++) {
    const w = w0 * (1 - i * 0.14), th = h * 0.16;
    x.beginPath(); // upturned eave
    x.moveTo(cx - w * 0.75, y - th * 0.35); x.quadraticCurveTo(cx - w * 0.4, y - th * 0.25, cx - w * 0.3, y - th * 0.7);
    x.lineTo(cx + w * 0.3, y - th * 0.7); x.quadraticCurveTo(cx + w * 0.4, y - th * 0.25, cx + w * 0.75, y - th * 0.35);
    x.lineTo(cx + w * 0.3, y - th * 0.55); x.lineTo(cx - w * 0.3, y - th * 0.55); x.closePath(); x.fill();
    x.fillRect(cx - w * 0.22, y - th, w * 0.44, th * 0.45);
    y -= th;
  }
  x.beginPath(); x.moveTo(cx, y - h * 0.18); x.lineTo(cx - 3, y); x.lineTo(cx + 3, y); x.fill();
}

function willow(x, px, gy, s) {
  x.strokeStyle = rgba(INK.heavy, 0.55); x.lineCap = 'round';
  x.lineWidth = 7 * s; x.beginPath(); x.moveTo(px, gy); x.quadraticCurveTo(px - 18 * s, gy - 90 * s, px + 10 * s, gy - 170 * s); x.stroke();
  x.lineWidth = 1.3;
  for (let i = 0; i < 16; i++) {
    const sx = px - 50 * s + i * 7 * s, sy = gy - 165 * s + Math.abs(i - 8) * 5 * s;
    x.strokeStyle = rgba(INK.pale, 0.8);
    x.beginPath(); x.moveTo(sx, sy); x.quadraticCurveTo(sx + 6, sy + 40 * s, sx + 2, sy + (70 + (i % 4) * 14) * s); x.stroke();
  }
}
function bamboo(x, px, gy, s, a) {
  x.strokeStyle = rgba(INK.heavy, a); x.fillStyle = rgba(INK.heavy, a); x.lineCap = 'butt';
  for (let k = 0; k < 3; k++) {
    const bx = px + k * 16 * s, top = gy - (190 + k * 30) * s;
    x.lineWidth = 5 * s; x.beginPath(); x.moveTo(bx, gy); x.lineTo(bx + k * 4, top); x.stroke();
    for (let n = gy - 34 * s; n > top; n -= 34 * s) x.fillRect(bx - 4 * s, n, 8 * s, 2);
    for (let l = 0; l < 3; l++) { // leaves = tapered strokes
      const ly = top + 20 * s + l * 26 * s, dir = (l + k) % 2 ? 1 : -1;
      x.beginPath(); x.moveTo(bx, ly); x.quadraticCurveTo(bx + dir * 18 * s, ly - 6 * s, bx + dir * 34 * s, ly + 6 * s); x.quadraticCurveTo(bx + dir * 16 * s, ly + 2 * s, bx, ly); x.fill();
    }
  }
}

export function drawMid(x, camX, viewW, gy, now) {
  for (let i = -1; i < 16; i++) {
    const px = i * 360 + 120 - camX * 0.45;
    if (px < -160 || px > viewW + 160) continue;
    if (i % 3 === 0) willow(x, px, gy - 40, 1.1); else if (i % 3 === 1) bamboo(x, px, gy - 30, 0.9, 0.35);
  }
  const g = x.createLinearGradient(0, gy - 90, 0, gy - 10); // low mist over the river
  g.addColorStop(0, rgba(INK.paper, 0)); g.addColorStop(1, rgba(INK.paper, 0.85));
  x.fillStyle = g; x.fillRect(0, gy - 90, viewW, 80);
}

function lantern(x, lx, ly, sway) {
  x.save(); x.translate(lx, ly); x.rotate(sway);
  x.strokeStyle = INK.charred; x.lineWidth = 1.5; x.beginPath(); x.moveTo(0, 0); x.lineTo(0, 16); x.stroke();
  x.fillStyle = INK.paper; x.beginPath(); x.ellipse(0, 34, 15, 19, 0, 0, Math.PI * 2); x.fill();
  x.strokeStyle = INK.thick; x.lineWidth = 2.4; x.stroke();
  x.lineWidth = 1; x.strokeStyle = INK.heavy;
  for (const k of [-7, 0, 7]) { x.beginPath(); x.ellipse(0, 34, Math.abs(k) * 1.4 + 1, 18, 0, 0, Math.PI * 2); x.stroke(); }
  x.fillStyle = INK.charred; x.fillRect(-9, 14, 18, 4); x.fillRect(-9, 51, 18, 4);
  x.fillRect(-1, 55, 2, 14);
  x.restore();
}

function roof(x, x0, x1, y, depth) {
  x.fillStyle = INK.charred;
  x.beginPath(); x.moveTo(x0 - 40, y + 8); x.quadraticCurveTo(x0, y + 2, x0 + 20, y - depth);
  x.lineTo(x1 - 20, y - depth); x.quadraticCurveTo(x1, y + 2, x1 + 40, y + 8); x.lineTo(x1, y + 14); x.lineTo(x0, y + 14); x.closePath(); x.fill();
  x.strokeStyle = rgba(INK.paper, 0.35); x.lineWidth = 1.5;
  for (let tx = x0 + 30; tx < x1 - 20; tx += 22) { x.beginPath(); x.moveTo(tx, y - depth + 4); x.lineTo(tx - 4, y + 10); x.stroke(); }
}

export function drawStage(x, camX, viewW, viewH, gy, now, game) {
  const L = camX - 80, R = camX + viewW + 80;
  const sx = (wx) => wx - camX;
  // ---------- floor band
  const bridgeR = Math.min(R, BRIDGE_END), gateL = Math.max(L, BRIDGE_END), gateR = Math.min(R, GATE_END), yardL = Math.max(L, GATE_END);
  if (L < BRIDGE_END) { // bridge deck + river
    x.fillStyle = rgba(INK.pale, 0.55); x.fillRect(sx(L), gy, bridgeR - L, 34);
    x.fillStyle = INK.thick; x.fillRect(sx(L), gy - 2, bridgeR - L, 4); x.fillRect(sx(L), gy + 32, bridgeR - L, 6);
    x.fillStyle = rgba(INK.thick, 0.35);
    for (let p = Math.floor(L / 46) * 46; p < bridgeR; p += 46) x.fillRect(sx(p), gy + 2, 2, 30);
    x.strokeStyle = rgba(INK.heavy, 0.45); x.lineWidth = 1.5; // water ripples
    for (let r = 0; r < 5; r++) {
      const yy = gy + 48 + r * 8;
      for (let p = Math.floor(L / 140) * 140 + (r % 2) * 70; p < bridgeR; p += 140) { x.beginPath(); x.moveTo(sx(p), yy); x.quadraticCurveTo(sx(p + 20), yy - 3, sx(p + 40 + r * 4), yy); x.stroke(); }
    }
    for (let p = Math.floor(L / 260) * 260 + 80; p < bridgeR; p += 260) { // arch piers under deck
      x.fillStyle = INK.heavy; x.fillRect(sx(p) - 9, gy + 36, 18, viewH - gy);
    }
    // railing behind the lane
    x.fillStyle = INK.heavy;
    for (let p = Math.floor(L / 120) * 120; p < bridgeR; p += 120) { x.fillRect(sx(p) - 4, gy - 74, 8, 74); x.beginPath(); x.arc(sx(p), gy - 78, 6, 0, Math.PI * 2); x.fill(); }
    x.fillRect(sx(L), gy - 70, bridgeR - L, 5); x.fillRect(sx(L), gy - 36, bridgeR - L, 3);
    for (let p = Math.floor(L / 480) * 480 + 240; p < bridgeR; p += 480) { // lantern posts
      x.fillStyle = INK.charred; x.fillRect(sx(p) - 4, gy - 190, 8, 190); x.fillRect(sx(p) - 4, gy - 190, 40, 6);
      lantern(x, sx(p) + 30, gy - 186, Math.sin(now * 0.04 + p) * 0.08);
    }
  }
  if (gateL < gateR) { // gatehouse interior
    const top = gy - 300;
    x.fillStyle = rgba(INK.clear, 0.6); x.fillRect(sx(gateL), top, gateR - gateL, gy - top);
    x.fillStyle = rgba(INK.pale, 0.6); x.fillRect(sx(gateL), gy, gateR - gateL, 40);
    x.fillStyle = rgba(INK.thick, 0.4);
    for (let p = Math.floor(gateL / 70) * 70; p < gateR; p += 70) x.fillRect(sx(p), gy, 2, 40);
    x.fillStyle = INK.thick; x.fillRect(sx(gateL), gy - 2, gateR - gateL, 4);
    for (let p = Math.floor(gateL / 260) * 260 + 40; p < gateR; p += 260) { // lattice windows between posts
      x.strokeStyle = rgba(INK.heavy, 0.7); x.lineWidth = 2;
      const wx = sx(p) + 60, wy = top + 70, ww = 140, wh = 110;
      x.strokeRect(wx, wy, ww, wh);
      x.lineWidth = 1; for (let k = 1; k < 6; k++) { x.beginPath(); x.moveTo(wx + k * ww / 6, wy); x.lineTo(wx + k * ww / 6, wy + wh); x.stroke(); }
      for (let k = 1; k < 4; k++) { x.beginPath(); x.moveTo(wx, wy + k * wh / 4); x.lineTo(wx + ww, wy + k * wh / 4); x.stroke(); }
      x.fillStyle = INK.heavy; x.fillRect(sx(p) - 8, top, 16, gy - top); // timber post
    }
    x.fillStyle = INK.charred; x.fillRect(sx(gateL), top - 6, gateR - gateL, 14); // main beam
    for (let p = Math.floor(gateL / 300) * 300 + 150; p < gateR; p += 300) {
      if (Math.abs(p - CFG.bell.x) < 200) continue;
      lantern(x, sx(p), top + 8, Math.sin(now * 0.035 + p) * 0.06);
    }
    roof(x, sx(gateL), sx(gateR), top - 10, 30);
  }
  if (yardL < R) { // courtyard
    x.fillStyle = rgba(INK.pale, 0.45); x.fillRect(sx(yardL), gy, R - yardL, 44);
    x.strokeStyle = rgba(INK.heavy, 0.5); x.lineWidth = 1.5;
    for (let p = Math.floor(yardL / 90) * 90; p < R; p += 90) { x.beginPath(); x.moveTo(sx(p), gy); x.lineTo(sx(p) - 14, gy + 44); x.stroke(); }
    x.fillStyle = INK.thick; x.fillRect(sx(yardL), gy - 2, R - yardL, 4);
    x.fillStyle = rgba(INK.heavy, 0.5); x.fillRect(sx(yardL), gy - 120, R - yardL, 120); // low wall
    x.fillStyle = INK.charred; x.fillRect(sx(yardL), gy - 128, R - yardL, 10);
    const gateX = sx(3460); // great door
    x.fillStyle = INK.charred; x.fillRect(gateX - 70, gy - 260, 140, 260);
    x.fillStyle = INK.thick; x.fillRect(gateX - 60, gy - 250, 56, 250); x.fillRect(gateX + 4, gy - 250, 56, 250);
    x.fillStyle = INK.heavy; for (let r = 0; r < 5; r++) for (let c = 0; c < 2; c++) { x.beginPath(); x.arc(gateX - 32 + c * 64, gy - 220 + r * 44, 4, 0, Math.PI * 2); x.fill(); }
    roof(x, gateX - 90, gateX + 90, gy - 262, 24);
    const rx = sx(2930); // wok rack (Zhu's armoury)
    x.fillStyle = INK.charred; x.fillRect(rx - 60, gy - 150, 6, 150); x.fillRect(rx + 54, gy - 150, 6, 150); x.fillRect(rx - 64, gy - 152, 128, 6);
    x.fillStyle = INK.thick;
    for (let k = 0; k < 3; k++) { x.beginPath(); x.ellipse(rx - 34 + k * 34, gy - 112, 15, 22, 0, 0, Math.PI * 2); x.fill(); }
  }
  // archways at both gatehouse ends
  for (const ax of [BRIDGE_END, GATE_END]) {
    if (ax < L - 100 || ax > R + 100) continue;
    const p = sx(ax);
    x.fillStyle = INK.charred; x.fillRect(p - 14, gy - 330, 28, 330); x.fillRect(p + 104, gy - 330, 22, 330); // left post hides the plate seam
    x.fillRect(p - 30, gy - 340, 172, 18);
    roof(x, p - 40, p + 156, gy - 352, 34);
  }
}

export function drawBell(x, bell, camX, gy) {
  const bx = bell.x - camX, topY = gy - 300;
  x.save(); x.translate(bx, topY); x.rotate(bell.swing);
  const yBot = 300 - CFG.bell.yLo, yTop = 300 - CFG.bell.yHi;
  x.strokeStyle = INK.charred; x.lineWidth = 4; x.beginPath(); x.moveTo(0, 0); x.lineTo(0, yTop); x.stroke();
  x.fillStyle = INK.heavy;
  x.beginPath(); x.moveTo(-26, yTop + 6); x.quadraticCurveTo(0, yTop - 16, 26, yTop + 6);
  x.lineTo(40, yBot - 12); x.quadraticCurveTo(54, yBot, 56, yBot); x.lineTo(-56, yBot); x.quadraticCurveTo(-54, yBot, -40, yBot - 12); x.closePath(); x.fill();
  x.fillStyle = INK.charred;
  x.fillRect(-36, yTop + 40, 72, 5); x.fillRect(-46, yBot - 26, 92, 6); x.fillRect(-56, yBot - 4, 112, 6);
  for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) { x.beginPath(); x.arc(-21 + c * 14, yTop + 58 + r * 13, 3, 0, Math.PI * 2); x.fill(); } // nipples
  x.restore();
}

export function drawShoji(x, s, camX, gy) {
  const px = s.x - camX + (s.shake ? Math.sin(s.shake * 2) * 3 : 0), w = 112, h = 206, top = gy - h;
  x.fillStyle = INK.charred;
  if (!s.broken) {
    x.fillStyle = INK.paper; x.fillRect(px - w / 2, top, w, h);
    x.fillStyle = rgba(INK.clear, 0.7); x.fillRect(px - w / 2, top + h * 0.6, w, h * 0.4);
    x.strokeStyle = INK.heavy; x.lineWidth = 2;
    for (let k = 1; k < 4; k++) { x.beginPath(); x.moveTo(px - w / 2 + k * w / 4, top); x.lineTo(px - w / 2 + k * w / 4, gy); x.stroke(); }
    for (let k = 1; k < 6; k++) { x.beginPath(); x.moveTo(px - w / 2, top + k * h / 6); x.lineTo(px + w / 2, top + k * h / 6); x.stroke(); }
    x.fillStyle = INK.charred;
    x.fillRect(px - w / 2 - 6, top - 8, 12, h + 8); x.fillRect(px + w / 2 - 6, top - 8, 12, h + 8);
    x.fillRect(px - w / 2 - 6, top - 10, w + 12, 10); x.fillRect(px - w / 2, gy - 8, w, 8);
  } else { // splintered frame + torn paper
    x.fillRect(px - w / 2 - 6, top - 8, 12, h + 8); x.fillRect(px + w / 2 - 6, top - 8, 12, h + 8); x.fillRect(px - w / 2 - 6, top - 10, w + 12, 10);
    x.fillStyle = INK.paper; x.strokeStyle = INK.heavy; x.lineWidth = 1.5;
    x.beginPath(); x.moveTo(px - w / 2, top); x.lineTo(px - w / 2 + 22, top); x.lineTo(px - w / 2 + 12, top + 30); x.lineTo(px - w / 2 + 20, top + 60); x.lineTo(px - w / 2, top + 90); x.closePath(); x.fill(); x.stroke();
    x.beginPath(); x.moveTo(px + w / 2, gy); x.lineTo(px + w / 2 - 24, gy); x.lineTo(px + w / 2 - 10, gy - 40); x.lineTo(px + w / 2 - 22, gy - 70); x.lineTo(px + w / 2, gy - 100); x.closePath(); x.fill(); x.stroke();
    x.strokeStyle = INK.charred; x.lineWidth = 3;
    x.beginPath(); x.moveTo(px - w / 2, top + h / 6); x.lineTo(px - w / 2 + 30, top + h / 6 + 6); x.moveTo(px + w / 2, top + h / 2); x.lineTo(px + w / 2 - 26, top + h / 2 - 8); x.stroke();
  }
}

export function drawNear(x, camX, viewW, viewH, gy) {
  x.fillStyle = INK.charred;
  for (let i = 0; i < 12; i++) { // foreground dry-brush grass tufts along the bottom edge, never above the feet line
    const px = i * 700 + 300 - camX * 1.25;
    if (px < -80 || px > viewW + 80) continue;
    for (let k = 0; k < 7; k++) {
      const bx = px + (k - 3) * 9, h = 22 + ((k * 37 + i * 11) % 5) * 6, lean = (k - 3) * 3;
      x.beginPath(); x.moveTo(bx - 3, viewH + 2); x.quadraticCurveTo(bx + lean * 0.4, viewH - h * 0.6, bx + lean, viewH - h); x.lineTo(bx + 3, viewH + 2); x.fill();
    }
  }
}

export function drawOil(x, o, camX, gy, now) {
  const px = o.x - camX, d = o.dir;
  x.save(); x.translate(px, gy); x.scale(d, 1);
  x.fillStyle = rgba(INK.heavy, 0.85);
  x.beginPath(); x.moveTo(-o.w / 2 - 30, 0);
  x.quadraticCurveTo(-o.w / 4, -o.h * 0.4, o.w / 6, -o.h); x.quadraticCurveTo(o.w / 2 + 6, -o.h * 0.9, o.w / 2, -o.h * 0.35);
  x.quadraticCurveTo(o.w / 2 - 14, -o.h * 0.55, o.w / 2 - 6, 0); x.closePath(); x.fill();
  x.fillStyle = INK.charred;
  x.beginPath(); x.moveTo(o.w / 6, -o.h); x.quadraticCurveTo(o.w / 2 + 6, -o.h * 0.9, o.w / 2, -o.h * 0.35); x.quadraticCurveTo(o.w / 2 - 4, -o.h * 0.7, o.w / 6, -o.h * 0.85); x.fill();
  x.fillStyle = INK.verm; // the one declared hazard exception on the style card
  for (let k = 0; k < 4; k++) {
    const fx = -o.w / 3 + k * o.w / 5, fh = 14 + Math.abs(Math.sin(now * 0.5 + k * 1.7)) * 16;
    x.beginPath(); x.moveTo(fx - 6, -o.h * 0.55 + k * 2); x.quadraticCurveTo(fx - 2, -o.h * 0.55 - fh * 0.6, fx + 2, -o.h * 0.55 - fh); x.quadraticCurveTo(fx + 4, -o.h * 0.55 - fh * 0.4, fx + 7, -o.h * 0.55 + k * 2); x.fill();
  }
  x.restore();
}

export function drawWok(x, w, camX, gy, flash) {
  const px = w.x - camX, py = gy - w.y;
  x.save(); x.translate(px, py); x.rotate(w.spin);
  if (flash) { x.fillStyle = INK.paper; x.strokeStyle = INK.charred; x.lineWidth = 5; }
  else { x.fillStyle = INK.charred; x.strokeStyle = INK.thick; x.lineWidth = 2; }
  x.beginPath(); x.ellipse(0, 0, 30, 18, 0, 0, Math.PI * 2); x.fill(); x.stroke();
  x.fillRect(26, -3, 24, 6);
  x.strokeStyle = flash ? INK.charred : rgba(INK.paper, 0.6); x.lineWidth = 2;
  x.beginPath(); x.ellipse(0, 0, 20, 10, 0, 0.3, 2.4); x.stroke();
  x.restore();
}
