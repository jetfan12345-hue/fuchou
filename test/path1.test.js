import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { STAGES } from '../src/render/renderer.js';
import { L1_LAYERS } from '../src/render/layers.js';
import { CFG, GOON_DEAD_T } from '../src/config.js';
import { newGame, run } from './helpers.js';

test('Path 1 L1: plates are ordered back to front, lamps sit on the stage lantern posts and skip the bell', () => {
  const d = L1_LAYERS.plates.map(p => p.depth);
  assert.deepEqual(d, [...d].sort((a, b) => a - b)); assert.ok(d.every(v => v > 0 && v < 0.45), 'plates sit behind the willow plate (0.45)');
  assert.ok(L1_LAYERS.dusk > 0 && L1_LAYERS.dusk <= 0.6);
  const lamps = L1_LAYERS.lamps(400);
  assert.ok(lamps.length >= 6); assert.ok(lamps.every(l => Math.abs(l.x - CFG.bell.x) >= 200 || l.x < 1300));
});

test('Path 1: no blur and no ctx.filter in the layer code; light uses paper or ink only', () => {
  const src = readFileSync(new URL('../src/render/layers.js', import.meta.url), 'utf8');
  assert.ok(!/shadowBlur|\.filter\s*=/.test(src)); assert.ok(!/#[0-9a-f]{6}/i.test(src), 'colours come from INK');
});

test('a KO goon fades out and is removed after GOON_DEAD_T frames (faster read of the coin drop)', () => {
  const g = newGame({ floor: 1 }); g.spawnGoon({ from: 'right' }); run(g, 2);
  const e = g.goons[0]; g.killGoon(e); assert.equal(e.state, 'dead');
  run(g, GOON_DEAD_T - 1); assert.ok(g.goons.includes(e), 'still fading');
  run(g, 14); assert.ok(!g.goons.includes(e), 'gone soon after (a few hitstop frames allowed)'); assert.ok(GOON_DEAD_T < 50);
});
