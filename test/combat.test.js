import test from 'node:test';
import assert from 'node:assert/strict';
import { newGame, run, settle, goonAt, freeRoam } from './helpers.js';
import { GOON, CLUTCH, CFG } from '../src/config.js';

test('CLUTCH: attack during wind-up flash triggers counter + 120-180 ms freeze-cut', () => {
  const g = newGame();
  const e = goonAt(g, g.player.x + 90, 'windup');
  e.t = GOON.windup - GOON.flash + 2; // inside flash
  g.input.press('punch'); g.step();
  assert.equal(g.clutchCount, 1);
  assert.equal(g.player.state, 'clutch');
  assert.ok(g.freeze, 'freeze-cut active');
  const ms = g.freeze.max * 1000 / 60;
  assert.ok(ms >= 120 && ms <= 180, `freeze ${ms}ms`);
  assert.equal(e.state, 'launched');
  assert.ok(g.stamps.some(s => s.kind === 'seal'), 'vermilion seal stamped');
  assert.equal(g.mult, 2);
  const ev = g.drain().find(x => x.type === 'clutch');
  assert.ok(ev && typeof ev.angle === 'number');
  run(g, CLUTCH.freezeFrames);
  assert.equal(g.freeze, null, 'freeze ends');
});

test('CLUTCH: attack before the flash is a normal hit, not a counter', () => {
  const g = newGame();
  const e = goonAt(g, g.player.x + 70, 'windup');
  e.t = 2;
  g.input.press('punch'); run(g, 6);
  assert.equal(g.clutchCount, 0);
});

test('CLUTCH miss: the strike lands and breaks the multiplier', () => {
  const g = newGame();
  g.mult = 3;
  const e = goonAt(g, g.player.x + 70, 'windup');
  e.facing = -1; g.ticket.holder = e;
  run(g, GOON.windup + 4);
  assert.equal(g.player.hp, CFG.player.hp - 1 * g.easeK()); // gentle ease, Dec 28
  assert.equal(g.mult, 1);
});

test('ticket system: never more than one goon swinging at a time', () => {
  const g = newGame();
  g.lock = { min: 0, max: 1200 };
  g.player.x = 600;
  for (const x of [380, 450, 760, 830, 900]) goonAt(g, x);
  let maxSwing = 0, swings = 0, prev = 0;
  g.player.inv = 1e9; // keep the player alive for the soak
  run(g, 1800, () => {
    const n = g.activeSwingers();
    maxSwing = Math.max(maxSwing, n);
    if (n === 1 && prev === 0) swings++;
    prev = n;
  });
  assert.equal(maxSwing, 1);
  assert.ok(swings >= 5, `goons took turns (${swings} swings)`);
});

test('shoji: a drop-kicked goon smashes the screen and leaves a permanent silhouette stamp', () => {
  const g = newGame();
  freeRoam(g); const s = g.shoji[0];
  g.player.x = s.x - 200; g.player.facing = 1;
  const e = goonAt(g, s.x - 130);
  g.input.press('punch'); g.input.press('kick');
  run(g, 40);
  assert.ok(s.broken, 'shoji broken');
  assert.ok(g.stamps.some(st => st.kind === 'silhouette' && st.x === s.x), 'ink silhouette stamped');
  assert.ok(g.events.some(ev => ev.type === 'shoji' && ev.byGoon));
  assert.ok(e.hp < 4);
});

test('shoji: can also be punched open (no soft-lock)', () => {
  const g = newGame();
  freeRoam(g); const s = g.shoji[0];
  g.player.x = s.x - 60; g.player.facing = 1;
  for (let i = 0; i < 3; i++) { g.input.press('punch'); run(g, 16); }
  assert.ok(s.broken);
});

test('temple bell: goon launched into it rings a screen-wide gong that stuns every on-screen enemy', () => {
  const g = newGame();
  freeRoam(g); const bx = CFG.bell.x;
  g.player.x = bx - 190; g.player.facing = 1; g.camX = bx - 480; g.viewW = 960;
  const target = goonAt(g, bx - 120);
  const others = [goonAt(g, bx - 420), goonAt(g, bx + 300), goonAt(g, bx + 120)];
  g.input.press('drop');
  run(g, 30);
  assert.equal(g.bell.rung, 1);
  const gong = g.events.find(ev => ev.type === 'gong');
  assert.ok(gong && gong.stunned >= 3, 'stunned the rest');
  for (const o of others) assert.ok(['stunned', 'launched', 'down'].includes(o.state), o.state);
  assert.ok(target.hp < 4);
});

test('kill: KO stamps a splat and a feather that persist until restart', () => {
  const g = newGame();
  const e = goonAt(g, g.player.x + 60); e.hp = 1;
  g.input.press('kick'); run(g, 60);
  assert.equal(e.state === 'dead' || e.remove, true);
  assert.ok(g.stamps.some(s => s.kind === 'feather'));
  g.restart();
  assert.equal(g.stamps.length, 0);
});
