import test from 'node:test';
import assert from 'node:assert/strict';
import { Game, DASH } from '../src/sim/game.js';
import { InputBuffer, DOUBLE_TAP_FRAMES, TAP_MAX_HOLD_FRAMES } from '../src/sim/input.js';

const newGame = () => { const g = new Game({ floor: 1, seed: 7 }); g.start(); g.goons.length = 0; g.lock = null; g.player.x = 500; return g; };
const step = (g, n) => { for (let i = 0; i < n; i++) g.step(); };

test('PC angled jumps (jumpL / jumpR): clean diagonal arc, keeps air attack open, ignored mid-air', () => {
  const g = newGame();
  const x0 = g.player.x;
  g.input.press('jumpR');
  g.step();
  assert.equal(g.player.state, 'jump');
  assert.equal(g.player.facing, 1);
  assert.ok(g.player.y > 0 && g.player.vx > 0, 'launches up and right');
  assert.equal(g.player.airKickUsed, false, 'mid-air attack remains available');

  // Pressing jumpL while airborne does not double-jump
  const vyBefore = g.player.vy;
  g.input.press('jumpL');
  g.step();
  assert.ok(g.player.vy < vyBefore, 'no double-jump mid-air');

  // Can follow up with mid-air punch
  g.input.press('punch');
  g.step();
  assert.equal(g.player.state, 'airpunch');
  assert.equal(g.player.airKickUsed, true);
  step(g, 50);
  assert.equal(g.player.y, 0);
  assert.ok(g.player.x > x0 + 60, 'traveled right over the arc');

  // Angled jump left from duck works cleanly
  const x1 = g.player.x;
  g.input.setHeld('down', true); g.step();
  assert.equal(g.player.state, 'duck');
  g.input.setHeld('down', false);
  g.input.press('jumpL'); g.step();
  assert.equal(g.player.state, 'jump');
  assert.equal(g.player.facing, -1);
  assert.ok(g.player.vx < 0);
  step(g, 50);
  assert.ok(g.player.x < x1 - 60, 'traveled left over the arc');
});

test('PC double-tap timing window: quick double-tap triggers dash, slow walk or wide gap does not', () => {
  const inp = new InputBuffer();
  // Quick double-tap right within DOUBLE_TAP_FRAMES
  inp.setHeld('right', true);
  for (let i = 0; i < 4; i++) inp.tick();
  inp.setHeld('right', false);
  for (let i = 0; i < 4; i++) inp.tick();
  inp.setHeld('right', true);
  assert.ok(inp.take('dashR'), 'quick double-tap right emits dashR');

  // 3rd tap immediately does not chain another dash
  inp.setHeld('right', false); inp.tick();
  inp.setHeld('right', true);
  assert.equal(inp.peek('dashR'), null, '3rd tap starts a fresh tap, no chain');
  inp.releaseAll();

  // A 13-frame hold (one past TAP_MAX_HOLD_FRAMES = 12) + a 1-frame gap: inside the 14-frame tap window,
  // so only the max-hold rule can reject it. Covers TAP_MAX_HOLD_FRAMES on its own.
  inp.setHeld('left', true);
  for (let i = 0; i < TAP_MAX_HOLD_FRAMES + 1; i++) inp.tick();
  inp.setHeld('left', false);
  inp.tick();
  inp.setHeld('left', true);
  assert.equal(inp.peek('dashL'), null, 'walking then re-pressing does not dash');
  inp.releaseAll();

  // Gap wider than DOUBLE_TAP_FRAMES does NOT dash
  inp.setHeld('left', true); inp.tick(); inp.tick();
  inp.setHeld('left', false);
  for (let i = 0; i < DOUBLE_TAP_FRAMES + 2; i++) inp.tick();
  inp.setHeld('left', true);
  assert.equal(inp.peek('dashL'), null, 'too-slow second tap does not dash');
  inp.releaseAll();

  // Opposite direction (left then right) does NOT dash
  inp.setHeld('left', true); inp.tick(); inp.setHeld('left', false); inp.tick();
  inp.setHeld('right', true);
  assert.equal(inp.peek('dashR'), null);
  assert.equal(inp.peek('dashL'), null);
  inp.releaseAll();

  // Key repeat (setHeld true twice without release) does NOT dash
  inp.setHeld('right', true); inp.tick(); inp.setHeld('right', true);
  assert.equal(inp.peek('dashR'), null);
  inp.releaseAll();

  // Touch stick (allowTap = false) never triggers double-tap dash
  inp.setHeld('right', true, false); inp.tick();
  inp.setHeld('right', false, false); inp.tick();
  inp.setHeld('right', true, false);
  assert.equal(inp.peek('dashR'), null, 'touch stick wobble never triggers dash');
});

test('PC dash physics, cooldown, and cancel into attack / jump', () => {
  const g = newGame();
  const x0 = g.player.x;
  // Double-tap right through sim
  g.input.setHeld('right', true); step(g, 3);
  g.input.setHeld('right', false); step(g, 3);
  g.input.setHeld('right', true); g.step();
  assert.equal(g.player.state, 'dash');
  assert.equal(g.player.facing, 1);
  assert.ok(g.player.inv >= DASH.invFrames - 1, 'grants startup invulnerability');
  assert.ok(g.player.dashCd > 0, 'sets cooldown');
  g.input.setHeld('right', false);
  step(g, DASH.frames);
  assert.equal(g.player.state, 'idle', 'returns to idle after dash frames');
  assert.ok(g.player.x > x0 + 70, 'covers dash burst distance');

  // Cooldown blocks immediate re-dash
  g.input.press('dashL'); g.step();
  assert.notEqual(g.player.state, 'dash', 'blocked during cooldown');

  // After cooldown expires, dash can cancel cleanly into punch after frame 2
  step(g, DASH.cooldown);
  g.input.press('dashL'); g.step();
  assert.equal(g.player.state, 'dash');
  step(g, 2);
  g.input.press('punch'); g.step();
  assert.equal(g.player.state, 'punch', 'dash cancels into punch');
});
