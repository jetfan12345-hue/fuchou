// Gold: coins from goons, an ingot burst from bosses. Pop out on a short arc, rest on the floor, a gentle magnet in the
// last few px, auto-collect at floor clear, fade after GOLD.life frames. Also the per-floor run stats and the shared
// boss KO tail. Mixed into Game.prototype (see bottom of game.js). Pure + seeded: rolls use this.rng, never Math.random.
import { GOLD, CFG } from '../config.js';

const G = CFG.gravity;

export const GoldMixin = {
  // Plain per-floor stats for the future run score. Lives on the game's run state; copied out on the clear event.
  startRunStats() {
    this.runStats = { levelId: this.floor, gold: 0, clearFrames: 0, damageTaken: 0, maxCombo: 0, continues: 0, bossDamageTaken: 0, goldDropped: 0 };
  },

  dropGold(x, y, n, kind = 'coin') {
    if (this.F.bonus || n <= 0) return;
    const value = kind === 'ingot' ? GOLD.ingot : GOLD.coin;
    for (let i = 0; i < n; i++) {
      const spread = kind === 'ingot' ? 1.4 : 1;
      this.coins.push({ id: this.nextId++, kind, value, x, y, vx: (this.rng() - 0.5) * 2 * GOLD.popVx * spread,
        vy: GOLD.popVy[0] + this.rng() * (GOLD.popVy[1] - GOLD.popVy[0]), t: 0, rest: false, bounced: false });
      this.runStats.goldDropped += value;
    }
  },

  collectGold(c, auto = false) {
    c.dead = true; this.runStats.gold += c.value;
    this.emit('gold', { value: c.value, kind: c.kind, x: c.x, y: c.y + 20, auto });
  },

  updateGold() {
    if (!this.coins.length) return;
    const p = this.player, L = this.span() || { min: 0, max: this.F.worldLen };
    for (const c of this.coins) {
      c.t++;
      if (!c.rest) {
        c.vy -= G; c.x += c.vx; c.y += c.vy;
        if (c.y <= 0) {
          c.y = 0;
          if (!c.bounced && c.vy < -3) { c.bounced = true; c.vy = -c.vy * 0.35; c.vx *= 0.5; } else { c.rest = true; c.vx = 0; c.vy = 0; }
        }
        c.x = Math.max(L.min + 20, Math.min(L.max - 20, c.x));
      }
      if (c.t < GOLD.settle || p.state === 'dead') { if (c.t > GOLD.life) c.dead = true; continue; }
      const dx = p.x - c.x, ad = Math.abs(dx), reachY = p.y < GOLD.reachY && c.y < GOLD.reachY + 40;
      if (reachY && ad <= GOLD.pick) { this.collectGold(c); continue; }
      if (reachY && ad <= GOLD.pick + GOLD.magnet) c.x += Math.sign(dx) * Math.min(ad, GOLD.pull); // gentle magnet
      if (c.t > GOLD.life) c.dead = true;
    }
    this.coins = this.coins.filter(c => !c.dead);
  },

  // Floor clear: nothing on the floor is lost.
  collectAllGold() { for (const c of this.coins) this.collectGold(c, true); this.coins = []; },

  // Shared boss KO tail: KO mode, the big freeze, time bonus, the chop stamp and the ingot burst.
  bossDown(x, boss) {
    this.mode = 'ko'; this.koT = 0;
    if (this.sig) this.sig.active = false; // stale tell flag after a direct KO; the fight is over
    this.setHitstop(24); this.addTrauma(1);
    this.score += 2000 + Math.max(0, 3000 - Math.floor(this.playFrames / 60) * 10);
    this.stamp('chop', x, 60);
    this.dropGold(x, 150, GOLD.bossIngots, 'ingot'); this.dropGold(x, 130, GOLD.bossCoins, 'coin');
    this.emit('bossKO', boss ? { x, boss } : { x });
  },
};
