// Boss signature tells (Don, Dec 28 2026): every campaign boss has ONE comedic, character-driven signature attack
// that is still a true skill test. Classic tell structure, all data (BOSS_TELLS), one shared state machine:
//   wind-up flash (ink glow)  ->  signature pose held  ->  the CUE (wink / sneeze / hiccup / ...)  ->  half a beat later
//   the PUNISH WINDOW opens (boss holds the pose, dizzy-eyed)  ->  if nobody punishes, the signature strike lands.
// Hit the boss inside the window = the dizzy payoff: big stagger, bonus damage, hit-stop, seal stamp, dizzy stars.
// Attack during the tell, on a fake-out cue, or before the window = MASH penalty: the boss catches it and counters.
// Windows shrink as the climb goes on but never under 16 frames (267 ms). Later bosses add fake-outs.
// The first time each boss shows its tell in a fight, a one-line hint is emitted (main.js shows it once per boss, ever).

export const TELL = {
  flash: 12,        // wind-up flash frames
  gap: 12,          // half a beat (~200 ms) between the real cue and the window opening
  strike: 10,       // signature strike active frames
  strikeRec: 30,    // recovery after the strike (a small punish for dodging it)
  dizzy: 110,       // dizzy payoff frames (free combo window)
  mashRecoil: 22,   // hero recoil after being caught mashing
  cooldown: 330,    // frames between signature attempts
  firstDelay: 150,  // frames after the taunt before the first signature
  minWindow: 16,    // 267 ms, never under the 250 ms floor
  armor: 48,        // frames the boss stays armored after a mash (takes no damage)
  guardBreak: 36,   // frames the masher is locked open, so the signature strike can land
};

// pose: signature pose drawn while the tell runs. cue: the moment to strike after. fake: extra cues that are NOT the real one.
// window: punish window in frames (60 Hz). dmg: signature strike damage (x level boss damage).
export const BOSS_TELLS = {
  zhu:      { level: 1,  attack: 'Belly-Drum Slam',   pose: 'flex',  cue: 'sneeze', window: 28, dmg: 1, reach: 190, fake: null,
              comedy: 'Flexes both arms, then sneezes mid-flex; the slam follows.', hint: 'He flexes, then sneezes. Strike right after the sneeze.' },
  twins:    { level: 2,  attack: 'Twin Needle Lunge', pose: 'tea',   cue: 'wink',   window: 27, dmg: 1, reach: 170, fake: null,
              comedy: 'Offers tea with a polite bow and a wink, then both needles lunge.', hint: 'She offers tea and winks. Strike half a beat after the wink.' },
  pipa:     { level: 3,  attack: 'Encore Chord',      pose: 'bow',   cue: 'wink',   window: 26, dmg: 1, reach: 200, fake: null,
              comedy: 'Takes a stage bow waiting for applause, winks at the crowd, then strums.', hint: 'She bows for applause and winks. Strike half a beat after the wink.' },
  master:   { level: 4,  attack: 'Counted Blade Fan', pose: 'count', cue: 'wink',   window: 25, dmg: 1, reach: 190, fake: null,
              comedy: 'Counts his blades on his fingers, winks, then fans them out.', hint: 'He counts his blades, then winks. Strike half a beat after the wink.' },
  fang:     { level: 5,  attack: 'Lantern Snuff Strike', pose: 'hide', cue: 'wink', window: 24, dmg: 1, reach: 180, fake: null,
              comedy: 'Pulls his hood down claiming to be invisible, winks from under it, then strikes.', hint: 'He hides and winks under the hood. Strike half a beat after the wink.' },
  wei:      { level: 6,  attack: 'Crane-Leg Lunge',   pose: 'crane', cue: 'hiccup', window: 23, dmg: 1, reach: 200, fake: null,
              comedy: 'Balances on one leg boasting he is steady, hiccups, wobbles, then lunges.', hint: 'He boasts, then hiccups. Strike right after the hiccup.' },
  shen:     { level: 7,  attack: 'Crooked Brush Slash', pose: 'hair', cue: 'wink',  window: 22, dmg: 1.5, reach: 180, fake: null,
              comedy: 'Pauses to fix his hair like a vain artist, winks at his own brushwork, then slashes.', hint: 'He fixes his hair, then winks. Strike half a beat after the wink.' },
  bell:     { level: 8,  attack: 'Bell-Shoulder Charge', pose: 'flex', cue: 'flex', window: 21, dmg: 1.5, reach: 200, fake: null,
              comedy: 'Flexes until his shoulder bell rings, grins, then charges.', hint: 'He flexes and his bell rings. Strike right after the ring.' },
  gale:     { level: 9,  attack: 'Storm-Fist Cross',  pose: 'wink',  cue: 'wink',   window: 20, dmg: 1.5, reach: 190, fake: 'wink',
              comedy: 'Winks once as a feint, slips behind the wind, then winks for real.', hint: 'He feints a wink. Wait for the second wink.' },
  warden:   { level: 10, attack: 'Vault Seal Stamp',  pose: 'stamp', cue: 'wink',   window: 19, dmg: 1.5, reach: 190, fake: 'wink',
              comedy: 'Holds up the seal and asks you to queue, winks as a feint, then winks and stamps.', hint: 'He feints a wink. Wait for the second wink.' },
  scars:    { level: 11, attack: 'Scar-Cross Slash',  pose: 'blink', cue: 'wink',   window: 18, dmg: 1.5, reach: 200, fake: 'wink',
              comedy: 'Dares you not to blink, throws a feint wink, then the real wink and slash.', hint: 'He feints a wink. Wait for the second wink.' },
  blackink: { level: 12, attack: 'Ink Tide Sweep',    pose: 'cape',  cue: 'hiccup', window: 16, dmg: 1.5, reach: 220, fake: 'hiccup',
              comedy: 'Sweeps his cape as darkness falls, hiccups once as a fake, hiccups again for real.', hint: 'He hiccups twice. Strike after the second hiccup.' },
};

const SIG = ['sigTell', 'sigOpen', 'sigStrike', 'sigDizzy'];
export const isSigState = (s) => SIG.includes(s);
const READY = ['idle', 'walk', 'rec', 'recover', 'circle'];

export const TellMixin = {
  tellBossKey() { return this.F?.boss || null; },
  tellActors() {
    if (this.boss) return [this.boss];
    if (this.twins) return this.twins.filter(t => this.twinAlive(t));
    if (this.pipa) return [this.pipa];
    if (this.master) return [this.master];
    if (this.duel) return [this.duel];
    return [];
  },
  tellSchedule(def) {
    const poseEnd = 30;                  // flash + pose held
    const cues = [];
    let realAt = poseEnd;
    if (def.fake) { cues.push({ at: poseEnd, fake: true }); realAt = poseEnd + 34; }
    cues.push({ at: realAt, fake: false });
    const openAt = realAt + TELL.gap;
    const win = Math.max(TELL.minWindow, def.window);
    return { cues, openAt, closeAt: openAt + win, win };
  },

  updateTells() {
    const key = this.tellBossKey(), def = BOSS_TELLS[key];
    if (!def || this.mode !== 'play') return;
    for (const o of this.tellActors()) if (o.sigArmor > 0) o.sigArmor--;
    const actors = this.tellActors();
    if (!actors.length) { this.sig = null; return; }
    const s = this.sig;
    if (s && s.active) {
      const a = s.actor;
      if (!actors.includes(a) || !isSigState(a.state) || a.hp <= 0) { this.endSig(false); return; }
      this.tickSig();
      return;
    }
    // not running: count down, then start from a calm moment
    if (actors.some(a => a.state === 'taunt')) { this.sigWait = TELL.firstDelay; return; }
    if (this.sigWait == null) this.sigWait = TELL.firstDelay;
    if (this.sigWait > 0) { this.sigWait--; return; }
    const calm = this.twins ? actors.every(a => a.state === 'circle') : READY.includes(actors[0].state);
    if (!calm) return;
    const p = this.player;
    const actor = actors.slice().sort((a, b) => Math.abs(a.x - p.x) - Math.abs(b.x - p.x))[0];
    this.startSig(key, def, actor);
  },

  startSig(key, def, actor) {
    const sch = this.tellSchedule(def);
    this.sig = { key, def, actor, active: true, t: 0, ...sch, cued: 0, hinted: false, struck: false, openFrame: -1, closeFrame: -1 };
    for (const a of this.tellActors()) { this.trans(a, 'sigTell'); a.sigPose = def.pose; a.vx = 0; }
    actor.facing = Math.sign(this.player.x - actor.x) || actor.facing;
    if (this.twins) this.twinTicket.holder = null;
    this.sigSeen = this.sigSeen || new Set();
    const first = !this.sigSeen.has(key); this.sigSeen.add(key);
    this.emit('bossTell', { boss: key, x: actor.x, pose: def.pose, attack: def.attack, first, hint: def.hint, fake: !!def.fake });
  },

  tickSig() {
    const s = this.sig, a = s.actor, p = this.player;
    s.t++;
    if (s.armor > 0) { s.armor--; for (const o of this.tellActors()) o.sigArmor = s.armor; }
    for (const o of this.tellActors()) if (o.sigCueT != null) o.sigCueT++;
    const st = a.state;
    if (st === 'sigTell' || st === 'sigOpen') {
      // cues
      while (s.cued < s.cues.length && s.t >= s.cues[s.cued].at) {
        const c = s.cues[s.cued++];
        this.emit('tellCue', { boss: s.key, x: a.x, cue: s.def.cue, fake: c.fake }); s.lastCue = { at: s.t, cue: s.def.cue, fake: c.fake }; a.sigCueT = 0;
      }
      if (st === 'sigTell' && s.t >= s.openAt) {
        for (const o of this.tellActors()) if (isSigState(o.state)) this.trans(o, 'sigOpen');
        s.openFrame = this.frame;
        this.emit('tellOpen', { boss: s.key, x: a.x, window: s.win });
      }
      if (a.state === 'sigOpen' && s.t >= s.closeAt) {
        s.closeFrame = this.frame;
        for (const o of this.tellActors()) if (isSigState(o.state)) this.trans(o, 'sigStrike');
        s.struck = false;
        this.emit('tellStrike', { boss: s.key, x: a.x, attack: s.def.attack });
      }
      return;
    }
    if (st === 'sigStrike') {
      a.x += a.facing * 5;
      if (a.t <= TELL.strike && !s.struck) {
        const dx = (p.x - a.x) * a.facing;
        if (dx > -20 && dx < s.def.reach && p.y < 110) { s.struck = true; this.bossHurt(s.def.dmg, a.facing); }
      }
      if (a.t >= TELL.strike + 4) {
        for (const o of this.tellActors()) if (o.state === 'sigStrike') { this.trans(o, this.twins ? 'circle' : 'rec'); o.recT = TELL.strikeRec; o.sigPose = null; }
        this.endSig(true);
      }
      return;
    }
    if (st === 'sigDizzy') {
      a.x += a.vx; a.vx *= 0.86;
      if (a.t >= TELL.dizzy) {
        for (const o of this.tellActors()) if (o.state === 'sigDizzy') { this.trans(o, this.twins ? 'circle' : 'idle'); o.sigPose = null; }
        this.endSig(true);
      }
    }
  },

  endSig(cooldown) {
    const s = this.sig; if (!s) return;
    for (const o of this.tellActors()) if (isSigState(o.state)) { this.trans(o, this.twins ? 'circle' : 'idle'); o.sigPose = null; }
    s.active = false;
    this.sigWait = cooldown ? TELL.cooldown : 90;
  },

  // Called first by every boss hit handler. Returns true when the hit was consumed by the tell.
  tellHit(e, m, kind) {
    const s = this.sig;
    if (!s || !s.active || !e || !isSigState(e.state)) return false;
    const a = s.actor, p = this.player;
    if (e.state === 'sigDizzy') {
      const dmg = m.dmg * 1.5;
      this.combo++; if (this.combo % 6 === 0) this.mult = Math.min(9, this.mult + 1);
      this.addScore(m.score);
      this.tellDamage(dmg);
      this.setHitstop(m.hitstop); this.addTrauma(m.trauma);
      this.emit('hit', { x: a.x - p.facing * 30, y: a.y + 120, kind, dir: p.facing, target: 'boss' });
      return true;
    }
    if (e.state === 'sigStrike') {
      if ((s.armor || 0) > 0 || (e.sigArmor || 0) > 0) return true; // still armored from a mash: no damage
      return false; // trading blows with the strike: normal damage
    }
    if (e.state === 'sigOpen' && e === a || (e.state === 'sigOpen' && this.twins)) {
      // PUNISH: dizzy payoff
      const dmg = m.dmg * 2 + (s.def.level >= 7 ? 6 : 3);
      this.combo++; if (this.combo % 6 === 0) this.mult = Math.min(9, this.mult + 1);
      this.addScore(m.score + 150);
      s.closeFrame = this.frame;
      this.tellDamage(dmg);
      if (a.hp > 0) {
        for (const o of this.tellActors()) if (isSigState(o.state)) this.trans(o, 'sigDizzy');
        a.vx = p.facing * 3;
      }
      this.setHitstop(10); this.addTrauma(0.7);
      this.stamp('seal', a.x, 150);
      this.tellStats = this.tellStats || { punish: 0, mash: 0 };
      this.tellStats.punish++;
      s.armor = 0; a.sigArmor = 0;
      this.emit('tellPunish', { boss: s.key, x: a.x, y: 150, dmg });
      if (kind === 'drop') { p.vx = -p.facing * 3; p.vy = Math.max(p.vy, 5); }
      return true;
    }
    // MASH: too early (tell, fake-out, or the half beat before the window).
    // L7-L12: the boss turns armored for a beat (no damage), says nope, and the masher is
    // guard-broken and left open so the signature strike lands. No i-frames on the masher.
    // L1-L6 keep the lighter mash sting so the early climb does not regress.
    this.tellStats = this.tellStats || { punish: 0, mash: 0 };
    this.tellStats.mash++;
    const late = s.def.level >= 7;
    if (late) { s.armor = TELL.armor; a.sigArmor = TELL.armor; }
    this.emit('tellMash', { boss: s.key, x: a.x, armor: late ? TELL.armor : 0 });
    const dx = Math.abs(p.x - a.x);
    if (dx < s.def.reach + 30) {
      if (late) {
        const sting = 1;
        p.hp -= sting; this.runStats.damageTaken += sting; if (this.inBoss()) this.runStats.bossDamageTaken += sting;
        if (p.hp <= 0) { p.hp = 0; this.mode = 'dead'; this.deadT = 0; this.setP('dead'); this.emit('dead', { checkpoint: this.checkpoint }); }
      } else {
        this.hurtPlayer(0.5, Math.sign(p.x - a.x) || -a.facing);
      }
      p.vx = (Math.sign(p.x - a.x) || 1) * 6;
    }
    if (late) {
      p.inv = 0;
      p.gb = TELL.guardBreak;
      if (p.state !== 'dead') this.setP('hurt');
    }
    return true;
  },

  tellDamage(d) {
    const s = this.sig, a = s.actor;
    if (this.boss) this.damageBoss(d, 'tell');
    else if (this.twins) this.damageTwin(a, d, 'tell');
    else if (this.pipa) this.damagePipa(d, 'tell');
    else if (this.master) this.damageMaster(d, 'tell');
    else if (this.duel) this.damageDuel(d, 'tell');
    if (a.hp <= 0 || a.state === 'ko' || a.state === 'dead') { s.active = false; }
  },
};
