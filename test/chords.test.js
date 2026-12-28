import test from 'node:test';
import assert from 'node:assert/strict';
import { CHORD_FRAMES } from '../src/sim/input.js';
import { newGame, run, goonAt, freeRoam } from './helpers.js';

function arena() { const g = newGame({ seed: 4 }); freeRoam(g); g.goons.length = 0; run(g, 3); return g; }
// press a, wait `gap` frames, press b; return the player state a few frames later
function chord(a, b, gap) {
  const g = arena();
  g.input.press(a); g.step();
  for (let i = 1; i < gap; i++) g.step();
  if (b) { g.input.press(b); g.step(); }
  run(g, 2);
  return { g, state: g.player.state };
}

test('chord window is ~110 ms (7 frames) and the same for both P/K orders', () => {
  assert.equal(CHORD_FRAMES, 7);
  for (const [a, b] of [['punch', 'kick'], ['kick', 'punch']]) {
    for (let gap = 1; gap <= CHORD_FRAMES; gap++) assert.equal(chord(a, b, gap).state, 'drop', `${a} then ${b} ${gap}f apart`);
    assert.notEqual(chord(a, b, CHORD_FRAMES + 2).state, 'drop', `${a} then ${b} too late`);
  }
});

test('a late chord cannot cancel a move that already connected (no free hit + cancel)', () => {
  for (const first of ['punch', 'kick']) {
    const g = arena(); const e = goonAt(g, g.player.x + 70); e.hp = 99;
    g.player.facing = 1; g.input.press(first); g.step();
    let n = 0; while (!g.player.hitIds.size && n++ < CHORD_FRAMES) g.step();
    assert.ok(g.player.hitIds.size && g.player.t <= CHORD_FRAMES, `${first} connected inside the chord window`);
    g.input.press(first === 'punch' ? 'kick' : 'punch'); g.step();
    assert.equal(g.player.state, first, `${first} that already hit is not cancelled into a drop kick`);
  }
});

test('J+K = jump kick on the ground: simultaneous, kick-then-jump inside the window, and jump-then-kick', () => {
  const sim = arena(); sim.input.press('jump'); sim.input.press('kick'); sim.step();
  assert.equal(sim.player.state, 'airkick'); assert.ok(sim.player.y > 0 && sim.player.vy > 0, 'left the ground');
  for (let gap = 1; gap <= CHORD_FRAMES - 1; gap++) {
    const { g, state } = chord('kick', 'jump', gap);
    assert.equal(state, 'airkick', `kick then jump ${gap}f apart`); assert.ok(g.player.y > 0);
    assert.ok(g.events.some(e => e.type === 'jumpkick'));
  }
  assert.equal(chord('jump', 'kick', 3).state, 'airkick', 'jump then kick = the normal air kick');
  assert.notEqual(chord('kick', 'jump', CHORD_FRAMES + 3).state, 'airkick', 'a late jump does not cancel a finished kick');
});

test('P+K beats J+K when all three land together; J+K needs the ground', () => {
  const g = arena(); g.input.press('jump'); g.input.press('kick'); g.input.press('punch'); g.step();
  assert.equal(g.player.state, 'drop');
  const h = arena(); const k = h.events.length;
  h.input.press('kick'); h.step(); assert.equal(h.player.state, 'kick');
  run(h, 2); h.input.press('jump'); h.step();
  assert.equal(h.player.state, 'airkick'); assert.equal(h.events.slice(k).filter(e => e.type === 'jumpkick').length, 1);
});
