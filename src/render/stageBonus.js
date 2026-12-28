// Bonus stage - TEA HOUSE SMASH . Midnight tea-house pavilion under a huge ink full moon. Same rules as the
// other stage files: flat ink values + cheap paths, gradients for washes, never blur. Hit targets (porcelain) are
// paper + ink only; vermilion stays for the declared accents (lantern tassels, medal chop).
import { INK } from '../config.js';
import { rgba } from './bake.js';
import { drawLantern } from './stage3.js';

const RAIL_H = 430, TOP_PAD = 2000;

export function drawMidBonus() { /* indoor: the pavilion wall below hides the far plate */ }

function column(x, cx, gy) {
  x.fillStyle = INK.charred; x.fillRect(cx - 12, gy - RAIL_H - 40, 24, RAIL_H + 40);
  x.fillStyle = rgba(INK.heavy, 0.55); x.fillRect(cx - 6, gy - RAIL_H - 30, 4, RAIL_H + 20);
  x.fillStyle = INK.charred; x.fillRect(cx - 19, gy - 14, 38, 14);
}

function table(x, px, gy, v) { // low lacquer tea table with a stacked porcelain service
  x.fillStyle = INK.charred; x.fillRect(px - 46, gy - 52, 92, 9); x.fillRect(px - 40, gy - 43, 7, 43); x.fillRect(px + 33, gy - 43, 7, 43);
  x.fillStyle = INK.paper; x.strokeStyle = INK.thick; x.lineWidth = 2;
  x.beginPath(); x.ellipse(px - 8, gy - 70, 17, 16, 0, 0, Math.PI * 2); x.fill(); x.stroke(); // teapot
  x.fillRect(px - 14, gy - 92, 12, 6); x.strokeRect(px - 14, gy - 92, 12, 6);
  x.beginPath(); x.moveTo(px + 8, gy - 74); x.quadraticCurveTo(px + 22, gy - 82, px + 24, gy - 94); x.stroke(); // spout
  for (let i = 0; i < 2 + v; i++) { const cy = gy - 60 - i * 9; x.fillRect(px + 22, cy, 16, 8); x.strokeRect(px + 22, cy, 16, 8); } // cup stack
  x.strokeStyle = rgba(INK.heavy, 0.9); x.lineWidth = 1.4; x.beginPath(); x.arc(px - 8, gy - 70, 8, 0.4, 2.6); x.stroke(); // painted band
}

function vase(x, px, gy, v) { // tall blue-and-white style vase, painted in ink
  const h = 110 + v * 8;
  x.fillStyle = INK.charred; x.fillRect(px - 26, gy - 12, 52, 12); // stand
  x.fillStyle = INK.paper; x.strokeStyle = INK.thick; x.lineWidth = 2.4;
  x.beginPath(); x.moveTo(px - 10, gy - h); x.lineTo(px + 10, gy - h); x.quadraticCurveTo(px + 4, gy - h + 20, px + 22, gy - h + 48);
  x.quadraticCurveTo(px + 32, gy - 40, px + 12, gy - 12); x.lineTo(px - 12, gy - 12); x.quadraticCurveTo(px - 32, gy - 40, px - 22, gy - h + 48);
  x.quadraticCurveTo(px - 4, gy - h + 20, px - 10, gy - h); x.fill(); x.stroke();
  x.strokeStyle = rgba(INK.heavy, 0.9); x.lineWidth = 1.6; // brushed cloud scroll band
  x.beginPath(); x.moveTo(px - 20, gy - 52); x.bezierCurveTo(px - 8, gy - 66, px + 6, gy - 38, px + 20, gy - 54); x.stroke();
  x.beginPath(); x.arc(px - 4, gy - h + 52, 6, 0, Math.PI * 1.6); x.stroke();
}

function shards(x, px, gy, t) { // broken porcelain on the boards, fading before the next stack slides in
  if (t >= 36) return; // gone well before the next stack drops in (less clutter on the boards)
  x.globalAlpha = 1 - t / 36;
  x.fillStyle = INK.paper; x.strokeStyle = INK.thick; x.lineWidth = 1.2;
  for (let i = 0; i < 4; i++) {
    const sx = px + (i - 1.5) * 18, s = 6 + (i * 7) % 5;
    x.beginPath(); x.moveTo(sx, gy - 2); x.lineTo(sx + s, gy - 2 - s * 0.7); x.lineTo(sx + s * 1.4, gy - 2); x.closePath(); x.fill(); x.stroke();
  }
  x.globalAlpha = 1;
}

function scrollProp(x, px, gy, v) {
  x.fillStyle = INK.charred; x.fillRect(px - 28, gy - 134, 56, 5);
  x.fillStyle = INK.paper; x.fillRect(px - 22, gy - 129, 44, 108);
  x.strokeStyle = INK.charred; x.lineWidth = 2; x.strokeRect(px - 22, gy - 129, 44, 108);
  x.fillStyle = v === 1 ? INK.verm : INK.thick;
  x.fillRect(px - 12, gy - 114, 24, 6); x.fillRect(px - 9, gy - 98, 18, 4); x.fillRect(px - 14, gy - 82, 28, 5);
  x.fillStyle = INK.charred; x.fillRect(px - 28, gy - 23, 56, 6);
}
function inkpotProp(x, px, gy, v) {
  x.fillStyle = INK.charred;
  x.beginPath(); x.ellipse(px, gy - 34, 24, 30, 0, 0, Math.PI * 2); x.fill();
  x.fillRect(px - 15, gy - 72, 30, 14);
  x.fillStyle = v === 0 ? INK.verm : INK.paper; x.fillRect(px - 12, gy - 44, 24, 10);
  x.strokeStyle = INK.charred; x.lineWidth = 3; x.beginPath(); x.moveTo(px + 8, gy - 72); x.lineTo(px + 20, gy - 96); x.stroke();
}
function chimeProp(x, px, gy, v) {
  x.fillStyle = INK.charred; x.fillRect(px - 32, gy - 130, 64, 7);
  x.fillRect(px - 28, gy - 130, 5, 130); x.fillRect(px + 23, gy - 130, 5, 130);
  for (let i = -1; i <= 1; i++) {
    const bx = px + i * 16, bh = 30 + (i === 0 ? 10 : 0);
    x.fillStyle = v === 1 ? '#B68A3E' : INK.heavy;
    x.beginPath(); x.moveTo(bx - 5, gy - 114); x.lineTo(bx + 5, gy - 114); x.lineTo(bx + 8, gy - 114 + bh); x.lineTo(bx - 8, gy - 114 + bh); x.closePath(); x.fill();
    x.strokeStyle = INK.charred; x.lineWidth = 1.6; x.stroke();
  }
}
function brazierProp(x, px, gy, now) {
  x.fillStyle = INK.charred;
  x.beginPath(); x.moveTo(px - 26, gy - 54); x.lineTo(px + 26, gy - 54); x.lineTo(px + 18, gy - 20); x.lineTo(px - 18, gy - 20); x.closePath(); x.fill();
  x.fillRect(px - 20, gy - 20, 6, 20); x.fillRect(px + 14, gy - 20, 6, 20);
  const fl = 6 * Math.sin(now * 0.25 + px);
  x.fillStyle = INK.verm;
  x.beginPath(); x.moveTo(px - 16, gy - 54); x.quadraticCurveTo(px - 6, gy - 94 + fl, px, gy - 98 - fl); x.quadraticCurveTo(px + 8, gy - 88, px + 16, gy - 54); x.closePath(); x.fill();
}
export function drawStageBonus(x, camX, viewW, viewH, gy, now, game) {
  const L = camX - 80, R = camX + viewW + 80, sx = (wx) => wx - camX, top = gy - TOP_PAD;
  // midnight sky wash behind the open pavilion, one huge ink moon
  const g = x.createLinearGradient(0, gy - 520, 0, gy);
  g.addColorStop(0, rgba(INK.thick, 0.92)); g.addColorStop(1, rgba(INK.heavy, 0.7));
  x.fillStyle = INK.charred; x.fillRect(sx(L), top, R - L, gy - 520 - top);
  x.fillStyle = g; x.fillRect(sx(L), gy - 520, R - L, 520);
  const mx = viewW / 2 + (850 - camX - viewW / 2) * 0.4; // parallax: the moon drifts slower than the room
  x.fillStyle = rgba(INK.paper, 0.9); x.beginPath(); x.arc(mx, gy - 330, 92, 0, Math.PI * 2); x.fill();
  x.fillStyle = rgba(INK.pale, 0.55); x.beginPath(); x.arc(mx - 28, gy - 350, 20, 0, Math.PI * 2); x.arc(mx + 32, gy - 300, 14, 0, Math.PI * 2); x.fill();
  x.fillStyle = rgba(INK.charred, 0.75); // drifting ink clouds across the moon
  for (let i = 0; i < 3; i++) { const cx = mx - 200 + ((i * 170 + now * 0.4) % 420), cy = gy - 290 - i * 40; x.beginPath(); x.ellipse(cx, cy, 80, 10, 0, 0, Math.PI * 2); x.fill(); }
  const theme = game.F?.bonusKey || 'teahouse';
  if (theme === 'scrollhall') {
    x.fillStyle = rgba(INK.heavy, 0.28);
    for (let p = Math.floor(L / 220) * 220; p < R; p += 220) {
      x.fillRect(sx(p) + 40, gy - 260, 72, 260);
      x.fillStyle = rgba(INK.paper, 0.72); x.fillRect(sx(p) + 50, gy - 244, 52, 210);
      x.fillStyle = rgba(INK.heavy, 0.28);
    }
  } else if (theme === 'belltower') {
    x.strokeStyle = rgba(INK.charred, 0.45); x.lineWidth = 6;
    for (let p = Math.floor(L / 320) * 320; p < R; p += 320) {
      x.beginPath(); x.arc(sx(p) + 160, gy - 120, 120, Math.PI, 0); x.stroke();
    }
  }
  // balustrade + far rooftops of the pagoda town
  x.fillStyle = rgba(INK.charred, 0.85);
  for (let p = Math.floor(L / 360) * 360; p < R; p += 360) { const h = 70 + (p / 360 % 3) * 26; x.beginPath(); x.moveTo(sx(p), gy - 230); x.lineTo(sx(p) + 40, gy - 230 - h * 0.6); x.lineTo(sx(p) + 300, gy - 230 - h * 0.6); x.lineTo(sx(p) + 340, gy - 230); x.fill(); }
  x.fillStyle = rgba(INK.clear, 0.92); x.fillRect(sx(L), gy - 230, R - L, 230); // paper screens lit from inside
  x.fillStyle = rgba(INK.thick, 0.5); for (let p = Math.floor(L / 60) * 60; p < R; p += 60) x.fillRect(sx(p), gy - 230, 2, 230);
  x.fillRect(sx(L), gy - 150, R - L, 2); x.fillRect(sx(L), gy - 70, R - L, 2);
  x.fillStyle = INK.thick; x.fillRect(sx(L), gy - 232, R - L, 5);
  // plank floor
  x.fillStyle = rgba(INK.pale, 0.62); x.fillRect(sx(L), gy, R - L, 44);
  x.fillStyle = rgba(INK.thick, 0.38); for (let p = Math.floor(L / 58) * 58; p < R; p += 58) x.fillRect(sx(p), gy, 2, 44);
  x.fillStyle = INK.thick; x.fillRect(sx(L), gy - 2, R - L, 4);
  // columns + rafters + lantern rail
  for (let p = 0; p <= 1700; p += 425) if (p > L - 40 && p < R + 40) column(x, sx(p), gy);
  x.fillStyle = INK.charred; x.fillRect(sx(L), gy - RAIL_H - 8, R - L, 10); x.fillRect(sx(L), gy - RAIL_H - 60, R - L, 18);
  // the porcelain
  const b = game.bonus;
  if (b) for (const pr of b.props) {
    const px = sx(pr.x); if (px < -80 || px > viewW + 80) continue;
    if (pr.state === 'broken') { shards(x, px, gy, pr.t); continue; }
    x.save(); x.globalAlpha = 1 - pr.slide; x.translate(0, -pr.slide * 140); // fresh stacks drop in from the rafters
    if (pr.kind === 'table') table(x, px, gy, pr.v);
    else if (pr.kind === 'vase') vase(x, px, gy, pr.v);
    else if (pr.kind === 'scroll') scrollProp(x, px, gy, pr.v);
    else if (pr.kind === 'inkpot') inkpotProp(x, px, gy, pr.v);
    else if (pr.kind === 'chime') chimeProp(x, px, gy, pr.v);
    else brazierProp(x, px, gy, now);
    x.restore();
  }
  for (const l of game.lanterns) drawLantern(x, l, camX, gy, now);
}
