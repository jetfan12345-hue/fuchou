import test from 'node:test';
import assert from 'node:assert/strict';
import { CHORD_FRAMES } from '../src/sim/input.js';
import { stickTransition } from '../src/sim/stick.js';
import { FLOORS, BONUS, MOVES, CFG, floorFromQuery, medalFor } from '../src/config.js';
import { Game } from '../src/sim/game.js';
import { newGame, run, goonAt, freeRoam, settle } from './helpers.js';

function arena() { const g = newGame({ seed: 4 }); freeRoam(g); g.goons.length = 0; run(g, 3); return g; }
function chord(a, b, gap) {
  const g = arena(); g.input.press(a); g.step();
  for (let i = 1; i < gap; i++) g.step();
  if (b) { g.input.press(b); g.step(); }
  run(g, 2); return { g, state: g.player.state };
}
function bonusGame(opts = {}) { const g = newGame({ seed: 9, ...opts }); g.selectFloor(4); g.mode = 'play'; return g; }

// ---------------------------------------------------------------- Item 3: Jump + Punch = high punch
test('J+P = rising high punch on the ground: simultaneous, punch-then-jump, jump-then-punch', () => {
  const sim = arena(); sim.input.press('jump'); sim.input.press('punch'); sim.step();
  assert.equal(sim.player.state, 'airpunch'); assert.ok(sim.player.y > 0 && sim.player.vy > 0, 'left the ground');
  assert.ok(sim.events.some(e => e.type === 'jumppunch'));
  for (let gap = 1; gap <= CHORD_FRAMES - 1; gap++) assert.equal(chord('punch', 'jump', gap).state, 'airpunch', `punch then jump ${gap}f`);
  assert.equal(chord('jump', 'punch', 3).state, 'airpunch', 'jump then punch in the air = high punch, not a kick');
  assert.notEqual(chord('punch', 'jump', CHORD_FRAMES + 3).state, 'airpunch', 'a late jump does not cancel a finished punch');
});

test('J+K stays the jump kick in every order; air kick stays a kick', () => {
  const sim = arena(); sim.input.press('jump'); sim.input.press('kick'); sim.step();
  assert.equal(sim.player.state, 'airkick');
  for (let gap = 1; gap <= CHORD_FRAMES - 1; gap++) assert.equal(chord('kick', 'jump', gap).state, 'airkick');
  assert.equal(chord('jump', 'kick', 3).state, 'airkick');
});

test('P+K still wins over both jump chords; one air attack per jump', () => {
  for (const order of [['jump', 'punch', 'kick'], ['punch', 'jump', 'kick'], ['kick', 'punch', 'jump']]) {
    const g = arena(); for (const b of order) g.input.press(b); g.step();
    assert.equal(g.player.state, 'drop', order.join('+'));
  }
  const g = arena(); g.input.press('jump'); g.step(); run(g, 2); g.input.press('punch'); g.step();
  assert.equal(g.player.state, 'airpunch'); run(g, 20); g.input.press('kick'); g.step();
  assert.equal(g.player.state, 'airpunch', 'second air press ignored');
  run(g, 60); assert.equal(g.player.y, 0); assert.equal(g.player.state, 'idle', 'lands cleanly');
});

test('high punch reaches higher than the jump kick: hall lanterns and the temple bell', () => {
  assert.ok(MOVES.airpunch.yHi > MOVES.airkick.yHi && MOVES.airpunch.yLo > MOVES.airkick.yLo);
  const g = newGame({ floor: 3 }); g.warp('foyer'); g.goons.length = 0;
  const l = g.lanterns.find(x => !x.arena); g.player.x = l.x - 45; g.player.facing = 1;
  g.input.press('jump'); g.input.press('punch'); let n = 0;
  while (l.state === 'hang' && n++ < 40) g.step();
  assert.notEqual(l.state, 'hang', 'J+P knocks the lantern loose');
  const b = newGame(); freeRoam(b); b.goons.length = 0; b.player.x = CFG.bell.x - 40; b.player.facing = 1; b.camX = b.cameraTarget();
  b.input.press('jump'); b.input.press('punch'); n = 0;
  while (!b.bell.rung && n++ < 40) b.step();
  assert.equal(b.bell.rung, 1, 'J+P rings the bell');
});

test('high punch hit plays as a punch (sfx routing) and damages a goon', () => {
  const g = arena(); const e = goonAt(g, g.player.x + 60); e.hp = 99; g.player.facing = 1;
  g.input.press('jump'); g.input.press('punch'); let hit = null;
  for (let i = 0; i < 20 && !hit; i++) { g.step(); hit = g.drain().find(v => v.type === 'hit'); }
  assert.ok(hit && hit.kind === 'airpunch'); assert.equal(e.hp, 99 - MOVES.airpunch.dmg);
});

// ---------------------------------------------------------------- Item 1: boss arena fits the landscape view
for (const viewW of [1266, 1500, 1700]) {
  test(`L1 boss at landscape viewW ${viewW}: no invisible walls, left/right moves Shen through every phase`, () => {
    const g = new Game({ autostart: true, seed: 3, viewW }); g.warp('boss'); g.player.hp = 999;
    const [lo, hi] = g.bounds();
    assert.ok(hi - lo >= Math.min(viewW, g.F.worldLen) - 41, 'player may use the whole visible width');
    settle(g); for (let i = 0; i < 40; i++) g.step();
    const cam = g.cameraTarget();
    assert.ok(cam >= 0 && cam + viewW <= g.F.worldLen + 0.01, 'camera never shows past the world end');
    assert.ok(lo - cam <= 21 && cam + viewW - hi <= 21, 'walls sit at the screen edges');
    const p = g.player, seen = new Set(); let dir = 1, stuck = 0;
    for (let f = 0; f < 8000 && g.mode === 'play'; f++) {
      if (f % 50 === 0) { dir = -dir; g.input.setHeld('left', dir < 0); g.input.setHeld('right', dir > 0); }
      if (f % 17 === 0) g.input.press(f % 34 ? 'punch' : 'kick');
      const x0 = p.x, walk = p.state === 'walk', frozen = g.freeze || g.hitstop > 0;
      g.step(); g.drain(); seen.add(g.boss.frenzy ? 'frenzy' : g.boss.state);
      if (!frozen && walk && p.state === 'walk' && p.x > lo + 1 && p.x < hi - 1 && Math.sign(p.x - x0) !== dir) stuck++;
      if (g.boss.state !== 'ko' && g.boss.hp > 3 && f > 600 && f % 400 === 0) g.damageBoss(8, 'kick');
    }
    assert.equal(stuck, 0); assert.ok(seen.has('taunt') && seen.has('frenzy') && g.boss.state === 'ko', [...seen].join());
  });
}

test('portrait / desktop boss arena is unchanged (arena wider than the view)', () => {
  const g = new Game({ autostart: true, seed: 3, viewW: 540 }); g.warp('boss');
  assert.deepEqual(g.bounds(), [CFG.arena[0] + 20, CFG.arena[1] - 20]);
});

test('stick transitions release only what the stick held, old side first', () => {
  assert.deepEqual(stickTransition('none', 'right'), { release: [], press: ['right'], fire: null });
  assert.deepEqual(stickTransition('right', 'left'), { release: ['right'], press: ['left'], fire: null });
  assert.deepEqual(stickTransition('left', 'none'), { release: ['left'], press: [], fire: null });
  assert.deepEqual(stickTransition('none', 'none'), { release: [], press: [], fire: null }, 'a reset with nothing held never touches keyboard arrows');
});

// ---------------------------------------------------------------- Item 2: Tea House Smash
test('bonus floor metadata, query and the climb skips it', () => {
  assert.ok(FLOORS[4].bonus); assert.equal(FLOORS[4].name, 'BONUS · TEA HOUSE SMASH');
  assert.equal(floorFromQuery('?floor=4'), 4); assert.equal(floorFromQuery('?floor=bonus'), 4); assert.equal(floorFromQuery('?floor=14'), 1);
  const g = newGame({ floor: 3 }); g.warp('pipa'); g.damagePipa(999, 'kick'); run(g, 200);
  const ev = g.drain().find(e => e.type === 'clear'); assert.ok(ev && !ev.last, 'Floor 3 climbs on to Floor 5');
  assert.equal(g.nextFloor(), true); assert.equal(g.floor, 5, 'the climb skips the bonus slot');
});

test('bonus timer: 35 s of sim ticks, counts to 0, then a time-up clear with medal', () => {
  const g = bonusGame(); assert.equal(g.bonus.t, 35 * 60); assert.equal(g.bossInfo().max, 35 * 60);
  let frames = 0; const ev = [];
  while (g.mode === 'play' && frames++ < 5000) { g.step(); ev.push(...g.drain()); }
  assert.equal(g.bonus.t, 0); assert.equal(g.mode, 'clear');
  const c = ev.find(e => e.type === 'clear'); assert.ok(c.bonus); assert.equal(c.medal, medalFor(c.score));
  assert.ok(ev.some(e => e.type === 'frenzy' && e.bonus), 'final 10 s wok frenzy announced');
  const a = bonusGame(), b = bonusGame(); run(a, 900); run(b, 900); assert.equal(a.score, b.score, 'deterministic');
});

test('porcelain shatters for points, ramps the combo, and a fresh stack slides in', () => {
  const g = bonusGame(); g.goons.length = 0; g.bonus.spawnT = g.bonus.wokT = 9999;
  const pr = g.bonus.props[0]; g.player.x = pr.x - 50; g.player.facing = 1;
  const s0 = g.score; g.input.press('kick'); run(g, 20);
  assert.equal(g.bonus.broken, 1); assert.equal(g.score - s0, BONUS[pr.kind]); assert.equal(g.combo, 1);
  run(g, BONUS.respawn + 30); assert.equal(g.bonus.props[0].state, 'up'); assert.equal(g.bonus.props[0].slide, 0);
});

test('no death in the bonus stage: a hit knocks back and resets the multiplier only', () => {
  const g = bonusGame(); g.mult = 5; g.combo = 12; const hp = g.player.hp;
  for (let i = 0; i < 5; i++) { g.player.inv = 0; assert.ok(g.hurtPlayer(3, 1)); settle(g); }
  assert.equal(g.player.hp, hp); assert.equal(g.mode, 'play'); assert.equal(g.mult, 1); assert.equal(g.combo, 0);
});

test('final 10 s: woks stream in; a CLUTCHed wok bowls goons and porcelain', () => {
  const g = bonusGame(); g.bonus.t = 10 * 60 + 1; g.goons.length = 0; g.bonus.spawnT = 9999; run(g, 200);
  assert.ok(g.bonus.frenzy);
  const thrown = []; const h = bonusGame(); h.bonus.t = 600; h.goons.length = 0; h.bonus.spawnT = 9999; h.bonus.wokT = 1;
  for (let i = 0; i < 300; i++) { h.step(); thrown.push(...h.drain().filter(e => e.type === 'wokThrow')); }
  assert.ok(thrown.length >= 5, `stream of woks (${thrown.length})`);
  const k = bonusGame(); k.goons.length = 0; k.bonus.spawnT = 9999; k.woks = [];
  const pr = k.bonus.props[2]; k.player.x = pr.x + 200; k.player.facing = -1;
  k.woks.push({ id: 900, x: k.player.x + 120, y: 100, vx: -6, spin: 0, deflected: false });
  const e = goonAt(k, pr.x + 20); e.hp = 99;
  k.input.press('punch'); let n = 0; while (!k.woks[0]?.deflected && n++ < 30) k.step();
  assert.ok(k.woks[0].deflected, 'wok CLUTCHed back');
  const b0 = k.bonus.broken; run(k, 80);
  assert.ok(k.bonus.broken > b0, 'returned wok shattered porcelain'); assert.ok(e.state !== 'circle', 'and bowled the goon');
});

test('drop-kick a goon into the gong: porcelain shockwave +400', () => {
  const g = bonusGame(); g.goons.length = 0; g.bonus.spawnT = g.bonus.wokT = 9999; g.camX = g.cameraTarget();
  const e = goonAt(g, g.bell.x - 60); e.hp = 99; g.player.x = g.bell.x - 140; g.player.facing = 1;
  g.input.press('punch'); g.input.press('kick'); const ev = [];
  for (let i = 0; i < 60; i++) { g.step(); ev.push(...g.drain()); }
  assert.ok(ev.some(v => v.type === 'shockwave'), ev.map(v => v.type).join());
});

test('gong shockwave breaks every on-screen porcelain piece and adds +400', () => {
  const g = bonusGame(); g.goons.length = 0; g.bonus.spawnT = g.bonus.wokT = 9999; g.camX = g.cameraTarget();
  for (const pr of g.bonus.props) { pr.state = 'up'; pr.slide = 0; }
  const lo = g.camX - 40, hi = g.camX + g.viewW + 40;
  const on = g.bonus.props.filter(pr => pr.x > lo && pr.x < hi);
  assert.ok(on.length >= 3, 'props on screen');
  const s0 = g.score, b0 = g.bonus.broken, ev = [];
  g.bonusShock(g.bell.x); ev.push(...g.drain());
  assert.ok(on.every(pr => pr.state === 'broken'), 'every on-screen prop shattered');
  assert.equal(g.bonus.broken - b0, on.length);
  assert.ok(g.score - s0 >= 400 + on.length * BONUS.vase, `+400 shockwave + each prop (${g.score - s0})`);
  assert.equal(ev.find(v => v.type === 'shockwave')?.pts, 400);
});

test('medal tiers and a clean restart', () => {
  assert.equal(medalFor(0), 'NO MEDAL', 'idling at 0 arms nothing'); assert.equal(medalFor(1), 'BRONZE'); assert.equal(medalFor(60000), 'SILVER'); assert.equal(medalFor(120000), 'GOLD'); assert.equal(medalFor(999999), 'SCREAMING CHICKEN');
  const g = bonusGame(); run(g, 600); g.score = 777; g.restart('start');
  assert.equal(g.bonus.t, 35 * 60); assert.equal(g.score, 0); assert.equal(g.bonus.broken, 0); assert.equal(g.goons.length, 0);
  g.newRun(4); assert.equal(g.floor, 4); assert.equal(g.mode, 'play'); assert.equal(g.bonus.t, 35 * 60);
});

// ---------------------------------------------------------------- Next-Run Blessing (Tea House Smash reward)
test('blessing tiers: each medal unlocks its reward and a new Floor 1 run spends it', async () => {
  const { BLESSINGS: B, medalFor: mf, BONUS: BN } = await import('../src/config.js');
  const want = { BRONZE: { hp: 8, score: 1000, mult: 1, dmg: 0 }, SILVER: { hp: 9, score: 1500, mult: 1, dmg: 0 },
    GOLD: { hp: 10, score: 0, mult: 1.25, dmg: 0 }, 'SCREAMING CHICKEN': { hp: 10, score: 0, mult: 1.5, dmg: 1 } };
  for (const [medal, min] of BN.medals) {
    // earn it: time runs out on Tea House Smash with a score in this tier
    const g = bonusGame(); g.bonus.t = 1; g.score = min; g.step();
    const c = g.drain().find(e => e.type === 'clear');
    assert.equal(c.medal, medal); assert.equal(g.blessing, medal, `${medal} armed`); assert.equal(mf(min), medal);
    // spend it on a fresh Floor 1 run
    g.newRun(1); const w = want[medal], ev = g.drain();
    assert.ok(ev.some(e => e.type === 'blessingUsed' && e.medal === medal));
    assert.equal(g.blessing, null, 'consumed'); assert.equal(g.player.maxHp, w.hp); assert.equal(g.player.hp, w.hp);
    assert.equal(g.score, w.score); assert.equal(g.blessDmg(), w.dmg); assert.deepEqual(B[medal].dmg || 0, w.dmg);
    const s0 = g.score; g.addScore(100); assert.equal(g.score - s0, Math.round(100 * w.mult));
    g.restart('start'); assert.equal(g.player.maxHp, w.hp, 'a restart mid-run keeps the blessing'); assert.equal(g.score, w.score);
    g.newRun(1); assert.equal(g.player.maxHp, 8, 'the next run is unblessed'); assert.equal(g.score, 0);
  }
});

test('SCREAMING CHICKEN blessing adds +1 to CLUTCH and drop-kick damage; the bonus stage never spends it', () => {
  const g = newGame({ blessing: 'SCREAMING CHICKEN', autostart: false }); g.start(); freeRoam(g); g.goons.length = 0; run(g, 3);
  const e = goonAt(g, g.player.x + 60); e.hp = 99; g.player.facing = 1;
  g.input.press('punch'); g.input.press('kick'); for (let i = 0; i < 20 && e.hp === 99; i++) g.step();
  assert.equal(99 - e.hp, 3 + 1, 'drop kick 3 + 1');
  const h = newGame({ blessing: 'GOLD', autostart: false }); h.selectFloor(4); h.start();
  assert.equal(h.blessing, 'GOLD', 'still armed after a bonus run'); assert.equal(h.player.maxHp, 8);
  h.armBlessing('BRONZE'); assert.equal(h.blessing, 'GOLD', 'a lower medal never downgrades an armed blessing');
});
