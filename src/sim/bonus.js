// Bonus stage: TEA HOUSE SMASH (Tea House Smash). A 35 s score attack in one open pavilion: porcelain tables and vases to
// shatter (fresh stacks slide in), paper lanterns to knock down, a temple gong, endless panicked goons, and woks to
// CLUTCH back. Shen cannot die here: a hit only knocks him back and resets the multiplier. Mixed into Game.
import { BONUS, LANTERN, medalFor, bonusById } from '../config.js';

const TOP = { table: 95, vase: 125, scroll: 132, inkpot: 96, chime: 130, brazier: 102 }; // prop heights (hit box tops)
const PTS = { table: 300, vase: 150, scroll: 260, inkpot: 180, chime: 280, brazier: 200 };

export const BonusMixin = {
  initBonus() {
    const max = BONUS.secs * 60, st = bonusById(this.floor);
    this.bonus = { t: max, max, stage: st, broken: 0, bestCombo: 0, frenzy: false, spawnT: 20, wokT: 150, props: [] };
    this.bonus.props = BONUS.slots.map((x, i) => this.makeProp(x, i % 2 ? st.propB : st.propA));
    for (const pr of this.bonus.props) pr.slide = 0;
    this.lock = { min: 0, max: this.F.worldLen, fit: true };
  },
  makeProp(x, kind) { return { id: 'pr' + this.nextId++, kind, x, state: 'up', t: 0, slide: 1, v: Math.floor(this.rng() * 3) }; },

  shatter(pr, by) {
    const b = this.bonus;
    pr.state = 'broken'; pr.t = 0; b.broken++;
    this.combo++; if (this.combo % 6 === 0) this.mult = Math.min(9, this.mult + 1);
    b.bestCombo = Math.max(b.bestCombo, this.combo);
    const base = by === 'bowl' ? BONUS.bowl : (PTS[pr.kind] ?? BONUS.table);
    this.addScore(base); this.setHitstop(3); this.addTrauma(0.3);
    this.emit('shatter', { x: pr.x, kind: pr.kind, by, pts: Math.round(base * this.mult) });
    if (by === 'player' || by === 'bowl') this.tryWardrobeDrop('prop', pr.x, 70);
  },
  // player attack box vs the porcelain (called from playerHits)
  bonusHits(m, y0) {
    const p = this.player;
    for (const pr of this.bonus.props) {
      if (pr.state !== 'up' || pr.slide > 0.3 || p.hitIds.has(pr.id)) continue;
      const dx = (pr.x - p.x) * p.facing;
      if (dx > -20 && dx < m.reach + 30 && y0 < TOP[pr.kind]) { p.hitIds.add(pr.id); this.shatter(pr, 'player'); }
    }
  },
  // anything flying through the room (launched goon, returned wok) wrecks what it passes
  bonusTouch(x, y, by) {
    for (const pr of this.bonus.props) if (pr.state === 'up' && Math.abs(pr.x - x) < 46 && y < TOP[pr.kind] + 20) this.shatter(pr, by);
  },
  bonusCrash(x, r, by) { for (const pr of this.bonus.props) if (pr.state === 'up' && Math.abs(pr.x - x) < r) this.shatter(pr, by); },
  // a goon drop-kicked into the gong: every piece of porcelain on screen goes at once
  bonusShock(x) {
    const lo = this.camX - 40, hi = this.camX + this.viewW + 40;
    for (const pr of this.bonus.props) if (pr.state === 'up' && pr.x > lo && pr.x < hi) this.shatter(pr, 'gong');
    const gPts = this.bonus?.stage?.gong ?? BONUS.gong;
    this.addScore(gPts); this.addTrauma(0.8);
    this.emit('shockwave', { x, pts: Math.round(gPts * this.mult) });
  },
  bonusHurt(dir) {
    const p = this.player;
    p.inv = 50; this.setP('hurt'); p.vx = dir * 6;
    this.mult = 1; this.combo = 0;
    this.setHitstop(3); this.addTrauma(0.45);
    this.emit('hurt', { x: p.x, y: p.y + 100, dir, bonus: true });
    return true;
  },
  bonusTime() { const s = Math.ceil(this.bonus.t / 60); return `0:${String(s).padStart(2, '0')}`; },

  updateBonus() {
    const b = this.bonus; if (!b || this.mode !== 'play') return;
    b.t--;
    if (!b.frenzy && b.t <= BONUS.frenzyAt * 60) { b.frenzy = true; this.emit('frenzy', { bonus: true }); }
    for (const [i, pr] of b.props.entries()) {
      pr.t++;
      if (pr.slide > 0) pr.slide = Math.max(0, pr.slide - 0.06);
      const st = b.stage || bonusById(this.floor);
      if (pr.state === 'broken' && pr.t >= (st.respawn ?? BONUS.respawn)) b.props[i] = this.makeProp(pr.x, this.rng() < 0.5 ? st.propB : st.propA);
    }
    for (const l of this.lanterns) { // knocked-down lanterns are re-hung by the staff
      if (l.state !== 'down') continue;
      l.downT = (l.downT || 0) + 1;
      if (l.downT >= BONUS.relight) { l.state = 'hang'; l.y = LANTERN.hangY; l.vy = 0; l.t = 0; l.downT = 0; }
    }
    const alive = this.goons.filter(e => e.state !== 'dead').length;
    if (--b.spawnT <= 0 && alive < (b.frenzy ? BONUS.frenzyGoons : BONUS.goons)) {
      const r = this.rng();
      this.spawnGoon(r < 0.25 ? { from: 'leap', dx: (r < 0.125 ? -1 : 1) * 260 } : { from: r < 0.6 ? 'left' : 'right' });
      const sg = b.stage?.spawnGap ?? BONUS.spawnGap;
      b.spawnT = b.frenzy ? Math.round(sg / 2) : sg;
    }
    if (--b.wokT <= 0 && this.woks.length >= BONUS.maxWoks) b.wokT = 1; // stream, but never more than maxWoks in the air
    else if (b.wokT <= 0) { // flying woks from the kitchen hatch at either side; in the last 10 s they come in a stream
      const side = this.rng() < 0.5 ? -1 : 1, x = side < 0 ? this.camX - 30 : this.camX + this.viewW + 30;
      this.woks.push({ id: this.nextId++, x, y: 100, vx: -side * (b.frenzy ? 7.4 : 6.2), spin: 0, deflected: false, gold: b.frenzy });
      this.emit('wokThrow', { x });
      const wg = b.stage?.wokGap ?? BONUS.wokGap;
      b.wokT = b.frenzy ? BONUS.frenzyWokGap : wg;
    }
    if (b.t <= 0) this.endBonus();
  },
  endBonus() {
    const b = this.bonus;
    b.t = 0; this.mode = 'clear'; this.clearT = 0; this.woks = [];
    b.bestCombo = Math.max(b.bestCombo, this.combo);
    const medal = medalFor(this.score); this.armBlessing(medal);
    if (medal !== 'NO MEDAL') this.tryWardrobeDrop('bonus', this.player.x, 120);
    const st = b.stage || bonusById(this.floor);
    this.emit('clear', { bonus: true, bonusStage: this.floor, bonusName: st.short, score: this.score, broken: b.broken, bestCombo: b.bestCombo, medal, blessing: this.blessing,
      clutch: this.clutchCount, time: BONUS.secs, floor: this.floor, last: true });
  },
};
