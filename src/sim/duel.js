// Levels 5-12: eight duelists on one small move set. Mixed into Game.prototype (see bottom of game.js).
// Each boss is a row of data (DUELISTS) over four learnable moves, so the lesson carries from fight to fight:
//   strike  - a flash strike (the white CLUTCH window, DUEL.flash frames before it lands). Feints / guard breaks per phase.
//   sweep   - a low sweep along the floor, inked on the boards for DUEL.sweepWind frames: JUMP it.
//   throw   - thrown projectiles in the blade lanes (lanterns / ink / shockwaves): duck the high, jump the low,
//             CLUTCH a white one straight back at him.
//   rise    - the phase-2 set piece at half HP (locked, can't be staggered), then moves chain with shorter gaps.
// Telegraphs and punish windows are fixed across levels; the difficulty table only moves pace, damage and trick odds.
import { BLADE, CFG, scaleHp } from '../config.js';
import { FEINT, GUARD_BREAK, COUNTER_STANCE, COUNTER_BOSSES } from './phases.js';

const G = CFG.gravity;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export const DUEL = { flash: 18, strikeWind: 40, strikeActive: 10, strikeRec: 34, sweepWind: 30, sweepActive: 10, sweepRec: 36,
  throwWind: 26, throwGap: 50, throwRec: 36, throwWarn: 24, stagger: 100, clutchDmg: 6, deflectDmg: 5, pressure: 5,
  rise: 70, tauntFrames: 200, chain: 0.25 };

// moves: the pool he picks from at range (the strike is also his answer up close). shots: projectiles per throw.
export const DUELISTS = {
  fang: { name: 'SHADOW LANTERN FANG', hp: 64, speed: 3.0, keepAway: [200, 360], reach: 150, lunge: 7, dmg: 2,
    moves: ['throw', 'strike', 'throw'], shots: 2, look: 'lantern', lanes: ['high', 'low'],
    line: 'The lanterns see you, kitchen boy. I am what they cannot see!', phase2: 'THE LANTERNS GO DARK!' },
  wei: { name: 'CRANE-LEG WEI', hp: 72, speed: 2.4, keepAway: [150, 260], reach: 175, lunge: 3, dmg: 2,
    moves: ['sweep', 'strike', 'sweep'], shots: 0, look: null, lanes: [],
    line: 'One leg is all I need. Your two will not save you!', phase2: 'THE CRANE TAKES WING!' },
  shen: { name: 'BRUSHMASTER MO', hp: 72, speed: 2.6, keepAway: [220, 380], reach: 145, lunge: 6, dmg: 2,
    moves: ['throw', 'strike', 'sweep'], shots: 3, look: 'ink', lanes: ['high', 'low', 'high'],
    line: 'Hold still, kitchen boy. I am painting your last page!', phase2: 'THE SCROLLS UNROLL!' },
  bell: { name: 'IRON BELL GENERAL', hp: 78, speed: 1.9, keepAway: [130, 230], reach: 165, lunge: 2, dmg: 3, armor: 0.6,
    moves: ['strike', 'throw', 'strike'], shots: 1, look: 'wave', lanes: ['low'],
    line: 'Strike the bell all you like. Only I decide when it rings!', phase2: 'THE GREAT BELL TOLLS!' },
  // Levels 9-12. Extras on top of the shared moves: swap = odds the other twin is already behind you when a strike starts
  // (a puff of rain first, then the normal wind-up and flash); pressure = plain hits before he answers with a strike;
  // chain = odds a phase-2 recovery rolls straight into the next move; summon = ink shadows (goons) on his last phase.
  gale: { name: 'GALE-FIST TWINS', hp: 80, speed: 3.2, keepAway: [180, 320], reach: 150, lunge: 7, dmg: 2, swap: 0.35,
    moves: ['strike', 'throw', 'sweep'], shots: 2, look: 'gust', lanes: ['high', 'low'],
    line: 'Two fists, one storm. Which of us is behind you, kitchen boy?', phase2: 'THE STORM BREAKS!' },
  warden: { name: 'WARDEN BRONZE-LOCK', hp: 88, speed: 2.0, keepAway: [140, 240], reach: 160, lunge: 3, dmg: 3, armor: 0.7, pressure: 3,
    moves: ['strike', 'throw', 'strike'], shots: 2, look: 'seal', lanes: ['high', 'low'],
    line: 'Nothing leaves this vault without my seal. Least of all you!', phase2: 'THE VAULT DOORS SLAM!' },
  scars: { name: 'GENERAL THOUSAND-SCARS', hp: 88, speed: 2.6, keepAway: [160, 300], reach: 165, lunge: 5, dmg: 2, chain: 0.4,
    moves: ['strike', 'sweep', 'throw'], shots: 2, look: null, lanes: ['low', 'high', 'low'],
    line: 'A thousand fighters gave me a scar each. You will not even give me one!', phase2: 'A THOUSAND SCARS OPEN!' },
  blackink: { name: 'LORD BLACK INK', hp: 100, speed: 2.8, keepAway: [180, 340], reach: 170, lunge: 6, dmg: 2, chain: 0.4, swap: 0.2, swapPhase: 2, summon: 2,
    moves: ['strike', 'throw', 'sweep', 'strike'], shots: 2, look: 'ink', lanes: ['high', 'low', 'high'],
    line: "Your Master's legs, his Seal, his daughter. Now I take the last thing he made: you.", phase2: 'THE INK RISES!' },
};

export const DuelMixin = {
  enterDuel() {
    const A = this.F.arena, key = this.F.boss, def = DUELISTS[key];
    this.lock = { min: A[0], max: A[1], fit: true };
    const L = this.span(), hp = scaleHp(def.hp, this.diff);
    this.duel = { kind: 'duel', id: 'duel', key, style: key, def, x: Math.min(L.max - 140, this.player.x + 380), y: 0, vx: 0, vy: 0,
      facing: -1, hp, maxHp: hp, state: 'taunt', t: 0, stagT: 0, recT: 0, attacks: 0, pressure: 0, fired: 0, pattern: [],
      phase2: false, mouthFlap: 0, spoiled: false };
    this.blades = [];
    this.checkpoint = 'boss'; this.cpScore = this.score; this.cpClutch = this.clutchCount;
    this.emit('bossIntro', { boss: key, line: def.line });
  },

  setD(s) { return this.trans(this.duel, s); },
  duelHittable(d = this.duel) { return !!d && d.state !== 'ko'; },
  duelFlashing(d = this.duel) { return !!d && d.state === 'strikeWind' && !d.spoiled && d.t >= DUEL.strikeWind - DUEL.flash; },

  updateDuel() {
    const d = this.duel; if (!d) return;
    const p = this.player, D = d.def; d.t++;
    const dist = Math.abs(p.x - d.x);
    const face = () => { d.facing = Math.sign(p.x - d.x) || d.facing; };
    const k = this.bossK(d.key, d);
    switch (d.state) {
      case 'taunt': face(); if (d.t >= DUEL.tauntFrames) { this.setD('idle'); this.emit('tauntEnd', { rude: false }); } break;
      case 'idle': {
        face();
        const [near, far] = D.keepAway;
        if (dist < near) d.x -= d.facing * D.speed; else if (dist > far) d.x += d.facing * D.speed;
        if (this.rushTick(d.key, d, true)) { this.setD('counterWind'); break; }
        if (d.t >= (d.attacks === 0 ? 24 : dist < D.reach ? 16 : 44 * k)) this.duelChoose();
        break;
      }
      case 'strikeWind':
        if (d.t === 1) { face(); d.spoiled = false; this.strikeRoll(d.key, d); }
        if (this.feintDue(d, DUEL.strikeWind, DUEL.flash)) { this.setD('rec'); d.recT = FEINT.rec; this.emit('feint', { x: d.x }); break; }
        if (d.t === DUEL.strikeWind - DUEL.flash) this.emit('flash', { x: d.x });
        if (d.t >= DUEL.strikeWind) { this.setD('strike'); d.attacks++; this.emit('strike', { x: d.x }); this.addTrauma(0.35); }
        break;
      case 'strike':
        if (d.t <= DUEL.strikeActive) {
          d.x += d.facing * D.lunge;
          const dx = (p.x - d.x) * d.facing;
          if (!d.struck && dx > -20 && dx < this.gbReach(d, D.reach) && p.y < this.gbY(d, 90)) { d.struck = true; this.bossHurt(D.dmg, d.facing); }
        }
        if (d.t >= DUEL.strikeActive + 2) { const gb = d.gb; d.gb = false; this.setD('rec'); d.recT = DUEL.strikeRec + (gb ? GUARD_BREAK.rec : 0); }
        break;
      case 'sweepWind': if (d.t === 1) face(); if (d.t >= DUEL.sweepWind) { this.setD('sweep'); d.attacks++; this.emit('sweep', { x: d.x }); } break;
      case 'sweep':
        if (d.t <= DUEL.sweepActive) {
          d.x += d.facing * D.lunge * 0.8;
          const dx = (p.x - d.x) * d.facing;
          if (!d.struck && dx > -20 && dx < D.reach + 20 && p.y < 30) { d.struck = true; this.bossHurt(D.dmg, d.facing); }
          if (!d.struck && d.t === DUEL.sweepActive && p.y >= 30 && dx > -20 && dx < D.reach + 20) { this.addScore(BLADE.dodge); this.emit('bladeDodge', { x: p.x, y: p.y + 150, how: 'jump' }); }
        }
        if (d.t >= DUEL.sweepActive + 2) { this.setD('rec'); d.recT = DUEL.sweepRec; }
        break;
      case 'throwWind': if (d.t === 1) face(); if (d.t >= Math.round(DUEL.throwWind * Math.max(0.8, k))) { this.setD('throw'); d.fired = 0; } break;
      case 'throw':
        if (d.t % DUEL.throwGap === 1) { // gap >= jump air time, so a low -> high pair is always makeable
          face();
          const shot = d.pattern[d.fired];
          if (!shot) { this.setD('rec'); d.recT = DUEL.throwRec; break; }
          const b = this.launchBlade(shot.lane, 0, { x: d.x + d.facing * 50, vx: d.facing * BLADE.speed, white: shot.white, warn: DUEL.throwWarn });
          b.look = D.look;
          if (++d.fired >= d.pattern.length) { this.setD('rec'); d.recT = DUEL.throwRec; d.attacks++; }
        }
        break;
      case 'counterWind': {
        const cb = COUNTER_BOSSES[d.key];
        if (d.t === 1) { face(); this.emit('counterWind', { x: d.x, boss: d.key, radius: COUNTER_STANCE.radius, hitY: cb.hitY }); }
        if (d.t >= COUNTER_STANCE.wind) { this.setD('counter'); d.attacks++; this.addTrauma(0.4); this.emit('counterStrike', { x: d.x, boss: d.key, radius: COUNTER_STANCE.radius }); }
        break;
      }
      case 'counter': {
        const cb = COUNTER_BOSSES[d.key];
        if (d.t <= COUNTER_STANCE.active && !d.struck && Math.abs(p.x - d.x) <= COUNTER_STANCE.radius && p.y < cb.hitY) { d.struck = true; this.bossHurt(cb.dmg, Math.sign(p.x - d.x) || d.facing); }
        if (d.t >= COUNTER_STANCE.active + 2) { this.setD('rec'); d.recT = COUNTER_STANCE.rec; }
        break;
      }
      case 'rec':
        if (this.rushTick(d.key, d, true)) { this.setD('counterWind'); break; }
        if (d.t >= d.recT) { if (d.phase2 && this.rng() < (D.chain ?? DUEL.chain)) this.duelChoose(); else this.setD('idle'); }
        break;
      case 'stagger': d.x += d.vx; d.vx *= 0.86; if (d.t >= d.stagT) this.setD('idle'); break;
      case 'rise': if (d.t >= DUEL.rise) this.duelChoose(); break;
      case 'ko': d.x += d.vx; d.vx *= 0.95; if (d.y > 0 || d.vy > 0) { d.y += d.vy; d.vy -= G * 0.5; if (d.y < 0) { d.y = 0; d.vy = 0; } } break;
    }
    if (d.state !== 'ko') { const L = this.span(); d.x = clamp(d.x, L.min + 70, L.max - 70); }
  },

  // Up close he mostly strikes; at range he picks from his move pool. Phase 2 adds one projectile per throw.
  duelChoose() {
    const d = this.duel, D = d.def, dist = Math.abs(this.player.x - d.x);
    if (D.swap && (d.phase || 0) >= (D.swapPhase || 0) && this.rng() < D.swap) { // the other twin / a shadow steps out behind you
      const L = this.span(), p = this.player, side = p.x < d.x ? -1 : 1;
      d.x = clamp(p.x + side * 170, L.min + 70, L.max - 70);
      this.emit('duelSwap', { x: d.x });
      this.setD('strikeWind'); return;
    }
    if (dist < D.reach + 20 && this.rng() < 0.45) { this.setD('strikeWind'); return; }
    let mv = D.moves[Math.floor(this.rng() * D.moves.length)];
    if (mv === 'throw' && !D.shots) mv = 'sweep';
    if (mv === 'sweep' && dist > D.reach + 160) mv = D.shots ? 'throw' : 'strike'; // too far to sweep: close in with the strike's lunge
    if (mv === 'throw') {
      const n = D.shots + (d.phase2 ? 1 : 0), white = this.rng() < 0.6;
      d.pattern = Array.from({ length: n }, (_, i) => ({ lane: D.lanes[(i + (this.rng() < 0.5 ? 1 : 0)) % D.lanes.length] || 'high', white: white && i === n - 1 }));
    }
    this.setD(mv === 'throw' ? 'throwWind' : mv === 'sweep' ? 'sweepWind' : 'strikeWind');
  },

  clutchDuel(d) {
    this.damageDuel(DUEL.clutchDmg + this.clutchBonus(), 'clutch');
    if (!this.duelHittable(d)) return;
    if (this.setD('stagger')) { d.stagT = DUEL.stagger; d.vx = this.player.facing * 3; } // refused during the rise (phase lock)
  },

  // A white projectile punched back: hurts and staggers him (the safe ranged answer).
  duelBladeHit(b) {
    const d = this.duel;
    if (!this.duelHittable(d) || Math.abs(b.x - d.x) > 52) return;
    b.dead = true;
    this.damageDuel(DUEL.deflectDmg, 'blade');
    if (this.duelHittable(d) && d.state !== 'strikeWind' && this.setD('stagger')) { d.stagT = 40; d.vx = Math.sign(b.vx) * 3; }
    this.addScore(BLADE.deflectScore); this.setHitstop(6); this.addTrauma(0.5);
    this.stamp('splat', d.x, 150, { small: true });
    this.emit('bladeHit', { x: d.x, y: b.y + 60 });
  },

  hitDuel(mv, kind) {
    if (this.tellHit(this.duel, mv, kind)) return;
    const d = this.duel, p = this.player;
    if (d.state === 'taunt') {
      if (kind === 'drop') {
        this.rude = true; this.score += 500;
        this.setD('stagger'); d.stagT = 110; d.vx = p.facing * 4;
        this.damageDuel(4, kind);
        this.setHitstop(8); this.addTrauma(0.6);
        this.stamp('seal', d.x, 150);
        this.emit('rude', { x: d.x, y: 220, bonus: 500 });
        this.emit('tauntEnd', { rude: true });
        p.vx = -p.facing * 3; p.vy = Math.max(p.vy, 5);
        return;
      }
      this.setD('idle'); this.emit('tauntEnd', { rude: false });
    }
    if (d.state === 'strikeWind' && !this.duelFlashing(d) && !d.spoiled) { d.spoiled = true; this.emit('tooEarly', { x: d.x }); }
    const staggered = d.state === 'stagger';
    this.combo++; if (this.combo % 6 === 0) this.mult = Math.min(9, this.mult + 1);
    this.addScore(mv.score);
    this.damageDuel(mv.dmg * (staggered ? 1.5 : 1), kind);
    if (!staggered && this.duelHittable(d) && ['idle', 'rec'].includes(d.state) && ++d.pressure >= (d.def.pressure ?? DUEL.pressure)) {
      d.pressure = 0; d.facing = Math.sign(p.x - d.x) || d.facing; this.setD('strikeWind');
    }
    if (kind === 'drop' && this.duelHittable(d) && ['idle', 'throwWind', 'throw', 'rec'].includes(d.state)) { this.setD('stagger'); d.stagT = 26; d.vx = p.facing * 4; }
    this.setHitstop(mv.hitstop); this.addTrauma(mv.trauma);
    this.emit('hit', { x: d.x - p.facing * 30, y: d.y + 120, kind, dir: p.facing, target: 'boss' });
    if (kind === 'drop') { p.vx = -p.facing * 3; p.vy = Math.max(p.vy, 5); }
  },

  // Armor (Iron Bell General): plain hits land at a fraction until a CLUTCH / deflect / drop kick staggers him.
  damageDuel(n, kind) {
    const d = this.duel; if (!this.duelHittable(d)) return;
    if ((d.sigArmor || 0) > 0 && kind !== 'tell') return; // mash armor: no damage
    if (d.def.armor && d.state !== 'stagger' && d.state !== 'sigDizzy' && !['clutch', 'blade', 'drop', 'tell'].includes(kind)) n *= d.def.armor;
    d.hp -= n;
    if (d.hp <= 0) { d.hp = 0; this.duelKO(); return; }
    for (const ph of this.phaseCheck(d.key, d, d.hp / d.maxHp, d.x)) {
      if (ph.summon) this.duelSummon(ph.summon);
      if (!ph.enter) continue;
      d.phase2 = true; this.blades = []; d.lock = null;
      this.setD('rise'); d.lock = 'rise'; d.vx = 0;
      this.addTrauma(0.7);
      this.emit('duelPhase2', { x: d.x, text: d.def.phase2 });
    }
  },

  // Lord Black Ink's last phase: ink shadows (plain goons at this level's stats) step out of the floor on both sides.
  duelSummon(n) {
    for (let i = 0; i < n; i++) { const e = this.spawnGoon({ from: i % 2 ? 'left' : 'right' }); e.ink = true; }
    this.emit('duelSummon', { x: this.duel.x, n });
  },

  duelKO() {
    const d = this.duel, p = this.player;
    this.setD('ko'); d.vx = (Math.sign(d.x - p.x) || 1) * 7; d.vy = 7;
    this.blades = [];
    for (const e of this.goons) if (e.ink && e.hp > 0) { e.hp = 0; this.killGoon(e); } // his shadows go with him
    this.bossDown(d.x, d.key);
  },
};
