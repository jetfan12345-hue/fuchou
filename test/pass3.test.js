import test from 'node:test';
import assert from 'node:assert/strict';
import { TIER, tierFromQuery, newTier, tierStep, L1_LAYERS, L2_LAYERS, L3_LAYERS, L4_LAYERS, L5_LAYERS, L6_LAYERS, L7_LAYERS, L8_LAYERS, BONUS_LAYERS } from '../src/render/layers.js';
import { STAGES } from '../src/render/renderer.js';
import { DUELISTS } from '../src/sim/duel.js';
import { TRACKS } from '../src/jukebox.js';
import { LEVELS, FLOORS, BONUS } from '../src/config.js';
import { newGame, run } from './helpers.js';

const frames = (s, ms, n) => { for (let i = 0; i < n; i++) tierStep(s, ms); return s; };

test('?tier pin: low/high pin the tier, anything else leaves it on auto', () => {
  assert.equal(tierFromQuery('?tier=low'), 'low'); assert.equal(tierFromQuery('?qa=1&tier=high'), 'high');
  assert.equal(tierFromQuery('?tier=lowest'), null); assert.equal(tierFromQuery('?xtier=low'), null); assert.equal(tierFromQuery(''), null);
  const lo = newTier('?tier=low'), hi = newTier('?tier=high');
  assert.deepEqual([lo.tier, lo.pinned, hi.tier, hi.pinned], ['low', true, 'high', true]);
  frames(hi, 80, 400); assert.equal(hi.tier, 'high', 'a pinned high never drops, however slow');
});

test('auto tier: the first 2 s never count, then ~3 s under 40 fps drops to low for good', () => {
  const s = newTier('');
  frames(s, 100, 20); assert.equal(s.tier, 'high', '2 s of 10 fps load hitches are ignored'); assert.equal(s.slow, 0);
  frames(s, 30, Math.floor(TIER.dropMs / 30) - 2); assert.equal(s.tier, 'high', 'just under 3 s of 33 fps: still high');
  frames(s, 30, 4); assert.equal(s.tier, 'low');
  frames(s, 16, 600); assert.equal(s.tier, 'low', 'stays low');
});

test('auto tier: a 60 Hz phone, a 40 fps-ish device with spikes, and tab-away gaps never trip it', () => {
  const a = frames(newTier(''), 1000 / 60, 60 * 120); assert.equal(a.tier, 'high');
  const b = newTier(''); for (let i = 0; i < 6000; i++) tierStep(b, i % 4 ? 20 : 30); assert.equal(b.tier, 'high', 'one slow frame in four drains, never builds');
  const c = frames(newTier(''), 5000, 50); assert.equal(c.tier, 'high'); assert.equal(c.warm, 0, 'gaps over 250 ms are not frames');
});

test('Path 1: every stage (L1-L8 + bonus) opts in through its own layers.js descriptor', () => {
  assert.equal(STAGES[1].layers, L1_LAYERS); assert.equal(STAGES[2].layers, L2_LAYERS); assert.equal(STAGES[3].layers, L3_LAYERS);
  assert.equal(STAGES[5].layers, L4_LAYERS); assert.equal(STAGES[4].layers, BONUS_LAYERS);
  assert.deepEqual([6, 7, 8, 9].map(id => STAGES[id].layers), [L5_LAYERS, L6_LAYERS, L7_LAYERS, L8_LAYERS]);
});

test('Path 1 descriptors stay inside the style card: dusk <= 0.6, ceiling <= 0.45, plates behind the mid plate, lamps sane', () => {
  for (const [id, L] of [[1, L1_LAYERS], [2, L2_LAYERS], [3, L3_LAYERS], [5, L4_LAYERS], [4, BONUS_LAYERS], [6, L5_LAYERS], [7, L6_LAYERS], [8, L7_LAYERS], [9, L8_LAYERS]]) {
    assert.ok((L.dusk ?? 0) <= 0.6 && (L.duskLow ?? 0) <= 0.3 && (L.ceil?.a ?? 0) <= 0.45, 'stage ' + id);
    for (const p of L.plates || []) assert.ok(p.depth > 0 && p.depth < 0.45);
    if (L.near) assert.ok(L.near.depth > 1 && L.near.stalks.every(s => s >= 0 && s < L.near.w));
    const g = newGame({ floor: id }), lamps = L.lamps(400, g, 0, 1280);
    assert.ok(lamps.length >= 2, 'stage ' + id + ' has light'); assert.ok(lamps.every(l => l.x >= 0 && l.x <= FLOORS[id].worldLen && l.r > 0));
  }
  assert.ok(!BONUS_LAYERS.near && !BONUS_LAYERS.plates, 'the bonus stage stays thin');
});

test('L3 / bonus lamps follow their paper lanterns: a dropped lantern goes dark', () => {
  const g = newGame({ floor: 3 }), n = L3_LAYERS.lamps(400, g).length;
  g.lanterns[0].state = 'down'; assert.equal(L3_LAYERS.lamps(400, g).length, n - 1);
});

test('no boss, level or track shares the hero name SHEN (L7 boss is Brushmaster Mo)', () => {
  assert.equal(DUELISTS.shen.name, 'BRUSHMASTER MO'); assert.equal(FLOORS[8].bossName, 'BRUSHMASTER MO');
  assert.equal(TRACKS.find(t => t.id === 'b7').name, 'Brushmaster Mo');
  const names = [...LEVELS.map(L => L.boss), ...TRACKS.map(t => t.name), ...Object.values(DUELISTS).map(d => d.name), ...Object.values(FLOORS).map(F => F.bossName || '')];
  assert.ok(names.every(n => !/\bshen\b/i.test(n)), names.filter(n => /\bshen\b/i.test(n)).join());
});

test('Tea House Smash: never more than BONUS.maxWoks woks in the air, even in the frenzy stream; scoring unchanged', () => {
  const g = newGame({ floor: 4 }); g.player.inv = 1e9; g.bonus.t = 9 * 60; let most = 0;
  run(g, 9 * 60 - 5, (gg) => { gg.player.inv = 1e9; most = Math.max(most, gg.woks.length); });
  assert.ok(most <= BONUS.maxWoks && most >= 2, 'woks in the air ' + most);
  assert.deepEqual([BONUS.table, BONUS.vase, BONUS.bowl, BONUS.gong], [300, 150, 500, 400]);
});

test('goon KO pushes no callout and plays its spark (no fall-through to RUDE)', async () => {
  const { Renderer } = await import('../src/render/renderer.js');
  const calls = [];
  const self = new Proxy({ g: { player: { x: 0, y: 0, facing: 1 } } }, {
    get: (t, k) => (k in t ? t[k] : (...a) => calls.push(k)),
  });
  Renderer.prototype.onEvent.call(self, { type: 'ko', x: 100, last: true });
  assert.equal(calls.filter((k) => k === 'callout').length, 0);
  assert.equal(calls.filter((k) => k === 'inkSpark').length, 2);
  assert.ok(calls.includes('impact'));
});
