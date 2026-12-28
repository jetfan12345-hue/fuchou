// Path 1 depth + light (Canvas 2D, no blur). A stage opts in with STAGES[id].layers; stages without it draw the
// old way, so L2-L4 slot in later by adding their own descriptor. Static art is baked once per view size: a frame costs
// a few drawImage calls plus small additive sprites. Fighters and telegraphs are drawn over the dusk, never under it.
import { INK, CFG } from '../config.js';
import { mk, rgba } from './bake.js';
import { drawPagoda } from './stage.js';

// A stage descriptor (all fields optional):
//   dusk / duskLow: ink veil baked into the far plate (sky top alpha / ground bottom alpha). Outdoor stages only: indoor
//     stages paint over the far plate, so they use ceil instead.
//   plates: horizontal strips baked once, tiled at camX * depth. y = strip top relative to the feet line (gy), h = height,
//     w = tile width, x / cw = the occupied span inside a tile (only that is baked); far: true plates drop on the low tier.
//   ceil: { a, to }: a ceiling shade for indoor stages, alpha a at the top fading out at to x the feet-line height.
//   near: out-of-focus foreground occluders at depth > 1, one baked strip (cw wide, anchor 13 px in) drawn at each of
//     the stalks positions per tile of width w. Fades out while a telegraph flash is on screen.
//   lamps(gy, game, camX, viewW): light centres { x: world, y: screen, r } for the additive glow pools drawn behind the fighters.
const treeLine = (x, w, h, rows) => { // soft silhouette band: rows of [base, amp, alpha, phase]
  for (const [base, amp, a, ph] of rows) {
    x.fillStyle = rgba(INK.heavy, a); x.beginPath(); x.moveTo(0, h);
    for (let px = 0; px <= w; px += 20) x.lineTo(px, base - amp * (0.6 + 0.4 * Math.sin(px / 61 + ph)) * (0.7 + 0.3 * Math.sin(px / 23 + ph * 3)));
    x.lineTo(w, h); x.closePath(); x.fill();
  }
};
const bamboo = (x) => { const px = 13; // one out-of-focus bamboo stalk with leaves
  x.fillStyle = rgba(INK.charred, 0.8); x.fillRect(px - 13, 0, 26, 900);
  x.fillStyle = rgba(INK.paper, 0.18); for (let j = 0; j < 8; j++) x.fillRect(px - 13, 40 + j * 120, 26, 4);
  x.fillStyle = rgba(INK.charred, 0.8); for (let j = 0; j < 8; j++) { const ly = 60 + j * 110, d = j % 2 ? 1 : -1;
    x.beginPath(); x.moveTo(px, ly); x.quadraticCurveTo(px + d * 40, ly - 14, px + d * 86, ly + 10); x.quadraticCurveTo(px + d * 38, ly + 4, px, ly + 6); x.fill(); }
};
const drape = (x) => { // the opera house's charred side curtain, heavy-ink folds, swept back at the bottom
  x.fillStyle = rgba(INK.charred, 0.8); x.beginPath(); x.moveTo(0, 0); x.lineTo(70, 0); x.quadraticCurveTo(56, 520, 84, 900); x.lineTo(0, 900); x.closePath(); x.fill();
  x.strokeStyle = rgba(INK.heavy, 0.55); x.lineWidth = 3; for (const fx of [16, 34, 52]) { x.beginPath(); x.moveTo(fx, 0); x.quadraticCurveTo(fx - 6, 500, fx + 12, 900); x.stroke(); }
  x.fillStyle = rgba(INK.charred, 0.8); x.fillRect(0, 380, 78, 10); // tie-back cord
};
const column = (x) => { // a timber spire column with a bracket arm, out of focus in the foreground
  x.fillStyle = rgba(INK.charred, 0.8); x.fillRect(0, 0, 30, 900);
  x.fillStyle = rgba(INK.paper, 0.14); x.fillRect(4, 0, 4, 900);
  x.fillStyle = rgba(INK.charred, 0.8); for (const by of [120, 520]) { x.beginPath(); x.moveTo(30, by); x.lineTo(90, by - 24); x.lineTo(90, by - 10); x.lineTo(30, by + 18); x.closePath(); x.fill(); }
};
const hangLamps = (gy, game, r) => { // the stage's own paper lanterns while they hang (dropped ones go dark)
  const out = [];
  for (const l of game?.lanterns || []) if (l.state === 'hang') out.push({ x: l.x, y: gy - l.y - 30, r });
  return out;
};

// Level 1: Misty Pagoda Bridge (outdoor dusk, bridge + gatehouse lanterns, bamboo foreground).
export const L1_LAYERS = {
  dusk: 0.58, duskLow: 0.3,
  plates: [
    { depth: 0.05, y: -370, h: 300, w: 1500, x: 640, cw: 680, far: true, draw(x, w, h) { // x here = tile x - 640
      drawPagoda(x, 120, h, 250, rgba(INK.heavy, 0.42)); drawPagoda(x, 600, h - 30, 150, rgba(INK.heavy, 0.2));
    } },
    { depth: 0.22, y: -175, h: 135, w: 1400, far: true, draw(x, w, h) { treeLine(x, w, h, [[h - 40, 34, 0.24, 0], [h, 22, 0.38, 2.1]]); } },
  ],
  near: { depth: 1.7, w: 1800, stalks: [620, 1280], cw: 112, draw: bamboo },
  lamps(gy) { // same posts as stage.js drawStage: bridge lanterns every 480 from 240, gatehouse every 300 from 150 (not by the bell)
    const out = [];
    for (let p = 240; p < 1300; p += 480) out.push({ x: p + 30, y: gy - 152, r: 125 });
    for (let p = 1350; p < 2700; p += 300) if (Math.abs(p - CFG.bell.x) >= 200) out.push({ x: p, y: gy - 258, r: 135 });
    return out;
  },
};

// Level 2: Bamboo Tea Hall (outdoor courtyard at dusk, a bamboo ridge, pavilion + tea-hall lanterns, bamboo foreground).
const RAFTER = 400, PAV = [620, 900], HALL = 2210, BALC = [2960, 3400];
export const L2_LAYERS = {
  dusk: 0.55, duskLow: 0.28,
  plates: [
    { depth: 0.05, y: -400, h: 330, w: 1500, x: 600, cw: 640, far: true, draw(x, w, h) {
      drawPagoda(x, 140, h, 300, rgba(INK.heavy, 0.4)); drawPagoda(x, 540, h - 40, 170, rgba(INK.heavy, 0.2));
    } },
    { depth: 0.2, y: -200, h: 160, w: 1400, far: true, draw(x, w, h) { // a bamboo ridge: tall thin culms over a soft band
      treeLine(x, w, h, [[h - 30, 30, 0.2, 1.3]]);
      x.fillStyle = rgba(INK.heavy, 0.3); for (let px = 10; px < w; px += 37) { const t = 70 + ((px * 13) % 60); x.fillRect(px, h - t, 3, t); }
    } },
  ],
  near: { depth: 1.7, w: 2100, stalks: [380, 1500], cw: 112, draw: bamboo },
  lamps(gy) {
    const out = [{ x: PAV[0] + 40, y: gy - RAFTER + 38, r: 120 }, { x: PAV[1] - 40, y: gy - RAFTER + 38, r: 120 }];
    for (let p = Math.ceil((HALL - 170) / 340) * 340 + 170; p < 3800; p += 340) if (!(p > BALC[0] - 60 && p < BALC[1] + 60)) out.push({ x: p, y: gy - RAFTER + 40, r: 125 });
    return out;
  },
};

// Level 3: Crimson Opera Stage (indoor: a ceiling shade, the opera lanterns as stage lights, a side curtain foreground).
export const L3_LAYERS = {
  ceil: { a: 0.42, to: 0.36 }, // short: a tall full-width shade cost ~10% fps on the throttled phone
  near: { depth: 1.6, w: 2000, stalks: [900], cw: 90, draw: drape },
  lamps: (gy, game) => hangLamps(gy, game, 115),
};

// Level 4: Iron Blossom Spire (outdoor, high up: a distant spire over a sea of cloud, light spilling under the eaves).
export const L4_LAYERS = {
  dusk: 0.5, duskLow: 0.22,
  plates: [
    { depth: 0.04, y: -470, h: 420, w: 1600, x: 520, cw: 300, far: true, draw(x, w, h) { drawPagoda(x, 150, h, 400, rgba(INK.heavy, 0.34)); } },
    { depth: 0.15, y: -140, h: 70, w: 1200, far: true, draw(x, w, h) { // sea of cloud: paper puffs over a pale band (tight strip)
      x.fillStyle = rgba(INK.pale, 0.35); x.fillRect(0, h - 40, w, 40);
      x.fillStyle = rgba(INK.paper, 0.85); for (let px = 0; px < w + 80; px += 90) { x.beginPath(); x.ellipse(px, h - 44 + ((px * 7) % 18), 70, 22, 0, 0, Math.PI * 2); x.fill(); }
    } },
  ],
  near: { depth: 1.65, w: 2200, stalks: [1100], cw: 92, draw: column },
  lamps(gy) { const out = []; for (let p = 450; p < 3700; p += 900) out.push({ x: p, y: gy - 396, r: 130 }); return out; }, // under each eave (stage5.js)
};

const post = (x) => { // a rain-dark alley post with a blank shop banner (no lettering), out of focus
  x.fillStyle = rgba(INK.charred, 0.8); x.fillRect(0, 0, 28, 900);
  x.fillStyle = rgba(INK.heavy, 0.7); x.fillRect(28, 180, 46, 230);
  x.fillStyle = rgba(INK.charred, 0.8); x.fillRect(24, 176, 54, 8); x.fillRect(24, 408, 54, 8);
};
const longScroll = (x) => { // a long hanging scroll in the foreground: rod, blank paper edge, weight
  x.fillStyle = rgba(INK.charred, 0.8); x.fillRect(0, 0, 70, 10); x.fillRect(4, 10, 62, 560); x.fillRect(0, 570, 70, 12);
  x.fillStyle = rgba(INK.paper, 0.16); x.fillRect(10, 20, 4, 540);
};

// Level 5: Lantern Alley Ambush (night rain: drawMid6 already washes the sky, so a light veil; the alley lanterns glow).
const STEP5 = 420, ARENA5 = 2880;
export const L5_LAYERS = {
  dusk: 0.35, duskLow: 0.26,
  plates: [{ depth: 0.06, y: -380, h: 320, w: 1500, x: 700, cw: 300, far: true, draw(x, w, h) { drawPagoda(x, 150, h, 300, rgba(INK.heavy, 0.3)); } }],
  near: { depth: 1.7, w: 2100, stalks: [600, 1550], cw: 80, draw: post },
  lamps(gy, game, camX = 0, vw = 1600) { // the cord lanterns (stage6.js): left one always lit, right one lit past the arena line
    const out = [];
    for (let p = Math.max(210, Math.floor((camX - 300) / STEP5) * STEP5 + 210); p < camX + vw + 300; p += STEP5) {
      out.push({ x: p - 70, y: gy - 275, r: 110 });
      if (p > ARENA5) out.push({ x: p + 80, y: gy - 265, r: 110 });
    }
    return out;
  },
};

// Level 6: Sunken Lotus Courtyard (outdoor dusk over ink water: far pagoda, willow line, lotus blossoms catch the light).
export const L6_LAYERS = {
  dusk: 0.45, duskLow: 0.2,
  plates: [
    { depth: 0.05, y: -300, h: 240, w: 1500, x: 900, cw: 260, far: true, draw(x, w, h) { drawPagoda(x, 130, h, 220, rgba(INK.heavy, 0.36)); } },
    { depth: 0.18, y: -230, h: 90, w: 1300, far: true, draw(x, w, h) { treeLine(x, w, h, [[h - 10, 34, 0.18, 0.7]]); } },
  ],
  near: { depth: 1.7, w: 2100, stalks: [800], cw: 112, draw: bamboo },
  lamps(gy, game, camX = 0, vw = 1600) { const out = []; for (let p = Math.max(110, Math.floor((camX - 200) / 330) * 330 + 110); p < camX + vw + 200; p += 330) out.push({ x: p, y: gy + 20, r: 70 }); return out; },
};

// Level 7: Black-Ink Scroll Hall (indoor: ceiling shade, every other hanging scroll lit like a paper lamp, a long scroll foreground).
export const L7_LAYERS = {
  ceil: { a: 0.4, to: 0.34 },
  near: { depth: 1.6, w: 2000, stalks: [1000], cw: 72, draw: longScroll },
  lamps(gy, game, camX = 0, vw = 1600) { const out = []; for (let p = Math.max(140, Math.floor((camX - 300) / 560) * 560 + 140); p < camX + vw + 300; p += 560) out.push({ x: p, y: gy - 450, r: 115 }); return out; },
};

// Level 8: Bell-Tower Foundry (drawMid9 already smokes the interior, so no ceiling shade: it cost ~15% on the throttled
// phone. White heat pools at each furnace mouth; a timber column in the foreground).
export const L8_LAYERS = {
  near: { depth: 1.65, w: 2200, stalks: [1100], cw: 92, draw: column },
  lamps(gy, game, camX = 0, vw = 1600) { const out = []; for (let p = Math.max(200, Math.floor((camX - 300) / 640) * 640 + 200); p < camX + vw + 300; p += 640) out.push({ x: p, y: gy - 60, r: 120 }); return out; },
};

// Level 9: Storm-Swept Cliff Walk (storm veil over the cliff, rope-rail posts in the foreground, lanterns on the rail posts).
export const L9_LAYERS = {
  dusk: 0.48, duskLow: 0.3,
  plates: [{ depth: 0.06, y: -260, h: 200, w: 1600, far: true, draw(x, w, h) { treeLine(x, w, h, [[h - 20, 70, 0.3, 1.3]]); } }],
  near: { depth: 1.7, w: 2200, stalks: [900], cw: 80, draw: post },
  lamps(gy, game, camX = 0, vw = 1600) { const out = []; for (let p = Math.max(150, Math.floor((camX - 300) / 600) * 600 + 150); p < camX + vw + 300; p += 600) out.push({ x: p, y: gy - 130, r: 90 }); return out; },
};
// Level 10: Vermilion Vault Corridor (indoor: drawMid11 paints the wall, so no ceiling shade; a lacquer column up front,
// a lamp pool on every second pillar).
export const L10_LAYERS = {
  near: { depth: 1.65, w: 2200, stalks: [1100], cw: 92, draw: column },
  lamps(gy, game, camX = 0, vw = 1600) { const out = []; for (let p = Math.max(240, Math.floor((camX - 300) / 960) * 960 + 240); p < camX + vw + 300; p += 960) out.push({ x: p + 120, y: gy - 300, r: 120 }); return out; },
};
// Level 11: Midnight Pagoda Roofs (outdoor night: far pagoda plate under the moon, lanterns at the eave corners).
export const L11_LAYERS = {
  dusk: 0.5, duskLow: 0.25,
  plates: [{ depth: 0.05, y: -380, h: 320, w: 1500, x: 600, cw: 300, far: true, draw(x, w, h) { drawPagoda(x, 150, h, 300, rgba(INK.heavy, 0.34)); } }],
  lamps(gy, game, camX = 0, vw = 1600) { const out = []; for (let p = Math.max(350, Math.floor((camX - 300) / 700) * 700 + 350); p < camX + vw + 300; p += 700) out.push({ x: p + 236, y: gy - 50, r: 100 }); return out; },
};
// Level 12: Summit of the Black Pagoda (outdoor, a heavy veil; black-flame braziers give no light, the Seal on the throne does).
export const L12_LAYERS = {
  dusk: 0.55, duskLow: 0.32,
  near: { depth: 1.65, w: 2200, stalks: [1100], cw: 92, draw: column },
  lamps(gy) { return [{ x: 3540, y: gy - 160, r: 150 }]; },
};

// Bonus: Tea House Smash. Kept thin on purpose (Don: less going on): lantern glows, the hit burst and soft shadows only.
export const BONUS_LAYERS = { lamps: (gy, game) => hangLamps(gy, game, 115) };

const sprite = (r, stops) => {
  const c = mk(r * 2, r * 2), x = c.getContext('2d'), g = x.createRadialGradient(r, r, 0, r, r, r);
  for (const [o, col] of stops) g.addColorStop(o, col);
  x.fillStyle = g; x.fillRect(0, 0, r * 2, r * 2); return c;
};
// One warm light pool (additive) and one soft contact shadow, shared by every layered stage.
export const bakeGlow = () => sprite(64, [[0, rgba(INK.paper, 0.8)], [0.3, rgba(INK.paper, 0.42)], [0.65, rgba(INK.paper, 0.12)], [1, rgba(INK.paper, 0)]]);
export const bakeBurst = () => sprite(64, [[0, rgba(INK.paper, 0.95)], [0.28, rgba(INK.paper, 0.7)], [0.42, rgba(INK.verm, 0.55)], [0.75, rgba(INK.verm, 0.18)], [1, rgba(INK.verm, 0)]]);
export const bakeShadow = () => sprite(32, [[0, rgba(INK.heavy, 0.42)], [0.6, rgba(INK.heavy, 0.2)], [1, rgba(INK.heavy, 0)]]);

// Bake a stage's plates and its dusk far plate for one view size. far = the shared far-hills canvas (device px).
export function bakeLayers(L, far, scale) {
  const plates = (L.plates || []).map(p => {
    const cw = p.cw ?? p.w, c = mk(Math.ceil(cw * scale), Math.ceil(p.h * scale)), x = c.getContext('2d');
    x.scale(scale, scale); p.draw(x, cw, p.h);
    return { ...p, x: p.x ?? 0, cw, c };
  });
  let near = null, ceil = null;
  if (L.near) { // full-height strip, baked at the tallest; drawn stretched to the view
    near = mk(Math.ceil(L.near.cw * scale), Math.ceil(900 * scale)); const x = near.getContext('2d'); x.scale(scale, scale); L.near.draw(x);
  }
  if (L.ceil) { // 1 x 256 gradient, stretched over the top of the view
    ceil = mk(1, 256); const x = ceil.getContext('2d'), g = x.createLinearGradient(0, 0, 0, 256);
    g.addColorStop(0, rgba(INK.charred, L.ceil.a)); g.addColorStop(1, rgba(INK.charred, 0)); x.fillStyle = g; x.fillRect(0, 0, 1, 256);
  }
  if (!L.dusk) return { sky: null, plates, near, ceil };
  const sky = mk(far.width, far.height), sx = sky.getContext('2d');
  sx.drawImage(far, 0, 0);
  const g = sx.createLinearGradient(0, 0, 0, far.height);
  g.addColorStop(0, rgba(INK.charred, L.dusk)); g.addColorStop(0.55, rgba(INK.heavy, L.dusk * 0.35)); g.addColorStop(0.8, rgba(INK.heavy, 0));
  sx.fillStyle = g; sx.fillRect(0, 0, far.width, far.height);
  const g2 = sx.createLinearGradient(0, far.height * 0.62, 0, far.height); // ground veil: the floor and underfloor sit in the dusk too
  g2.addColorStop(0, rgba(INK.heavy, 0)); g2.addColorStop(1, rgba(INK.charred, L.duskLow));
  sx.fillStyle = g2; sx.fillRect(0, far.height * 0.62, far.width, far.height * 0.38);
  return { sky, plates, near, ceil };
}

// Path 1 detail tier. Pinned by ?tier=low|high; otherwise it starts high and drops to low for good after ~3 s of frames
// slower than 40 fps (25 ms), counted only once the first 2 s of frames have passed, so load hitches never count and a
// 60 Hz phone (16.7 ms frames) never trips it. Gaps over 250 ms (tab hidden, debugger) are ignored.
export const TIER = { warmMs: 2000, slowMs: 25, dropMs: 3000, gapMs: 250 };
export function tierFromQuery(search = '') { const m = /[?&]tier=(low|high)\b/.exec(search); return m ? m[1] : null; }
export function newTier(search) { const q = tierFromQuery(search); return { tier: q || 'high', pinned: !!q, warm: 0, slow: 0 }; }
export function tierStep(s, dt) { // mutates and returns s
  if (s.pinned || s.tier !== 'high' || !(dt > 0 && dt < TIER.gapMs)) return s;
  s.warm += dt; if (s.warm <= TIER.warmMs) return s;
  s.slow = dt > TIER.slowMs ? s.slow + dt : Math.max(0, s.slow - dt);
  if (s.slow > TIER.dropMs) s.tier = 'low';
  return s;
}

