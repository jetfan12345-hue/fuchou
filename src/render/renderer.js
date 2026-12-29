import { INK, VIEW, CFG, GOON, GOON_DEAD_T, BOSS, TWINS, PIPA, MASTER, BLADE, MAX_WORLD, GOLD, levelById } from '../config.js';
import { mk, free, rgba, bakePaper, bakeSplat, bakeFeather, bakeSeal, bakeSlash, bakeFeibai, bakeShojiSilhouette, bakeFar, bakeSteam, bakeUnderfloor } from './bake.js';
import { drawMid2, drawStage2, drawCauldron, drawScaffold, drawGourd } from './stage2.js';
import { drawMid3, drawStage3 } from './stage3.js';
import { drawMidBonus, drawStageBonus } from './stageBonus.js';
import { drawMid5, drawStage5 } from './stage5.js';
import { drawMid6, drawStage6, drawMid7, drawStage7, drawMid8, drawStage8, drawMid9, drawStage9 } from './stage6.js';
import { drawMid10, drawStage10, drawMid11, drawStage11, drawMid12, drawStage12, drawMid13, drawStage13 } from './stage10.js';
import { DUEL } from '../sim/duel.js';
import { L1_LAYERS, L2_LAYERS, L3_LAYERS, L4_LAYERS, L5_LAYERS, L6_LAYERS, L7_LAYERS, L8_LAYERS, L9_LAYERS, L10_LAYERS, L11_LAYERS, L12_LAYERS, BONUS_LAYERS, bakeLayers, bakeGlow, bakeShadow, bakeBurst, newTier, tierStep } from './layers.js';
import { drawEntity } from './fighters.js';
import { drawPagoda, drawMid, drawStage, drawBell, drawShoji, drawNear, drawOil, drawWok } from './stage.js';
import { createJudgeFx, judgeEvent, judgeTick, drawJudgeWorld, drawJudgeOverlay } from './judgeFx.js';
// Missing stage art throws under node (tests) and on localhost; a deployed build draws Level 1 art instead of freezing.
const DEV_STAGE_CHECK = typeof window === 'undefined' || ['localhost', '127.0.0.1', ''].includes(globalThis.location?.hostname);

const FAR_W = 1600;
const INK_TOP = 380, INK_BOT = 70, CHUNK = 1024; // ink layer covers heights -70..380 above the floor
const MAX_PARTICLES = 120, BONUS_PARTICLES = 56, MAX_CALLOUTS = 3;
const keep = (a, ok) => { let n = 0; for (const v of a) if (ok(v)) a[n++] = v; a.length = n; }; // in-place, no per-frame arrays
const QUOTE = "Your master's tea is cold! And so is your kung fu!";
const TWIN_QUOTE = 'We are TWO needles! You are only HALF a man!';
const MEI_QUOTE = "Do not die on Floor Two \u2014 my father will never let me hear the end of it!";
const PIPA_QUOTE = 'Bow to the diva, kitchen boy! Your funeral is my encore!';
const MASTER_QUOTE = 'A thousand blades, kitchen boy. You have two feet and one head!';
// Per-floor painting: mid plate, stage geometry, and the far pagoda's height.
export const STAGES = {
  1: { mid: drawMid, stage: drawStage, pagodaH: 250, layers: L1_LAYERS }, // Path 1 depth + light on every stage (layers.js)
  2: { mid: drawMid2, stage: drawStage2, pagodaH: 300, layers: L2_LAYERS },
  3: { mid: drawMid3, stage: drawStage3, pagodaH: 340, layers: L3_LAYERS },
  4: { mid: drawMidBonus, stage: drawStageBonus, pagodaH: 0, layers: BONUS_LAYERS },
  21: { mid: drawMidBonus, stage: drawStageBonus, pagodaH: 0, layers: BONUS_LAYERS },
  22: { mid: drawMidBonus, stage: drawStageBonus, pagodaH: 0, layers: BONUS_LAYERS },
  5: { mid: drawMid5, stage: drawStage5, pagodaH: 0, layers: L4_LAYERS },
  6: { mid: drawMid6, stage: drawStage6, pagodaH: 0, layers: L5_LAYERS },
  7: { mid: drawMid7, stage: drawStage7, pagodaH: 220, layers: L6_LAYERS },
  8: { mid: drawMid8, stage: drawStage8, pagodaH: 0, layers: L7_LAYERS },
  9: { mid: drawMid9, stage: drawStage9, pagodaH: 0, layers: L8_LAYERS },
  10: { mid: drawMid10, stage: drawStage10, pagodaH: 0, layers: L9_LAYERS },
  11: { mid: drawMid11, stage: drawStage11, pagodaH: 0, layers: L10_LAYERS },
  12: { mid: drawMid12, stage: drawStage12, pagodaH: 260, layers: L11_LAYERS },
  13: { mid: drawMid13, stage: drawStage13, pagodaH: 0, layers: L12_LAYERS },
};

export class Renderer {
  constructor(canvas, game, opts = {}) {
    this.c = canvas; this.x = canvas.getContext('2d', { alpha: false });
    this.g = game;
    this.reduced = !!opts.reducedMotion;
    this.safeTop = 0; // css px reserved for the HUD bar
    this.capBottom = 0; // css px: bottom of the DOM caption while it shows (the combo counter stays under it)
    this.safeL = 0; this.safeR = 0; // css px of side safe-area inset (notch / Dynamic Island)
    this.stampCount = 0;
    this.fx = { trails: [], ticks: [], parts: [], ripples: [], callouts: [], slams: [], chords: [], counterRings: [], inks: [], impacts: [], lights: [] };
    this.ts = newTier(globalThis.location?.search || ''); this.lastT = 0; this.tells = 0; this.nearA = 1; // Path 1 tier (layers.js)
    this.glow = bakeGlow(); this.shadowImg = bakeShadow(); this.burstImg = bakeBurst(); this.lay = null; this.layKey = '';
    this.combo = { n: 0, pop: 1, t: 0 };
    this.kickY = 0;
    this.kick = 0; this.time = 0;
    this.judge = createJudgeFx(this.reduced);
    this.bake();
  }

  bake() {
    this.paper = bakePaper();
    this.splats = [1, 2, 3, 4].map(s => bakeSplat(s * 13, 160));
    this.feathers = [bakeFeather(4), bakeFeather(8)];
    this.sealZhu = bakeSeal(128, 'zhu', 5);
    this.sealBai = bakeSeal(128, 'bai', 6, INK.vermOnBlack);
    this.chop = bakeSeal(256, 'bai', 12, INK.verm);
    this.slash = bakeSlash();
    this.feibai = bakeFeibai();
    this.shojiSil = bakeShojiSilhouette();
    this.steam = [bakeSteam(1), bakeSteam(2), bakeSteam(3)];
    this.ink = [];
    for (let i = 0; i < Math.ceil(MAX_WORLD / CHUNK); i++) this.ink.push(mk(CHUNK, INK_TOP + INK_BOT));
    this.pattern = this.x.createPattern(this.paper, 'repeat');
  }

  // opts.groundCss (touch layouts): css px at the bottom reserved for the transparent controls. The feet line
  // sits just above it, the full VIEW.h - VIEW.ground of play height stays above the feet, and a static
  // floor texture fills the band below. Without it (desktop) the old 540-unit view is unchanged.
  resize(cssW, cssH, opts = {}) {
    const wMin = opts.wMin ?? VIEW.wMin, wMax = opts.wMax ?? VIEW.wMax, band = opts.groundCss || 0;
    const above = opts.above ?? (VIEW.h - VIEW.ground); // logical units kept clear above the feet line
    const dpr = Math.min(2, globalThis.devicePixelRatio || 1);
    this.dpr = dpr; this.cssW = cssW; this.cssH = cssH;
    this.c.width = Math.round(cssW * dpr); this.c.height = Math.round(cssH * dpr);
    this.c.style.width = cssW + 'px'; this.c.style.height = cssH + 'px';
    let k = band ? (cssH - band) / above : cssH / VIEW.h, viewW = cssW / k;
    if (viewW < wMin) { k = cssW / wMin; viewW = wMin; }
    if (viewW > wMax) { viewW = wMax; k = cssW / viewW; }
    const viewH = cssH / k;
    this.k = k; this.viewW = viewW; this.viewH = viewH;
    this.gy = band ? viewH - band / k : viewH - VIEW.ground;
    this.g.viewW = viewW;
    free(this.far); free(this.under);
    this.far = bakeFar(FAR_W, viewH, Math.min(k * dpr, 2), this.gy - 60);
    this.under = band ? bakeUnderfloor(viewW, viewH - this.gy, Math.min(k * dpr, 2)) : null;
  }

  get tier() { return this.ts.tier; }

  // css y (from the canvas top) of the fighters' feet line: the touch rings must stay below it
  get feetCss() { return this.gy * this.k; }

  // css px -> logical units (for type sizes that must stay legible on phones)
  px(n) { return n / this.k; }

  // ---------------------------------------------------------------- ink layer
  syncStamps() {
    const st = this.g.stamps;
    if (st.length < this.stampCount) { for (const c of this.ink) c.getContext('2d').clearRect(0, 0, c.width, c.height); this.stampCount = 0; }
    for (let i = this.stampCount; i < st.length; i++) this.applyStamp(st[i]);
    this.stampCount = st.length;
  }
  applyStamp(s) {
    let img, w, h, sy = 1;
    switch (s.kind) {
      case 'splat': img = this.splats[s.v % 4]; w = h = s.small ? 70 : 120; if (s.y < 20) sy = 0.4; break;
      case 'feather': img = this.feathers[s.v % 2]; w = 90; h = 33; break;
      case 'seal': img = this.sealZhu; w = h = 64; this.fx.slams.push({ img, x: s.x, y: s.y, w, life: 10, max: 10, rot: s.rot * 0.3 }); break;
      case 'silhouette': img = this.shojiSil; w = 150; h = 165; break;
      case 'chop': img = this.chop; w = h = 200; this.fx.slams.push({ img, x: s.x, y: s.y + 110, w: 240, life: 18, max: 18, rot: -0.12 }); break;
      default: return;
    }
    const cy = INK_TOP - (s.kind === 'chop' ? s.y + 110 : s.y);
    for (let ci = 0; ci < this.ink.length; ci++) {
      const left = ci * CHUNK;
      if (s.x + w < left || s.x - w > left + CHUNK) continue;
      const x = this.ink[ci].getContext('2d');
      x.save(); x.translate(s.x - left, cy); x.rotate(s.kind === 'silhouette' || s.kind === 'chop' ? (s.kind === 'chop' ? -0.12 : 0) : s.rot); x.scale(1, sy);
      x.globalAlpha = s.kind === 'splat' ? 0.85 : 1;
      x.drawImage(img, -w / 2, -h / 2, w, h);
      x.restore();
    }
  }

  // ---------------------------------------------------------------- FX from sim events
  onEvent(ev) {
    const g = this.g, p = g.player;
    if (this.judge && this.judge.marks) judgeEvent(this.judge, ev, g);
    switch (ev.type) {
      case 'swing': this.trail(p.x + p.facing * 40, p.y + (ev.kind === 'punch' ? 108 : ev.kind === 'sweep' ? 14 : 70), p.facing, ev.kind === 'punch' ? 0.45 : 0.6); break;
      case 'sweep': this.burst(ev.x + ev.dir * 120, 4, 6, 'dust'); break;
      case 'dash': this.trail(p.x, p.y + 70, ev.dir, 0.75); this.burst(ev.x, 4, 5, 'dust'); break;
      case 'dropkick': this.trail(p.x, p.y + 60, p.facing, 0.8); break;
      case 'hit':
        this.fx.ticks.push({ x: ev.x, y: ev.y, life: 9, max: 9, rot: (ev.dir || 1) > 0 ? -0.5 : 0.5, big: ev.kind === 'drop' || ev.kind === 'kick' });
        this.burst(ev.x, ev.y, ev.kind === 'punch' ? 8 : 16, 'drop');
        { // sumi-e brush sparks + directional camera punch; flying side kick / drop kick add a calligraphy impact
          const k = ev.kind, big = k === 'drop' || k === 'airkick', dir = ev.dir || 1;
          this.inkSpark(ev.x, ev.y, dir, big ? 1.25 : k === 'punch' ? 0.65 : 0.9, big);
          if (big) this.impact(ev.x, ev.y, dir);
          this.flashLight(ev.x, ev.y, big || k === 'kick');
          this.kick = dir * (k === 'punch' ? 2 : big ? 4 : k === 'kick' ? 3.5 : 3);
          this.kickY = k === 'sweep' ? 4 : k === 'airpunch' ? -4 : big ? 3 : 1.5;
          this.comboBump();
        }
        break;
      case 'clutch': this.kick = (ev.dir || g.player.facing || 1) * 4; this.burst(ev.x, ev.y, ev.finisher ? 24 : 16, 'drop'); this.callout(ev.finisher ? `CLUTCH ×${ev.chain} FINISHER!` : `CLUTCH ×${g.mult}`, ev.x, ev.y + 110, true); break;
      case 'shoji': this.burst(ev.x, 110, 26, 'scrap'); this.burst(ev.x, 110, 14, 'splinter'); this.callout('SHOJI +150', ev.x, 230, false); break;
      case 'shojiHit': this.burst(ev.x, 100, 6, 'scrap'); break;
      case 'gong': this.fx.ripples.push({ x: ev.x, y: 140, t: 0, max: 70 }); this.callout('GONG! STUN', ev.x, 260, true); break;
      case 'boil': this.burst(ev.x, 110, 10, 'steam'); this.burst(ev.x, 110, 8, 'drop'); this.callout('BOILED! +200', ev.x, 230, false); break;
      case 'rafter': this.burst(ev.x, 300, 6, 'splinter'); break;
      case 'rafterCrash': this.burst(ev.x, 20, 16, 'dust'); this.burst(ev.x, 60, 12, 'drop'); this.callout(ev.hit ? `RAFTER DROP ×${ev.hit}!` : 'RAFTER DROP!', ev.x, 220, true); break;
      case 'scaffold': this.burst((ev.lo + ev.hi) / 2, 20, 18, 'dust'); this.burst((ev.lo + ev.hi) / 2, 40, 10, 'splinter'); this.callout(ev.crushed ? `TIMBER! ×${ev.crushed}` : 'TIMBER!', (ev.lo + ev.hi) / 2, 220, ev.crushed > 0); break;
      case 'heal': this.callout(`TEA GOURD +${ev.amount} HP`, ev.x, 250, false); this.burst(ev.x, 120, 8, 'steam'); break;
      case 'jab': this.fx.ticks.push({ x: ev.x, y: ev.y, life: 5, max: 5, rot: 0, big: false }); break;
      case 'twinStrike': this.burst(ev.x, ev.y - 60, 24, 'drop'); this.callout('TWIN STRIKE! +400', ev.x, ev.y + 60, true, 'seal'); break;
      // goon KO: ink splash + burst; coins fly out of it
      case 'ko': this.flashLight(ev.x, 70, true); this.burst(ev.x, 40, 12, 'drop'); this.inkSpark(ev.x, 60, 1, 1, false); this.inkSpark(ev.x, 60, -1, 1, false); if (ev.last) this.impact(ev.x, 90, 1); break;
      case 'rude': this.callout('RUDE! +500', ev.x, ev.y + 40, true, 'seal'); break;
      case 'wokHit': this.burst(ev.x, ev.y, 18, 'drop'); this.callout('RETURN TO SENDER +300', ev.x, ev.y + 90, false); break;
      case 'oilDodge': this.callout('DODGE +100', ev.x, 190, false); break;
      case 'bossKO': this.burst(ev.x, 120, 30, 'drop'); this.callout('VERMILION SEAL K.O.', ev.x, 330, true, 'seal'); break;
      case 'hurt': this.burst(ev.x, ev.y, 8, 'drop'); this.kick = -(ev.dir || 1) * 3; break;
      case 'land': if (ev.who === 'goon') this.burst(ev.x, 4, 6, 'dust'); break;
      case 'thud': this.burst(ev.x, 4, 8, 'dust'); break;
      case 'jumpkick': this.trail(p.x, p.y + 90, p.facing, 0.7); break;
      case 'jumppunch': this.trail(p.x, p.y + 140, p.facing, 0.55); break;
      case 'shatter': this.burst(ev.x, 70, 14, 'scrap'); this.burst(ev.x, 60, 6, 'splinter'); this.callout(ev.by === 'bowl' ? `STRIKE! +${ev.pts}` : `+${ev.pts}`, ev.x, 200, ev.by === 'bowl'); break;
      case 'shockwave': this.fx.ripples.push({ x: ev.x, y: 100, t: 0, max: 60 }); this.callout(`PORCELAIN SHOCKWAVE +${ev.pts}`, ev.x, 330, true, 'seal'); break;
      case 'frenzy': if (ev.bonus) this.callout('WOK FRENZY · 10s!', g.camX + this.viewW / 2, 330, true, 'seal'); break;
      case 'wardrobeDrop':
        this.burst(ev.x ?? g.player.x, ev.y ?? 120, 18, INK.verm, 6, 4.5);
        this.callout('ULTRA-RARE UNLOCKED! · ' + String(ev.name || '').toUpperCase(), g.camX + this.viewW / 2, 330, true, 'seal');
        break;
      case 'lanternHit': this.burst(ev.x, ev.y + 30, 6, 'scrap'); break;
      case 'lantern': this.burst(ev.x, 20, 18, 'scrap'); this.burst(ev.x, 30, 10, 'drop'); if (!ev.arena) this.callout(ev.hit ? `LANTERN DROP ×${ev.hit}!` : 'LANTERN DROP!', ev.x, 230, ev.hit > 0); break; // stage lanterns: LANTERNS SHATTER already called it
      case 'noteHit': this.burst(ev.x, ev.y, 18, 'drop'); this.callout('ENCORE! +300', ev.x, 260, true); break;
      case 'chord': this.fx.chords.push({ x: ev.x, r: ev.r, t: 0, max: 16 }); break;
      case 'chordBreak': this.burst(ev.x, 300, 26, 'scrap'); this.callout('LANTERNS SHATTER!', ev.x, 330, true, 'seal'); break;
      case 'tellPunish': this.burst(ev.x, 150, 22, 'drop'); this.callout('DIZZY! +150', ev.x, 300, true, 'seal'); break;
      case 'tellMash': this.callout('NOPE!', ev.x, 300, true, 'seal'); break;
      case 'tooEarly': this.callout('TOO EARLY · WAIT FOR THE FLASH', ev.x, 330, false); break;
      case 'phase2': this.burst(ev.x, 260, 30, 'scrap'); this.callout('THE CURTAIN FALLS!', ev.x, 360, true, 'seal'); break;
      case 'bladeDodge': this.callout(ev.how === 'duck' ? 'DUCK! +100' : 'JUMP! +100', ev.x, ev.y + 60, false); break;
      case 'bladeHit': this.burst(ev.x, ev.y, 20, 'drop'); this.callout(ev.giant ? 'THOUSAND-FOLD RETURN! +300' : 'BLADE RETURNED +300', ev.x, ev.y + 120, true, ev.giant ? 'seal' : undefined); break;
      case 'bossPhase':
        this.fx.callouts = this.fx.callouts.filter(c => c.kind !== 'seal');
        this.callout(ev.adds ? 'PHASE ' + ev.phase + ' · ' + ev.adds : 'PHASE ' + ev.phase, ev.x, 360, true, 'seal');
        break;
      case 'counterWind': (this.fx.counterRings ||= []).push({ x: ev.x, r: ev.radius || 130, hitY: ev.hitY || 70, t: 0, max: 30 }); break;
      case 'counterStrike': this.burst(ev.x, 20, 18, 'drop'); this.fx.ripples.push({ x: ev.x, y: 20, t: 0, max: 24 }); break;
      case 'feint': this.callout('FEINT!', ev.x, 300, false); break;
      case 'guardBreak': this.callout('GUARD BREAK!', ev.x, 330, true, 'seal'); break;
      case 'duelPhase2': this.burst(ev.x, 240, 24, 'scrap'); this.callout(ev.text, ev.x, 360, true, 'seal'); break;
      case 'duelSwap': this.burst(ev.x, 160, 14, 'drop'); this.callout('BEHIND YOU!', ev.x, 330, false); break;
      case 'duelSummon': this.burst(ev.x, 200, 26, 'scrap'); this.callout('HIS SHADOWS RISE!', ev.x, 360, true, 'seal'); break;
      case 'masterPhase2': this.burst(ev.x, 240, 24, 'scrap'); this.callout('THE THOUSAND BLADES OPEN!', ev.x, 360, true, 'seal'); break;
      case 'restart': for (const k of Object.keys(this.fx)) this.fx[k] = []; this.kick = 0; this.kickY = 0; this.combo = { n: 0, pop: 1, t: 0 }; break;
    }
  }
  // A fan of tapered brush strokes thrown in the blow's direction (charred ink; one vermilion stroke on big hits).
  inkSpark(x, y, dir, s, big) {
    if (!this.g.toggles.particles) return;
    const n = big ? 6 : 4;
    for (let i = 0; i < n; i++) {
      const a = (dir > 0 ? 0 : Math.PI) + (Math.random() - 0.5) * 1.9;
      this.fx.inks.push({ x, y, a, len: (34 + Math.random() * 40) * s, w: (5 + Math.random() * 4) * s, life: 11, max: 11, verm: big && i === 0 });
    }
    if (this.fx.inks.length > 48) this.fx.inks.splice(0, this.fx.inks.length - 48);
  }
  impact(x, y, dir) { this.fx.impacts.push({ x, y, dir, life: 24, max: 24 }); if (this.fx.impacts.length > 3) this.fx.impacts.shift(); }
  comboBump() { const n = this.g.combo; if (n !== this.combo.n) { this.combo.n = n; this.combo.pop = n >= 2 ? 1.5 : 1; } this.combo.t = 130; }
  flashLight(x, y, big) { this.fx.lights.push({ x, y, big, life: 8, max: 8 }); if (this.fx.lights.length > 4) this.fx.lights.shift(); }
  trail(x, y, dir, scale) { this.fx.trails.push({ x, y, dir, scale, life: 10, max: 10 }); }
  burst(x, y, n, kind) {
    if (!this.g.toggles.particles) return;
    const P = this.fx.parts, busy = this.g.F.bonus, cap = busy ? BONUS_PARTICLES : MAX_PARTICLES;
    if (busy) n = Math.ceil(n * 0.5); // Tea House Smash: half the debris per event, lower live cap
    for (let i = 0; i < n; i++) {
      if (P.length >= cap) P.shift();
      const a = Math.random() * Math.PI * 2, sp = kind === 'dust' ? 1 + Math.random() * 2 : 2 + Math.random() * 6;
      P.push({ x, y, vx: Math.cos(a) * sp * (kind === 'steam' ? 0.5 : 1), vy: Math.abs(Math.sin(a)) * sp * (kind === 'dust' ? 0.4 : 1) + (kind === 'scrap' ? 2 : 0),
        life: 24 + Math.random() * 20, max: 44, kind, rot: Math.random() * 6, vr: (Math.random() - 0.5) * 0.4, size: kind === 'scrap' ? 8 + Math.random() * 10 : 2 + Math.random() * 4 });
    }
  }
  callout(text, x, y, big, style) { // at most 3 on screen: a new one retires the oldest; one seal banner at a time
    if (style === 'seal') this.fx.callouts = this.fx.callouts.filter(c => c.style !== 'seal');
    const C = this.fx.callouts; C.push({ text, x, y, big, style, life: 60, max: 60 }); if (C.length > MAX_CALLOUTS) C.shift();
  }

  tickFx() {
    const f = this.fx;
    for (const t of f.trails) t.life--;
    for (const t of f.ticks) t.life--;
    for (const s of f.slams) s.life--;
    for (const r of f.ripples) r.t++;
    for (const c of f.callouts) { c.life--; c.y += 0.6; }
    for (const p of f.parts) {
      p.life--; p.x += p.vx; p.y += p.vy; p.rot += p.vr;
      if (p.kind === 'scrap') { p.vy -= 0.18; p.vx *= 0.97; p.vy = Math.max(p.vy, -2.2); }
      else if (p.kind === 'dust') { p.vy *= 0.9; p.vx *= 0.92; }
      else if (p.kind === 'steam') { p.vy = 1.6; p.vx *= 0.94; }
      else p.vy -= 0.4;
      if (p.y < 0) { p.y = 0; p.vy = 0; p.vx *= 0.6; }
    }
    keep(f.trails, t => t.life > 0); keep(f.ticks, t => t.life > 0);
    keep(f.slams, s => s.life > 0); keep(f.ripples, r => r.t < r.max);
    keep(f.callouts, c => c.life > 0); keep(f.parts, p => p.life > 0);
    for (const c of f.chords) c.t++; keep(f.chords, c => c.t < c.max);
    if (f.counterRings) { for (const r of f.counterRings) r.t++; keep(f.counterRings, r => r.t < r.max); }
    if (this.judge && this.judge.marks) judgeTick(this.judge, this.g);
    this.kick *= 0.62; if (Math.abs(this.kick) < 0.05) this.kick = 0;
    this.kickY *= 0.68; if (Math.abs(this.kickY) < 0.05) this.kickY = 0;
    for (const s of f.inks) s.life--; keep(f.inks, s => s.life > 0);
    for (const s of f.impacts) s.life--; keep(f.impacts, s => s.life > 0);
    for (const s of f.lights) s.life--; keep(f.lights, s => s.life > 0);
    const cb = this.combo; cb.pop += (1 - cb.pop) * 0.22; if (cb.t > 0) cb.t--;
    if (this.g.combo < cb.n) { cb.n = this.g.combo; cb.t = 0; } // a hit taken breaks the chain
    // drop-kick feibai streak follows the hero
    const p = this.g.player;
    if (p.state === 'drop' && p.t % 2 === 0) this.trail(p.x - p.facing * 10, p.y + 50, p.facing, 0.7);
  }

  // ---------------------------------------------------------------- frame
  draw(now) {
    const g = this.g, x = this.x, d = this.dpr, k = this.k;
    this.time = now;
    const t0 = globalThis.performance?.now() ?? 0, dt = t0 - this.lastT; this.lastT = t0;
    tierStep(this.ts, dt);
    this.syncStamps();
    x.setTransform(d * k, 0, 0, d * k, 0, 0);
    if (g.freeze) { this.drawFreeze(); return; }
    // trauma^2 shake on smooth noise; reduced motion caps it, never removes it
    const tr = g.trauma * g.trauma * (this.reduced ? 0.25 : 1);
    const t = now * 0.05;
    const n1 = Math.sin(t * 2.1) * 0.6 + Math.sin(t * 3.7 + 1.3) * 0.4, n2 = Math.sin(t * 2.6 + 4) * 0.6 + Math.sin(t * 4.3 + 2) * 0.4;
    const rk = this.reduced ? 0.25 : 1;
    const ox = tr * 14 * n1 + this.kick * rk, oy = tr * 10 * n2 + this.kickY * rk, rot = tr * 0.025 * Math.sin(t * 1.9 + 7);
    x.save();
    x.translate(this.viewW / 2 + ox, this.viewH / 2 + oy); x.rotate(rot); x.translate(-this.viewW / 2, -this.viewH / 2);
    this.drawWorld(now);
    x.restore();
    this.drawOverlays(now);
  }

  drawWorld(now) {
    const g = this.g, x = this.x, camX = g.camX, vw = this.viewW, vh = this.viewH, gy = this.gy;
    const pad = 40; // overscan for shake
    if (this.pattern.setTransform && globalThis.DOMMatrix) this.pattern.setTransform(new DOMMatrix().translate(-(camX * 0.3) % 256, 0));
    x.fillStyle = this.pattern; x.fillRect(-pad, -pad, vw + pad * 2, vh + pad * 2);
    let S = STAGES[g.floor];
    if (!S) { // a new level must bring its art: fail loudly in tests / on localhost, fall back to Level 1 art in production
      if (DEV_STAGE_CHECK) throw new Error('no stage renderer for stage id ' + g.floor);
      S = STAGES[1];
    }
    const lay = S.layers ? this.layersFor(S.layers) : null, high = lay && this.tier === 'high';
    this.tells = 0; // telegraph flashes drawn this frame (the near occluder fades out while any is live)
    const fo = -((camX * 0.12) % FAR_W), far = lay?.sky || this.far;
    for (let fx = fo - FAR_W; fx < vw + pad; fx += FAR_W) x.drawImage(far, fx, 0, FAR_W, vh);
    if (this.under) x.drawImage(this.under, 0, gy, vw, vh - gy);
    if (!lay || !lay.plates.length) drawPagoda(x, vw * 0.74 - camX * 0.05, gy - 70, S.pagodaH, rgba(INK.heavy, 0.42));
    else for (const p of lay.plates) {
      if (p.far && !high) continue;
      for (let px = -((camX * p.depth) % p.w) + p.x; px < vw + pad; px += p.w) if (px + p.cw > -pad) x.drawImage(p.c, px, gy + p.y, p.cw, p.h);
    }
    S.mid(x, camX, vw, gy, now); S.stage(x, camX, vw, vh, gy, now, g);
    if (lay?.ceil) x.drawImage(lay.ceil, -pad, -pad, vw + pad * 2, gy * S.layers.ceil.to + pad);
    if (high) this.drawLamps(S.layers, camX, gy, now);
    if (g.bell) drawBell(x, g.bell, camX, gy);
    for (const s of g.scaffolds) if (s.state === 'up') drawScaffold(x, s, camX, gy, now);
    for (const s of g.shoji) if (s.x > camX - 120 && s.x < camX + vw + 120) drawShoji(x, s, camX, gy);
    // persistent ink-stain layer (zero cost once stamped)
    for (let ci = 0; ci < this.ink.length; ci++) {
      const left = ci * CHUNK - camX;
      if (left > vw || left + CHUNK < 0) continue;
      x.drawImage(this.ink[ci], left, gy - INK_TOP);
    }
    for (const s of g.scaffolds) if (s.state !== 'up') drawScaffold(x, s, camX, gy, now);
    if (this.judge && this.judge.marks) drawJudgeWorld(this.judge, this);
    for (const c of g.cauldrons) drawCauldron(x, c, camX, gy, now, this.steam);
    // ground shadows
    x.fillStyle = rgba(INK.heavy, 0.28);
    const shadow = lay // layered stages: a soft baked blob that shrinks and fades with height; else the flat ellipse
      ? (e, w) => { const s = Math.max(0.35, 1 - e.y / 260); x.drawImage(this.shadowImg, e.x - camX - w * 1.3 * s, gy + 4 - 9 * s, w * 2.6 * s, 18 * s); }
      : (e, w) => { const s = Math.max(0.4, 1 - e.y / 300); x.beginPath(); x.ellipse(e.x - camX, gy + 4, w * s, 6 * s, 0, 0, Math.PI * 2); x.fill(); };
    for (const e of g.goons) shadow(e, 30);
    if (g.boss) shadow(g.boss, 60);
    for (const t of g.twins || []) shadow(t, 28);
    if (g.pipa) shadow(g.pipa, 34);
    if (g.master) shadow(g.master, 34);
    if (g.duel) shadow(g.duel, { bell: 46, blackink: 44, scars: 42, warden: 42 }[g.duel.style] || 34);
    shadow(g.player, 26);
    for (const c of g.coins) this.drawGold(c, camX, gy);
    this.drawGuardBreak(g, camX, gy);
    // fighters
    for (const e of g.goons) this.drawGoon(e, now);
    if (g.boss) this.drawBoss(g.boss, now);
    for (const t of g.twins || []) this.drawTwin(t, now);
    if (g.pipa) this.drawPipa(g.pipa, now);
    if (g.master) this.drawMaster(g.master, now);
    if (g.duel) this.drawDuel(g.duel, now);
    this.drawTellFx(g, camX, gy, now);
    for (const o of g.gourds) drawGourd(x, o, camX, gy, now);
    const p = g.player;
    if (!(p.inv > 0 && Math.floor(p.inv / 4) % 2 === 1 && g.mode === 'play')) {
      x.save(); x.translate(p.x - camX, gy - p.y); drawEntity(x, 'hero', p, now); x.restore();
    }
    for (const w of g.woks) {
      if (w.flash) this.tells++; if (w.flash) this.ring(w.x - camX, gy - w.y, 1 - Math.min(1, Math.abs(w.x - p.x) / 150), 46);
      drawWok(x, w, camX, gy, w.flash);
    }
    for (const o of g.oils) drawOil(x, o, camX, gy, now);
    for (const n of g.notes) { if (n.flash) this.tells++; if (n.flash) this.ring(n.x - camX, gy - n.y, 1 - Math.min(1, Math.abs(n.x - p.x) / 150), 34); this.drawNote(n, camX, gy, n.flash ? 'flash' : 'normal'); }
    for (const b of g.blades) {
      if (b.warn > 0) { this.tells++; this.drawSightLine(b, camX, gy); continue; } // a sight line is a telegraph too
      if (b.flash) { this.tells++; this.ring(b.x - camX, gy - b.y, 1 - Math.min(1, Math.abs(b.x - p.x) / 150), b.giant ? 44 : 32); }
      this.drawBlade(b, camX, gy, b.flash ? 'flash' : 'normal');
    }
    this.drawChordWaves(camX, gy);
    this.drawFx(camX, gy);
    if (high) this.drawHitLights(camX, gy);
    drawNear(x, camX, vw, vh, gy);
    this.nearA += ((this.tells ? 0 : 1) - this.nearA) * (this.tells ? 0.5 : 0.12); // fast out on a tell, slow back in
    if (high && lay.near && this.nearA > 0.03) this.drawNearPlate(S.layers.near, lay.near, camX, vw, vh, pad);
  }

  drawNearPlate(n, img, camX, vw, vh, pad) { // out-of-focus foreground occluders sweeping past the lens
    const x = this.x; x.globalAlpha = this.nearA;
    for (const st of n.stalks) for (let px = -((camX * n.depth) % n.w) + st - 13; px < vw + pad; px += n.w) if (px + n.cw > -pad) x.drawImage(img, px, -pad, n.cw, vh + pad * 2);
    x.globalAlpha = 1;
  }

  // Path 1 bakes, keyed by stage + view size (a floor change or resize rebakes once).
  layersFor(L) {
    const key = this.g.floor + ':' + this.far.width + 'x' + this.far.height + ':' + this.k;
    if (this.layKey !== key) {
      if (this.lay) { free(this.lay.sky); free(this.lay.near); free(this.lay.ceil); for (const p of this.lay.plates) free(p.c); }
      this.lay = bakeLayers(L, this.far, Math.min(this.k * this.dpr, 2)); this.layKey = key;
    }
    return this.lay;
  }

  drawLamps(L, camX, gy, now) { // fixed lantern pools, additive, behind the fighters
    const x = this.x, vw = this.viewW;
    x.globalCompositeOperation = 'lighter';
    for (const l of L.lamps(gy, this.g, camX, vw)) {
      const sx = l.x - camX; if (sx < -l.r || sx > vw + l.r) continue;
      x.globalAlpha = 0.8 + 0.2 * Math.sin(now * 0.07 + l.x);
      x.drawImage(this.glow, sx - l.r, l.y - l.r, l.r * 2, l.r * 2);
    }
    x.globalAlpha = 1; x.globalCompositeOperation = 'source-over';
  }

  drawHitLights(camX, gy) { // a short burst at the impact point on every landed hit: paper-white core, vermilion halo
    const x = this.x;
    if (!this.fx.lights.length) return;
    x.globalCompositeOperation = 'lighter';
    for (const l of this.fx.lights) {
      const k = l.life / l.max, r = (l.big ? 150 : 105) * (1.15 - 0.3 * k);
      const q = r * 0.62;
      x.globalAlpha = 0.55 * k; x.drawImage(this.glow, l.x - camX - r, gy - l.y - r, r * 2, r * 2);
      x.globalAlpha = Math.min(1, 1.4 * k); x.drawImage(this.burstImg, l.x - camX - q, gy - l.y - q, q * 2, q * 2);
    }
    x.globalAlpha = 1; x.globalCompositeOperation = 'source-over';
  }

  ring(sx, sy, k, r0) { // contracting ink ring = the mute-testable tell
    const x = this.x;
    x.strokeStyle = INK.charred; x.lineWidth = 3 + k * 3;
    x.beginPath(); x.arc(sx, sy, r0 + (1 - k) * 40, 0, Math.PI * 2); x.stroke();
    x.lineWidth = 1.5; x.beginPath(); x.arc(sx, sy, (r0 + (1 - k) * 40) * 0.82, 0, Math.PI * 2); x.stroke();
  }

  drawGoon(e, now) {
    const g = this.g, x = this.x, sx = e.x - g.camX;
    if (sx < -200 || sx > this.viewW + 200) return;
    const flash = g.goonFlashing(e);
    x.save();
    if (e.state === 'dead') x.globalAlpha = Math.max(0, 1 - e.t / GOON_DEAD_T);
    x.translate(sx, this.gy - e.y);
    if (flash) this.tells++; drawEntity(x, 'goon', e, now, flash ? 'flash' : 'normal');
    x.restore();
    if (e.state === 'windup' && !flash) { // early tell: a vermilion brush "!" grows over the hat + the strike's reach inks the floor
      const pre = g.GN.windup - g.GN.flash, k = Math.min(1, e.t / pre), hgt = 10 + 12 * k, top = this.gy - e.y - 172;
      x.fillStyle = INK.verm; x.fillRect(sx - 3.5, top - 6 - hgt, 7, hgt); x.fillRect(sx - 3.5, top, 7, 7);
      const reach = g.GN.strikeReach * (0.35 + 0.65 * k);
      x.fillStyle = rgba(INK.verm, 0.16 + 0.3 * k); x.fillRect(e.facing > 0 ? sx : sx - reach, this.gy + 1, reach, 4);
    }
    if (flash) this.ring(sx, this.gy - e.y - 90, (e.t - (g.GN.windup - g.GN.flash)) / g.GN.flash, 64);
    if (e.state === 'stunned') this.dizzy(sx, this.gy - e.y - 175, now);
  }

  drawBoss(b, now) {
    const g = this.g, x = this.x, sx = b.x - g.camX;
    if (b.state === 'taunt') {
      const lead = 15; // mouth runs half a beat (~250 ms) behind the subtitle
      const typedEnd = 20 + QUOTE.length * 2;
      const t = b.t - lead;
      b.mouthFlap = t > 20 && t < typedEnd + 18 ? Math.abs(Math.sin(t * 0.55)) : 0;
    } else b.mouthFlap = 0;
    b.lastThrow = g.woks.length > 0;
    const flash = g.bossFlashing(b);
    x.save(); x.translate(sx, this.gy - b.y);
    if (flash) this.tells++; drawEntity(x, 'boss', b, now, flash ? 'flash' : 'normal');
    x.restore();
    if (flash) this.ring(sx, this.gy - 150, (b.t - (BOSS.slamWind - BOSS.slamFlash)) / BOSS.slamFlash, 110);
    if (b.state === 'wokWind' || b.state === 'oilWind') { x.fillStyle = INK.charred; x.fillRect(sx - 4, this.gy - 320, 8, 24); x.fillRect(sx - 4, this.gy - 290, 8, 8); }
    if (b.state === 'stagger') this.dizzy(sx, this.gy - 300, now);
  }

  drawTwin(t, now) {
    const g = this.g, x = this.x, sx = t.x - g.camX;
    const lead = 15, typedEnd = 20 + TWIN_QUOTE.length * 2, tt = t.t - lead;
    t.mouthFlap = t.state === 'taunt' && t.id === 'twinA' && tt > 20 && tt < typedEnd + 18 ? Math.abs(Math.sin(tt * 0.55)) : 0;
    const flash = g.twinFlashing(t);
    x.save();
    if (t.state === 'dead') x.globalAlpha = 0.55;
    x.translate(sx, this.gy - t.y);
    if (flash) this.tells++; drawEntity(x, 'twin', t, now, flash ? 'flash' : 'normal');
    x.restore();
    if (t.state === 'finalWind' && !flash) { x.fillStyle = INK.charred; x.fillRect(sx - 3, this.gy - t.y - 214, 6, 18); x.fillRect(sx - 3, this.gy - t.y - 190, 6, 6); }
    if (flash) this.ring(sx, this.gy - t.y - 100, (t.t - (TWINS.finalWind - TWINS.finalFlash)) / TWINS.finalFlash, 64);
    if (t.state === 'stagger') this.dizzy(sx, this.gy - t.y - 200, now);
  }

  drawPipa(b, now) {
    const g = this.g, x = this.x, sx = b.x - g.camX;
    const lead = 15, typedEnd = 20 + PIPA_QUOTE.length * 2, tt = b.t - lead;
    b.mouthFlap = b.state === 'taunt' && tt > 20 && tt < typedEnd + 18 ? Math.abs(Math.sin(tt * 0.55)) : 0;
    const flash = g.pipaFlashing(b);
    if (b.state === 'chordWind' && !flash) { // red power-chord wind-up: resonance arcs around the raised pipa (declared hazard tell)
      const k = Math.min(1, b.t / (PIPA.chordWind - PIPA.chordFlash));
      x.strokeStyle = rgba(INK.verm, 0.35 + 0.45 * k); x.lineWidth = 3;
      for (let i = 0; i < 3; i++) { const r = 30 + i * 22 + (b.t % 12) * 2; x.beginPath(); x.arc(sx, this.gy - b.y - 250, r, Math.PI * 1.1, Math.PI * 1.9); x.stroke(); }
      x.fillStyle = INK.charred; x.fillRect(sx - 4, this.gy - b.y - 340, 8, 24); x.fillRect(sx - 4, this.gy - b.y - 310, 8, 8);
    }
    if (b.state === 'noteWind') { x.fillStyle = INK.charred; x.fillRect(sx - 3, this.gy - b.y - 300, 6, 16); }
    x.save(); x.translate(sx, this.gy - b.y);
    if (flash) this.tells++; drawEntity(x, 'pipa', b, now, flash ? 'flash' : 'normal');
    x.restore();
    if (flash) this.ring(sx, this.gy - b.y - 160, (b.t - (PIPA.chordWind - PIPA.chordFlash)) / PIPA.chordFlash, 110);
    if (b.state === 'stagger') this.dizzy(sx, this.gy - b.y - 300, now);
  }

  drawMaster(m, now) {
    const g = this.g, x = this.x, sx = m.x - g.camX;
    const lead = 15, typedEnd = 20 + MASTER_QUOTE.length * 2, tt = m.t - lead;
    m.mouthFlap = m.state === 'taunt' && tt > 20 && tt < typedEnd + 18 ? Math.abs(Math.sin(tt * 0.55)) : 0;
    const flash = g.masterFlashing(m);
    if (m.state === 'slashWind' && !flash || m.state === 'volleyWind') { x.fillStyle = INK.charred; x.fillRect(sx - 4, this.gy - m.y - 330, 8, 24); x.fillRect(sx - 4, this.gy - m.y - 300, 8, 8); }
    x.save(); x.translate(sx, this.gy - m.y);
    if (flash) this.tells++; drawEntity(x, 'master', m, now, flash ? 'flash' : 'normal');
    x.restore();
    if (flash) this.ring(sx, this.gy - m.y - 130, (m.t - (MASTER.slashWind - MASTER.slashFlash)) / MASTER.slashFlash, 100);
    if (m.state === 'stagger') this.dizzy(sx, this.gy - m.y - 290, now);
  }

  // Blade telegraph: a dashed sight line along its lane (vermilion = HIGH, duck; charred = LOW, jump) + a lane glyph.
  drawSightLine(b, camX, gy) {
    const x = this.x, sy = gy - b.y, k = 1 - b.warn / BLADE.warn, high = b.lane === 'high';
    const ex = b.x - camX, dir = Math.sign(b.vx) || -1, len = this.viewW * (0.35 + 0.65 * k);
    x.save();
    x.strokeStyle = high ? rgba(INK.verm, 0.45 + 0.4 * k) : rgba(INK.charred, 0.45 + 0.4 * k);
    x.lineWidth = high ? 3 : 2.5; x.setLineDash([14, 10]); x.lineDashOffset = -this.time * 2;
    x.beginPath(); x.moveTo(ex, sy); x.lineTo(ex + dir * len, sy); x.stroke(); x.setLineDash([]);
    const gx = Math.max(28, Math.min(this.viewW - 28, ex + dir * 40));
    x.fillStyle = b.white ? INK.paper : high ? INK.verm : INK.charred; x.strokeStyle = INK.charred; x.lineWidth = 2;
    x.beginPath();
    if (high) { x.moveTo(gx - 12, sy - 26); x.lineTo(gx + 12, sy - 26); x.lineTo(gx, sy - 10); } // down arrow = duck
    else { x.moveTo(gx - 12, sy + 26); x.lineTo(gx + 12, sy + 26); x.lineTo(gx, sy + 10); } // up arrow = jump
    x.closePath(); x.fill(); x.stroke();
    x.restore();
  }

  // Flying weapon. HIGH: spinning shuriken / crescent with a vermilion ribbon trail. LOW: iron saw-disc skimming the
  // deck throwing charred sparks. White blades and anything in the CLUTCH window use the paper-invert tell.
  drawBlade(b, camX, gy, mode, col) {
    const x = this.x, sx = b.x - camX, sy = gy - b.y, dir = Math.sign(b.vx) || 1, R = b.giant ? 30 : 17;
    if (mode !== 'mono') {
      if (b.lane === 'high' && !b.deflected) { // ribbon trail
        x.fillStyle = rgba(INK.verm, 0.55);
        x.beginPath(); x.moveTo(sx, sy - 4);
        for (let i = 1; i <= 6; i++) x.lineTo(sx - dir * i * 14, sy - 4 + Math.sin(b.t * 0.5 + i) * 4 * (i / 6));
        for (let i = 6; i >= 1; i--) x.lineTo(sx - dir * i * 14, sy + 4 + Math.sin(b.t * 0.5 + i) * 4 * (i / 6) - i * 0.4);
        x.closePath(); x.fill();
      } else if (b.lane === 'low') { // sparks off the deck
        x.strokeStyle = INK.charred; x.lineWidth = 2;
        x.beginPath(); for (let i = 0; i < 4; i++) { const a = 0.4 + ((b.t * 7 + i * 13) % 10) / 10; x.moveTo(sx - dir * 6, gy - 2); x.lineTo(sx - dir * (14 + i * 6), gy - 2 - a * 16); } x.stroke();
      } else { x.save(); x.globalAlpha = 0.5; x.translate(sx - dir * 18, sy); x.scale(-dir, 1); x.drawImage(this.feibai, -10, -7, 64, 14); x.restore(); }
    }
    const white = mode === 'flash' || (b.white && mode !== 'mono');
    if (b.look) { this.drawLook(b, sx, sy, gy, mode === 'mono' ? col : white ? INK.paper : INK.charred, white); return; }
    x.save(); x.translate(sx, sy); x.rotate(b.t * (b.lane === 'high' ? 0.45 : 0.6) * -dir);
    x.fillStyle = mode === 'mono' ? col : white ? INK.paper : INK.charred; x.strokeStyle = INK.charred; x.lineWidth = white ? 3 : 0;
    x.beginPath();
    if (b.giant || (b.lane === 'high' && b.white)) { // crescent blade
      x.arc(0, 0, R, -2.4, 2.4); x.arc(R * 0.45, 0, R * 0.78, 2.1, -2.1, true);
    } else if (b.lane === 'high') { // four-point shuriken
      for (let i = 0; i < 8; i++) { const a = (i * Math.PI) / 4, r = i % 2 ? R * 0.32 : R; x.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
    } else { // toothed saw-disc
      for (let i = 0; i < 16; i++) { const a = (i * Math.PI) / 8, r = i % 2 ? R * 0.78 : R; x.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
    }
    x.closePath(); x.fill(); if (white) x.stroke();
    if (b.lane === 'low' && mode !== 'mono') { x.fillStyle = INK.paper; x.beginPath(); x.arc(0, 0, 4, 0, Math.PI * 2); x.fill(); }
    x.restore();
  }

  // Thrown props on Levels 5-8 share the blade lanes and rules: charred = dodge it, paper + outline = CLUTCH it back.
  drawLook(b, sx, sy, gy, fill, white) {
    const x = this.x, dir = Math.sign(b.vx) || 1;
    x.save(); x.fillStyle = fill; x.strokeStyle = INK.charred; x.lineWidth = 3;
    x.beginPath();
    if (b.look === 'lantern') { x.translate(sx, sy); x.rotate(Math.sin(b.t * 0.3) * 0.4); x.ellipse(0, 0, 13, 16, 0, 0, Math.PI * 2); x.fill(); if (white) x.stroke(); x.fillStyle = INK.charred; x.fillRect(-9, -18, 18, 4); x.fillRect(-9, 14, 18, 4); }
    else if (b.look === 'ink') { x.arc(sx, sy, 13, 0, Math.PI * 2); for (let i = 1; i <= 3; i++) x.arc(sx - dir * i * 11, sy + Math.sin(b.t * 0.4 + i) * 3, 7 - i * 1.6, 0, Math.PI * 2); x.fill(); if (white) { x.beginPath(); x.arc(sx, sy, 13, 0, Math.PI * 2); x.stroke(); } }
    else if (b.look === 'gust') { x.translate(sx, sy); x.arc(0, 0, 15, -1.9, 1.9); x.arc(dir * -7, 0, 12, 1.7, -1.7, true); x.fill(); if (white) x.stroke(); x.fillStyle = fill; for (let i = 1; i <= 2; i++) x.fillRect(-dir * (14 + i * 12) - 6, -8 + i * 5, 14, 3); } // a gale crescent with wind streaks
    else if (b.look === 'seal') { x.translate(sx, sy); x.rotate(b.t * 0.25 * dir); x.rect(-12, -12, 24, 24); x.fill(); if (white) x.stroke(); x.fillStyle = white ? INK.charred : INK.pale; x.fillRect(-6, -6, 12, 3); x.fillRect(-6, 2, 12, 3); } // a flung seal stamp, blank face (no lettering)
    else { x.moveTo(sx - 16, gy); x.quadraticCurveTo(sx - dir * 4, gy - 46, sx + 16, gy); x.closePath(); x.fill(); if (white) x.stroke(); } // shockwave crest rolling along the floor
    x.restore();
  }

  // Calligraphy note: a brush-stroke quaver. Charred in flight; paper-invert + ring inside the CLUTCH window.
  drawNote(n, camX, gy, mode, col) {
    const x = this.x, sx = n.x - camX, sy = gy - n.y;
    const dir = Math.sign(n.vx) || 1;
    if (mode !== 'mono') { x.save(); x.globalAlpha = 0.5; x.translate(sx - dir * 16, sy); x.scale(-dir, 1); x.drawImage(this.feibai, -10, -7, 64, 14); x.restore(); }
    const fill = mode === 'flash' ? INK.paper : mode === 'mono' ? col : INK.charred;
    x.save(); x.translate(sx, sy); x.rotate(Math.sin(n.t * 0.15) * 0.25);
    x.fillStyle = fill; x.strokeStyle = INK.charred; x.lineWidth = mode === 'flash' ? 4 : 0;
    x.beginPath(); x.ellipse(-4, 8, 11, 8, -0.45, 0, Math.PI * 2); x.fill(); if (mode === 'flash') x.stroke();
    x.fillRect(5, -20, 4, 28); if (mode === 'flash') x.strokeRect(5, -20, 4, 28);
    x.beginPath(); x.moveTo(9, -20); x.quadraticCurveTo(24, -12, 20, 2); x.quadraticCurveTo(18, -8, 9, -10); x.fill(); if (mode === 'flash') x.stroke();
    if (n.high) { x.beginPath(); x.ellipse(18, 16, 8, 6, -0.45, 0, Math.PI * 2); x.fill(); if (mode === 'flash') x.stroke(); }
    x.restore();
  }

  drawChordWaves(camX, gy) { // the power-chord blast: vermilion arcs out to its reach (declared hazard tell)
    const x = this.x;
    for (const cr of this.fx.counterRings || []) {
      const k = cr.t / cr.max, sx = cr.x - camX, rad = cr.r * (0.45 + 0.55 * k);
      x.save();
      x.strokeStyle = cr.hitY > 100 ? rgba(INK.verm, 0.5 + 0.45 * k) : rgba(INK.charred, 0.55 + 0.4 * k);
      x.lineWidth = 3; x.setLineDash([12, 8]); x.lineDashOffset = -this.time * 2;
      x.beginPath(); x.ellipse(sx, this.gy + 2, rad, Math.max(10, rad * 0.16), 0, 0, Math.PI * 2); x.stroke();
      x.setLineDash([]);
      x.restore();
    }
    for (const c of this.fx.chords) {
      const k = c.t / c.max, sx = c.x - camX;
      for (let i = 0; i < 3; i++) {
        const r = c.r * Math.min(1, k * 1.4 - i * 0.12); if (r <= 0) continue;
        x.strokeStyle = rgba(INK.verm, (1 - k) * (0.9 - i * 0.2)); x.lineWidth = (1 - k) * 12 + 2;
        x.beginPath(); x.ellipse(sx, gy - 90, r, r * 0.7, 0, Math.PI, Math.PI * 2); x.stroke();
      }
    }
  }

  // Signature-tell overlay: ink-glow wind-up ring, the cue mark (wink glint / sneeze puff / hiccup bubble / flex lines),
  // a vermilion "NOW" ring while the punish window is open, cartoon stars on the dizzy payoff.
  drawTellFx(g, camX, gy, now) {
    const s = g.sig; if (!s || !s.active) return;
    const a = s.actor, x = this.x, sx = a.x - camX, top = gy - a.y - (a.kind === 'boss' ? 250 : 215);
    const st = a.state;
    if (st === 'sigTell' || st === 'sigOpen') {
      const k = Math.min(1, s.t / 12);
      x.save();
      x.strokeStyle = rgba(st === 'sigOpen' ? INK.verm : INK.heavy, st === 'sigOpen' ? 0.85 : 0.25 + 0.35 * k);
      x.lineWidth = st === 'sigOpen' ? 6 : 3;
      x.beginPath(); x.ellipse(sx, gy - a.y + 4, 70 + 10 * k, 16 + 3 * k, 0, 0, Math.PI * 2); x.stroke();
      if (st === 'sigOpen') { // window meter: shrinks as the window closes
        const left = Math.max(0, 1 - (s.t - s.openAt) / s.win);
        x.fillStyle = rgba(INK.verm, 0.9); x.fillRect(sx - 40, top - 26, 80 * left, 6);
        x.strokeStyle = rgba(INK.charred, 0.6); x.lineWidth = 1.5; x.strokeRect(sx - 40, top - 26, 80, 6);
      }
      // cue marks: last cue within 22 frames
      const c = s.lastCue;
      if (c && s.t - c.at < 22) {
        const q = (s.t - c.at) / 22, hx = sx + a.facing * 26, hy = top + 34;
        x.globalAlpha = 1 - q * 0.8;
        if (c.cue === 'wink') { // glint star by the eye
          x.strokeStyle = INK.charred; x.lineWidth = 3;
          const r = 8 + 10 * q;
          x.beginPath(); x.moveTo(hx - r, hy); x.lineTo(hx + r, hy); x.moveTo(hx, hy - r); x.lineTo(hx, hy + r); x.stroke();
          x.fillStyle = INK.paper; x.beginPath(); x.arc(hx, hy, 3, 0, 7); x.fill();
        } else if (c.cue === 'sneeze') { // puff cloud
          x.fillStyle = rgba(INK.pale, 0.9);
          for (let i = 0; i < 3; i++) { x.beginPath(); x.arc(hx + a.facing * (14 + i * 14 + q * 20), hy + 10 + i * 4, 9 - i * 2, 0, 7); x.fill(); }
        } else if (c.cue === 'hiccup') { // bubble
          x.strokeStyle = INK.charred; x.lineWidth = 2.5; x.beginPath(); x.arc(hx + a.facing * 10, hy - 6 - q * 26, 7 + q * 5, 0, 7); x.stroke();
        } else if (c.cue === 'flex') { // ringing lines
          x.strokeStyle = INK.charred; x.lineWidth = 3;
          for (const d of [-1, 1]) { x.beginPath(); x.arc(sx, top + 60, 50 + q * 20, d > 0 ? -0.6 : Math.PI - 0.6, d > 0 ? 0.6 : Math.PI + 0.6); x.stroke(); }
        }
        if (c.fake) { x.globalAlpha = 1 - q; x.fillStyle = INK.heavy; x.font = 'bold 22px serif'; x.fillText('?', sx - 6, top - 34); }
        x.globalAlpha = 1;
      }
      x.restore();
    }
    if ((a.sigArmor || 0) > 0) { // ink armor flash after a mash
      const k = Math.min(1, a.sigArmor / 48);
      x.save();
      x.strokeStyle = rgba(INK.charred, 0.35 + 0.5 * k);
      x.lineWidth = 5;
      x.beginPath(); x.ellipse(sx, gy - a.y - 110, 46 + 8 * (1 - k), 78, 0, 0, Math.PI * 2); x.stroke();
      x.strokeStyle = rgba(INK.paper, 0.8 * k);
      x.lineWidth = 2;
      x.beginPath(); x.moveTo(sx - 18, gy - a.y - 150); x.lineTo(sx + 10, gy - a.y - 128); x.stroke();
      x.restore();
    }
    if (st === 'sigDizzy') {
      this.dizzy(sx, top - 10, now);
      x.save(); x.fillStyle = INK.gold;
      for (let i = 0; i < 4; i++) { const an = now * 0.08 + i * Math.PI / 2; this.star(sx + Math.cos(an) * 34, top - 10 + Math.sin(an) * 9, 7); }
      x.restore();
    }
  }
  star(cx, cy, r) {
    const x = this.x; x.beginPath();
    for (let i = 0; i < 10; i++) { const rr = i % 2 ? r * 0.45 : r, an = -Math.PI / 2 + i * Math.PI / 5; x.lineTo(cx + Math.cos(an) * rr, cy + Math.sin(an) * rr); }
    x.closePath(); x.fill();
  }

  dizzy(sx, sy, now) {
    const x = this.x; x.strokeStyle = INK.heavy; x.lineWidth = 2.5;
    for (let i = 0; i < 3; i++) { const a = now * 0.12 + i * 2.1; x.beginPath(); x.arc(sx + Math.cos(a) * 22, sy + Math.sin(a) * 6, 6, a, a + 4.2); x.stroke(); }
  }

  drawFx(camX, gy) {
    const x = this.x, f = this.fx;
    for (const t of f.trails) { // feibai dry-brush trails
      x.save(); x.globalAlpha = (t.life / t.max) * 0.75; x.translate(t.x - camX, gy - t.y); x.scale(t.dir, 1);
      x.drawImage(this.feibai, -150 * t.scale, -18 * t.scale, 190 * t.scale, 40 * t.scale); x.restore();
    }
    for (const r of f.ripples) { // gong: expanding ink rings, screen-wide
      const k = r.t / r.max, sx = r.x - camX, sy = gy - r.y;
      for (let i = 0; i < 3; i++) {
        const rad = (k * 1.3 - i * 0.12) * this.viewW; if (rad <= 0) continue;
        x.strokeStyle = rgba(INK.charred, (1 - k) * (0.8 - i * 0.2)); x.lineWidth = (1 - k) * 14 + 2;
        x.beginPath(); x.ellipse(sx, sy, rad, rad * 0.55, 0, 0, Math.PI * 2); x.stroke();
      }
    }
    for (const p of f.parts) {
      const a = Math.min(1, p.life / 16), sx = p.x - camX, sy = gy - p.y;
      x.globalAlpha = a;
      if (p.kind === 'scrap') { x.save(); x.translate(sx, sy); x.rotate(p.rot); x.fillStyle = INK.paper; x.fillRect(-p.size / 2, -p.size / 3, p.size, p.size * 0.66); x.strokeStyle = INK.heavy; x.lineWidth = 1; x.strokeRect(-p.size / 2, -p.size / 3, p.size, p.size * 0.66); x.restore(); }
      else if (p.kind === 'splinter') { x.save(); x.translate(sx, sy); x.rotate(p.rot); x.fillStyle = INK.charred; x.fillRect(-9, -1.5, 18, 3); x.restore(); }
      else if (p.kind === 'dust') { x.fillStyle = rgba(INK.pale, 0.7); x.beginPath(); x.arc(sx, sy, p.size * 2, 0, Math.PI * 2); x.fill(); }
      else if (p.kind === 'steam') { const s = 30 + (1 - p.life / p.max) * 50; x.globalAlpha = a * 0.8; x.drawImage(this.steam[Math.floor(p.size) % 3], sx - s / 2, sy - s / 2, s, s); }
      else { x.fillStyle = INK.charred; x.beginPath(); x.arc(sx, sy, p.size, 0, Math.PI * 2); x.fill(); }
    }
    x.globalAlpha = 1;
    for (const t of f.ticks) { // vermilion hit-confirm tick (small, not a full seal)
      x.save(); x.globalAlpha = t.life / t.max; x.translate(t.x - camX, gy - t.y); x.rotate(t.rot);
      const w = t.big ? 120 : 80; x.drawImage(this.slash, -w / 2, -w * 0.09, w, w * 0.18); x.restore();
    }
    for (const s of f.slams) { // seal slams in, then lives on in the ink layer
      const k = s.life / s.max, sc = 1 + k * 0.8;
      x.save(); x.globalAlpha = Math.min(1, k * 1.5); x.translate(s.x - camX, gy - s.y); x.rotate(s.rot); x.scale(sc, sc);
      x.drawImage(s.img, -s.w / 2, -s.w / 2, s.w, s.w); x.restore();
    }
    for (const s of f.inks) { // tapered brush strokes: grow out fast, then dry off
      const k = 1 - s.life / s.max, L = s.len * (0.45 + 0.55 * Math.min(1, k * 2.2)), w = s.w * (1 - k * 0.5);
      x.save(); x.globalAlpha = Math.min(1, (s.life / s.max) * 2.2); x.translate(s.x - camX, gy - s.y); x.rotate(-s.a);
      x.fillStyle = s.verm ? INK.verm : INK.charred;
      x.beginPath(); x.moveTo(L * 0.22, -w / 2); x.quadraticCurveTo(L * 0.6, -w * 0.4, L, 0); x.quadraticCurveTo(L * 0.6, w * 0.45, L * 0.22, w / 2);
      x.quadraticCurveTo(L * 0.12, 0, L * 0.22, -w / 2); x.fill(); x.restore();
    }
    for (const s of f.impacts) { // bold ink slash on big hits, flying side kicks and the final KO
      const a = Math.min(1, (s.life / s.max) * 2.5);
      x.save(); x.globalAlpha = a * 0.9; x.translate(s.x - camX, gy - s.y); x.rotate(-0.38 * s.dir); x.drawImage(this.slash, -130, -20, 260, 40); x.restore();
    }
    x.globalAlpha = 1;
    for (const c of f.callouts) this.drawCallout(c, camX, gy);
  }

  drawCallout(c, camX, gy) {
    const x = this.x, a = Math.min(1, c.life / 15);
    const size = this.px(c.big ? 22 : 15);
    x.save(); x.globalAlpha = a;
    x.font = `900 ${size}px Georgia, "Songti SC", serif`; x.textAlign = 'center'; x.textBaseline = 'middle';
    const room = this.viewW - this.px(16); // a long banner shrinks to fit a portrait phone, then stays inside the edges
    let w = x.measureText(c.text).width + size;
    if (w > room) { x.font = '900 ' + Math.floor(size * room / w) + 'px Georgia, "Songti SC", serif'; w = room; }
    const half = w / 2 + this.px(8), sx = Math.max(half, Math.min(this.viewW - half, c.x - camX)), sy = gy - c.y;
    if (c.style === 'seal' || c.big) { // baiwen box: paper letters on vermilion
      x.fillStyle = INK.verm; x.fillRect(sx - w / 2, sy - size * 0.8, w, size * 1.6);
      x.fillStyle = INK.paper; x.fillText(c.text, sx, sy + 1);
    } else {
      x.fillStyle = rgba(INK.paper, 0.85); x.fillRect(sx - w / 2, sy - size * 0.7, w, size * 1.4);
      x.fillStyle = INK.charred; x.fillText(c.text, sx, sy + 1);
    }
    x.restore();
  }

  // ---------------------------------------------------------------- CLUTCH freeze-cut
  drawFreeze() {
    const g = this.g, x = this.x, f = g.freeze, camX = g.camX, gy = this.gy, now = this.time;
    const prog = 1 - f.t / f.max;
    x.fillStyle = INK.charred; x.fillRect(-20, -20, this.viewW + 40, this.viewH + 40);
    x.fillStyle = rgba(INK.paper, 0.12); x.fillRect(-20, gy, this.viewW + 40, 4); // floor line, inverted
    // spotlight: ONLY the hero and the attacker that was answered (bystanders drop out of the cut)
    for (const e of g.freezeCast()) {
      if (e === g.player) continue;
      if (e.kind === 'note') { this.drawNote(e, camX, gy, 'mono', INK.paper); continue; }
      if (e.kind === 'blade') { this.drawBlade(e, camX, gy, 'mono', INK.paper); continue; }
      if (e.kind === 'wok' || e.spin !== undefined && e.deflected !== undefined) { drawWok(x, e, camX, gy, true); continue; }
      const kind = ['boss', 'twin', 'pipa', 'master', 'duel'].includes(e.kind) ? e.kind : 'goon';
      x.save(); x.translate(e.x - camX, gy - e.y); drawEntity(x, kind, e, now, 'mono', INK.paper); x.restore();
    }
    x.save(); x.translate(g.player.x - camX, gy - g.player.y); drawEntity(x, 'hero', g.player, now, 'mono', INK.paper); x.restore();
    // giant crimson calligraphy slash along the impact vector
    const grow = Math.min(1, 0.72 + prog * 1.2), L = this.viewW * 1.25;
    x.save(); x.translate(f.x - camX, gy - f.y); x.rotate(f.angle);
    x.drawImage(this.slash, -L / 2, -L * 0.09, L * grow, L * 0.18);
    x.restore();
    const s = 110; x.save(); x.translate(f.x - camX + 70, gy - f.y - 110); x.rotate(-0.08);
    x.drawImage(this.sealBai, -s / 2, -s / 2, s, s); x.restore();
  }

  // ---------------------------------------------------------------- screen-space overlays
  drawCombo() {
    const cb = this.combo, n = this.g.combo;
    if (n < 2 || cb.t <= 0 || this.g.mode !== 'play') return;
    const x = this.x, a = Math.min(1, cb.t / 20), size = this.px(30), ox = this.px(this.safeL + 14), oy = this.px(Math.max(this.safeTop + 52, (this.capBottom || 0) + 40));
    x.save(); x.globalAlpha = a; x.translate(ox, oy); x.scale(cb.pop, cb.pop);
    x.font = '900 ' + size + 'px Georgia, "Songti SC", serif'; x.textAlign = 'left'; x.textBaseline = 'alphabetic';
    const t = String(n), w = x.measureText(t).width;
    x.lineJoin = 'round'; x.lineWidth = this.px(5); x.strokeStyle = INK.paper; x.strokeText(t, 0, 0); x.fillStyle = INK.charred; x.fillText(t, 0, 0);
    x.font = '900 ' + this.px(13) + 'px Georgia, "Songti SC", serif';
    x.strokeText('HIT', w + this.px(6), 0); x.fillStyle = INK.verm; x.fillText('HIT', w + this.px(6), 0);
    const bw = (w + this.px(70)) * Math.min(1, 0.35 + n / 12); // vermilion brush underline grows with the chain
    x.fillStyle = INK.verm; x.beginPath(); x.moveTo(0, this.px(6)); x.quadraticCurveTo(bw * 0.5, this.px(3), bw, this.px(7)); x.lineTo(0, this.px(10)); x.fill();
    x.restore();
  }

  // Gold pickups: a small cash coin (square hole) or a boat ingot in gold wash with a charred ink outline.
  // Spins edge-on while airborne, blinks for its last GOLD.blink frames. Drawn under the fighters, never over a hit.
  // Guard-break tell: a vermilion brush bar on the floor showing the longer reach, drawn under the fighters.
  drawGuardBreak(g, camX, gy) {
    const x = this.x, live = [g.boss, g.pipa, g.master, ...(g.twins || [])].filter(e => e && e.gb && /Wind$/.test(e.state));
    for (const e of live) {
      const reach = e === g.pipa ? 260 : 220, sx = e.x - camX, a = 0.7 + 0.25 * Math.sin(g.frame * 0.5);
      x.save(); x.globalAlpha = a; x.fillStyle = INK.verm;
      if (e === g.pipa) x.fillRect(sx - reach, gy + 2, reach * 2, 10); else x.fillRect(e.facing > 0 ? sx : sx - reach, gy + 2, reach, 10);
      x.restore();
    }
  }
  drawGold(c, camX, gy) {
    const sx = c.x - camX; if (sx < -30 || sx > this.viewW + 30) return;
    const left = GOLD.life - c.t; if (left < GOLD.blink && Math.floor(left / 6) % 2 === 0) return;
    const x = this.x, sy = gy - c.y - (c.kind === 'ingot' ? 7 : 7);
    x.save(); x.translate(sx, sy);
    if (!c.rest) x.scale(Math.max(0.25, Math.abs(Math.cos(c.t * 0.35))), 1);
    x.lineWidth = 2; x.strokeStyle = INK.charred; x.fillStyle = INK.gold;
    if (c.kind === 'ingot') {
      x.beginPath(); x.moveTo(-13, -5); x.quadraticCurveTo(-9, 1, -7, 6); x.lineTo(7, 6); x.quadraticCurveTo(9, 1, 13, -5);
      x.quadraticCurveTo(0, -1, -13, -5); x.fill(); x.stroke();
      x.fillStyle = INK.goldDeep; x.beginPath(); x.ellipse(0, -4, 5, 3.2, 0, 0, Math.PI * 2); x.fill(); x.stroke();
    } else {
      x.beginPath(); x.arc(0, 0, 7, 0, Math.PI * 2); x.fill(); x.stroke();
      x.fillStyle = INK.paper; x.fillRect(-2.2, -2.2, 4.4, 4.4); x.lineWidth = 1.2; x.strokeRect(-2.2, -2.2, 4.4, 4.4);
    }
    x.restore();
  }

  // Levels 5-8 duelists: '!' over the head on every wind-up, the low sweep inks the floor (JUMP), white flash = CLUTCH.
  drawDuel(d, now) {
    const g = this.g, x = this.x, sx = d.x - g.camX, gy = this.gy;
    const lead = 15, typedEnd = 20 + d.def.line.length * 2, tt = d.t - lead;
    d.mouthFlap = d.state === 'taunt' && tt > 20 && tt < typedEnd + 18 ? Math.abs(Math.sin(tt * 0.55)) : 0;
    const flash = g.duelFlashing(d), top = { bell: 370, blackink: 380, scars: 360, warden: 360 }[d.style] || 330;
    if ((d.state === 'strikeWind' && !flash) || d.state === 'throwWind' || d.state === 'sweepWind') { x.fillStyle = INK.charred; x.fillRect(sx - 4, gy - d.y - top, 8, 24); x.fillRect(sx - 4, gy - d.y - top + 30, 8, 8); }
    if (d.state === 'sweepWind' || (d.state === 'sweep' && d.t <= DUEL.sweepActive)) {
      const k = d.state === 'sweep' ? 1 : Math.min(1, d.t / DUEL.sweepWind), reach = d.def.reach + 20;
      x.fillStyle = rgba(INK.charred, 0.35 + 0.45 * k); x.fillRect(d.facing > 0 ? sx : sx - reach * k, gy + 2, reach * k, 8);
    }
    x.save(); x.translate(sx, gy - d.y);
    if (d.style === 'gale' && !['ko', 'taunt'].includes(d.state) && !flash) { // the other twin, a half-ink echo a step behind
      x.save(); x.globalAlpha = 0.4; x.translate(-d.facing * 64, 0); drawEntity(x, 'duel', { ...d, state: 'idle', t: d.t + 20 }, now, 'normal'); x.restore();
    }
    if (flash) this.tells++; drawEntity(x, 'duel', d, now, flash ? 'flash' : 'normal');
    x.restore();
    if (flash) this.ring(sx, gy - d.y - 130, (d.t - (DUEL.strikeWind - DUEL.flash)) / DUEL.flash, 100);
    if (d.state === 'stagger') this.dizzy(sx, gy - d.y - top + 40, now);
  }

  drawOverlays(now) {
    const g = this.g, b = g.boss;
    this.drawCombo();
    const L = levelById(g.floor), card = (e, quote, dare) => this.drawIntroCard(e, L.boss.toUpperCase(), L.sub + ' · LEVEL ' + L.n + ' BOSS', quote, dare);
    if (b && b.state === 'taunt') card(b, QUOTE, 'PUNCH + KICK HIM MID-TAUNT');
    const tw = g.twins && g.twins[0];
    if (tw && tw.state === 'taunt') card(tw, TWIN_QUOTE, 'PUNCH + KICK THEM MID-TAUNT');
    const pi = g.pipa;
    if (pi && pi.state === 'taunt') card(pi, PIPA_QUOTE, 'PUNCH + KICK HER MID-TAUNT');
    const ms = g.master;
    if (ms && ms.state === 'taunt') card(ms, MASTER_QUOTE, 'PUNCH + KICK HIM MID-TAUNT');
    const du = g.duel;
    if (du && du.state === 'taunt') card(du, du.def.line, du.def.armor ? 'CLUTCH HIS FLASH TO CRACK THE ARMOR' : 'PUNCH + KICK HIM MID-TAUNT');
    if (this.judge && this.judge.marks) drawJudgeOverlay(this.judge, this, this.touchHints);
    const m = g.meilan;
    if (m && m.state === 'show' && m.t < 240) this.drawIntroCard({ t: m.t }, 'MEI-LAN', "THE MASTER'S DAUGHTER · KEEPER OF THE VERMILION SEAL", MEI_QUOTE, null, true);
  }

  drawIntroCard(b, NAME, SUB, QUOTE, dare, ally = false) {
    const x = this.x, top = this.px(this.safeTop + 6), vw = this.viewW;
    const pad = this.px(10), sealS = this.px(64), sl = this.px(this.safeL), sr = this.px(this.safeR);
    const nameSize = this.px(22), subSize = this.px(12), lineSize = this.px(16);
    const typed = Math.max(0, Math.min(QUOTE.length, Math.floor((b.t - 20) / 2)));
    const text = QUOTE.slice(0, typed);
    x.font = `italic 700 ${lineSize}px Georgia, serif`;
    const avail = vw - sl - sr - sealS - pad * 4;
    const lines = [];
    let cur = '';
    for (const word of text.split(' ')) { const tryL = cur ? cur + ' ' + word : word; if (x.measureText(tryL).width > avail && cur) { lines.push(cur); cur = word; } else cur = tryL; }
    if (cur) lines.push(cur);
    const h = Math.max(sealS + pad * 2, nameSize + subSize + pad * 3 + lineSize * 1.3 * Math.max(1, lines.length));
    const slide = Math.min(1, b.t / 10);
    x.save(); x.globalAlpha = slide;
    x.fillStyle = ally ? rgba(INK.paper, 0.94) : rgba(INK.charred, 0.9); x.fillRect(0, top, vw, h);
    x.fillStyle = ally ? INK.jade : INK.charred; x.fillRect(0, top + h, vw, this.px(3));
    // giant red chop stamp slams in
    const sk = 1 + Math.max(0, 1 - b.t / 8) * 0.9;
    x.save(); x.translate(sl + pad + sealS / 2, top + h / 2); x.rotate(-0.06); x.scale(sk, sk); x.drawImage(ally ? this.sealZhu : this.sealBai, -sealS / 2, -sealS / 2, sealS, sealS); x.restore();
    const tx = sl + pad * 2.5 + sealS;
    x.textBaseline = 'top'; x.textAlign = 'left';
    x.fillStyle = ally ? INK.charred : INK.paper; x.font = `900 ${nameSize}px Georgia, "Songti SC", serif`; x.fillText(NAME, tx, top + pad);
    x.fillStyle = ally ? INK.jade : INK.pale; x.font = `700 ${subSize}px Georgia, serif`;
    x.fillText(SUB, tx, top + pad + nameSize + this.px(2), vw - sr - tx - pad);
    x.fillStyle = ally ? INK.thick : INK.paper; x.font = `italic 700 ${lineSize}px Georgia, serif`;
    lines.forEach((l, i) => x.fillText((i === 0 ? '“' : '') + l + (i === lines.length - 1 && typed === QUOTE.length ? '”' : ''), tx, top + pad * 2 + nameSize + subSize + i * lineSize * 1.3));
    x.restore();
    if (dare && b.t > 40 && Math.floor(b.t / 20) % 2 === 0) { // the dare
      const hs = this.px(13), msg = dare;
      x.font = `900 ${hs}px Georgia, serif`; x.textAlign = 'center'; x.textBaseline = 'middle';
      const w = x.measureText(msg).width + hs * 1.2, y = top + h + this.px(22);
      x.fillStyle = rgba(INK.paper, 0.92); x.fillRect(vw / 2 - w / 2, y - hs, w, hs * 2);
      x.fillStyle = INK.charred; x.fillText(msg, vw / 2, y + 1);
    }
  }
}
