import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { LEVELS, FLOORS, BONUS_STAGE, CLIMB, MAX_PLAYABLE_LEVEL, levelOf, levelById, nextClimb, floorFromQuery } from '../src/config.js';
import { newGame, run } from './helpers.js';

test('LEVELS: 12 levels from the plan, all built (legacy ids 1,2,3,5 then 6-13), bonus kept apart', () => {
  assert.equal(LEVELS.length, 12);
  assert.deepEqual(LEVELS.slice(0, 4).map(L => [L.n, L.id, L.name, L.boss]), [
    [1, 1, 'Misty Pagoda Bridge', 'Iron Wok Zhu'], [2, 2, 'Bamboo Tea Hall', 'The Bamboo Twins'],
    [3, 3, 'Crimson Opera Stage', 'Lady Jade Pipa'], [4, 5, 'Iron Blossom Spire', 'Master Thousand-Blades']]);
  assert.ok(LEVELS.every(L => L.built));
  assert.equal(LEVELS[11].name, 'Summit of the Black Pagoda'); assert.equal(LEVELS[11].boss, 'Lord Black Ink');
  assert.ok(FLOORS[BONUS_STAGE].bonus); assert.equal(levelById(BONUS_STAGE), null);
  assert.deepEqual(CLIMB, [1, 2, 3, 5, 6, 7, 8, 9, 10, 11, 12, 13]);
  assert.deepEqual([1, 2, 3, 5, 6, 9, 4, 99].map(levelOf), [1, 2, 3, 4, 5, 8, 1, 1]);
});

test('climb order: 1 -> 2 -> 3 -> 5 -> 6 ... 13, stops at the top, bonus is never next', () => {
  const reach = LEVELS.filter(L => L.playable).map(L => L.id);
  assert.deepEqual(reach, [1, 2, 3, 5].concat([6, 7, 8, 9, 10, 11, 12, 13].slice(0, MAX_PLAYABLE_LEVEL - 4)), 'reach = built levels up to MAX_PLAYABLE_LEVEL');
  assert.deepEqual([1, 2, 3, 5, 6, 7, 8, 9, 10, 11, 12, 13, 4].map(nextClimb), [1, 2, 3, 5, 6, 7, 8, 9, 10, 11, 12, 13, 4].map(id => (reach.includes(id) && reach[reach.indexOf(id) + 1]) || null));
});

test('Batch 2 build: all 12 levels are built and reachable; the climb ends at L12 (Lord Black Ink)', () => {
  assert.equal(MAX_PLAYABLE_LEVEL, 12);
  for (const L of LEVELS) { assert.ok(L.built && L.playable, 'level ' + L.n); assert.equal(floorFromQuery('?level=' + L.n), L.id); }
  assert.equal(nextClimb(5), 6); assert.equal(nextClimb(9), 10); assert.equal(nextClimb(13), null);
});

test('query: ?level=N by campaign number, legacy ?floor= by stage id, two-digit safe', () => {
  assert.equal(floorFromQuery('?level=4'), 5); assert.equal(floorFromQuery('?level=1'), 1);
  assert.equal(floorFromQuery('?level=7'), LEVELS[6].playable ? 8 : 1); assert.equal(floorFromQuery('?level=9'), 10); assert.equal(floorFromQuery('?level=13'), 1, 'no level 13: falls back to L1');
  assert.equal(floorFromQuery('?floor=5'), 5); assert.equal(floorFromQuery('?floor=12'), 12); assert.equal(floorFromQuery('?floor=14'), 1); assert.equal(floorFromQuery('?floor=bonus'), 4);
});

test('every built level and the bonus stage have a stage renderer entry', async () => {
  const src = readFileSync(new URL('../src/render/renderer.js', import.meta.url), 'utf8');
  const keys = [...src.slice(src.indexOf('export const STAGES'), src.indexOf('};', src.indexOf('export const STAGES'))).matchAll(/^\s+(\d+):/gm)].map(m => +m[1]);
  for (const id of [...CLIMB, BONUS_STAGE]) assert.ok(keys.includes(id), 'stage ' + id);
});

test('a full climb from L1 reaches the top playable level through nextFloor', () => {
  const g = newGame({ floor: 1 }); const seen = [g.floor];
  while (g.nextFloor()) seen.push(g.floor);
  assert.deepEqual(seen, LEVELS.filter(L => L.playable).map(L => L.id));
  run(g, 2); assert.equal(g.mode, 'play');
});

test('index.html: no hard-coded floor buttons left (the selector is generated from LEVELS)', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.ok(!/btn-f[1-5]/.test(html)); assert.ok(!/FLOOR [1-5]/.test(html));
  assert.ok(html.includes('id="floorsel"') && html.includes('id="fs-bonus"'));
});
