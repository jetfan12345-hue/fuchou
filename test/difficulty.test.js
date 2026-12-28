import test from 'node:test';
import assert from 'node:assert/strict';
import { difficulty, levelOf, DIFF_STEP, CLIMB, GOON, GOON_SPEED_CAP, FLOORS, TWINS, PIPA, MASTER, BOSS, CFG } from '../src/config.js';
import { newGame, freeRoam } from './helpers.js';

const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} ~ ${b}`);

test('legacy pressure reference m = 1.2 ** (level - 1) (the live ramp is gentle HP + pressure, see ramp.test.js): levels follow the climb (F1, F2, F3, F5), bonus plays at L1', () => {
  assert.equal(DIFF_STEP, 1.2);
  assert.deepEqual(CLIMB, [1, 2, 3, 5, 6, 7, 8, 9, 10, 11, 12, 13]);
  assert.deepEqual([1, 2, 3, 5, 6, 9, 4].map(levelOf), [1, 2, 3, 4, 5, 8, 1]);
  [1, 1.2, 1.44, 1.728].forEach((m, i) => close(difficulty(i + 1).mult, m));
  for (let L = 2; L <= 6; L++) close(difficulty(L).mult / difficulty(L - 1).mult, 1.2);
});

test('exact goon table per level (Level 1 is the untouched baseline; telegraph + punish window fixed at every level)', () => {
  const rows = [1, 2, 3, 4].map(L => { const d = difficulty(L).goon; return [d.hp, +d.speed.toFixed(3), d.windup, d.flash, d.recover, d.ticketCooldown]; });
  assert.deepEqual(rows, [
    [4, 2.3, 36, 16, 28, 24],
    [4, 2.438, 36, 16, 28, 23],
    [5, 2.576, 36, 16, 28, 22],
    [6, 2.714, 36, 16, 28, 21],
  ]);
  assert.deepEqual({ ...difficulty(1).goon }, { ...GOON }, 'L1 = the hand-tuned Floor 1 numbers');
});

test('every level is at least as hard as the one before, the CLUTCH flash never shrinks, nothing goes NaN / negative', () => {
  let prev = null;
  for (const L of [1, 2, 3, 4, 5, 8, 20]) {
    const d = difficulty(L), g = d.goon;
    for (const [k, v] of Object.entries(g)) { assert.ok(Number.isFinite(v), `L${L} ${k} finite`); assert.ok(v > 0, `L${L} ${k} > 0`); }
    assert.equal(g.flash, GOON.flash);
    assert.ok(g.windup > g.flash, 'some wind-up before the flash');
    assert.ok(g.speed <= GOON_SPEED_CAP && GOON_SPEED_CAP < CFG.player.speed, 'goons can always be out-walked');
    if (prev) {
      assert.ok(g.hp >= prev.hp && g.speed >= prev.speed && g.windup <= prev.windup && g.recover <= prev.recover && g.ticketCooldown <= prev.ticketCooldown);
    }
    prev = g;
  }
  for (const bad of [0, -3, NaN, undefined, 'x']) assert.equal(difficulty(bad).level, 1);
});

test('the sim uses the floor level: spawned goon hp, boss hp scale by m; wave configs stay valid', () => {
  for (const n of [1, 2, 3, 5]) {
    const g = newGame({ floor: n }), L = levelOf(n);
    assert.equal(g.diff.level, L);
    freeRoam(g);
    const e = g.spawnGoon({ from: 'right', x: g.player.x + 200 });
    assert.equal(e.hp, difficulty(L).goon.hp);
    for (const w of FLOORS[n].waves) for (const s of w.spawns) assert.ok(Number.isFinite(s.delay ?? 0) && (s.delay ?? 0) >= 0);
  }
  const boss = (n) => { const g = newGame({ floor: n }); g.warp({ 1: 'boss', 2: 'twins', 3: 'pipa', 5: 'master' }[n]); return g.bossInfo(); };
  assert.equal(boss(1).max, BOSS.hp);
  assert.equal(boss(2).max, 2 * Math.round(TWINS.hp * 1.12));
  assert.equal(boss(3).max, Math.round(PIPA.hp * 1.12 ** 2));
  assert.equal(boss(5).max, Math.round(MASTER.hp * 1.12 ** 3));
});
