// Floor 3 boss: LADY JADE PIPA + the Crimson Opera Stage lanterns. Mixed into Game.prototype (see bottom of game.js).
// Lesson: read the height. LOW notes skim the floor (jump them), HIGH notes fly over a grounded fighter (stay down),
// any note in the CLUTCH window flashes white (punch/kick it back into her). Her red power chord cannot be stuffed:
// back out of its reach or CLUTCH its white flash, which shatters the arena lanterns down on her and leaves her
// staggered for a drop-kick punish. At 50% HP she slashes the painted curtain (phase 2: faster, four-note volleys).
import { PIPA, LANTERN, CLUTCH, CFG , scaleHp } from '../config.js';
import { FEINT, GUARD_BREAK } from './phases.js';

const G = CFG.gravity;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const HERO_H = 140; // hero hurtbox height (feet to crown)

export const PipaMixin = {
  inBoss() { return !!(this.boss || this.twins || this.pipa || this.master || this.duel); },

  makeLanterns(F) {
    const mk = (x, arena) => ({ x, y: arena ? LANTERN.arenaHangY : LANTERN.hangY, vy: 0, state: 'hang', arena, swing: 0, t: 0 });
    return [...F.lanterns.map(x => mk(x, false)), ...F.arenaLanterns.map(x => mk(x, true))];
  },

  enterPipa() {
    const A = this.F.arena;
    this.lock = { min: A[0], max: A[1], fit: true };
    this.pipa = { kind: 'pipa', id: 'pipa', x: Math.min(A[1] - 160, this.player.x + 380), y: 0, vx: 0, vy: 0, facing: -1, hp: scaleHp(PIPA.hp, this.diff), maxHp: scaleHp(PIPA.hp, this.diff),
      state: 'taunt', t: 0, stagT: 0, recT: 0, attacks: 0, pressure: 0, fired: 0, high: false, phase2: false, mouthFlap: 0 };
    this.notes = [];
    this.checkpoint = 'boss'; this.cpScore = this.score; this.cpClutch = this.clutchCount;
    this.emit('bossIntro', { boss: 'pipa', line: 'Bow to the diva, kitchen boy! Your funeral is my encore!' });
  },

  setPi(s) { return this.trans(this.pipa, s); },
  // A poke during the chord's wind-up is swallowed and spoils the counter: wait for the white flash.
  pipaFlashing(b = this.pipa) { return !!b && b.state === 'chordWind' && !b.spoiled && b.t >= PIPA.chordWind - PIPA.chordFlash; },
  pipaHittable(b = this.pipa) { return !!b && b.state !== 'ko' && b.state !== 'slash'; },
  noteInWindow(n) {
    if (n.deflected) return false;
    const p = this.player, dx = n.x - p.x;
    if (Math.sign(dx) !== -Math.sign(n.vx) || Math.abs(dx) > CLUTCH.wokWindow) return false;
    // only a note that can reach the hero is worth a CLUTCH: a high note sailing over a grounded hero is not
    return p.y < n.y + PIPA.noteR && p.y + HERO_H > n.y - PIPA.noteR;
  },

  updatePipa() {
    const b = this.pipa; if (!b) return;
    const p = this.player, A = this.F.arena, L = this.span() || { min: A[0], max: A[1] }; b.t++;
    const dist = Math.abs(p.x - b.x);
    const face = () => { b.facing = Math.sign(p.x - b.x) || b.facing; };
    const k = this.bossK('pipa', b);
    switch (b.state) {
      case 'taunt':
        face();
        if (b.t >= PIPA.tauntFrames) { this.setPi('idle'); this.emit('tauntEnd', { rude: false }); }
        break;
      case 'idle': {
        face();
        const [near, far] = PIPA.keepAway; // a ranged diva: drifts to keep Shen at note range
        if (dist < near) b.x -= b.facing * PIPA.speed; else if (dist > far) b.x += b.facing * PIPA.speed;
        if (b.t >= (b.attacks === 0 ? 24 : dist < 200 ? 16 : 50 * k)) this.pipaChoose();
        break;
      }
      case 'walk': face(); b.x += b.facing * PIPA.speed * 1.5;
        if (dist < 200) this.setPi('chordWind'); else if (b.t > 90) this.setPi('noteWind'); break;
      case 'hop': // back-flip away, then straight into a volley
        b.x += b.vx; b.y += b.vy; b.vy -= G;
        if (b.y <= 0) { b.y = 0; b.vy = 0; this.setPi('noteWind'); }
        break;
      case 'noteWind':
        if (b.t === 1) { face(); b.fired = 0; b.high = this.rng() < 0.5; }
        if (b.t >= PIPA.noteWind * k) this.setPi('volley');
        break;
      case 'volley':
        if (b.t % Math.round(PIPA.noteGap * k) === 1) {
          face();
          const y = b.high ? PIPA.highY : PIPA.lowY;
          const vx = b.facing * PIPA.noteSpeed * (b.phase2 ? 1.2 : 1);
          this.notes.push({ id: this.nextId++, kind: 'note', x: b.x + b.facing * 60, y, baseY: y, vx, t: 0, high: b.high, deflected: false, flash: false });
          this.emit('note', { x: b.x, high: b.high });
          b.high = !b.high; b.fired++;
          if (b.fired >= PIPA.notes + (b.phase2 ? 1 : 0)) { this.setPi('rec'); b.recT = 30; b.attacks++; }
        }
        break;
      case 'chordWind':
        if (b.t === 1) { face(); b.spoiled = false; this.strikeRoll('pipa', b); }
        if (this.feintDue(b, PIPA.chordWind, PIPA.chordFlash)) { this.setPi('rec'); b.recT = FEINT.rec; this.emit('feint', { x: b.x }); break; }
        if (b.t === PIPA.chordWind - PIPA.chordFlash) this.emit('flash', { x: b.x });
        if (b.t >= PIPA.chordWind) {
          this.setPi('chord'); b.attacks++;
          this.addTrauma(0.5);
          const r = this.gbReach(b, PIPA.chordReach);
          this.emit('chord', { x: b.x, r });
          if (dist < r && p.y < this.gbY(b, 220) + (b.gb ? 200 : 0)) this.bossHurt(2, Math.sign(p.x - b.x) || 1);
        }
        break;
      case 'chord': if (b.t >= 12) { const gb = b.gb; b.gb = false; this.setPi('rec'); b.recT = 44 + (gb ? GUARD_BREAK.rec : 0); } break;
      case 'rec': if (b.t >= b.recT) this.setPi('idle'); break;
      case 'stagger': b.x += b.vx; b.vx *= 0.88; if (b.t >= b.stagT) this.setPi('idle'); break;
      case 'slash': // phase 2: she cuts the painted silk curtain in half
        b.x += ((L.min + L.max) / 2 + 120 - b.x) * 0.08;
        if (b.t === 40 && this.curtain) { this.curtain.torn = true; this.curtain.t = 0; this.addTrauma(0.7); this.emit('phase2', { x: b.x }); }
        if (b.t >= PIPA.slashFrames) this.setPi('idle');
        break;
      case 'ko': b.x += b.vx; b.vx *= 0.95; if (b.y > 0 || b.vy > 0) { b.y += b.vy; b.vy -= G * 0.5; if (b.y < 0) { b.y = 0; b.vy = 0; } } break;
    }
    // interrupted mid-hop (phase-2 slash, deflected-note stagger, ...): fall back down instead of hanging in the air
    if (b.state !== 'hop' && b.state !== 'ko' && (b.y > 0 || b.vy !== 0)) { b.y += b.vy; b.vy -= G; if (b.y <= 0) { b.y = 0; b.vy = 0; } }
    if (this.curtain) this.curtain.t++;
    if (b.state !== 'ko') b.x = clamp(b.x, L.min + 80, L.max - 80);
  },

  pipaChoose() {
    const b = this.pipa, d = Math.abs(this.player.x - b.x), r = this.rng();
    if (d < 200) {
      if (r < 0.65) this.setPi('chordWind');
      else { this.setPi('hop'); b.vx = -b.facing * 7; b.vy = 8; b.y = 0.01; }
    } else this.setPi(r < 0.25 ? 'walk' : 'noteWind');
  },

  updateNotes() {
    const p = this.player, b = this.pipa;
    for (const n of this.notes) {
      n.t++; n.x += n.vx; n.y = n.baseY + Math.sin(n.t * 0.15) * 10; // calligraphy arc: a slow brush wave
      n.flash = this.noteInWindow(n);
      if (!n.deflected) {
        const top = n.y + PIPA.noteR, bot = n.y - PIPA.noteR;
        if (Math.abs(n.x - p.x) < 26 && p.y < top && p.y + HERO_H > bot) { if (this.bossHurt(1, Math.sign(n.vx))) n.dead = true; }
      } else if (this.pipaHittable(b) && Math.abs(n.x - b.x) < 50) {
        n.dead = true; this.damagePipa(PIPA.noteDmg, 'note');
        if (this.pipaHittable(b) && b.state !== 'chordWind' && b.state !== 'stagger') { this.setPi('stagger'); b.stagT = 30; b.vx = Math.sign(n.vx) * 2; }
        this.addScore(300); this.setHitstop(6); this.addTrauma(0.5);
        this.emit('noteHit', { x: b.x, y: n.y });
      }
      const L = this.span(); if (L && (n.x < L.min - 100 || n.x > L.max + 100)) n.dead = true;
    }
    this.notes = this.notes.filter(n => !n.dead);
  },

  // CLUTCH answers
  clutchPipa(b) {
    this.damagePipa(PIPA.chordDmg + this.clutchBonus(), 'clutch');
    if (b.state === 'ko') return;
    if (b.state !== 'slash') { this.setPi('stagger'); b.stagT = PIPA.chordStagger; b.vx = this.player.facing * 3; }
    let i = 0;
    for (const l of this.lanterns) if (l.arena && l.state === 'hang') this.knockLantern(l, 'chord', i++ * 5);
    this.emit('chordBreak', { x: b.x });
  },
  clutchNote(n) { n.deflected = true; n.vx = -n.vx * 1.8; n.baseY = Math.max(60, Math.min(150, n.baseY)); },

  hitPipa(m, kind) {
    if (this.tellHit(this.pipa, m, kind)) return;
    const b = this.pipa, p = this.player;
    if (b.state === 'taunt') {
      if (kind === 'drop') {
        this.rude = true; this.score += 500;
        this.setPi('stagger'); b.stagT = 110; b.vx = p.facing * 4;
        this.damagePipa(4, kind);
        this.setHitstop(8); this.addTrauma(0.6);
        this.stamp('seal', b.x, 150);
        this.emit('rude', { x: b.x, y: 220, bonus: 500 });
        this.emit('tauntEnd', { rude: true });
        p.vx = -p.facing * 3; p.vy = Math.max(p.vy, 5);
        return;
      }
      this.setPi('idle'); this.emit('tauntEnd', { rude: false });
    }
    if (b.state === 'chordWind' && !this.pipaFlashing(b) && !b.spoiled) { b.spoiled = true; this.emit('tooEarly', { x: b.x }); }
    const staggered = b.state === 'stagger';
    const dmg = m.dmg * (staggered ? 1.5 : 1);
    this.combo++; if (this.combo % 6 === 0) this.mult = Math.min(9, this.mult + 1);
    this.addScore(m.score);
    this.damagePipa(dmg, kind);
    // crowd her outside a punish window and she answers, mostly with the armored power chord, else a back-flip out of reach
    if (!staggered && this.pipaHittable(b) && ['idle', 'walk', 'rec'].includes(b.state) && ++b.pressure >= PIPA.pressure) {
      b.pressure = 0; b.facing = Math.sign(p.x - b.x) || b.facing;
      if (this.rng() < 0.7) this.setPi('chordWind');
      else { this.setPi('hop'); b.vx = -b.facing * 8; b.vy = 8.5; b.y = 0.01; this.emit('hop', { x: b.x }); }
    }
    // a drop kick knocks her off a volley, never off the power chord (that one must be answered)
    if (kind === 'drop' && this.pipaHittable(b) && ['idle', 'walk', 'noteWind', 'volley', 'rec'].includes(b.state)) { this.setPi('stagger'); b.stagT = 26; b.vx = p.facing * 4; }
    this.setHitstop(m.hitstop); this.addTrauma(m.trauma);
    this.emit('hit', { x: b.x - p.facing * 30, y: b.y + 120, kind, dir: p.facing, target: 'boss' });
    if (kind === 'drop') { p.vx = -p.facing * 3; p.vy = Math.max(p.vy, 5); }
  },

  damagePipa(d, kind) {
    const b = this.pipa; if (!this.pipaHittable(b)) return;
    if ((b.sigArmor || 0) > 0 && kind !== 'tell') return;
    b.hp -= d;
    if (b.hp <= 0) { b.hp = 0; this.pipaKO(); return; }
    for (const ph of this.phaseCheck('pipa', b, b.hp / b.maxHp, b.x)) {
      if (!ph.enter) continue;
      b.phase2 = true; this.notes = []; b.lock = null;
      this.setPi('slash'); b.lock = 'slash'; b.vx = 0;
      this.emit('slashStart', { x: b.x });
    }
  },

  pipaKO() {
    const b = this.pipa, p = this.player;
    this.setPi('ko'); b.vx = (Math.sign(b.x - p.x) || 1) * 7; b.vy = 7;
    this.notes = [];
    this.bossDown(b.x, 'pipa');
  },

  // ---------------------------------------------------------------- stage lanterns
  knockLantern(l, by, delay = 0) {
    if (l.state !== 'hang') return false;
    l.state = 'fall'; l.vy = 0; l.t = -delay; l.by = by;
    this.addScore(50);
    this.emit('lanternHit', { x: l.x, y: l.y, by });
    return true;
  },
  // a player attack whose hitbox reaches lantern height knocks the lantern in front of Shen loose
  lanternAttack(m, y0, y1) {
    const p = this.player;
    for (const l of this.lanterns) {
      if (l.state !== 'hang' || l.arena) continue;
      if (Math.abs(l.x - (p.x + p.facing * 45)) < LANTERN.reach + 10 && y1 > l.y && y0 < l.y + 56) this.knockLantern(l, 'player');
    }
  },
  lanternTouch(e) { // a launched goon flying through a lantern
    for (const l of this.lanterns) if (l.state === 'hang' && !l.arena && Math.abs(l.x - e.x) < 40 && e.y + 140 > l.y) this.knockLantern(l, 'goon');
  },
  updateLanterns() {
    for (const l of this.lanterns) {
      if (l.swing > 0) l.swing--;
      if (l.state !== 'fall') continue;
      l.t++; if (l.t <= 0) continue;
      l.vy -= LANTERN.fallG; l.y += l.vy;
      if (l.y > 0) continue;
      l.y = 0; l.state = 'down';
      let hit = 0;
      for (const e of this.goons) {
        if (!this.hittable(e) || Math.abs(e.x - l.x) > LANTERN.crashR) continue;
        e.hp -= LANTERN.crashDmg; hit++; this.releaseTicket(e);
        if (e.hp <= 0) this.killGoon(e); else { this.setG(e, 'stunned'); e.stunT = LANTERN.stun; }
      }
      const b = this.pipa;
      if (this.pipaHittable(b) && Math.abs(b.x - l.x) < LANTERN.crashR + 40) { this.damagePipa(PIPA.lanternDmg, 'lantern'); hit++; }
      this.addScore(150 + hit * 100); this.addTrauma(0.4); this.setHitstop(4);
      if (this.toggles.stamps) this.stamp('splat', l.x, 6, { small: true });
      this.tryWardrobeDrop('prop', l.x, 90); this.emit('lantern', { x: l.x, hit, arena: l.arena });
      if (this.bonus) this.bonusCrash(l.x, LANTERN.crashR, 'lantern');
    }
  },
};
