// Floor 2 boss: THE NEEDLE TWINS. Mixed into Game.prototype (see bottom of game.js).
// Lesson: patience. Weave the weak jab flurry, CLUTCH the final flash strike, bowl one twin into the other.
// Rule: only ONE twin holds the attack ticket at a time; the other circles behind it.
import { TWINS, CFG , scaleHp } from '../config.js';
import { FEINT, GUARD_BREAK, COUNTER_STANCE, COUNTER_BOSSES } from './phases.js';

const G = CFG.gravity;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const TWIN_ATTACKING = ['approach', 'flurry', 'finalWind', 'final', 'recover', 'counterWind', 'counter'];
export const TWIN_SWINGING = ['flurry', 'finalWind', 'final', 'counterWind', 'counter'];

export const TwinsMixin = {
  enterTwins() {
    const A = this.F.arena;
    this.lock = { min: A[0], max: A[1], fit: true };
    const mk = (id, x, look) => ({ kind: 'twin', id, look, x, y: 0, vx: 0, vy: 0, facing: -1, hp: scaleHp(TWINS.hp, this.diff), maxHp: scaleHp(TWINS.hp, this.diff),
      state: 'taunt', t: 0, jabs: 0, struck: false, stagT: 0 });
    this.twins = [mk('twinA', A[0] + 470, 0), mk('twinB', A[0] + 560, 1)];
    this.twinTicket = { holder: null, cooldown: 30 };
    this.twinPh = { phase: 0 }; // the pair shares one phase, from their combined HP
    this.checkpoint = 'boss'; this.cpScore = this.score; this.cpClutch = this.clutchCount;
    this.emit('bossIntro', { boss: 'twins', line: 'We are TWO needles! You are only HALF a man!' });
  },

  arenaSpan() { const A = this.F.arena; return this.span() || { min: A[0], max: A[1] }; },
  setT(t, s) { return this.trans(t, s); },
  twinAlive(t) { return t.state !== 'dead'; },
  twinFlashing(t) { return t.state === 'finalWind' && t.t >= TWINS.finalWind - TWINS.finalFlash; },
  twinHittable(t) { return !['dead', 'bowl', 'down'].includes(t.state); },
  twinsSwinging() { return (this.twins || []).filter(t => TWIN_SWINGING.includes(t.state)).length; },

  releaseTwin(t) { const k = this.twinTicket; if (k.holder === t) { k.holder = null; k.cooldown = Math.round(TWINS.cooldown * this.bossK('twins', this.twinPh)); } },

  updateTwins() {
    const tw = this.twins; if (!tw) return;
    const p = this.player, k = this.twinTicket;
    if (k.cooldown > 0) k.cooldown--;
    if (k.holder && !TWIN_ATTACKING.includes(k.holder.state)) this.releaseTwin(k.holder);
    const alive = tw.filter(t => this.twinAlive(t));
    if (!k.holder && k.cooldown <= 0 && this.mode === 'play' && p.hp > 0) {
      const ready = alive.filter(t => t.state === 'circle').sort((a, b) => Math.abs(a.x - p.x) - Math.abs(b.x - p.x));
      if (ready[0]) { k.holder = ready[0]; this.setT(ready[0], 'approach'); }
    }
    for (const t of tw) {
      t.t++;
      const face = () => { t.facing = Math.sign(p.x - t.x) || t.facing; };
      switch (t.state) {
        case 'taunt':
          face();
          if (t.t >= TWINS.tauntFrames) { for (const o of tw) if (o.state === 'taunt') this.setT(o, 'circle'); this.emit('tauntEnd', { rude: false }); }
          break;
        case 'circle': {
          // hover at needle-range; the idle twin lines up BEHIND the attacker (sets up the bowl)
          const h = k.holder && k.holder !== t ? k.holder : null;
          const side = h ? (Math.sign(h.x - p.x) || 1) : (Math.sign(t.x - p.x) || 1);
          const dist = (h ? Math.abs(h.x - p.x) + 150 : 210) + Math.sin((this.frame + (t.look ? 90 : 0)) * 0.05) * 30;
          const dx = p.x + side * dist - t.x;
          if (Math.abs(dx) > 5) t.x += Math.sign(dx) * Math.min(TWINS.speed, Math.abs(dx));
          face(); if (this.rushTick('twins', t, !k.holder || k.holder === t)) { k.holder = t; this.setT(t, 'counterWind'); } break;
        }
        case 'approach': {
          face(); const dx = p.x - t.x;
          if (Math.abs(dx) > 66) t.x += Math.sign(dx) * TWINS.speed * 1.45;
          else { this.setT(t, 'flurry'); t.jabs = 0; }
          if (t.t > 180) { this.releaseTwin(t); this.setT(t, 'circle'); }
          break;
        }
        case 'flurry': {
          const every = Math.max(5, Math.round(TWINS.jabEvery * this.bossKnobs('twins', this.twinPh).pace)); // later phases: faster flurries
          if (t.t % every === 1) {
            face(); t.jabs++;
            this.emit('jab', { x: t.x + t.facing * 50, y: 105 });
            const dx = (p.x - t.x) * t.facing;
            if (dx > -10 && dx < TWINS.jabReach && p.y < 70) this.bossHurt(1, t.facing, true);
          }
          if (t.jabs >= TWINS.jabs && t.t % every === 0) { this.setT(t, 'finalWind'); t.x -= t.facing * 14; }
          break;
        }
        case 'finalWind':
          if (t.t === 1) { face(); this.strikeRoll('twins', t, this.twinPh); }
          if (this.feintDue(t, TWINS.finalWind, TWINS.finalFlash)) { this.setT(t, 'recover'); t.recT = FEINT.rec; this.emit('feint', { x: t.x }); break; }
          if (t.t === TWINS.finalWind - TWINS.finalFlash) this.emit('flash', { x: t.x });
          if (t.t >= TWINS.finalWind) { this.setT(t, 'final'); this.emit('strike', { x: t.x }); }
          break;
        case 'final':
          if (t.t <= 8) t.x += t.facing * 6;
          if (t.t <= 8 && !t.struck) {
            const dx = (p.x - t.x) * t.facing;
            if (dx > -10 && dx < this.gbReach(t, TWINS.finalReach) && p.y < this.gbY(t, 80)) { t.struck = true; this.bossHurt(2, t.facing); }
          }
          if (t.t >= 12) { const gb = t.gb; t.gb = false; this.setT(t, 'recover'); t.recT = TWINS.recover + (gb ? GUARD_BREAK.rec : 0); }
          break;
        case 'counterWind':
          if (t.t === 1) { face(); this.emit('counterWind', { x: t.x, boss: 'twins', radius: COUNTER_STANCE.radius, hitY: COUNTER_BOSSES.twins.hitY }); }
          if (t.t >= COUNTER_STANCE.wind) { this.setT(t, 'counter'); this.addTrauma(0.35); this.emit('counterStrike', { x: t.x, boss: 'twins', radius: COUNTER_STANCE.radius }); }
          break;
        case 'counter':
          if (t.t <= COUNTER_STANCE.active && !t.struck && Math.abs(p.x - t.x) <= COUNTER_STANCE.radius && p.y < COUNTER_BOSSES.twins.hitY) { t.struck = true; this.bossHurt(COUNTER_BOSSES.twins.dmg, Math.sign(p.x - t.x) || t.facing); }
          if (t.t >= COUNTER_STANCE.active + 2) { this.setT(t, 'recover'); t.recT = COUNTER_STANCE.rec; }
          break;
        case 'recover': if (this.rushTick('twins', t, true)) { k.holder = t; this.setT(t, 'counterWind'); break; } if (t.t >= (t.recT ?? TWINS.recover)) { this.releaseTwin(t); this.setT(t, 'circle'); } break;
        case 'hurt': t.x += t.vx; t.vx *= 0.8; if (t.t >= 12) this.setT(t, 'circle'); break;
        case 'stagger': t.x += t.vx; t.vx *= 0.85; if (t.t >= t.stagT) this.setT(t, 'circle'); break;
        case 'bowl': this.updateBowl(t); break;
        case 'dead': case 'ko':
          t.x += t.vx; t.vx *= 0.92;
          if (t.y > 0 || t.vy > 0) { t.y += t.vy; t.vy -= G * 0.6; if (t.y < 0) { t.y = 0; t.vy = 0; } }
          break;
      }
      if (t.state !== 'bowl' && t.state !== 'dead') { const L = this.arenaSpan(); t.x = clamp(t.x, L.min + 60, L.max - 60); }
    }
  },

  // CLUTCH on the final flash strike: the countered twin becomes a bowling ball aimed at its sibling.
  clutchTwin(t) {
    this.releaseTwin(t);
    const other = this.twins.find(o => o !== t && this.twinAlive(o));
    this.damageTwin(t, 3 + this.clutchBonus(), 'clutch');
    if (!this.twinAlive(t)) return;
    if (!other) { this.setT(t, 'stagger'); t.stagT = 110; t.vx = this.player.facing * 4; return; }
    this.setT(t, 'bowl'); t.target = other.id;
    t.vx = (Math.sign(other.x - t.x) || this.player.facing) * 12; t.vy = 5; t.y = 1;
  },

  updateBowl(t) {
    const other = this.twins.find(o => o.id === t.target);
    t.x += t.vx; t.y += t.vy; t.vy -= G * 0.5;
    if (t.y < 0) { t.y = 0; t.vy = 0; }
    if (other && this.twinAlive(other) && Math.abs(other.x - t.x) < 62) {
      this.damageTwin(other, TWINS.bowlDmg, 'bowl');
      this.damageTwin(t, 3, 'bowl');
      for (const o of [t, other]) if (this.twinAlive(o) && o.state !== 'ko') { this.setT(o, 'stagger'); o.stagT = 120; o.vx = Math.sign(t.vx) * 3; o.y = 0; }
      this.score += 400;
      this.setHitstop(10); this.addTrauma(0.8);
      this.stamp('seal', (t.x + other.x) / 2, 120);
      this.emit('twinStrike', { x: (t.x + other.x) / 2, y: 190, bonus: 400 });
      return;
    }
    const L = this.arenaSpan(), [lo, hi] = [L.min + 40, L.max - 40];
    if (t.x < lo || t.x > hi || t.t > 70) {
      t.x = clamp(t.x, lo, hi); t.y = 0; this.setT(t, 'stagger'); t.stagT = 90; t.vx = 0;
      this.emit('wallHit', { x: t.x });
    }
  },

  hitTwin(t, m, kind) {
    if (this.tellHit(t, m, kind)) return;
    const p = this.player, tw = this.twins;
    if (t.state === 'taunt') {
      if (kind === 'drop') {
        this.rude = true; this.score += 500;
        for (const o of tw) if (o.state === 'taunt') this.setT(o, 'circle');
        this.damageTwin(t, 4, kind);
        if (this.twinAlive(t)) { this.setT(t, 'stagger'); t.stagT = 100; t.vx = p.facing * 5; }
        this.setHitstop(8); this.addTrauma(0.6);
        this.stamp('seal', t.x, 150);
        this.emit('rude', { x: t.x, y: 220, bonus: 500 });
        this.emit('tauntEnd', { rude: true });
        p.vx = -p.facing * 3; p.vy = Math.max(p.vy, 5);
        return;
      }
      for (const o of tw) if (o.state === 'taunt') this.setT(o, 'circle');
      this.emit('tauntEnd', { rude: false });
    }
    const armored = TWIN_SWINGING.includes(t.state); // the flurry doesn't stop for a poke: weave, then answer
    const dmg = m.dmg * (t.state === 'stagger' ? 1.5 : 1);
    this.combo++; if (this.combo % 6 === 0) this.mult = Math.min(9, this.mult + 1);
    this.addScore(m.score);
    this.damageTwin(t, dmg, kind);
    if (this.twinAlive(t) && !armored && t.state !== 'stagger') { this.releaseTwin(t); this.setT(t, 'hurt'); t.vx = p.facing * m.kb; }
    this.setHitstop(m.hitstop); this.addTrauma(m.trauma);
    this.emit('hit', { x: t.x - p.facing * 20, y: t.y + 105, kind, dir: p.facing, target: 'twin' });
    if (kind === 'drop') { p.vx = -p.facing * 3; p.vy = Math.max(p.vy, 5); }
  },

  damageTwin(t, d, kind) {
    if (!this.twinAlive(t)) return;
    if ((t.sigArmor || 0) > 0 && kind !== 'tell') return;
    t.hp -= d;
    const tw = this.twins, left = tw.reduce((a, o) => a + Math.max(0, o.hp), 0), max = tw.reduce((a, o) => a + o.maxHp, 0);
    this.phaseCheck('twins', this.twinPh, left / max, t.x);
    if (t.hp > 0) return;
    t.hp = 0; this.releaseTwin(t);
    this.setT(t, 'dead'); t.vx = (Math.sign(t.x - this.player.x) || 1) * 5; t.vy = 5;
    this.emit('twinDown', { id: t.id, x: t.x });
    if (this.twins.every(o => !this.twinAlive(o))) this.twinsKO(t);
  },

  twinsKO(last) {
    this.bossDown(last.x, 'twins');
  },
};
