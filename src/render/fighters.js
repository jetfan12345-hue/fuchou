// Procedural sumi-e fighters: tapered brush limbs filled in ONE ink value per fighter.
// Local space: origin at feet, +x = facing, canvas y down. Angles: 0 = limb hangs straight down,
// +PI/2 = points forward, negative = backward; |a| > PI/2 points upward.
import { INK } from '../config.js';
import { GOON, BOSS } from '../config.js';
import { rgba } from './bake.js';

const HERO = { thigh: 34, shin: 32, torso: 46, upper: 25, fore: 23, headR: 13, leg: [13, 8], arm: [9, 6], torsoW: [24, 17] };
const GOONS = { thigh: 32, shin: 30, torso: 44, upper: 24, fore: 22, headR: 12, leg: [14, 9], arm: [10, 7], torsoW: [28, 20] };
const TWIN = { thigh: 38, shin: 37, torso: 50, upper: 28, fore: 27, headR: 11, leg: [10, 6], arm: [7, 4], torsoW: [18, 13] };
const MEI = { thigh: 30, shin: 29, torso: 42, upper: 22, fore: 20, headR: 11, leg: [9, 6], arm: [7, 5], torsoW: [17, 12] };
const PIPA_S = { thigh: 36, shin: 35, torso: 50, upper: 26, fore: 24, headR: 12, leg: [11, 7], arm: [8, 5], torsoW: [20, 14] };
const MASTER_S = { thigh: 37, shin: 36, torso: 52, upper: 27, fore: 25, headR: 12, leg: [12, 7], arm: [9, 6], torsoW: [24, 16] };
const ZHU = { thigh: 40, shin: 36, torso: 58, upper: 36, fore: 32, headR: 21, leg: [24, 16], arm: [18, 13], torsoW: [54, 44] };

function limb(x, ax, ay, bx, by, w1, w2) {
  const dx = bx - ax, dy = by - ay, L = Math.hypot(dx, dy) || 1, nx = -dy / L, ny = dx / L;
  x.beginPath();
  x.moveTo(ax + nx * w1 / 2, ay + ny * w1 / 2); x.lineTo(bx + nx * w2 / 2, by + ny * w2 / 2);
  x.lineTo(bx - nx * w2 / 2, by - ny * w2 / 2); x.lineTo(ax - nx * w1 / 2, ay - ny * w1 / 2); x.closePath(); x.fill();
  x.beginPath(); x.arc(ax, ay, w1 / 2, 0, Math.PI * 2); x.arc(bx, by, w2 / 2, 0, Math.PI * 2); x.fill();
}
const seg = (x, y, L, a) => [x + Math.sin(a) * L, y + Math.cos(a) * L];

export function pose(kind, e, now) {
  const t = e.t ?? 0, st = e.state, idn = typeof e.id === 'number' ? e.id : 7; // boss id is a string
  const P = { lean: 0.06, bl: [-0.22, -0.04], fl: [0.28, 0.06], ba: [0.45, 2.3], fa: [0.95, 2.55], rot: 0, crouch: 0 };
  const bob = Math.sin(now * 0.12 + idn) * 0.03;
  P.lean += bob;
  const walk = (spd) => { const s = Math.sin(now * spd + idn); P.bl = [-0.4 * s, -0.4 * s - 0.25 * Math.max(0, s)]; P.fl = [0.4 * s, 0.4 * s - 0.25 * Math.max(0, -s)]; P.lean = 0.12; };
  if (kind === 'hero') {
    switch (st) {
      case 'walk': walk(0.3); break;
      case 'dash': P.lean = 0.52; P.fl = [0.85, -0.35]; P.bl = [-0.85, -0.6]; P.fa = [1.1, 2.2]; P.ba = [-1.0, -0.5]; break;
      case 'punch': case 'clutch': {
        const extended = st === 'clutch' || t >= 3;
        P.lean = st === 'clutch' ? 0.38 : 0.22; P.fl = [0.5, 0.12]; P.bl = [-0.5, -0.15];
        P.fa = extended ? [1.57, 1.57] : [-0.2, 1.2]; P.ba = [0.2, 1.9];
        break;
      }
      case 'kick': {
        const ext = t >= 4;
        P.lean = ext ? -0.38 : -0.1; P.bl = [-0.12, 0];
        P.fl = ext ? [1.45, 1.62] : [0.9, -0.3]; P.fa = [0.5, 1.7]; P.ba = [-0.9, -0.3];
        break;
      }
      case 'jump': P.bl = [0.35, -0.9]; P.fl = [1.0, -0.15]; P.fa = [1.4, 2.2]; P.ba = [-0.6, 0.6]; break;
      case 'airkick': { // Bruce Lee flying side kick (Don's reference): torso leaned back ~30 deg, lead leg locked straight
        // heel-first ~7 deg below horizontal, rear knee bent and folded back so the rear shoe tucks under the hip,
        // lead arm punched straight forward parallel above the kick, rear fist cocked high behind the head
        const k = Math.min(1, t / 4), L = (a, b) => a + (b - a) * k;
        P.rot = 0; P.lean = L(-0.2, -0.5); P.fl = [L(1.15, 1.45), L(1.2, 1.45)]; P.bl = [L(0.8, 0.55), L(-0.6, -1.75)];
        P.fa = [L(1.2, 1.5), L(1.3, 1.5)]; P.ba = [L(-1.2, -2.2), L(0.4, -2.75)]; P.fly = k; break;
      }
      case 'sweep': { // low foot sweep: dropped on the rear haunch, hands planted, lead leg scything flat along the floor
        const ext = t >= 3;
        P.lean = 0.5; P.bl = [1.25, -1.45]; P.fl = ext ? [1.55, 1.6] : [1.05, 0.55]; P.fa = [0.75, 0.45]; P.ba = [-1.1, -0.7]; P.low = ext ? 1 : 0.4; break;
      }
      case 'airpunch': { const ext = t >= 2; P.lean = 0.16; P.bl = [0.35, -0.95]; P.fl = [0.95, -0.55];
        P.fa = ext ? [2.35, 2.45] : [1.0, 0.4]; P.ba = [-0.85, -0.2]; break; } // rising high punch: fist up and forward
      case 'drop': P.rot = -0.3; P.lean = -0.85; P.fl = [1.55, 1.6]; P.bl = [1.32, 1.45]; P.fa = [-1.9, -1.6]; P.ba = [-2.3, -2.0]; break;
      case 'duck': P.lean = 1.2; P.fl = [1.45, 0.05]; P.bl = [-0.35, -1.55]; P.fa = [1.6, 2.5]; P.ba = [0.3, 1.2]; break; // low drop stance under the blades: crown ~70u, under the high lane
      case 'land': P.crouch = 10; P.bl = [-0.7, 0.35]; P.fl = [0.9, -0.15]; P.lean = 0.3; break;
      case 'hurt': P.lean = -0.45; P.fa = [-0.7, -1.3]; P.ba = [-1.4, -2.1]; P.fl = [0.5, 0.2]; P.bl = [-0.3, 0]; break;
      case 'dead': P.rot = -1.5; P.lean = 0; P.fa = [-2.6, -2.4]; P.ba = [-2.9, -2.8]; break;
    }
  } else if (kind === 'goon') {
    switch (st) {
      case 'circle': if (e.taunting) { P.fa = [1.3, 2.5 + Math.sin(now * 0.4) * 0.5]; P.lean = -0.08; } else walk(0.18); break;
      case 'approach': walk(0.28); break;
      case 'windup': { const k = Math.min(1, t / 10); P.lean = -0.28 * k; P.fl = [0.5, 0.15]; P.bl = [-0.45, -0.1]; P.fa = [-2.3 * k + 0.9 * (1 - k), -2.9 * k + 2.5 * (1 - k)]; P.ba = [0.7, 1.9]; break; }
      case 'strike': P.lean = 0.32; P.fl = [0.55, 0.12]; P.bl = [-0.55, -0.15]; P.fa = [1.6, 1.6]; P.ba = [-0.4, 0.4]; break;
      case 'recover': P.lean = 0.15; P.fa = [1.1, 1.3]; break;
      case 'hurt': P.lean = -0.5; P.fa = [-0.8, -1.4]; P.ba = [-1.3, -2]; break;
      case 'launched': P.rot = e.spin || 0; P.lean = -0.2; P.fl = [0.9, 0.6]; P.bl = [-0.9, -0.6]; P.fa = [2.2, 2.6]; P.ba = [-2.3, -2.6]; break;
      case 'down': case 'dead': P.rot = -1.52; P.lean = 0; P.fa = [-2.5, -2.4]; P.ba = [-2.8, -2.6]; P.bl = [-0.1, 0]; P.fl = [0.2, 0.1]; break;
      case 'getup': P.crouch = 14; P.bl = [-0.8, 0.4]; P.fl = [1.1, -0.1]; P.lean = 0.5; break;
      case 'stunned': P.lean = Math.sin(now * 0.2 + idn) * 0.25; P.fa = [0.15, 0.1]; P.ba = [-0.15, -0.1]; break;
      case 'boiled':
        if (e.phase === 'up') { P.rot = e.spin || 0; P.fa = [2.6, 2.9]; P.ba = [-2.6, -2.9]; P.bl = [0.6, -0.4]; P.fl = [0.9, 0.2]; }
        else if (e.phase === 'hang') { const kk = Math.sin(now * 0.5 + idn); P.lean = 0; P.fa = [2.95, 3.05]; P.ba = [-2.95, -3.05]; P.bl = [-0.3 * kk, 0.1]; P.fl = [0.3 * kk, -0.1]; }
        else { P.lean = -0.2; P.fa = [2.4 + Math.sin(now) * 0.3, 2.8]; P.ba = [-2.3, -2.7 + Math.sin(now) * 0.3]; P.bl = [-0.5, -0.2]; P.fl = [0.5, 0.2]; }
        break;
      case 'leap': P.bl = [0.4, -0.8]; P.fl = [0.9, 0.0]; P.fa = [2.4, 2.6]; P.ba = [-2.2, -2.5]; break;
    }
  } else if (kind === 'twin') {
    const k = (n) => Math.min(1, t / n);
    const hop = Math.abs(Math.sin(now * 0.22 + (e.look ? 1.6 : 0)));
    P.fa = [1.2, 1.7]; P.ba = [0.9, 1.5]; P.lean = 0.18;
    switch (st) {
      case 'taunt': P.lean = 0.04; P.fa = [1.0, 1.85]; P.ba = [0.9, 1.75]; P.fl = [0.3, 0.05]; P.bl = [-0.3, -0.05]; break; // baoquanli salute
      case 'counterWind': P.lean = 0.22; P.hipY = 12; P.fa = [-0.6, 0.1]; P.ba = [-0.7, 0.2]; break;
      case 'counter': P.lean = 0.28; P.fa = [2.0, 2.2]; P.ba = [-1.3, -1.1]; break;
      case 'circle': P.crouch = 6 + hop * 8; P.fl = [0.62, 0.08]; P.bl = [-0.62, -0.12]; break;
      case 'approach': walk(0.42); P.lean = 0.3; P.fa = [1.35, 1.6]; break;
      case 'flurry': { const out = (t % 8) < 4; P.lean = 0.3; P.fl = [0.62, 0.12]; P.bl = [-0.6, -0.15];
        P.fa = out ? [1.57, 1.57] : [0.55, 2.2]; P.ba = out ? [0.5, 2.1] : [1.5, 1.55]; break; }
      case 'finalWind': P.crouch = 9 * k(10); P.lean = -0.28 * k(10); P.fl = [0.7, 0.1]; P.bl = [-0.55, -0.1]; P.fa = [-2.55 * k(10) + 1.2 * (1 - k(10)), -2.95 * k(10)]; P.ba = [1.1, 1.6]; break;
      case 'final': P.lean = 0.55; P.fl = [0.95, 0.3]; P.bl = [-0.95, -0.25]; P.fa = [1.57, 1.57]; P.ba = [-0.6, 0.2]; break;
      case 'recover': P.lean = 0.12; P.fa = [0.8, 1.0]; break;
      case 'hurt': P.lean = -0.5; P.fa = [-0.8, -1.4]; P.ba = [-1.3, -2]; break;
      case 'stagger': P.lean = -0.35 + Math.sin(now * 0.3 + idn) * 0.15; P.fa = [-1.1, -1.7]; P.ba = [-1.5, -2.2]; break;
      case 'bowl': P.rot = t * 0.55; P.crouch = 18; P.bl = [0.9, -1.2]; P.fl = [1.4, -0.6]; P.fa = [2.4, 2.8]; P.ba = [-2.2, -2.6]; break;
      case 'dead': case 'ko': P.rot = -1.52; P.lean = 0; P.fa = [-2.5, -2.4]; P.ba = [-2.8, -2.6]; P.bl = [-0.1, 0]; P.fl = [0.2, 0.1]; break;
    }
  } else if (kind === 'pipa') {
    // P.pipa = [angle of the lute's neck from vertical, lift above the chest]: strummed, raised overhead, slammed
    P.fa = [1.0, 2.1]; P.ba = [0.55, 1.25]; P.lean = 0.04 + bob; P.pipa = [-0.85, 0];
    const k = (n) => Math.min(1, t / n);
    switch (st) {
      case 'taunt': P.lean = -0.18 + Math.sin(now * 0.35) * 0.16; P.ba = [0.9, 1.9 + Math.sin(now * 0.7) * 0.4]; break; // head-banging shred
      case 'walk': walk(0.22); break;
      case 'hop': P.rot = -(t / 26) * Math.PI * 2 * 0.5; P.bl = [0.6, -0.9]; P.fl = [1.0, -0.4]; break;
      case 'noteWind': P.lean = -0.1 * k(10); P.ba = [1.6 * k(12) + 0.55 * (1 - k(12)), 2.7 * k(12)]; break;
      case 'volley': { const up = (t % 8) < 4; P.lean = 0.12; P.ba = up ? [1.5, 2.6] : [0.4, 0.9]; break; }
      case 'chordWind': P.lean = -0.32 * k(14); P.crouch = 4; P.fa = [2.7, 2.95]; P.ba = [2.5, 2.8]; P.pipa = [-0.15, 80 * k(14)]; P.fl = [0.5, 0.1]; P.bl = [-0.5, -0.1]; break;
      case 'chord': P.lean = 0.45; P.crouch = 12; P.fa = [1.3, 1.1]; P.ba = [1.0, 0.8]; P.pipa = [-1.5, -10]; P.fl = [0.8, 0.2]; P.bl = [-0.7, -0.1]; break;
      case 'slash': { const sw = Math.min(1, Math.max(0, (t - 30) / 12)); P.lean = 0.3 - sw * 0.6; P.fa = [2.8 - sw * 2.4, 2.9 - sw * 2.2]; P.pipa = [-0.2 - sw * 1.6, 60 - sw * 40]; P.fl = [0.7, 0.1]; P.bl = [-0.6, -0.1]; break; }
      case 'rec': P.lean = 0.1; P.ba = [0.4, 0.8]; break;
      case 'stagger': P.lean = -0.42 + Math.sin(now * 0.3) * 0.12; P.fa = [-0.6, -0.2]; P.ba = [-1.4, -2.1]; P.pipa = [-2.1, -20]; break;
      case 'ko': P.rot = -1.4 * k(30); P.fa = [-2.5, -2.3]; P.ba = [-2.8, -2.6]; P.pipa = [-2.6, -30]; break;
    }
  } else if (kind === 'duel') {
    // Levels 5-8 duelists (sim/duel.js): one pose set, the weapon / costume comes from e.style
    const k = (n) => Math.min(1, t / n);
    P.fa = [1.1, 1.9]; P.ba = [0.4, 1.0]; P.lean = 0.05 + bob;
    switch (st) {
      case 'taunt': P.lean = 0.04; P.fa = [1.05, 1.85]; P.ba = [0.95, 1.75]; break; // baoquanli fist-and-palm martial salute
      case 'counterWind': P.lean = 0.22; P.hipY = 12; P.fa = [-0.6, -0.2]; P.ba = [-0.8, 0.4]; P.fl = [0.5, -0.2]; P.bl = [-0.5, 0.2]; break;
      case 'counter': P.lean = 0.3; P.fa = [2.1, 2.3]; P.ba = [-1.2, -1.4]; break;
      case 'idle': if (e.style === 'wei') { P.bl = [-0.9, -2.5]; P.lean = 0.02 + bob; } else { walk(0.1); P.lean = 0.08; } break; // Wei: crane stance
      case 'strikeWind': P.crouch = 10 * k(12); P.lean = -0.3 * k(12); P.fa = [-2.6 * k(12), -2.9 * k(12)]; P.fl = [0.7, 0.1]; P.bl = [-0.6, -0.1]; break;
      case 'strike': P.lean = 0.6; P.crouch = 12; P.fa = [1.55, 1.45]; P.fl = [1.0, 0.3]; P.bl = [-1.0, -0.3]; break;
      case 'sweepWind': P.crouch = 22 * k(14); P.lean = -0.2; P.fa = [-1.0 * k(14), -0.6]; P.fl = [1.0, 1.3]; P.bl = [-0.7, -0.2]; break;
      case 'sweep': P.crouch = 30; P.lean = 0.45; P.fa = [1.5, 1.6]; P.fl = [1.5, 1.55]; P.bl = [-1.0, -0.6]; break;
      case 'throwWind': P.lean = -0.25 * k(10); P.ba = [-2.4 * k(12), -2.9 * k(12)]; break;
      case 'throw': { const out = (t % 25) < 10; P.lean = 0.2; P.ba = out ? [1.6, 1.6] : [-1.6, -2.4]; break; }
      case 'rec': P.lean = 0.15; P.fa = [0.9, 1.2]; break;
      case 'stagger': P.lean = -0.42 + Math.sin(now * 0.3) * 0.12; P.fa = [-0.8, -1.4]; P.ba = [-1.4, -2.1]; break;
      case 'rise': P.lean = -0.2; P.fa = [2.9, 3.0]; P.ba = [-2.9, -3.0]; break;
      case 'ko': P.rot = -1.4 * k(30); P.fa = [-2.5, -2.3]; P.ba = [-2.8, -2.6]; break;
    }
  } else if (kind === 'master') {
    // P.dao = angle of the sword from the forearm line
    const k = (n) => Math.min(1, t / n);
    P.fa = [1.1, 1.9]; P.ba = [0.4, 1.0]; P.lean = 0.05 + bob; P.dao = 0.3; P.halo = 0.6;
    switch (st) {
      case 'taunt': P.lean = -0.08 + bob; P.fa = [2.5, 2.9 + Math.sin(now * 0.3) * 0.15]; P.ba = [-0.4, 0.5]; P.halo = 0.7 + Math.sin(now * 0.2) * 0.1; break;
      case 'idle': walk(0.1); P.lean = 0.08; P.fa = [1.3, 1.9]; break;
      case 'volleyWind': P.lean = -0.25 * k(10); P.ba = [-2.4 * k(12), -2.9 * k(12)]; P.halo = 0.6 + 0.4 * k(20); break;
      case 'volley': { const out = (t % 12) < 6; P.lean = 0.2; P.ba = out ? [1.6, 1.6] : [-1.6, -2.4]; P.halo = 1; break; }
      case 'slashWind': P.crouch = 10 * k(10); P.lean = -0.3 * k(10); P.fa = [-2.7 * k(10), -3.0 * k(10)]; P.dao = 0; P.fl = [0.7, 0.1]; P.bl = [-0.6, -0.1]; break;
      case 'slash': P.lean = 0.6; P.crouch = 12; P.fa = [1.55, 1.45]; P.dao = 0; P.fl = [1.0, 0.3]; P.bl = [-1.0, -0.3]; break;
      case 'rec': P.lean = 0.15; P.fa = [0.9, 1.2]; break;
      case 'stagger': P.lean = -0.42 + Math.sin(now * 0.3) * 0.12; P.fa = [-0.8, -1.4]; P.ba = [-1.4, -2.1]; P.halo = 0.3; break;
      case 'rise': P.lean = -0.2; P.fa = [2.9, 3.0]; P.ba = [-2.9, -3.0]; P.halo = 0.6 + Math.min(1, t / 40) * 0.6; break;
      case 'ko': P.rot = -1.4 * k(30); P.fa = [-2.5, -2.3]; P.ba = [-2.8, -2.6]; P.halo = 0; break;
    }
  } else if (kind === 'meilan') {
    P.lean = 0.02 + bob * 0.5; P.bl = [-0.08, 0]; P.fl = [0.1, 0];
    P.fa = e.toss ? [2.4 - e.toss * 1.2, 2.6 - e.toss * 1.0] : [2.6 + Math.sin(now * 0.3) * 0.25, 2.9]; // waves, then throws
    P.ba = [0.4, 0.9];
  } else { // boss
    const k = (n) => Math.min(1, t / n);
    P.fa = [0.9, 1.9]; P.ba = [0.35, 1.2]; P.lean = 0.04 + bob;
    switch (st) {
      case 'taunt': P.lean = 0.04; P.fa = [1.0, 1.85]; P.ba = [0.9, 1.75]; break; // baoquanli fist-and-palm salute
      case 'counterWind': P.lean = 0.2; P.hipY = 14; P.fa = [-0.5, 0.2]; P.ba = [-0.6, 0.3]; break;
      case 'counter': P.lean = -0.15; P.fa = [1.7, 1.9]; P.ba = [-1.4, -1.1]; break;
      case 'walk': walk(0.16); break;
      case 'wokWind': P.lean = -0.22 * k(12); P.fa = [-2.2 * k(12), -2.7 * k(12)]; break;
      case 'oilWind': P.crouch = 14 * k(10); P.lean = 0.25; P.fa = [-1.0, -0.6]; P.ba = [-0.4, 0.2]; break;
      case 'slamWind': P.lean = -0.18; P.fa = [-2.95, -3.05]; P.ba = [-2.75, -2.95]; break;
      case 'slam': P.lean = 0.42; P.crouch = 12; P.fa = [1.15, 0.8]; P.ba = [0.95, 0.7]; break;
      case 'rec': P.lean = 0.25; P.fa = [0.9, 0.6]; P.ba = [0.6, 0.5]; break;
      case 'stagger': P.lean = -0.4 + Math.sin(now * 0.3) * 0.12; P.fa = [-1.2, -1.8]; P.ba = [-1.6, -2.2]; break;
      case 'ko': P.rot = -1.4 * k(30); P.fa = [-2.5, -2.3]; P.ba = [-2.8, -2.6]; break;
    }
  }
  if (e.sigPose && /^sig/.test(st)) sigPose(P, e, now);
  return P;
}

// Signature-tell poses (boss comedy tells). Held still during the tell; dizzy payoff wobbles.
function sigPose(P, e, now) {
  const t = e.t ?? 0;
  if (e.state === 'sigDizzy') { P.lean = -0.3 + Math.sin(now * 0.35) * 0.22; P.fa = [-0.9, -1.6]; P.ba = [-1.4, -2.1]; P.crouch = 4; return; }
  if (e.state === 'sigStrike') { P.lean = 0.55; P.crouch = 10; P.fa = [1.55, 1.5]; P.ba = [1.2, 1.1]; P.fl = [0.95, 0.3]; return; }
  const open = e.state === 'sigOpen';
  switch (e.sigPose) {
    case 'flex': P.lean = -0.12; P.fa = [2.35, 1.25]; P.ba = [-2.35, -1.25]; P.fl = [0.45, 0.1]; P.bl = [-0.45, -0.1]; break; // double biceps
    case 'tea': P.lean = 0.28; P.fa = [1.45, 1.55]; P.ba = [1.35, 1.5]; break; // polite offering bow
    case 'bow': P.lean = 0.55; P.fa = [0.9, 1.2]; P.ba = [-0.6, -0.2]; break; // stage bow
    case 'count': P.fa = [2.2, 2.9]; P.ba = [0.5, 1.2]; P.lean = -0.05; break; // counting on raised fingers
    case 'hide': P.crouch = 8; P.lean = 0.1; P.fa = [2.6, 2.2]; P.ba = [2.4, 2.0]; break; // hood pulled down
    case 'crane': P.fl = [1.35, 2.6]; P.bl = [-0.05, 0]; P.fa = [1.57, 1.57]; P.ba = [-1.57, -1.57]; P.lean = 0.02; break; // one-leg crane
    case 'hair': P.fa = [2.9, 3.6]; P.ba = [0.4, 1.0]; P.lean = -0.1; break; // hand smoothing the hair
    case 'wink': case 'blink': P.lean = -0.08; P.fa = [1.2, 2.4]; P.ba = [0.4, 1.0]; break;
    case 'stamp': P.fa = [1.9, 2.6]; P.ba = [0.6, 1.4]; P.lean = -0.06; break; // seal held up
    case 'cape': P.lean = -0.2; P.fa = [1.8, 2.2]; P.ba = [-1.8, -2.2]; break; // cape sweep
  }
  if (open) P.lean += Math.sin(now * 0.5) * 0.05 + 0.06; // wobbly, open to a punish
  if (e.sigCueT != null && e.sigCueT < 8) P.crouch += 3; // small jolt on the cue
}

// Draw a figure skeleton with spec + pose in current fill style.
function figure(x, S, P, kind, e, now, extras) {
  // hip height so the lowest foot is on the floor
  const foot = (a) => S.thigh * Math.cos(a[0]) + S.shin * Math.cos(a[1]);
  const hipH = Math.max(foot(P.bl), foot(P.fl), 12) - P.crouch;
  const hx = 0, hy = -hipH;
  const [nx, ny] = [hx + Math.sin(P.lean) * S.torso, hy - Math.cos(P.lean) * S.torso];
  const legPts = (a) => { const k = seg(hx, hy, S.thigh, a[0]); return [k, seg(k[0], k[1], S.shin, a[1])]; };
  const armPts = (a) => { const sx = nx - Math.sin(P.lean) * 4, sy = ny + 4; const el = seg(sx, sy, S.upper, a[0]); return [[sx, sy], el, seg(el[0], el[1], S.fore, a[1])]; };
  const drawLeg = (a) => { const [k, f] = legPts(a); limb(x, hx, hy, k[0], k[1], S.leg[0], S.leg[0] * 0.85); limb(x, k[0], k[1], f[0], f[1], S.leg[0] * 0.85, S.leg[1]); limb(x, f[0] - 2, f[1] - 2, f[0] + 9, f[1] - 1, 7, 5); };
  const drawArm = (a) => { const [s, el, h] = armPts(a); limb(x, s[0], s[1], el[0], el[1], S.arm[0], S.arm[0] * 0.85); limb(x, el[0], el[1], h[0], h[1], S.arm[0] * 0.85, S.arm[1]); x.beginPath(); x.arc(h[0], h[1], S.arm[1] * 0.95, 0, Math.PI * 2); x.fill(); return h; };

  if (!P.fly) drawLeg(P.bl); // flying kick: rear leg drawn last so the tucked shin + shoe read on top
  drawArm(P.ba);
  limb(x, hx, hy, nx, ny, S.torsoW[0], S.torsoW[1]); // torso
  extras.body?.(x, { hx, hy, nx, ny, P, S });
  drawLeg(P.fl);
  const hr = S.headR, headX = nx + Math.sin(P.lean) * (hr + 3), headY = ny - Math.cos(P.lean) * (hr + 3);
  x.beginPath(); x.arc(headX, headY, hr, 0, Math.PI * 2); x.fill();
  extras.head?.(x, { headX, headY, hr, P });
  const hand = drawArm(P.fa);
  if (P.fly) drawLeg(P.bl);
  extras.hand?.(x, { hand, P });
}

const G0 = (e) => (e.gear || {}).trophy;
const heroExtras = (now, e) => ({
  body(x, { hx, hy, nx, ny, P }) {
    // robe skirt flaring over the thighs
    if (P.fly || P.low) { // legs flung wide: the robe hem whips back off the hips instead of tenting over them
      x.beginPath(); x.moveTo(hx - 12, hy - 12); x.lineTo(hx + 10, hy - 8); x.lineTo(hx - 20, hy + 18); x.lineTo(hx - 34, hy + 6); x.closePath(); x.fill();
    } else {
      const rb = (e.gear || {}).robe || 0, hem = 30 + (rb ? 8 : 0), fx = hx + 22 + Math.sin(P.fl[0]) * 14, bx = hx - 22 + Math.sin(P.bl[0]) * 14;
      x.beginPath(); x.moveTo(hx - 15, hy - 10); x.lineTo(hx + 15, hy - 10); x.lineTo(fx, hy + hem); x.lineTo(bx, hy + hem); x.closePath(); x.fill();
      if (rb >= 2 && !x.__mono) { // robe (loot v2, cosmetic): Inkstone = a pale hem band, Vermilion Seal = a vermilion hem line
        const prev = x.fillStyle; x.fillStyle = rb === 3 ? INK.verm : INK.pale;
        x.beginPath(); x.moveTo(bx + 1, hy + hem - 6); x.lineTo(fx - 1, hy + hem - 6); x.lineTo(fx, hy + hem - 2); x.lineTo(bx, hy + hem - 2); x.closePath(); x.fill(); x.fillStyle = prev;
      }
    }
    // sash (gear): none = a short belt knot; Brush = two trailing tails; Inkstone = longer, heavier + a vermilion thread;
    // Vermilion Seal = longest with vermilion tips. Shape + ink only.
    const G = e.gear || {}, s = G.sash || 0, k = [0.45, 1, 1.35, 1.7][s], w = s >= 2 ? 1.5 : 0;
    const flap = Math.sin(now * 0.35) * 5 - (e.state === 'walk' || e.state === 'drop' ? 8 : 0);
    const tails = P.fly ? [[-52, -14 + flap * 0.4, 6], [-44, 2 + flap * 0.3, 5]] : [[-34, 6 + flap, 6], [-28, 18 + flap * 0.6, 5]];
    const ends = tails.slice(0, s ? 2 : 1).map(([dx, dy, wd], i) => { const ex = hx - 8 + dx * k, ey = hy - 6 + i * 2 + dy * k; limb(x, hx - 8, hy - 6 + i * 2, ex, ey, wd + w, 2); return [ex, ey]; });
    if (s >= 2 && !x.__mono) {
      const prev = x.fillStyle; x.fillStyle = INK.verm;
      limb(x, hx - 8, hy - 6, (hx - 8 + ends[0][0]) / 2, (hy - 6 + ends[0][1]) / 2, 1.6, 1.2); // vermilion thread
      if (s === 3) for (const [ex, ey] of ends) { x.beginPath(); x.arc(ex, ey, 3, 0, Math.PI * 2); x.fill(); } // vermilion tips
      x.fillStyle = prev;
    }
    if (P.fly) for (const [oy, L] of [[-34, 70], [-12, 92], [10, 58]]) limb(x, hx - 40, hy + oy, hx - 40 - L * P.fly, hy + oy + 4, 3, 0.8); // flying kick speed lines
    // boss trophy (gear): wok lid shield on the back, sheathed blade across the back, pipa pick pendant, jade key
    const tr = G.trophy;
    if (tr === 'wok_lid') { x.beginPath(); x.ellipse((hx + nx) / 2 - 15, (hy + ny) / 2 - 2, 9, 17, P.lean, 0, Math.PI * 2); x.fill(); }
    if (tr === 'master_brush') { limb(x, hx - 18, hy + 6, nx - 8, ny - 38, 3.5, 3); limb(x, nx - 10, ny - 34, nx - 4, ny - 50, 7, 2); } // brush across the back, bristles up
    if (tr === 'shadow_lantern' && !x.__mono) {
      const prev = x.fillStyle; x.fillStyle = INK.paper; limb(x, hx + 4, hy - 8, hx + 6, hy + 4, 1.5, 1.5);
      x.beginPath(); x.ellipse(hx + 6, hy + 12, 6, 8, 0, 0, Math.PI * 2); x.fill(); x.fillStyle = prev; x.fillRect(hx + 1, hy + 3, 10, 2); x.fillRect(hx + 1, hy + 19, 10, 2);
    }
    if (tr === 'bronze_bell' && !x.__mono) {
      const prev = x.fillStyle, px = nx + 5 - Math.sin(P.lean) * 14, py = ny + 14; x.fillStyle = INK.heavy;
      x.beginPath(); x.moveTo(px - 3, py - 4); x.lineTo(px + 3, py - 4); x.lineTo(px + 6, py + 5); x.lineTo(px - 6, py + 5); x.closePath(); x.fill(); x.fillStyle = prev;
    }
    if (tr === 'gale_ribbon') { const f = Math.sin(e.t * 0.3 || 0) * 4; limb(x, hx - 8, hy - 4, hx - 40, hy + 8 + f, 3, 1.2); limb(x, hx - 8, hy, hx - 34, hy + 20 - f, 3, 1.2); } // twin ribbon tails at the waist
    if (tr === 'scar_pauldron') { x.beginPath(); x.ellipse(nx - 2, ny + 6, 13, 8, P.lean - 0.3, Math.PI, Math.PI * 2.15); x.fill(); } // shoulder plate
    if (tr === 'vermilion_seal') { x.fillRect(hx + 6, hy - 2, 9, 11); if (!x.__mono) { const prev = x.fillStyle; x.fillStyle = INK.verm; x.fillRect(hx + 8, hy, 5, 4); x.fillStyle = prev; } } // seal case at the belt, shape only
    if (tr === 'blossom_blade') { limb(x, hx - 16, hy + 2, nx - 10, ny - 30, 4, 3); limb(x, nx - 17, ny - 18, nx - 3, ny - 24, 3, 3); }
    if ((tr === 'pipa_pick' || tr === 'jade_key') && !x.__mono) {
      const prev = x.fillStyle; x.fillStyle = tr === 'jade_key' ? INK.jadeWash : INK.paper;
      const px = nx + 5 - Math.sin(P.lean) * 14, py = ny + 16;
      x.beginPath(); x.moveTo(px - 4, py - 3); x.lineTo(px + 4, py - 3); x.lineTo(px, py + 6); x.closePath(); x.fill();
      x.fillStyle = prev;
    }
    const C = e.cosmetics || {};
    if (C.outfit === 'golden_gi' && !x.__mono) { // Golden Gi: radiant gold martial tunic + dark collar/belt trim
      x.save();
      x.fillStyle = '#D9A738';
      x.beginPath(); x.moveTo(nx - 11, ny + 4); x.lineTo(nx + 12, ny + 4); x.lineTo(hx + 15, hy + 16); x.lineTo(hx - 15, hy + 16); x.closePath(); x.fill();
      x.strokeStyle = INK.charred; x.lineWidth = 2; x.stroke();
      x.strokeStyle = '#F7DC88'; x.lineWidth = 2.2;
      x.beginPath(); x.moveTo(nx - 6, ny + 6); x.lineTo(nx + 3, ny + 22); x.lineTo(nx + 9, ny + 6); x.stroke();
      x.fillStyle = INK.verm; x.fillRect(hx - 13, hy - 3, 26, 5);
      x.restore();
    } else if (C.outfit === 'shadow_ink_gi' && !x.__mono) { // Shadow Ink Gi: deep layered ink wrap + vermilion V-trim
      x.save();
      x.fillStyle = '#181412';
      x.beginPath(); x.moveTo(nx - 12, ny + 3); x.lineTo(nx + 13, ny + 3); x.lineTo(hx + 16, hy + 18); x.lineTo(hx - 16, hy + 18); x.closePath(); x.fill();
      x.strokeStyle = INK.verm; x.lineWidth = 2;
      x.beginPath(); x.moveTo(nx - 7, ny + 5); x.lineTo(nx + 2, ny + 24); x.lineTo(nx + 10, ny + 5); x.stroke();
      x.strokeStyle = rgba(INK.paper, 0.35); x.lineWidth = 1.4;
      x.beginPath(); x.moveTo(hx - 15, hy + 16); x.lineTo(hx + 15, hy + 16); x.stroke();
      x.restore();
    } else if (C.outfit === 'crimson_speedo' && !x.__mono) { // Crimson Speedo: bold vermilion trunks + gold waistband
      x.save();
      x.fillStyle = INK.verm;
      x.beginPath(); x.moveTo(hx - 13, hy - 4); x.lineTo(hx + 13, hy - 4); x.lineTo(hx + 9, hy + 13); x.lineTo(hx, hy + 8); x.lineTo(hx - 9, hy + 13); x.closePath(); x.fill();
      x.strokeStyle = INK.charred; x.lineWidth = 1.8; x.stroke();
      x.fillStyle = '#E5B84B'; x.fillRect(hx - 13, hy - 5, 26, 3.5);
      x.restore();
    }
    if (C.sash && !x.__mono) { // Jade Dragon Sash: vivid jade belt + twin flowing dragon ribbon tails
      const fl = Math.sin(now * 0.28) * 7;
      x.save();
      x.fillStyle = '#2F8F6B';
      x.fillRect(hx - 13, hy - 5, 26, 6);
      limb(x, hx - 10, hy - 2, hx - 46, hy + 10 + fl, 5, 1.5);
      limb(x, hx - 10, hy + 1, hx - 38, hy + 24 - fl * 0.7, 4, 1.2);
      x.fillStyle = '#9FE2C3'; x.fillRect(hx - 3, hy - 4, 6, 4);
      x.restore();
    }
    if (C.tail) { // Furry Tail cosmetic
      const wag = Math.sin(now * 0.24) * 9, tx = hx - 6, ty = hy + 2;
      x.save();
      x.beginPath();
      x.moveTo(tx, ty);
      x.quadraticCurveTo(tx - 24, ty - 14 + wag * 0.5, tx - 44, ty - 6 + wag);
      x.quadraticCurveTo(tx - 54, ty + 4 + wag, tx - 38, ty + 14 + wag * 0.7);
      x.quadraticCurveTo(tx - 20, ty + 10 + wag * 0.3, tx, ty + 7);
      x.closePath();
      x.fill();
      if (!x.__mono) {
        x.fillStyle = INK.paper;
        x.beginPath(); x.ellipse(tx - 43, ty + 3 + wag * 0.9, 8, 5, -0.3, 0, Math.PI * 2); x.fill();
      }
      x.restore();
    }
    if (P.low) for (const [oy, L] of [[-16, 50], [-4, 64]]) limb(x, 88, oy, 88 - L * P.low, oy + 3, 3, 0.8); // sweep streaks skimming the floor
  },
  head(x, { headX, headY, hr, P }) {
    const h = (e.gear || {}).head || 0, hk = [0, 1, 1.4, 1.8][h]; // trailing headband (gear): tails grow with the tier
    if (h && P.fly) { // headband tails whipped flat behind
      limb(x, headX - hr * 0.6, headY - hr * 0.1, headX - hr * (0.6 + 2.8 * hk), headY - hr * 0.5, 4, 1.5);
      limb(x, headX - hr * 0.6, headY, headX - hr * (0.6 + 2.4 * hk), headY + hr * 0.5, 3.5, 1.2);
    }
    if (G0(e) === 'crane_feather' && !x.__mono) { // white crest feather pinned behind the topknot
      const prev = x.fillStyle; x.fillStyle = INK.paper;
      x.beginPath(); x.moveTo(headX - hr * 0.4, headY - hr * 0.9); x.quadraticCurveTo(headX - hr * 2.4, headY - hr * 2.6, headX - hr * 2.9, headY - hr * 1.2); x.quadraticCurveTo(headX - hr * 1.8, headY - hr * 1.2, headX - hr * 0.4, headY - hr * 0.5); x.fill();
      x.fillStyle = prev;
    }
    const C = e.cosmetics || {};
    if (C.ponytail) { // Super-Long Flowing Ponytail streaming behind head
      const wave = Math.sin(now * 0.26) * 10, stretch = P.fly ? 1.35 : e.state === 'walk' || e.state === 'dash' ? 1.18 : 1;
      x.save();
      x.strokeStyle = x.__mono ? x.fillStyle : INK.charred;
      x.lineCap = 'round';
      x.lineWidth = 7;
      x.beginPath();
      x.moveTo(headX - hr * 0.65, headY - hr * 0.15);
      x.bezierCurveTo(headX - hr * (2.6 * stretch), headY - hr * 0.7 + wave * 0.4, headX - hr * (4.2 * stretch), headY + hr * 1.4 - wave * 0.6, headX - hr * (6.2 * stretch), headY + hr * 1.9 + wave);
      x.stroke();
      x.lineWidth = 3.2;
      x.beginPath();
      x.moveTo(headX - hr * (4.6 * stretch), headY + hr * 1.1);
      x.quadraticCurveTo(headX - hr * (6.0 * stretch), headY + hr * 1.5 + wave * 0.8, headX - hr * (7.1 * stretch), headY + hr * 2.2 + wave * 1.15);
      x.stroke();
      if (!x.__mono) { x.fillStyle = INK.verm; x.fillRect(headX - hr * 0.95, headY - hr * 0.42, 4, 6); }
      x.restore();
    }
    if (C.mask && !x.__mono) { // Respectful Peking-opera style painted woodblock mask
      x.save();
      x.fillStyle = INK.paper;
      x.beginPath(); x.ellipse(headX + hr * 0.28, headY + hr * 0.04, hr * 0.68, hr * 0.88, 0, -Math.PI * 0.55, Math.PI * 0.55); x.closePath(); x.fill();
      x.strokeStyle = INK.charred; x.lineWidth = 1.6; x.stroke();
      x.strokeStyle = INK.verm; x.lineWidth = 2.2;
      x.beginPath(); x.arc(headX + hr * 0.42, headY - hr * 0.2, hr * 0.36, -0.9, 0.7); x.stroke();
      x.fillStyle = INK.charred; x.fillRect(headX + hr * 0.34, headY - hr * 0.14, hr * 0.42, 2.2);
      x.fillStyle = '#D9A738'; x.beginPath(); x.arc(headX + hr * 0.52, headY - hr * 0.48, 2.2, 0, Math.PI * 2); x.fill();
      x.restore();
    }
    const head = C.head || (C.hat === 'bamboo' ? 'bamboo_hat' : C.hat === 'santa' ? 'santa_hat' : null);
    if (head === 'bamboo_hat') { // Bamboo Hat (Douli): wide conical woven hat
      x.save();
      x.beginPath();
      x.moveTo(headX - hr * 2.5, headY - hr * 0.25);
      x.lineTo(headX, headY - hr * 2.15);
      x.lineTo(headX + hr * 2.5, headY - hr * 0.25);
      x.quadraticCurveTo(headX, headY - hr * 0.65, headX - hr * 2.5, headY - hr * 0.25);
      x.closePath();
      x.fillStyle = x.__mono ? x.fillStyle : '#C8B07B'; x.fill();
      x.strokeStyle = x.__mono ? x.fillStyle : INK.charred; x.lineWidth = 2.4; x.stroke();
      if (!x.__mono) {
        x.strokeStyle = INK.thick; x.lineWidth = 1.2;
        x.beginPath(); x.moveTo(headX - hr * 1.2, headY - hr * 0.45); x.lineTo(headX, headY - hr * 2.05); x.lineTo(headX + hr * 1.2, headY - hr * 0.45); x.stroke();
      }
      x.restore();
    } else if (head === 'santa_hat') { // Santa Hat: vermilion cap + paper brim & pom-pom
      x.save();
      x.beginPath();
      x.moveTo(headX - hr * 1.15, headY - hr * 0.45);
      x.quadraticCurveTo(headX - hr * 0.2, headY - hr * 2.35, headX - hr * 1.85, headY - hr * 1.25);
      x.quadraticCurveTo(headX - hr * 0.7, headY - hr * 1.4, headX + hr * 1.15, headY - hr * 0.45);
      x.closePath();
      x.fillStyle = x.__mono ? x.fillStyle : INK.verm; x.fill();
      x.strokeStyle = x.__mono ? x.fillStyle : INK.charred; x.lineWidth = 2; x.stroke();
      x.fillStyle = x.__mono ? x.fillStyle : INK.paper;
      x.beginPath(); x.roundRect ? x.roundRect(headX - hr * 1.25, headY - hr * 0.7, hr * 2.5, hr * 0.5, 4) : x.rect(headX - hr * 1.25, headY - hr * 0.7, hr * 2.5, hr * 0.5); x.fill(); x.stroke();
      x.beginPath(); x.arc(headX - hr * 1.9, headY - hr * 1.15, hr * 0.36, 0, Math.PI * 2); x.fill(); x.stroke();
      x.restore();
    } else if (head === 'golden_crest') { // Golden Rooster Crest: ultra-rare shimmering gold-vermilion topknot
      x.save();
      const pulse = 0.85 + 0.15 * Math.sin(now * 0.35);
      x.fillStyle = x.__mono ? x.fillStyle : '#E5B43B';
      x.beginPath(); x.moveTo(headX - hr * 0.9, headY - hr * 0.5);
      x.lineTo(headX - hr * 0.95, headY - hr * 2.05 * pulse); x.lineTo(headX - hr * 0.25, headY - hr * 1.15);
      x.lineTo(headX + hr * 0.18, headY - hr * 2.45 * pulse); x.lineTo(headX + hr * 0.58, headY - hr * 1.1);
      x.lineTo(headX + hr * 1.25, headY - hr * 1.85 * pulse); x.lineTo(headX + hr * 0.95, headY - hr * 0.35); x.closePath();
      x.fill();
      if (!x.__mono) {
        x.strokeStyle = INK.verm; x.lineWidth = 1.8; x.stroke();
        x.fillStyle = '#FFF3C4'; x.beginPath(); x.arc(headX + hr * 0.18, headY - hr * 1.8, 2.4, 0, Math.PI * 2); x.fill();
      }
      x.restore();
    } else {
      // rooster-crest topknot: three brush spikes (Screaming Chicken nod)
      x.beginPath(); x.moveTo(headX - hr * 0.7, headY - hr * 0.55);
      x.lineTo(headX - hr * 0.6, headY - hr * 1.65); x.lineTo(headX - hr * 0.15, headY - hr * 0.95);
      x.lineTo(headX + hr * 0.15, headY - hr * 1.95); x.lineTo(headX + hr * 0.45, headY - hr * 0.9);
      x.lineTo(headX + hr * 1.0, headY - hr * 1.5); x.lineTo(headX + hr * 0.85, headY - hr * 0.35); x.closePath(); x.fill();
    }
    if (h) {
      const sw = Math.sin(now * 0.3) * 2 * hk, run = e.state === 'walk' || e.state === 'jump' || e.state === 'airkick' ? 1.3 : 1;
      limb(x, headX - hr * 0.6, headY - hr * 0.1, headX - hr * (0.6 + 1.4 * hk * run), headY + hr * 0.2 + sw, 4, 1.5); // headband tail
      if (h >= 2) limb(x, headX - hr * 0.6, headY + hr * 0.05, headX - hr * (0.6 + 1.1 * hk * run), headY + hr * 0.8 + sw * 0.7, 3, 1.2);
      if (!x.__mono) { // the band itself across the brow: pale ink, vermilion at Seal tier
        x.save(); x.strokeStyle = h === 3 ? INK.verm : INK.pale; x.lineWidth = 2.5;
        x.beginPath(); x.arc(headX, headY, hr - 1.5, Math.PI * 1.05, Math.PI * 1.95); x.stroke(); x.restore();
      }
    }
  },
  hand(x, { hand }) { // hand wraps (gear): pale rings around the fist, a vermilion stripe from Inkstone up
    if (G0(e) === 'red_bracer') { // Bronze-Lock Bracer: a forearm band just behind the fist, vermilion edge
      x.beginPath(); x.arc(hand[0] - 7, hand[1], 5.5, 0, Math.PI * 2); x.fill();
      if (!x.__mono) { x.save(); x.strokeStyle = INK.verm; x.lineWidth = 1.6; x.beginPath(); x.arc(hand[0] - 7, hand[1], 5.5, 0, Math.PI * 2); x.stroke(); x.restore(); }
    }
    const wr = (e.gear || {}).wraps || 0; if (!wr || x.__mono) return;
    x.save(); x.lineWidth = 1.8;
    x.strokeStyle = INK.pale; x.beginPath(); x.arc(hand[0], hand[1], 4.5, 0, Math.PI * 2); x.stroke();
    if (wr >= 2) { x.strokeStyle = INK.verm; x.lineWidth = wr === 3 ? 2.6 : 1.6; x.beginPath(); x.arc(hand[0], hand[1], 7, 0, Math.PI * 2); x.stroke(); }
    x.restore();
  },
});

const goonExtras = (e) => ({
  head(x, { headX, headY, hr }) {
    const tall = e.variant === 1 ? 1.5 : 1;
    x.beginPath(); x.moveTo(headX - hr * 2.7, headY - hr * 0.35); x.lineTo(headX, headY - hr * (1.7 * tall)); x.lineTo(headX + hr * 2.7, headY - hr * 0.35);
    x.quadraticCurveTo(headX, headY - hr * 0.1, headX - hr * 2.7, headY - hr * 0.35); x.fill();
  },
});

const bossExtras = (e, now, mouthOpen, holdingWok) => ({
  body(x, { hx, hy, nx, ny, P }) {
    const bx = (hx + nx) / 2 + 16, by = (hy + ny) / 2 + 6;
    x.beginPath(); x.ellipse(bx, by, 44, 42, 0, 0, Math.PI * 2); x.fill(); // belly
    const prev = x.fillStyle; // apron in heavy ink (lighter value) unless this is a mono pass
    if (!x.__mono) x.fillStyle = INK.heavy;
    x.beginPath(); x.moveTo(bx - 2, by - 30); x.quadraticCurveTo(bx + 30, by - 34, bx + 40, by - 10);
    x.lineTo(bx + 30, hy + 38); x.quadraticCurveTo(bx + 8, hy + 44, bx - 12, hy + 36); x.closePath(); x.fill();
    x.fillStyle = prev;
  },
  head(x, { headX, headY, hr }) {
    limb(x, headX - hr * 0.8, headY - hr * 0.2, headX - hr * 2.2, headY + hr * 2.6 + Math.sin(now * 0.2) * 3, 7, 3); // queue braid
    limb(x, headX + hr * 0.1, headY - hr * 0.45, headX + hr * 0.95, headY - hr * 0.6, 5, 4); // brow
    const prev = x.fillStyle; x.fillStyle = x.__mono ? x.__mouthCol : INK.paper; // mouth = reserved paper
    const open = 2 + mouthOpen * 10;
    x.beginPath(); x.ellipse(headX + hr * 0.55, headY + hr * 0.55, 8, open / 2, 0, 0, Math.PI * 2); x.fill(); // flapping dub mouth
    x.beginPath(); x.arc(headX + hr * 0.5, headY - hr * 0.15, 2.5, 0, Math.PI * 2); x.fill(); // eye
    x.fillRect(headX + hr * 0.2, headY + hr * 0.25, hr * 0.75, 3); // moustache
    x.fillStyle = prev;
  },
  hand(x, { hand }) {
    if (!holdingWok) return;
    x.save(); x.translate(hand[0], hand[1]);
    x.beginPath(); x.ellipse(0, -8, 30, 11, -0.2, 0, Math.PI); x.fill();
    limb(x, -26, -10, -46, -16, 5, 4);
    x.restore();
  },
});

const twinExtras = (e, now) => ({
  body(x, { hx, hy, P }) {
    // short split tunic, then (twin B) a long scarf whipping behind
    x.beginPath(); x.moveTo(hx - 10, hy - 14); x.lineTo(hx + 10, hy - 14); x.lineTo(hx + 15 + Math.sin(P.fl[0]) * 10, hy + 16); x.lineTo(hx - 15 + Math.sin(P.bl[0]) * 10, hy + 16); x.closePath(); x.fill();
  },
  head(x, { headX, headY, hr }) {
    // twin topknots: A = two round buns, B = two spiked buns + a long trailing scarf
    const spike = e.look === 1;
    for (const ox of [-0.65, 0.55]) {
      x.beginPath(); x.arc(headX + hr * ox, headY - hr * 1.05, hr * 0.48, 0, Math.PI * 2); x.fill();
      if (spike) { x.beginPath(); x.moveTo(headX + hr * (ox - 0.3), headY - hr * 1.3); x.lineTo(headX + hr * ox, headY - hr * 2.2); x.lineTo(headX + hr * (ox + 0.3), headY - hr * 1.3); x.closePath(); x.fill(); }
    }
    if (spike) {
      const f = Math.sin(now * 0.4 + 1) * 4;
      limb(x, headX - hr * 0.4, headY + hr * 0.9, headX - hr * 3.6, headY + hr * 0.4 + f, 6, 2);
      limb(x, headX - hr * 0.4, headY + hr * 1.0, headX - hr * 3.0, headY + hr * 1.7 - f, 5, 2);
    } else {
      limb(x, headX - hr * 0.7, headY - hr * 0.2, headX - hr * 2.2, headY + hr * 1.2 + Math.sin(now * 0.3) * 2, 4, 1.5); // ribbon tie
    }
    const prev = x.fillStyle; x.fillStyle = x.__mono ? x.__mouthCol : INK.paper;
    x.fillRect(headX + hr * 0.25, headY - hr * 0.25, hr * 0.6, 2.5); // narrow eye slit
    x.fillStyle = prev;
  },
  hand(x, { hand }) { // three steel needles fanned between the fingers
    for (const a of [-0.25, 0, 0.25]) limb(x, hand[0], hand[1], hand[0] + Math.cos(a) * 22, hand[1] + Math.sin(a) * 22, 2.2, 0.8);
  },
});

// Lady Jade Pipa: long opera robe + water sleeves, phoenix crown with two arching pheasant plumes over a wild
// hair-metal mane, and the amplified pipa (pear-bodied lute) in heavy ink with paper strings.
const pipaExtras = (e, now) => ({
  body(x, { hx, hy, nx, ny, P }) {
    x.beginPath(); x.moveTo(hx - 11, hy - 18); x.lineTo(hx + 11, hy - 18); // robe flares to the boards
    x.quadraticCurveTo(hx + 22, hy + 40, hx + 30 + Math.sin(P.fl[0]) * 10, -1); x.lineTo(hx - 34 + Math.sin(P.bl[0]) * 10, -1);
    x.quadraticCurveTo(hx - 24, hy + 40, hx - 11, hy - 18); x.fill();
    const [a, lift] = P.pipa;
    const cx = (hx + nx) / 2 + 10, cy = (hy + ny) / 2 + 6 - lift;
    x.save(); x.translate(cx, cy); x.rotate(a);
    const prev = x.fillStyle; if (!x.__mono) x.fillStyle = INK.heavy;
    x.beginPath(); x.ellipse(0, 14, 15, 22, 0, 0, Math.PI * 2); x.fill(); // pear body
    x.fillRect(-3.5, -46, 7, 44); x.fillRect(-6, -54, 12, 10); // neck + head
    x.fillStyle = x.__mono ? prev : INK.charred; x.fillRect(-9, -50, 4, 3); x.fillRect(5, -46, 4, 3); x.fillRect(-9, -42, 4, 3); x.fillRect(5, -38, 4, 3); // pegs
    if (!x.__mono) { x.strokeStyle = INK.paper; x.lineWidth = 0.9; for (const o of [-2.4, -0.8, 0.8, 2.4]) { x.beginPath(); x.moveTo(o, -48); x.lineTo(o * 1.6, 30); x.stroke(); } }
    x.fillStyle = prev; x.restore();
  },
  head(x, { headX, headY, hr }) {
    const f = Math.sin(now * 0.3) * 3;
    for (let i = 0; i < 6; i++) { // hair-metal mane: jagged spikes flung back
      const a = -2.2 + i * 0.32, l = hr * (1.6 + (i % 2) * 0.6);
      x.beginPath(); x.moveTo(headX - hr * 0.3, headY - hr * 0.2);
      x.lineTo(headX + Math.cos(a + Math.PI) * l * 0.9 - hr * 0.4, headY + Math.sin(a + Math.PI) * -l * 0.6 + f * 0.3);
      x.lineTo(headX - hr * 0.1, headY + hr * 0.3); x.fill();
    }
    limb(x, headX - hr * 0.7, headY, headX - hr * 2.4, headY + hr * 3.2 + f, 9, 3); // long hair down the back
    x.beginPath(); x.ellipse(headX, headY - hr * 1.05, hr * 1.05, hr * 0.55, 0, Math.PI, 0); x.fill(); // phoenix crown
    for (let i = -1; i <= 1; i++) { x.beginPath(); x.arc(headX + i * hr * 0.6, headY - hr * 1.55, hr * 0.22, 0, Math.PI * 2); x.fill(); }
    x.lineWidth = 2.2; x.strokeStyle = x.fillStyle; // two pheasant plumes arching back
    for (const [o, len] of [[0.2, 7.2], [-0.25, 6.2]]) {
      x.beginPath(); x.moveTo(headX + hr * o, headY - hr * 1.5);
      x.quadraticCurveTo(headX - hr * 1.2, headY - hr * len, headX - hr * len * 0.9, headY - hr * (len * 0.45) + f); x.stroke();
    }
    const prev = x.fillStyle; x.fillStyle = x.__mono ? x.__mouthCol : INK.paper;
    x.fillRect(headX + hr * 0.25, headY - hr * 0.3, hr * 0.6, 2.4); // painted opera eye
    const open = 1.5 + (e.mouthFlap ?? 0) * 6;
    x.beginPath(); x.ellipse(headX + hr * 0.6, headY + hr * 0.5, 4, open / 2, 0, 0, Math.PI * 2); x.fill(); // dub mouth
    x.fillStyle = prev;
  },
  hand(x, { hand, P }) { // water sleeve: a long silk tail from the front hand
    const w = Math.sin(now * 0.2) * 6;
    limb(x, hand[0], hand[1], hand[0] - 18 + w, hand[1] + 46, 10, 4);
  },
});

// Master Thousand-Blades: a fan of crescent blades fanned behind his shoulders (the halo opens wider in phase 2),
// long beard and topknot, wide-sleeved robe, a dao in the front hand.
const masterExtras = (e, now) => ({
  body(x, { hx, hy, nx, ny, P }) {
    const n = 9, spread = 1.2 + P.halo * 1.4, cx = nx - 6, cy = ny + 6;
    for (let i = 0; i < n; i++) { // the halo of blades (drawn behind the torso)
      const a = -Math.PI / 2 - spread / 2 + (spread * i) / (n - 1) - 0.35, L = 46 + P.halo * 20;
      const tx = cx + Math.cos(a) * L, ty = cy + Math.sin(a) * L;
      x.beginPath(); x.moveTo(cx + Math.cos(a + 0.12) * 14, cy + Math.sin(a + 0.12) * 14);
      x.quadraticCurveTo(cx + Math.cos(a + 0.22) * L * 0.8, cy + Math.sin(a + 0.22) * L * 0.8, tx, ty);
      x.quadraticCurveTo(cx + Math.cos(a - 0.05) * L * 0.6, cy + Math.sin(a - 0.05) * L * 0.6, cx + Math.cos(a - 0.1) * 14, cy + Math.sin(a - 0.1) * 14); x.fill();
    }
    x.beginPath(); x.moveTo(hx - 12, hy - 16); x.lineTo(hx + 12, hy - 16); // robe to the knees
    x.lineTo(hx + 22 + Math.sin(P.fl[0]) * 12, hy + 40); x.lineTo(hx - 24 + Math.sin(P.bl[0]) * 12, hy + 40); x.closePath(); x.fill();
  },
  head(x, { headX, headY, hr }) {
    x.beginPath(); x.arc(headX - hr * 0.1, headY - hr * 1.1, hr * 0.5, 0, Math.PI * 2); x.fill(); // topknot
    x.fillRect(headX - hr * 0.6, headY - hr * 1.65, hr * 1.0, 3); // hairpin
    const f = Math.sin(now * 0.22) * 3;
    limb(x, headX + hr * 0.4, headY + hr * 0.5, headX + hr * 0.2 + f, headY + hr * 3.4, 9, 2); // long beard
    limb(x, headX - hr * 0.7, headY - hr * 0.3, headX - hr * 2.6, headY + hr * 0.6 + f, 4, 1.5); // headband tail
    const prev = x.fillStyle; x.fillStyle = x.__mono ? x.__mouthCol : INK.paper;
    x.fillRect(headX + hr * 0.2, headY - hr * 0.3, hr * 0.65, 2.4); // eye
    const open = 1.5 + (e.mouthFlap ?? 0) * 6;
    x.beginPath(); x.ellipse(headX + hr * 0.62, headY + hr * 0.42, 3.5, open / 2, 0, 0, Math.PI * 2); x.fill(); // dub mouth
    x.fillStyle = prev;
  },
  hand(x, { hand, P }) { // dao: broad curved single-edged blade
    x.save(); x.translate(hand[0], hand[1]); x.rotate(P.dao);
    x.fillRect(-2, -3, 12, 6); // guard + grip
    x.beginPath(); x.moveTo(10, -4); x.quadraticCurveTo(46, -10, 70, -2); x.quadraticCurveTo(50, 8, 10, 5); x.closePath(); x.fill();
    x.restore();
  },
});

const meiExtras = (e, now) => ({
  body(x, { hx, hy }) {
    // long robe to the floor (she's on a balcony: we only see her from the rail up, but keep it whole)
    x.beginPath(); x.moveTo(hx - 9, hy - 22); x.lineTo(hx + 9, hy - 22); x.lineTo(hx + 20, hy + 60); x.lineTo(hx - 22, hy + 60); x.closePath(); x.fill();
  },
  head(x, { headX, headY, hr }) {
    x.beginPath(); x.arc(headX - hr * 0.2, headY - hr * 1.05, hr * 0.62, 0, Math.PI * 2); x.fill(); // bun
    limb(x, headX - hr * 0.8, headY - hr * 0.2, headX - hr * 1.5, headY + hr * 3.4, 7, 3); // long hair
    const prev = x.fillStyle;
    if (!x.__mono) x.fillStyle = INK.jade; // the jade ribbon (story accent)
    const f = Math.sin(now * 0.25) * 4;
    limb(x, headX - hr * 0.6, headY - hr * 1.1, headX - hr * 3.2, headY - hr * 0.2 + f, 4, 1.5);
    limb(x, headX - hr * 0.6, headY - hr * 1.0, headX - hr * 2.6, headY + hr * 1.1 - f, 3.5, 1.5);
    x.fillStyle = prev;
  },
});

// Levels 5-12 duelists: costume + weapon per style. Shape and ink only; any paper accent is skipped in mono passes.
const duelExtras = (e, now) => {
  const sty = e.style, paper = (x, f) => { if (x.__mono) return; const p = x.fillStyle; x.fillStyle = INK.paper; f(); x.fillStyle = p; };
  return {
    body(x, { hx, hy, nx, ny, P }) {
      if (sty === 'scars' || sty === 'warden') { // lamellar cuirass (General) / lacquer coat (Warden) over a plated skirt
        x.beginPath(); x.moveTo(nx - 20, ny + 4); x.lineTo(nx + 18, ny + 4); x.lineTo(hx + 16, hy + 2); x.lineTo(hx - 18, hy + 2); x.closePath(); x.fill();
        for (let i = 0; i < 4; i++) x.fillRect(hx - 22 + i * 11, hy - 4, 9, 30 + (i % 2) * 6);
        if (sty === 'scars') paper(x, () => { for (let i = 0; i < 4; i++) x.fillRect(nx - 12 + i * 6, ny + 12 + i * 9, 12, 2); }); // pale scar strokes
        return;
      }
      if (sty === 'blackink') { // floor-length robe that frays into ink at the hem
        x.beginPath(); x.moveTo(nx - 16, ny + 2); x.lineTo(nx + 14, ny + 2); x.lineTo(hx + 30, hy + 74); x.lineTo(hx - 34, hy + 74); x.closePath(); x.fill();
        for (let i = 0; i < 5; i++) { const f = Math.sin(now * 0.2 + i) * 4; x.beginPath(); x.arc(hx - 30 + i * 15, hy + 80 + f, 5, 0, Math.PI * 2); x.fill(); }
        return;
      }
      if (sty === 'bell') { // iron cuirass + plated skirt
        x.beginPath(); x.moveTo(nx - 22, ny + 4); x.lineTo(nx + 20, ny + 4); x.lineTo(hx + 18, hy + 2); x.lineTo(hx - 20, hy + 2); x.closePath(); x.fill();
        for (let i = 0; i < 4; i++) x.fillRect(hx - 24 + i * 12, hy - 4, 10, 26 + (i % 2) * 6);
        return;
      }
      x.beginPath(); x.moveTo(hx - 12, hy - 16); x.lineTo(hx + 12, hy - 16); // robe to the knees
      x.lineTo(hx + 20 + Math.sin(P.fl[0]) * 12, hy + 36); x.lineTo(hx - 22 + Math.sin(P.bl[0]) * 12, hy + 36); x.closePath(); x.fill();
      if (sty === 'gale') { const f = Math.sin(now * 0.4) * 6; limb(x, hx - 8, hy - 10, hx - 50, hy - 2 + f, 4, 1.5); limb(x, hx - 8, hy - 6, hx - 44, hy + 12 - f, 3.5, 1.2); } // sash tails in the gale
      if (sty === 'fang') { const f = Math.sin(now * 0.25) * 5; limb(x, nx - 4, ny + 4, nx - 50, ny + 18 + f, 7, 2); limb(x, nx - 6, ny + 8, nx - 40, ny + 34 - f, 5, 2); } // trailing scarf
    },
    head(x, { headX, headY, hr }) {
      if (sty === 'fang') { x.beginPath(); x.arc(headX - 2, headY - 2, hr * 1.35, Math.PI * 0.9, Math.PI * 2.1); x.lineTo(headX - hr * 2.2, headY + hr * 0.8); x.closePath(); x.fill(); } // hood
      else if (sty === 'wei') {
        x.beginPath(); x.arc(headX - hr * 0.1, headY - hr * 1.1, hr * 0.45, 0, Math.PI * 2); x.fill(); // topknot
        paper(x, () => { x.beginPath(); x.moveTo(headX, headY - hr * 1.3); x.quadraticCurveTo(headX - hr * 1.2, headY - hr * 3.4, headX - hr * 2.4, headY - hr * 2.6); x.quadraticCurveTo(headX - hr * 1.2, headY - hr * 2.0, headX, headY - hr * 1.0); x.fill(); }); // crest feather
      } else if (sty === 'gale') { const f = Math.sin(now * 0.4) * 4; x.fillRect(headX - hr * 1.05, headY - hr * 0.7, hr * 2.1, hr * 0.42); limb(x, headX - hr, headY - hr * 0.5, headX - hr * 3.2, headY - hr * 0.2 + f, 3.5, 1.2); } // storm headband, tails streaming
      else if (sty === 'warden') { x.fillRect(headX - hr * 1.5, headY - hr * 1.25, hr * 3, hr * 0.4); x.fillRect(headX - hr * 0.8, headY - hr * 2.0, hr * 1.6, hr * 0.8); } // official's winged cap
      else if (sty === 'scars') { x.beginPath(); x.arc(headX, headY - hr * 0.3, hr * 1.25, Math.PI, Math.PI * 2); x.fill(); x.fillRect(headX - hr * 0.15, headY - hr * 2.6, hr * 0.3, hr * 1.2); } // helmet + spike
      else if (sty === 'blackink') { // tall crown with two swept horns
        x.beginPath(); x.moveTo(headX - hr * 0.9, headY - hr * 0.9); x.lineTo(headX - hr * 0.5, headY - hr * 2.8); x.lineTo(headX + hr * 0.5, headY - hr * 2.8); x.lineTo(headX + hr * 0.9, headY - hr * 0.9); x.closePath(); x.fill();
        limb(x, headX - hr * 0.5, headY - hr * 2.4, headX - hr * 2.2, headY - hr * 3.6, 3, 1.5); limb(x, headX + hr * 0.5, headY - hr * 2.4, headX + hr * 1.6, headY - hr * 3.8, 3, 1.5);
      }
      else if (sty === 'shen') { x.fillRect(headX - hr * 1.2, headY - hr * 1.5, hr * 2.4, hr * 0.5); x.fillRect(headX - hr * 0.6, headY - hr * 2.1, hr * 1.2, hr * 0.7); } // scholar cap
      else if (sty === 'bell') { x.beginPath(); x.moveTo(headX - hr * 0.7, headY - hr * 2.0); x.lineTo(headX + hr * 0.7, headY - hr * 2.0); x.lineTo(headX + hr * 1.45, headY - hr * 0.1); x.lineTo(headX - hr * 1.45, headY - hr * 0.1); x.closePath(); x.fill(); x.fillRect(headX - 3, headY - hr * 2.6, 6, hr * 0.7); } // bell helmet
    },
    hand(x, { hand, P }) {
      const a = P.fa[1] + 0.25, [hx, hy] = hand, tip = (L) => seg(hx, hy, L, a), butt = seg(hx, hy, 36, a + Math.PI);
      if (sty === 'fang') { // lantern on a short hooked pole
        const [tx, ty] = tip(44); limb(x, butt[0], butt[1], tx, ty, 4, 3);
        x.beginPath(); x.ellipse(tx, ty + 14, 9, 12, 0, 0, Math.PI * 2); x.fill();
        paper(x, () => { x.beginPath(); x.ellipse(tx, ty + 14, 5, 8, 0, 0, Math.PI * 2); x.fill(); });
      } else if (sty === 'wei') { // crane-beak polearm
        const [tx, ty] = tip(96), [bx, by] = seg(hx, hy, 60, a + Math.PI); limb(x, bx, by, tx, ty, 5, 4);
        const [px, py] = seg(tx, ty, 26, a); x.beginPath(); x.moveTo(tx - 6, ty); x.lineTo(px, py); x.lineTo(tx + 6, ty + 4); x.closePath(); x.fill();
      } else if (sty === 'shen') { // the giant brush, bristles dripping
        const [tx, ty] = tip(70); limb(x, butt[0], butt[1], tx, ty, 5, 5);
        const [px, py] = seg(tx, ty, 24, a); limb(x, tx, ty, px, py, 14, 3);
      } else if (sty === 'warden') { // the vault-seal staff: long haft, square stamp head
        const [tx, ty] = tip(80), [bx, by] = seg(hx, hy, 50, a + Math.PI); limb(x, bx, by, tx, ty, 4, 4); x.fillRect(tx - 11, ty - 11, 22, 22);
      } else if (sty === 'scars') { // long dao
        const [tx, ty] = tip(88); limb(x, butt[0] * 0.6 + hx * 0.4, butt[1] * 0.6 + hy * 0.4, tx, ty, 6, 2);
      } else if (sty === 'blackink') { // the great black brush-spear
        const [tx, ty] = tip(104), [bx, by] = seg(hx, hy, 70, a + Math.PI); limb(x, bx, by, tx, ty, 5, 5);
        const [px, py] = seg(tx, ty, 30, a); limb(x, tx, ty, px, py, 16, 2);
      } else if (sty === 'bell') { // bell-clapper hammer
        const [tx, ty] = tip(60); limb(x, butt[0], butt[1], tx, ty, 6, 6);
        x.beginPath(); x.arc(tx, ty, 16, 0, Math.PI * 2); x.fill();
      }
    },
  };
};

// Public: draw one entity. mode: 'normal' | 'flash' (paper body, charred outline) | 'mono' (single colour, for freeze-cut)
export function drawEntity(x, kind, e, now, mode = 'normal', monoCol = INK.paper) {
  const S = { hero: HERO, goon: GOONS, twin: TWIN, meilan: MEI, pipa: PIPA_S, master: MASTER_S, duel: MASTER_S }[kind] || ZHU;
  const P = pose(kind, e, now);
  let extras;
  if (kind === 'hero') extras = heroExtras(now, e);
  else if (kind === 'goon') extras = goonExtras(e);
  else if (kind === 'twin') extras = twinExtras(e, now);
  else if (kind === 'meilan') extras = meiExtras(e, now);
  else if (kind === 'pipa') extras = pipaExtras(e, now);
  else if (kind === 'master') extras = masterExtras(e, now);
  else if (kind === 'duel') extras = duelExtras(e, now);
  else {
    const flap = e.mouthFlap ?? 0;
    const holding = !(e.state === 'rec' && e.lastThrow) && e.state !== 'ko';
    extras = bossExtras(e, now, flap, holding);
  }
  x.save();
  x.scale(e.facing || 1, 1);
  if (kind === 'boss') x.scale(1.3, 1.3); // gatehouse strongman: towers over Shen
  if (kind === 'pipa') x.scale(1.12, 1.12); // the diva: a head taller than Shen
  if (kind === 'master') x.scale(1.15, 1.15);
  if (kind === 'duel') x.scale(...{ bell: [1.32, 1.25], wei: [1.1, 1.18], warden: [1.22, 1.2], scars: [1.24, 1.22], blackink: [1.26, 1.32] }[e.style] || [1.12, 1.12]); // the General is a wall of iron; Wei is all legs
  if (kind === 'goon' && e.heavy) x.scale(1.22, 1.18); // armored heavy (Level 8)
  if (P.rot) { x.translate(0, -30); x.rotate(P.rot); x.translate(0, 30); }
  const base = kind === 'goon' || (kind === 'twin' && e.look === 1) ? INK.thick : INK.charred;
  if (mode === 'flash') {
    // outline pass: same figure, expanded via a slightly larger charred copy
    x.save(); x.fillStyle = INK.charred; x.strokeStyle = INK.charred; x.lineWidth = 7; x.lineJoin = 'round';
    x.__mono = true; x.__mouthCol = INK.charred;
    const fill = x.fill; x.fill = function (...a) { fill.apply(this, a); this.stroke(); }; // fill+stroke = expanded silhouette
    try { figure(x, S, P, kind, e, now, extras); } finally { x.fill = fill; }
    x.restore();
    x.fillStyle = INK.paper; x.__mono = true; x.__mouthCol = INK.charred;
    figure(x, S, P, kind, e, now, extras);
  } else if (mode === 'mono') {
    x.fillStyle = monoCol; x.__mono = true; x.__mouthCol = monoCol === INK.paper ? INK.charred : INK.paper;
    figure(x, S, P, kind, e, now, extras);
  } else {
    x.fillStyle = base; x.__mono = false;
    if (kind === 'goon') { // hat in charred so goons read as "hat" at 1x
      const hx = extras.head; extras.head = (c, a) => { const p = c.fillStyle; c.fillStyle = INK.charred; hx(c, a); c.fillStyle = p; };
    }
    figure(x, S, P, kind, e, now, extras);
  }
  x.__mono = false;
  x.restore();
}

export const SIZES = { hero: HERO, goon: GOONS, boss: ZHU, twin: TWIN, meilan: MEI, pipa: PIPA_S, master: MASTER_S };
export { GOON, BOSS };
