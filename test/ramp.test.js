import test from 'node:test';
import assert from 'node:assert/strict';
import { difficulty, DIFF_TABLE, HP_STEP, BOSS_HP_CAP, GOON, GOON_APPROACH_CAP, CLUTCH, BLADE, MASTER, PIPA, BOSS, TWINS, CFG, HERO_TOP, MOVES, scaleHp } from '../src/config.js';
import { newGame, run } from './helpers.js';

const r3 = (x) => +x.toFixed(3);

test('ramp table: L1 is the baseline; HP is gentle (1.12 per level), pressure carries the ramp', () => {
  const rows = DIFF_TABLE.slice(0, 4).map(d => [d.level, r3(d.hpMult), r3(d.bossHp), d.goon.hp, r3(d.bossDmg), r3(d.bossPace), r3(d.spawnPace), r3(d.trickMult), d.extraGoons]);
  assert.deepEqual(rows, [
    [1, 1, 1, 4, 1, 1, 1, 1, 0],
    [2, 1.12, 1.12, 4, 1.045, 0.978, 0.965, 1.05, 0],
    [3, 1.254, 1.254, 5, 1.09, 0.956, 0.93, 1.1, 0],
    [4, 1.405, 1.405, 6, 1.135, 0.934, 0.895, 1.15, 1],
  ]);
  assert.equal(HP_STEP, 1.12);
  assert.deepEqual({ ...difficulty(1).goon }, { ...GOON }, 'L1 goons untouched');
});

test('boss HP never passes the ceiling, so L12 hits-to-kill stay near L1 (no 7x sponges)', () => {
  for (const d of DIFF_TABLE) assert.ok(d.bossHp <= BOSS_HP_CAP + 1e-9, 'L' + d.level);
  for (const base of [BOSS.hp, TWINS.hp, PIPA.hp, MASTER.hp]) assert.ok(scaleHp(base, difficulty(12)) <= Math.round(base * BOSS_HP_CAP));
  assert.equal(scaleHp(BOSS.hp, difficulty(1)), BOSS.hp);
});

test('ramp extends cleanly to L12: finite, positive, monotone, caps respected; L12 gets one extra step', () => {
  let prev = null;
  for (const d of DIFF_TABLE) {
    const g = d.goon;
    for (const v of [d.mult, d.hpMult, d.bossHp, d.bossDmg, d.spawnPace, d.bossPace, d.trickMult, ...Object.values(g)]) assert.ok(Number.isFinite(v) && v > 0, 'L' + d.level);
    assert.equal(g.flash, 16, 'CLUTCH flash never shrinks');
    assert.equal(g.windup, GOON.windup, 'goon telegraph fixed'); assert.equal(g.recover, GOON.recover, 'goon punish window fixed');
    assert.ok(Math.min(GOON_APPROACH_CAP, g.speed * 1.2) <= 4.1 && 4.1 < CFG.player.speed, 'approach capped under the hero walk');
    assert.ok(d.spawnPace >= 0.55 && d.bossPace >= 0.7 && d.bossDmg <= 1.5);
    if (prev) {
      assert.ok(g.hp >= prev.goon.hp && d.bossHp >= prev.bossHp && d.bossDmg >= prev.bossDmg && d.trickMult >= prev.trickMult && d.extraGoons >= prev.extraGoons);
      assert.ok(d.spawnPace <= prev.spawnPace && d.bossPace <= prev.bossPace);
    }
    prev = d;
  }
  assert.equal(DIFF_TABLE.length, 12);
  const [l10, l11, l12] = DIFF_TABLE.slice(9);
  assert.ok(l11.bossDmg - l10.bossDmg < 0.05, 'steady step L10 -> L11');
  assert.ok(l12.bossDmg - l11.bossDmg > l11.bossDmg - l10.bossDmg, 'L12 extra step');
  assert.ok(l12.bossPace < l11.bossPace && l12.extraGoons > l11.extraGoons);
});

test('L1 == L12 for every hard-fixed constant: CLUTCH 16/18, BLADE warn 38 + speed 6.6, volley 52 / fan 46, hero 4.3, hurtboxes', () => {
  const snap = () => JSON.stringify({ CLUTCH, BLADE, gaps: [MASTER.volleyGap, MASTER.fanGap], flashes: [BOSS.slamFlash, TWINS.finalFlash, PIPA.chordFlash, MASTER.slashFlash],
    winds: [BOSS.slamWind, TWINS.finalWind, PIPA.chordWind, MASTER.slashWind], notes: PIPA.noteSpeed, hero: CFG.player.speed, HERO_TOP, MOVES });
  const before = snap();
  for (const L of [1, 12]) {
    const g = newGame({ floor: 5 }); g.diff = difficulty(L); g.GN = g.diff.goon; g.warp('f5'); g.diff = difficulty(L); g.GN = g.diff.goon;
    const b = g.launchBlade('high', 1, { x: g.player.x + 300 });
    assert.equal(b.warn, 38); run(g, 39); assert.equal(Math.abs(b.vx), 6.6);
    assert.equal(g.GN.flash, 16);
  }
  assert.deepEqual([BOSS.slamFlash, TWINS.finalFlash, PIPA.chordFlash, MASTER.slashFlash], [18, 18, 18, 18]);
  assert.deepEqual([MASTER.volleyGap, MASTER.fanGap, BLADE.warn, BLADE.speed, PIPA.noteSpeed, CFG.player.speed], [52, 46, 38, 6.6, 5.0, 4.3]);
  assert.equal(snap(), before, 'difficulty() never mutates shared tuning');
});

test('wave spawns come faster and denser with the level, but blade-volley waves keep their timing', () => {
  const first = (floor, L) => { const g = newGame({ floor }); g.diff = difficulty(L); g.GN = g.diff.goon; g.player.x = g.waves[0].trigger + 5;
    for (let i = 0; i < 400; i++) { g.step(); g.player.hp = 99; if (g.goons.length >= 2) return i; } return -1; };
  assert.ok(first(1, 4) < first(1, 1), 'L4 pacing beats L1 pacing on the same wave');
  const count = (L) => { const g = newGame({ floor: 1 }); g.diff = difficulty(L); return g.F.waves.map(w => g.denserWave(w).length); };
  const a = count(1), b = count(12);
  assert.deepEqual(a, newGame({ floor: 1 }).F.waves.map(w => w.spawns.length), 'L1 waves unchanged');
  assert.ok(b.every((n, i) => n === a[i] + 4), 'L12: +4 goons per wave ' + b);
});

test('boss damage to the hero scales with the level; goon hits stay 1', () => {
  const hit = (L) => { const g = newGame({ floor: 1 }); g.warp('boss'); g.diff = difficulty(L); const hp = g.player.hp; g.player.inv = 0; g.bossHurt(2, 1); return hp - g.player.hp; };
  assert.ok(Math.abs(hit(1) - 2 * 0.72) < 1e-9); // gentle ease L1-L6 x0.72 (Dec 28)
  assert.ok(Math.abs(hit(12) - 2 * difficulty(12).bossDmg * 0.82) < 1e-9 && hit(12) <= 3);
  const g = newGame({ floor: 1 }); g.diff = difficulty(12); const hp = g.player.hp; g.hurtPlayer(1, 1); assert.equal(hp - g.player.hp, 1);
});
