// Floor 5: flying weapons + MASTER THOUSAND-BLADES (Master Thousand-Blades). Mixed into Game.prototype (see bottom of game.js).
// Lesson: read the lane. HIGH blades (vermilion ribbon, head height) fly over a DUCKING hero; LOW blades (ground
// sparks, ankle height) pass under a JUMPING hero. A WHITE blade inside the CLUTCH window can be punched straight
// back. Every blade is telegraphed: a sight line + a lane sound for BLADE.warn frames before it launches.
import { BLADE, MASTER, HERO_TOP, CLUTCH, CFG , scaleHp } from '../config.js';
import { FEINT, GUARD_BREAK } from './phases.js';

const G = CFG.gravity;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export const BladesMixin = {
  heroTop() { return this.player.state === 'duck' || this.player.state === 'sweep' ? HERO_TOP.duck : HERO_TOP.stand; },

  // lane 'high' | 'low'; side +1 = from the right edge (flies left), -1 = from the left edge. opts.x/y/vx/giant override.
  launchBlade(lane, side = 1, opts = {}) {
    const x = opts.x ?? (side > 0 ? this.camX + this.viewW + 40 : this.camX - 40);
    const y = lane === 'high' ? BLADE.highY : BLADE.lowY;
    const vx = opts.vx ?? -side * BLADE.speed;
    const b = { id: this.nextId++, kind: 'blade', lane, x, y, vx, t: 0, warn: opts.warn ?? BLADE.warn, white: !!opts.white,
      giant: !!opts.giant, deflected: false, flash: false, side: Math.sign(x - this.player.x) || side, done: false };
    this.blades.push(b);
    this.emit('bladeWarn', { x, lane, white: b.white, giant: b.giant });
    return b;
  },

  bladeR(b) { return b.giant ? BLADE.giantR : BLADE.r; },
  bladeReaches(b) { const p = this.player, r = this.bladeR(b); return p.y < b.y + r && p.y + this.heroTop() > b.y - r; },
  // the CLUTCH window: a white blade, still incoming, close, and at a height that could reach a standing hero
  bladeInWindow(b) {
    if (!b.white || b.deflected || b.warn > 0) return false;
    const p = this.player, dx = b.x - p.x, r = this.bladeR(b);
    return Math.sign(dx) === -Math.sign(b.vx) && Math.abs(dx) <= CLUTCH.wokWindow && p.y < b.y + r && p.y + HERO_TOP.stand > b.y - r;
  },

  updateBlades() {
    const p = this.player, m = this.master;
    for (const b of this.blades) {
      if (b.warn > 0) { b.warn--; if (b.warn === 0) this.emit('bladeLaunch', { x: b.x, lane: b.lane }); continue; }
      b.t++; b.x += b.vx;
      b.flash = this.bladeInWindow(b);
      if (!b.deflected) {
        const dx = b.x - p.x;
        if (!b.done && Math.abs(dx) < 24 && this.bladeReaches(b)) {
          if (this.bossHurt(b.giant ? 2 : BLADE.dmg, Math.sign(b.vx))) { b.dead = true; continue; }
        }
        if (!b.done && Math.sign(dx) !== b.side && Math.sign(dx) !== 0) { // it crossed Shen without connecting: a clean dodge
          b.done = true;
          const duck = b.lane === 'high' && p.state === 'duck', jump = b.lane === 'low' && p.y > 0;
          if ((duck || jump) && p.hp > 0) {
            this.addScore(BLADE.dodge);
            this.emit('bladeDodge', { x: p.x, y: duck ? 120 : p.y + 150, how: duck ? 'duck' : 'jump' });
          }
        }
      } else {
        for (const e of this.goons) {
          if (!this.hittable(e) || Math.abs(e.x - b.x) > 36) continue;
          e.hp -= 3; this.releaseTicket(e); this.launch(e, Math.sign(b.vx) || 1, 10, 7); e.launchedBy = 'clutch';
          this.addScore(150); this.emit('hit', { x: e.x, y: 100, kind: 'bowl', dir: Math.sign(b.vx), target: 'goon' });
        }
        if (this.masterHittable(m) && Math.abs(b.x - m.x) < 52) {
          b.dead = true;
          this.damageMaster(b.giant ? BLADE.giantDmg : BLADE.deflectDmg, 'blade');
          if (this.masterHittable(m) && m.state !== 'slashWind' && this.setM('stagger')) { m.stagT = b.giant ? MASTER.stagger : 40; m.vx = Math.sign(b.vx) * 3; }
          this.addScore(BLADE.deflectScore); this.setHitstop(b.giant ? 10 : 6); this.addTrauma(b.giant ? 0.8 : 0.5);
          this.stamp('splat', m.x, 150, { small: true });
          this.emit('bladeHit', { x: m.x, y: b.y + 60, giant: b.giant });
        }
        if (this.duel && !b.dead) this.duelBladeHit(b);
      }
      const L = this.span() || { min: this.camX, max: this.camX + this.viewW };
      if (b.x < Math.min(L.min, this.camX) - 140 || b.x > Math.max(L.max, this.camX + this.viewW) + 140) b.dead = true;
    }
    this.blades = this.blades.filter(b => !b.dead);
  },

  clutchBlade(b) { b.deflected = true; b.vx = -b.vx * 1.8; b.done = true; },

  // ---------------------------------------------------------------- boss: MASTER THOUSAND-BLADES
  enterMaster() {
    const A = this.F.arena;
    this.lock = { min: A[0], max: A[1], fit: true };
    const L = this.span();
    this.master = { kind: 'master', id: 'master', x: Math.min(L.max - 140, this.player.x + 380), y: 0, vx: 0, vy: 0, facing: -1,
      hp: scaleHp(MASTER.hp, this.diff), maxHp: scaleHp(MASTER.hp, this.diff), state: 'taunt', t: 0, stagT: 0, recT: 0, attacks: 0, pressure: 0, fired: 0,
      pattern: [], phase2: false, mouthFlap: 0, spoiled: false };
    this.blades = [];
    this.checkpoint = 'boss'; this.cpScore = this.score; this.cpClutch = this.clutchCount;
    this.emit('bossIntro', { boss: 'master', line: 'A thousand blades, kitchen boy. You have two feet and one head!' });
  },

  setM(s) { return this.trans(this.master, s); },
  masterHittable(m = this.master) { return !!m && m.state !== 'ko'; },
  masterFlashing(m = this.master) { return !!m && m.state === 'slashWind' && !m.spoiled && m.t >= MASTER.slashWind - MASTER.slashFlash; },

  updateMaster() {
    const m = this.master; if (!m) return;
    const p = this.player; m.t++;
    const dist = Math.abs(p.x - m.x);
    const face = () => { m.facing = Math.sign(p.x - m.x) || m.facing; };
    const k = this.bossK('master', m);
    switch (m.state) {
      case 'taunt': face(); if (m.t >= MASTER.tauntFrames) { this.setM('idle'); this.emit('tauntEnd', { rude: false }); } break;
      case 'idle': {
        face();
        const [near, far] = MASTER.keepAway;
        if (dist < near) m.x -= m.facing * MASTER.speed; else if (dist > far) m.x += m.facing * MASTER.speed;
        if (m.t >= (m.attacks === 0 ? 24 : dist < 170 ? 14 : 46 * k)) this.masterChoose();
        break;
      }
      case 'volleyWind':
        if (m.t === 1) face();
        if (m.t >= MASTER.volleyWind * k) { this.setM('volley'); m.fired = 0; }
        break;
      case 'volley': {
        const gap = m.phase2 ? MASTER.fanGap : MASTER.volleyGap; // >= jump air time (~40f) so a low -> high pair is always makeable
        if (m.t % gap === 1) {
          face();
          const shot = m.pattern[m.fired];
          if (!shot) { this.setM('rec'); m.recT = 40; break; }
          this.launchBlade(shot.lane, 0, { x: m.x + m.facing * 50, vx: m.facing * BLADE.speed * (m.phase2 ? 1.15 : 1),
            white: shot.white, giant: shot.giant, warn: Math.round(BLADE.warn * (m.phase2 ? 0.8 : 1)) });
          m.fired++;
          if (m.fired >= m.pattern.length) { this.setM('rec'); m.recT = 40; m.attacks++; }
        }
        break;
      }
      case 'slashWind':
        if (m.t === 1) { face(); m.spoiled = false; this.strikeRoll('master', m); }
        if (this.feintDue(m, MASTER.slashWind, MASTER.slashFlash)) { this.setM('rec'); m.recT = FEINT.rec; this.emit('feint', { x: m.x }); break; }
        if (m.t === MASTER.slashWind - MASTER.slashFlash) this.emit('flash', { x: m.x });
        if (m.t >= MASTER.slashWind) { this.setM('slash'); m.attacks++; this.emit('strike', { x: m.x }); this.addTrauma(0.35); }
        break;
      case 'slash':
        if (m.t <= 8) m.x += m.facing * 7;
        if (m.t <= 8 && !m.struck) {
          const dx = (p.x - m.x) * m.facing;
          if (dx > -20 && dx < this.gbReach(m, MASTER.slashReach) && p.y < this.gbY(m, 90)) { m.struck = true; this.bossHurt(MASTER.slashDmg, m.facing); }
        }
        if (m.t >= 12) { const gb = m.gb; m.gb = false; this.setM('rec'); m.recT = 34 + (gb ? GUARD_BREAK.rec : 0); }
        break;
      case 'rec': if (m.t >= m.recT) this.setM('idle'); break;
      case 'stagger': m.x += m.vx; m.vx *= 0.86; if (m.t >= m.stagT) this.setM('idle'); break;
      case 'rise': if (m.t >= 70) { // phase 2 roar: the blade halo opens, then the phase-2 fan (never the empty phase-1 pattern)
        m.pattern = [{ lane: 'high' }, { lane: 'low' }, { lane: 'high' }, { lane: 'low' }, { lane: 'high', white: true, giant: true }]; m.fired = 0;
        this.setM('volleyWind');
      } break;
      case 'ko': m.x += m.vx; m.vx *= 0.95; if (m.y > 0 || m.vy > 0) { m.y += m.vy; m.vy -= G * 0.5; if (m.y < 0) { m.y = 0; m.vy = 0; } } break;
    }
    if (m.state !== 'ko') { const L = this.span(); m.x = clamp(m.x, L.min + 70, L.max - 70); }
  },

  // Phase 1: three-blade volleys of mixed lanes (one white chance); phase 2: the rhythmic fan, high -> low -> giant white.
  masterChoose() {
    const m = this.master, d = Math.abs(this.player.x - m.x), r = this.rng();
    if (d < 170 && r < 0.7) { this.setM('slashWind'); return; }
    if (m.phase2) {
      m.pattern = [{ lane: 'high' }, { lane: 'low' }, { lane: 'high' }, { lane: 'low' }, { lane: 'high', white: true, giant: true }];
    } else {
      const first = r < 0.5 ? 'high' : 'low', other = first === 'high' ? 'low' : 'high';
      m.pattern = [{ lane: first }, { lane: other }, { lane: 'high', white: this.rng() < 0.6 }];
    }
    this.setM(d < 170 ? 'slashWind' : 'volleyWind');
  },

  clutchMaster(m) {
    this.damageMaster(MASTER.clutchDmg + this.clutchBonus(), 'clutch');
    if (!this.masterHittable(m)) return;
    // refused while the phase-2 roar plays (phase lock)
    if (this.setM('stagger')) { m.stagT = MASTER.stagger; m.vx = this.player.facing * 3; }
  },

  hitMaster(mv, kind) {
    if (this.tellHit(this.master, mv, kind)) return;
    const m = this.master, p = this.player;
    if (m.state === 'taunt') {
      if (kind === 'drop') {
        this.rude = true; this.score += 500;
        this.setM('stagger'); m.stagT = 110; m.vx = p.facing * 4;
        this.damageMaster(4, kind);
        this.setHitstop(8); this.addTrauma(0.6);
        this.stamp('seal', m.x, 150);
        this.emit('rude', { x: m.x, y: 220, bonus: 500 });
        this.emit('tauntEnd', { rude: true });
        p.vx = -p.facing * 3; p.vy = Math.max(p.vy, 5);
        return;
      }
      this.setM('idle'); this.emit('tauntEnd', { rude: false });
    }
    if (m.state === 'slashWind' && !this.masterFlashing(m) && !m.spoiled) { m.spoiled = true; this.emit('tooEarly', { x: m.x }); }
    const staggered = m.state === 'stagger';
    this.combo++; if (this.combo % 6 === 0) this.mult = Math.min(9, this.mult + 1);
    this.addScore(mv.score);
    this.damageMaster(mv.dmg * (staggered ? 1.5 : 1), kind);
    // crowd him outside a punish window and he answers with the flash slash
    if (!staggered && this.masterHittable(m) && ['idle', 'rec'].includes(m.state) && ++m.pressure >= MASTER.pressure) {
      m.pressure = 0; m.facing = Math.sign(p.x - m.x) || m.facing; this.setM('slashWind');
    }
    if (kind === 'drop' && this.masterHittable(m) && ['idle', 'volleyWind', 'volley', 'rec'].includes(m.state)) { this.setM('stagger'); m.stagT = 26; m.vx = p.facing * 4; }
    this.setHitstop(mv.hitstop); this.addTrauma(mv.trauma);
    this.emit('hit', { x: m.x - p.facing * 30, y: m.y + 120, kind, dir: p.facing, target: 'boss' });
    if (kind === 'drop') { p.vx = -p.facing * 3; p.vy = Math.max(p.vy, 5); }
  },

  damageMaster(d, kind) {
    const m = this.master; if (!this.masterHittable(m)) return;
    if ((m.sigArmor || 0) > 0 && kind !== 'tell') return;
    m.hp -= d;
    if (m.hp <= 0) { m.hp = 0; this.masterKO(); return; }
    for (const ph of this.phaseCheck('master', m, m.hp / m.maxHp, m.x)) {
      if (!ph.enter) continue;
      m.phase2 = true; this.blades = []; m.lock = null;
      this.setM('rise'); m.lock = 'rise'; m.vx = 0;
      this.addTrauma(0.7);
      this.emit('masterPhase2', { x: m.x });
    }
  },

  masterKO() {
    const m = this.master, p = this.player;
    this.setM('ko'); m.vx = (Math.sign(m.x - p.x) || 1) * 7; m.vy = 7;
    this.blades = [];
    this.bossDown(m.x, 'master');
  },
};
