import test from 'node:test';
import assert from 'node:assert/strict';
import { defaults, clearLevel, canPlayLevel } from '../src/save.js';
import { LEVELS, BONUS_STAGE } from '../src/config.js';
import { BASE_STATS, LOOT_CAP, applyLootModifiers } from '../src/loot.js';

test('canPlay: a fresh save opens Level 1 and the bonus stage only', () => {
  const d = defaults();
  assert.equal(canPlayLevel(d, LEVELS[0].id), true);
  assert.equal(canPlayLevel(d, BONUS_STAGE), true);
  for (const L of LEVELS.slice(1)) assert.equal(canPlayLevel(d, L.id), false, 'level ' + L.n + ' locked');
});

test('canPlay: clearing a level opens the next playable one, never an unbuilt or capped one', () => {
  const d = defaults();
  for (const L of LEVELS.filter(l => l.built)) clearLevel(d, L.id, {});
  for (const L of LEVELS) assert.equal(canPlayLevel(d, L.id), L.playable, 'level ' + L.n);
  d.unlocked.push(999);
  assert.equal(canPlayLevel(d, 999), false, 'an unknown id is never playable');
});

test('gear over the cap: a table worth +90% power and +1.5 speed is clamped to the caps', () => {
  const fake = {
    a: { id: 'a', slot: 'head', mods: { power: 0.4, speed: 0.5 } },
    b: { id: 'b', slot: 'robe', mods: { power: 0.3, speed: 0.5 } },
    c: { id: 'c', slot: 'power', mods: { power: 0.2, speed: 0.5 } },
  };
  const s = applyLootModifiers(BASE_STATS, { head: 'a', robe: 'b', power: 'c' }, fake);
  assert.equal(s.power, BASE_STATS.power + LOOT_CAP.power);
  assert.equal(s.speed, BASE_STATS.speed + LOOT_CAP.speed);
  const neg = applyLootModifiers(BASE_STATS, { head: 'n' }, { n: { id: 'n', slot: 'head', mods: { power: -5, speed: -5 } } });
  assert.deepEqual({ power: neg.power, speed: neg.speed }, BASE_STATS, 'a negative mod never drops below base');
});
