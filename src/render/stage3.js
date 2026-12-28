// Floor 3 - Crimson Opera Stage. Same rules as stage.js / stage2.js: flat ink values + cheap paths, washes are
// gradients, never blur. Lacquer = charred ink with a heavy-ink sheen; rain = thin pale strokes inside the windows.
// Vermilion appears only in the declared Floor 3 exceptions (style-card.json): the storm sky behind the slashed
// curtain (phase 2) and Lady Jade Pipa's power-chord blast (danger tell).
import { INK, CFG3 } from '../config.js';
import { rgba } from './bake.js';

const HALL_END = 2200, WINGS_END = CFG3.arena[0]; // foyer + banquet hall | backstage wings | the stage
const RAIL_H = 430; // lantern rail height above the floor
const TOP_PAD = 2000; // interior wall runs off the top of any view (portrait views are tall)

function column(x, cx, gy, h) { // lacquered column: charred, heavy-ink sheen, plinth + bracket
  x.fillStyle = INK.charred; x.fillRect(cx - 13, gy - h, 26, h);
  x.fillStyle = rgba(INK.heavy, 0.55); x.fillRect(cx - 7, gy - h + 6, 4, h - 12);
  x.fillStyle = INK.charred; x.fillRect(cx - 20, gy - 16, 40, 16); x.fillRect(cx - 24, gy - h, 48, 12);
}

function windowView(x, wx, wy, ww, wh, now, heavy) { // rain-lashed open window onto misty peaks
  x.save(); x.beginPath(); x.rect(wx, wy, ww, wh); x.clip();
  const g = x.createLinearGradient(0, wy, 0, wy + wh);
  g.addColorStop(0, rgba(INK.pale, 0.85)); g.addColorStop(1, rgba(INK.clear, 0.9));
  x.fillStyle = g; x.fillRect(wx, wy, ww, wh);
  x.fillStyle = rgba(INK.heavy, 0.35);
  x.beginPath(); x.moveTo(wx, wy + wh * 0.75); x.quadraticCurveTo(wx + ww * 0.3, wy + wh * 0.42, wx + ww * 0.55, wy + wh * 0.66);
  x.quadraticCurveTo(wx + ww * 0.75, wy + wh * 0.5, wx + ww, wy + wh * 0.7); x.lineTo(wx + ww, wy + wh); x.lineTo(wx, wy + wh); x.fill();
  x.strokeStyle = rgba(INK.thick, 0.45); x.lineWidth = 1.2;
  const n = heavy ? 18 : 11, fall = now * 9;
  x.beginPath();
  for (let i = 0; i < n; i++) {
    const rx = wx + ((i * 37 + wx * 0.3) % ww), ry = wy + ((fall + i * 53) % (wh + 40)) - 20;
    x.moveTo(rx, ry); x.lineTo(rx - 7, ry + 22);
  }
  x.stroke();
  x.restore();
  x.strokeStyle = INK.charred; x.lineWidth = 6; x.strokeRect(wx, wy, ww, wh);
  x.lineWidth = 2; x.beginPath(); x.moveTo(wx + ww / 2, wy); x.lineTo(wx + ww / 2, wy + wh); x.moveTo(wx, wy + wh * 0.4); x.lineTo(wx + ww, wy + wh * 0.4); x.stroke();
}

function banquetTable(x, tx, gy) { // low lacquer banquet table, wine jar + bowls
  x.fillStyle = INK.charred; x.fillRect(tx - 60, gy - 38, 120, 8); x.fillRect(tx - 54, gy - 30, 6, 30); x.fillRect(tx + 48, gy - 30, 6, 30);
  x.fillStyle = INK.thick; x.beginPath(); x.ellipse(tx - 22, gy - 52, 12, 15, 0, 0, Math.PI * 2); x.fill(); x.fillRect(tx - 27, gy - 70, 10, 6);
  x.fillStyle = INK.heavy; x.beginPath(); x.ellipse(tx + 16, gy - 41, 10, 4, 0, 0, Math.PI); x.fill(); x.beginPath(); x.ellipse(tx + 38, gy - 41, 9, 4, 0, 0, Math.PI); x.fill();
}

function banner(x, bx, top, len, now, seed) { // hanging calligraphy scroll: paper strip + brush strokes
  const sway = Math.sin(now * 0.02 + seed) * 2;
  x.fillStyle = rgba(INK.paper, 0.92); x.fillRect(bx - 16 + sway, top, 32, len);
  x.strokeStyle = INK.thick; x.lineWidth = 1.5; x.strokeRect(bx - 16 + sway, top, 32, len);
  x.fillStyle = INK.charred; x.fillRect(bx - 20 + sway, top - 4, 40, 6); x.fillRect(bx - 20 + sway, top + len, 40, 6);
  for (let i = 0; i < 4; i++) { const y = top + 18 + i * (len - 30) / 4; x.fillRect(bx - 9 + sway + ((seed + i) % 3) * 3, y, 14 - ((seed * 3 + i) % 4) * 2, 5); x.fillRect(bx - 2 + sway, y + 5, 4, 10); }
}

function curtainHalf(x, x0, x1, top, gy, dir, open, now) { // painted silk: heavy ink folds, pale painted peony
  const w = (x1 - x0) * (1 - open * 0.78), L = dir > 0 ? x0 : x1 - w;
  x.fillStyle = rgba(INK.heavy, 0.92); x.fillRect(L, top, w, gy - top);
  x.fillStyle = rgba(INK.thick, 0.55);
  for (let f = L + 16; f < L + w - 4; f += 34) x.fillRect(f + Math.sin(now * 0.03 + f) * 1.5, top, 9, gy - top);
  if (open > 0) { // ragged cut edge where her pipa sliced the silk
    const ex = dir > 0 ? L + w : L;
    x.fillStyle = INK.charred; x.beginPath(); x.moveTo(ex, top);
    for (let y = top; y < gy; y += 26) x.lineTo(ex + dir * (((y * 7) % 13) - 6), y + 13);
    x.lineTo(ex, gy); x.lineTo(ex - dir * 6, gy); x.lineTo(ex - dir * 6, top); x.fill();
  } else { // one painted peony spray across the middle seam
    const cx = x1, cy = top + (gy - top) * 0.42;
    x.fillStyle = rgba(INK.pale, 0.7);
    for (let i = 0; i < 6; i++) { const a = i * 1.05; x.beginPath(); x.ellipse(cx + Math.cos(a) * 26 * dir, cy + Math.sin(a) * 20, 22, 13, a, 0, Math.PI * 2); x.fill(); }
    x.strokeStyle = rgba(INK.pale, 0.8); x.lineWidth = 3; x.beginPath(); x.moveTo(cx, cy + 20); x.quadraticCurveTo(cx - dir * 60, cy + 90, cx - dir * 120, cy + 170); x.stroke();
  }
}

function stormSky(x, x0, x1, top, gy, now, t) { // phase 2: storm-lit vermilion sky (declared Floor 3 exception)
  x.fillStyle = INK.paper; x.fillRect(x0, top, x1 - x0, gy - top); // opaque base so the hall's dado line never shows through
  const g = x.createLinearGradient(0, top, 0, gy);
  g.addColorStop(0, rgba(INK.charred, 0.95)); g.addColorStop(0.45, rgba(INK.verm, 0.78)); g.addColorStop(1, rgba(INK.vermOnBlack, 0.55));
  x.fillStyle = g; x.fillRect(x0, top, x1 - x0, gy - top);
  x.fillStyle = rgba(INK.charred, 0.7); // rolling ink storm clouds
  for (let i = 0; i < 7; i++) {
    const cx = x0 + ((i * 131 + now * 0.6) % (x1 - x0 + 200)) - 100, cy = top + 60 + (i % 3) * 46;
    x.beginPath(); x.ellipse(cx, cy, 90, 22, 0, 0, Math.PI * 2); x.ellipse(cx + 50, cy - 12, 60, 18, 0, 0, Math.PI * 2); x.fill();
  }
  const flick = (t % 110) < 6; // lightning: a paper-white jagged bolt
  if (flick) {
    const bx = x0 + (x1 - x0) * (0.3 + ((t / 110) | 0) % 3 * 0.2);
    x.strokeStyle = INK.paper; x.lineWidth = 4; x.beginPath(); x.moveTo(bx, top + 20);
    for (let y = top + 20, k = 0; y < gy - 140; y += 40, k++) x.lineTo(bx + (k % 2 ? 24 : -18), y + 40);
    x.stroke();
  }
  x.fillStyle = rgba(INK.charred, 0.85); // distant peaks against the storm
  x.beginPath(); x.moveTo(x0, gy - 60); x.lineTo(x0 + 120, gy - 170); x.lineTo(x0 + 230, gy - 90); x.lineTo(x0 + 360, gy - 210); x.lineTo(x0 + 520, gy - 80); x.lineTo(x1, gy - 140); x.lineTo(x1, gy); x.lineTo(x0, gy); x.fill();
}

export function drawMid3() { /* indoor floor: the interior wall below hides the far plate */ }

export function drawStage3(x, camX, viewW, viewH, gy, now, game) {
  const L = camX - 80, R = camX + viewW + 80, sx = (wx) => wx - camX;
  const top = gy - TOP_PAD;
  // ---------- interior wall (clear wash over the paper so the grain still shows) + plank floor
  x.fillStyle = rgba(INK.clear, 0.88); x.fillRect(sx(L), top, R - L, gy - top);
  x.fillStyle = rgba(INK.pale, 0.35); x.fillRect(sx(L), gy - 120, R - L, 120); // dado wash
  x.fillStyle = INK.thick; x.fillRect(sx(L), gy - 122, R - L, 4);
  x.fillStyle = rgba(INK.pale, 0.62); x.fillRect(sx(L), gy, R - L, 44);
  x.fillStyle = rgba(INK.thick, 0.38); for (let p = Math.floor(L / 58) * 58; p < R; p += 58) x.fillRect(sx(p), gy, 2, 44);
  x.fillStyle = INK.thick; x.fillRect(sx(L), gy - 2, R - L, 4);
  const heavyRain = !!(game.curtain && game.curtain.torn);
  // ---------- foyer + banquet hall: windows, columns, scrolls, banquet tables
  const hallR = Math.min(R, HALL_END);
  if (L < HALL_END) {
    for (let p = Math.floor(L / 300) * 300 + 150; p < hallR; p += 300) windowView(x, sx(p) - 55, gy - 360, 110, 190, now, heavyRain);
    for (let p = Math.floor(L / 300) * 300; p < hallR; p += 300) column(x, sx(p), gy, RAIL_H + 40);
    for (let p = Math.floor(L / 600) * 600 + 450; p < hallR; p += 600) banner(x, sx(p), gy - 300, 150, now, p / 600 | 0);
    for (let p = Math.floor(L / 520) * 520 + 380; p < hallR; p += 520) if (p > 1250) banquetTable(x, sx(p), gy);
  }
  // ---------- backstage wings: rigging ropes, painted flats, costume rack
  const wL = Math.max(L, HALL_END), wR = Math.min(R, WINGS_END);
  if (wL < wR) {
    x.strokeStyle = rgba(INK.thick, 0.6); x.lineWidth = 1.5;
    for (let p = Math.floor(wL / 70) * 70; p < wR; p += 70) { x.beginPath(); x.moveTo(sx(p), top); x.lineTo(sx(p) + 6, gy - 40); x.stroke(); }
    for (let p = Math.floor(wL / 260) * 260 + 60; p < wR; p += 260) { // painted flats leaning on the wall
      x.fillStyle = rgba(INK.pale, 0.8); x.beginPath(); x.moveTo(sx(p), gy); x.lineTo(sx(p) + 30, gy - 260); x.lineTo(sx(p) + 140, gy - 260); x.lineTo(sx(p) + 120, gy); x.fill();
      x.strokeStyle = INK.thick; x.lineWidth = 2; x.stroke();
      x.fillStyle = rgba(INK.heavy, 0.4); x.beginPath(); x.arc(sx(p) + 78, gy - 160, 30, 0, Math.PI * 2); x.fill();
    }
    windowView(x, sx(2560) - 50, gy - 340, 100, 170, now, heavyRain);
  }
  // ---------- the stage: proscenium, curtain (phase 1) or storm sky (phase 2)
  const [a0, a1] = CFG3.arena;
  if (R > a0 - 60) {
    const s0 = sx(a0), s1 = sx(a1), mid = (s0 + s1) / 2, ctop = gy - 470;
    const c = game.curtain, open = c && c.torn ? Math.min(1, c.t / 24) : 0;
    if (open > 0) stormSky(x, s0, s1, ctop, gy, now, c.t);
    curtainHalf(x, s0, mid, ctop, gy, 1, open, now);
    curtainHalf(x, mid, s1, ctop, gy, -1, open, now);
    x.fillStyle = INK.charred; // proscenium: valance + columns
    x.fillRect(s0 - 30, ctop - 40, s1 - s0 + 60, 44);
    x.fillStyle = rgba(INK.heavy, 0.6); for (let p = s0; p < s1; p += 46) { x.beginPath(); x.arc(p + 23, ctop + 4, 23, 0, Math.PI); x.fill(); }
    column(x, s0 - 10, gy, 520); column(x, s1 + 10, gy, 520);
    x.fillStyle = INK.charred; x.fillRect(s0 - 40, gy - 8, s1 - s0 + 80, 10); // stage lip
  }
  // ---------- lantern rail
  x.fillStyle = INK.charred; x.fillRect(sx(L), gy - RAIL_H - 8, R - L, 10);
  for (const l of game.lanterns) drawLantern(x, l, camX, gy, now);
}

// Paper opera lantern on a cord from the rail. 'hang' sways; 'fall' tumbles; 'down' = crushed paper on the boards.
export function drawLantern(x, l, camX, gy, now) {
  const px = l.x - camX; if (px < -120 || px > x.canvas.width + 120) return;
  if (l.state === 'down') {
    x.fillStyle = INK.paper; x.strokeStyle = INK.thick; x.lineWidth = 2;
    x.beginPath(); x.ellipse(px, gy - 9, 26, 9, 0.1, 0, Math.PI * 2); x.fill(); x.stroke();
    x.fillStyle = INK.charred; x.fillRect(px - 20, gy - 6, 12, 5); x.fillRect(px + 8, gy - 13, 12, 5);
    return;
  }
  const by = gy - l.y; // lantern bottom in screen space
  const sway = l.state === 'hang' ? Math.sin(now * 0.04 + l.x) * 0.05 : (l.t > 0 ? l.t * 0.09 : 0);
  if (l.state === 'hang') { x.strokeStyle = INK.charred; x.lineWidth = 1.6; x.beginPath(); x.moveTo(px, gy - RAIL_H); x.lineTo(px, by - 60); x.stroke(); }
  x.save(); x.translate(px, by - 30); x.rotate(sway);
  x.fillStyle = INK.paper; x.beginPath(); x.ellipse(0, 0, 20, 26, 0, 0, Math.PI * 2); x.fill();
  x.strokeStyle = INK.thick; x.lineWidth = 2.4; x.stroke();
  x.lineWidth = 1.2; x.strokeStyle = rgba(INK.heavy, 0.8);
  for (const k of [-0.5, 0, 0.5]) { x.beginPath(); x.ellipse(0, 0, 20 * Math.abs(Math.cos(k * 1.4)) + 0.5, 26, 0, 0, Math.PI * 2); x.stroke(); }
  x.fillStyle = INK.charred; x.fillRect(-13, -30, 26, 6); x.fillRect(-13, 24, 26, 6); x.fillRect(-1.5, 30, 3, 16);
  x.restore();
}
