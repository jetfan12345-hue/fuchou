import test from 'node:test';
import assert from 'node:assert/strict';
import { InputBuffer, BUFFER_FRAMES, CHORD_FRAMES } from '../src/sim/input.js';
import { newGame, run } from './helpers.js';

test('buffer window is 4-8 frames and presses expire after it', () => {
  assert.ok(BUFFER_FRAMES >= 4 && BUFFER_FRAMES <= 8);
  const b = new InputBuffer();
  b.press('punch');
  for (let i = 0; i < BUFFER_FRAMES; i++) b.tick();
  assert.ok(b.peek('punch'), 'still buffered at the edge of the window');
  b.tick();
  assert.equal(b.peek('punch'), null, 'expired after the window');
});

test('punch pressed during recovery comes out when the player is free (buffered)', () => {
  const g = newGame();
  g.input.press('kick'); g.step();
  assert.equal(g.player.state, 'kick');
  run(g, 15); // kick lasts 22 frames; now in recovery
  g.input.press('punch');
  run(g, 8);
  assert.equal(g.player.state, 'punch', 'buffered punch fired after kick recovery');
});

test('press made too early (beyond buffer) is dropped', () => {
  const g = newGame();
  g.input.press('kick'); g.step();
  run(g, 3);
  g.input.press('punch'); // 18 frames before kick ends: outside buffer
  run(g, 22);
  assert.notEqual(g.player.state, 'punch');
});

test('Punch+Kick on the same frame = Flying Drop Kick', () => {
  const g = newGame();
  g.input.press('punch'); g.input.press('kick'); g.step();
  assert.equal(g.player.state, 'drop');
  assert.ok(g.player.y > 0 && g.player.vx > 0);
});

test('Kick arriving within the ~110 ms chord window upgrades a punch into a drop kick', () => {
  assert.ok(CHORD_FRAMES * 1000 / 60 >= 100 && CHORD_FRAMES * 1000 / 60 <= 120);
  assert.ok(BUFFER_FRAMES > CHORD_FRAMES, 'first half of a chord is still buffered when the second lands');
  const g = newGame();
  g.input.press('punch'); g.step();
  assert.equal(g.player.state, 'punch');
  run(g, 3);
  g.input.press('kick'); g.step();
  assert.equal(g.player.state, 'drop');
});

test('Kick arriving after the chord window stays a separate attack', () => {
  const g = newGame();
  g.input.press('punch'); g.step();
  run(g, CHORD_FRAMES + 2);
  g.input.press('kick'); g.step();
  assert.notEqual(g.player.state, 'drop');
});

test('drop alias keys (L / C) also fire the drop kick', () => {
  const g = newGame();
  g.input.press('drop'); g.step();
  assert.equal(g.player.state, 'drop');
});
