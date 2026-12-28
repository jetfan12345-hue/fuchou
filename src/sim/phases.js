// Boss phases: a thin tracker, not a shared boss. Each boss keeps its own state machine; this file only
// (1) says which HP thresholds start which phase (data), (2) emits one bossPhase event per threshold crossed,
// (3) routes state changes through trans() so a phase-entry set piece (Master's rise, Pipa's curtain slash) can't be
// knocked into a stagger, and (4) rolls the learnable extras per strike: a FEINT (same wind-up, cancels before the white
// flash, short punish window) and a GUARD BREAK (vermilion warning, longer reach, catches a jump: back off or CLUTCH it).
// The white CLUTCH flash itself is never changed, so every real strike stays counterable in every phase.
// Knobs stack: a phase keeps everything earlier phases added. pace only shortens the idle gaps between attacks (and the
// Twins' flurry rhythm); punish windows after a strike stay fixed, so a faster boss is never a less punishable one.
export const BOSS_PHASES = {
  zhu: [{ at: 0.66, adds: 'FEINTS', feint: 0.35, pace: 0.92 },
        { at: 0.35, adds: 'GUARD BREAK', guardBreak: 0.4, pace: 0.85, frenzy: true }],
  twins: [{ at: 0.66, adds: 'FEINTS', feint: 0.35, pace: 0.9 },
          { at: 0.33, adds: 'GUARD BREAK', guardBreak: 0.4, pace: 0.8 }],
  pipa: [{ at: 0.66, adds: 'FEINTS', feint: 0.35, pace: 0.92 },
         { at: 0.5, adds: 'THE CURTAIN FALLS', enter: 'slash', pace: 0.75, phase2: true },
         { at: 0.33, adds: 'GUARD BREAK', guardBreak: 0.4, pace: 0.7 }],
  master: [{ at: 0.66, adds: 'FEINTS', feint: 0.35, pace: 0.92 },
           { at: 0.5, adds: 'BLADE HALO', enter: 'rise', pace: 0.75, phase2: true },
           { at: 0.33, adds: 'GUARD BREAK', guardBreak: 0.4, pace: 0.7 }],
};
// Levels 5-8 duelists (sim/duel.js): the same three-step shape, phase 2 = the rise set piece + chained moves.
for (const key of ['fang', 'wei', 'shen', 'bell', 'gale', 'warden', 'scars']) BOSS_PHASES[key] = [
  { at: 0.66, adds: 'FEINTS', feint: 0.35, pace: 0.92 },
  { at: 0.5, adds: 'PHASE TWO', enter: 'rise', pace: 0.8, phase2: true },
  { at: 0.33, adds: 'GUARD BREAK', guardBreak: 0.4, pace: 0.72 }];
// Lord Black Ink (L12 finale): the same shape plus a fourth phase, his ink shadows, and a faster pace at every step.
BOSS_PHASES.blackink = [
  { at: 0.75, adds: 'FEINTS', feint: 0.35, pace: 0.9 },
  { at: 0.5, adds: 'THE INK RISES', enter: 'rise', pace: 0.78, phase2: true },
  { at: 0.33, adds: 'GUARD BREAK', guardBreak: 0.45, pace: 0.7 },
  { at: 0.15, adds: 'HIS SHADOWS', summon: 2, pace: 0.66 }];
export const FEINT = { lead: 6, rec: 26 }; // cancel this many frames before the flash; then a short punish window
export const GUARD_BREAK = { reach: 1.3, hitY: 210, rec: 24 }; // reach x1.3, hits up to y 210 (a jump won't clear it), +24f recovery


// Shared anti-rush counter-stance (30f telegraph with floor ink ring, NO white flash, 40f punish window).
// Escapable via walk-back, jump (except Warden's high seal stamp), or PC dash.
export const COUNTER_STANCE = { range: 110, hits: 3, hitWin: 45, lingering: 90, wind: 30, active: 8, radius: 130, rec: 40 };
export const COUNTER_BOSSES = {
  zhu:      { dmg: 2, hitY: 70,  label: 'BELLY BUMP' },
  twins:    { dmg: 2, hitY: 70,  label: 'NEEDLE REPULSE' },
  warden:   { dmg: 3, hitY: 210, label: 'SEAL STAMP' },
  scars:    { dmg: 2, hitY: 70,  label: 'BACK-FIST SWEEP' },
  blackink: { dmg: 2, hitY: 70,  label: 'INK BURST' },
};
export function phaseKnobs(list, phase = 0) {
  let k = { pace: 1, feint: 0, guardBreak: 0 };
  for (let i = 0; i < phase; i++) k = { ...k, ...list[i] };
  return k;
}

export const PhaseMixin = {
  // Every boss state change goes through here. During a phase-entry set piece a stagger is refused.
  trans(b, s) {
    if (b.lock && s === 'stagger') return false;
    if (b.lock && s !== b.lock) b.lock = null;
    b.state = s; b.t = 0; b.struck = false;
    return true;
  },
  // Call after any HP change. b holds .phase; f = HP fraction left. Returns the phases entered (usually 0 or 1).
  phaseCheck(key, b, f, x) {
    const list = BOSS_PHASES[key], out = [];
    while ((b.phase || 0) < list.length && f <= list[b.phase || 0].at) {
      const ph = list[b.phase || 0]; b.phase = (b.phase || 0) + 1; out.push(ph);
      this.emit('bossPhase', { boss: key, phase: b.phase, adds: ph.adds, x });
    }
    return out;
  },
  bossKnobs(key, b) { return phaseKnobs(BOSS_PHASES[key], b?.phase || 0); },
  // Idle-gap multiplier: phase pace x the level's boss pace. Never touches flash windows or punish windows.
  bossK(key, b) { return Math.max(0.65, this.bossKnobs(key, b).pace * (this.diff?.bossPace ?? 1)); }, // floor keeps projectile wind-ups readable
  // At the start of a flash wind-up: roll this strike's extra (seeded). Phase 1 never rolls, so it stays as before.
  strikeRoll(key, b, ph = b) {
    const k = this.bossKnobs(key, ph);
    b.feint = false; b.gb = false;
    const tm = this.diff?.trickMult ?? 1; // later levels: more feints / guard breaks in the phases that have them
    if (k.feint > 0 && this.rng() < Math.min(0.6, k.feint * tm)) b.feint = true;
    else if (k.guardBreak > 0 && this.rng() < Math.min(0.65, k.guardBreak * tm)) { b.gb = true; this.emit('guardBreak', { x: b.x, boss: key }); }
  },
  feintDue(b, wind, flash) { return !!b.feint && b.t === wind - flash - FEINT.lead; },
  gbReach(b, reach) { return b.gb ? reach * GUARD_BREAK.reach : reach; },
  gbY(b, y) { return b.gb ? Math.max(y, GUARD_BREAK.hitY) : y; },
  // Track close-range mashing or lingering against an eligible boss. Returns true when counter-stance triggers.
  rushTick(key, b, eligible) {
    if (!COUNTER_BOSSES[key] || !b) return false;
    const p = this.player, dist = Math.abs(p.x - b.x);
    if (!eligible || dist > COUNTER_STANCE.range) {
      b.rushClose = Math.max(0, (b.rushClose || 0) - 2);
      return false;
    }
    b.rushClose = (b.rushClose || 0) + 1;
    b.rushHits = (b.rushHits || []).filter(f => this.frame - f <= COUNTER_STANCE.hitWin);
    if (p.t === 1 && ['punch', 'kick', 'drop', 'airkick', 'airpunch', 'sweep'].includes(p.state)) b.rushHits.push(this.frame);
    if (b.rushHits.length >= COUNTER_STANCE.hits || b.rushClose >= COUNTER_STANCE.lingering) {
      b.rushClose = 0; b.rushHits = [];
      return true;
    }
    return false;
  },
};
