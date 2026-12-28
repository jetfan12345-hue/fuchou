import test from 'node:test';
import assert from 'node:assert/strict';
import { newGame, run, freeRoam, goonAt } from './helpers.js';
import { GOLD } from '../src/config.js';
import { Save } from '../src/save.js';

const sum = (cs) => cs.reduce((a, c) => a + c.value, 0);

test('a goon KO drops exactly GOLD.goonCoins coins (1 gold each), seeded and deterministic', () => {
  const mk = () => { const g = newGame({ floor: 1, seed: 11 }); freeRoam(g); g.goons.length = 0; const e = goonAt(g, g.player.x + 300); e.hp = 0; g.killGoon(e); return g; };
  const g = mk();
  assert.equal(g.coins.length, GOLD.goonCoins); assert.ok(g.coins.every(c => c.kind === 'coin' && c.value === 1));
  assert.equal(g.runStats.goldDropped, 2);
  assert.deepEqual(mk().coins.map(c => [c.vx, c.vy]), g.coins.map(c => [c.vx, c.vy]), 'same seed, same arcs');
});

test('each boss KO drops an ingot burst: 3 ingots (5 each) + 6 coins = 21 gold', () => {
  for (const [floor, warp, kill] of [[1, 'boss', g => g.damageBoss(9999)], [2, 'twins', g => { for (const t of g.twins) g.damageTwin(t, 9999); }],
    [3, 'pipa', g => g.damagePipa(9999)], [5, 'master', g => g.damageMaster(9999)]]) {
    const g = newGame({ floor }); g.warp(warp); kill(g);
    const ing = g.coins.filter(c => c.kind === 'ingot'), co = g.coins.filter(c => c.kind === 'coin');
    assert.equal(ing.length, GOLD.bossIngots, warp); assert.equal(co.length, GOLD.bossCoins, warp);
    assert.equal(sum(g.coins), 21, warp); assert.equal(g.mode, 'ko');
  }
});

test('coins pop on an arc, land, and are picked up by walking over them (magnet in the last 40 px)', () => {
  const g = newGame({ floor: 1 }); freeRoam(g); g.goons.length = 0;
  g.dropGold(g.player.x + 200, 70, 1);
  const c = g.coins[0], y0 = c.y; g.step(); assert.ok(c.y > y0, 'pops up first');
  run(g, 60); assert.ok(c.rest && c.y === 0, 'lands and rests');
  g.player.x = c.x - (GOLD.pick + GOLD.magnet - 5); const x0 = c.x;
  g.step(); assert.ok(c.x < x0, 'magnet pulls it toward the hero');
  run(g, 20); assert.equal(g.coins.length, 0); assert.equal(g.runStats.gold, 1);
  assert.ok(g.drain().some(e => e.type === 'gold' && e.value === 1 && !e.auto));
});

test('coins out of reach fade after GOLD.life frames; floor clear auto-collects whatever is left', () => {
  const g = newGame({ floor: 1 }); freeRoam(g); g.goons.length = 0;
  g.dropGold(g.player.x + 600, 70, 2); run(g, GOLD.life + 5); assert.equal(g.coins.length, 0); assert.equal(g.runStats.gold, 0);
  const b = newGame({ floor: 1 }); b.warp('boss'); b.damageBoss(9999); run(b, 160);
  assert.equal(b.mode, 'clear'); assert.equal(b.coins.length, 0);
  const clear = b.drain().find(e => e.type === 'clear');
  assert.equal(clear.run.gold, 21, 'every boss ingot and coin banked'); assert.equal(clear.run.levelId, 1);
});

test('no gold on the bonus stage (score attack, no farming)', () => {
  const g = newGame({ floor: 4 }); g.dropGold(800, 70, 5); assert.equal(g.coins.length, 0);
});

test('run stats: damage taken, boss damage, continues, max combo, clear frames', () => {
  const g = newGame({ floor: 1 }); g.warp('boss'); const r = g.runStats;
  g.hurtPlayer(2, 1); assert.equal(r.damageTaken, 2); assert.equal(r.bossDamageTaken, 2);
  g.restart('boss'); assert.equal(g.runStats.continues, 1);
  g.combo = 7; g.step(); assert.equal(g.runStats.maxCombo, 7); assert.ok(g.runStats.clearFrames > 0);
  g.selectFloor(2); assert.equal(g.runStats.levelId, 2); assert.equal(g.runStats.continues, 0);
});

test('gold saves in the progress blob and survives a reload', () => {
  const m = new Map(), st = { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)) };
  const a = new Save(st); a.data.gold += 21; a.data.lastRun = { levelId: 1, gold: 21, clearFrames: 3000, damageTaken: 2, maxCombo: 9, continues: 1, bossDamageTaken: 1 }; a.write();
  const b = new Save(st); assert.equal(b.data.gold, 21); assert.equal(b.data.lastRun.gold, 21);
});
