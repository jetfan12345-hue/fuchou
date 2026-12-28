import test from 'node:test';
import assert from 'node:assert/strict';
import { Save, SAVE_KEY, SAVE_BAK, defaults, validate, clearLevel, continueLevel, isUnlocked, loadSave } from '../src/save.js';
import { LEVELS } from '../src/config.js';

function mem(init = {}) {
  const m = new Map(Object.entries(init));
  return { m, getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k) };
}

test('fresh save: Level 1 only, continue at Level 1', () => {
  const s = new Save(mem());
  assert.deepEqual(s.data.unlocked, [1]); assert.equal(s.data.highest, 1); assert.equal(continueLevel(s.data), 1);
  assert.equal(s.data.v, 1); assert.equal(s.data.gold, 0);
  assert.deepEqual(s.data.loot.equipped, { head: null, robe: null, sash: null, wraps: null, feet: null, trophy: null, power: null, charm: null });
});

test('clearing a level unlocks the next; resume survives a reload at the highest built level', () => {
  const st = mem();
  const a = new Save(st); clearLevel(a.data, 1); clearLevel(a.data, 2); a.data.gold = 57; assert.ok(a.write());
  const b = new Save(st);
  assert.deepEqual(b.data.unlocked, [1, 2, 3]); assert.equal(b.data.highest, 3); assert.equal(continueLevel(b.data), 3);
  assert.equal(b.data.gold, 57, 'gold persists');
  for (const id of [3, 5, 6, 7, 8, 9]) clearLevel(b.data, id); // L8 (id 9) cleared: L9 (id 10) unlocks
  assert.ok(isUnlocked(b.data, 10)); assert.equal(b.data.highest, 9); assert.equal(continueLevel(b.data), 10);
  for (const id of [10, 11, 12, 13]) clearLevel(b.data, id); // the L12 clear has no next level: nothing stray is written
  assert.deepEqual(b.data.unlocked, LEVELS.map(L => L.id)); assert.equal(b.data.highest, 12); assert.equal(continueLevel(b.data), 13, 'continue = highest PLAYABLE level');
});

test('bad or missing JSON falls back safely to Level 1; a good backup wins over a corrupt save', () => {
  assert.deepEqual(new Save(mem({ [SAVE_KEY]: '{not json' })).data.unlocked, [1]);
  assert.deepEqual(new Save(mem({ [SAVE_KEY]: 'null' })).data.unlocked, [1]);
  assert.deepEqual(new Save(mem({ [SAVE_KEY]: '[1,2]' })).data.unlocked, [1]);
  assert.deepEqual(new Save(undefined).data.unlocked, [1], 'no storage at all');
  const good = JSON.stringify({ ...defaults(), unlocked: [1, 2] });
  const s = new Save(mem({ [SAVE_KEY]: '{oops', [SAVE_BAK]: good }));
  assert.equal(s.from, 'backup'); assert.deepEqual(s.data.unlocked, [1, 2]);
});

test('validate: unknown ids, junk numbers and skipped levels are cleaned', () => {
  const d = validate({ v: 1, highest: 99, unlocked: [1, 3, 'x', 999], best: { 1: 500, 77: 3, 2: -4 }, gold: 'NaN', bonusBest: 1e99, blessing: 'FAKE',
    loot: { inv: ['nope'], equipped: { sash: 'nope', bogus: 1 }, chests: { 1: 9, 42: 2 } } });
  assert.deepEqual(d.unlocked, [1, 2, 3], 'L1 has a best (cleared): L2 is derived; junk ids dropped'); assert.equal(d.highest, 3, 'highest derives from unlocked');
  assert.deepEqual(d.best, { 1: 500, 2: 0 }); assert.equal(d.gold, 0); assert.equal(d.blessing, null);
  assert.deepEqual(d.loot.inv, ['tech_wok_spin'], 'L1 chest open = L1 cleared: its technique migrates in'); assert.equal(d.loot.equipped.sash, null); assert.deepEqual(d.loot.chests, { 1: 3 });
});

test('a save from a newer version is never overwritten', () => {
  const raw = JSON.stringify({ v: 2, unlocked: [1, 2, 3] });
  const st = mem({ [SAVE_KEY]: raw }); const s = new Save(st);
  assert.ok(s.readOnly); assert.deepEqual(s.data.unlocked, [1]);
  assert.equal(s.write(), false); assert.equal(st.getItem(SAVE_KEY), raw);
});

test('old keys migrate once and are kept; writes keep a .bak of the last good save; storage errors never throw', () => {
  const st = mem({ 'fuchou.best': '4200', 'fuchou.bonusBest': '9000', 'fuchou.blessing': 'GOLD' });
  const s = new Save(st);
  assert.equal(s.from, 'migrate'); assert.equal(s.data.best[1], 4200); assert.equal(s.data.bonusBest, 9000); assert.equal(s.data.blessing, 'GOLD');
  s.write(); assert.equal(st.getItem('fuchou.best'), '4200', 'old key left in place');
  clearLevel(s.data, 1); s.write();
  assert.deepEqual(JSON.parse(st.getItem(SAVE_BAK)).unlocked, [1, 2], 'a migrated L1 best counts as the L1 clear'); assert.deepEqual(JSON.parse(st.getItem(SAVE_KEY)).unlocked, [1, 2]);
  const boom = { getItem() { throw new Error('denied'); }, setItem() { throw new Error('quota'); } };
  const b = new Save(boom); assert.deepEqual(b.data.unlocked, [1]); assert.equal(b.write(), false);
  assert.equal(loadSave(boom).from, 'migrate');
});

test('every campaign id is unique and the save accepts all 12', () => {
  const ids = LEVELS.map(L => L.id); assert.equal(new Set(ids).size, 12); assert.ok(!ids.includes(4), 'id 4 stays the bonus stage');
  assert.deepEqual(validate({ unlocked: ids }).unlocked, ids);
});

test('validate rejects stray unlock ids when the prior level is not cleared/unlocked', () => {
  const a = validate({ v: 1, unlocked: [1, 10], best: {} });
  assert.deepEqual(a.unlocked, [1]); assert.equal(a.highest, 1);
  const b = validate({ v: 1, unlocked: [1, 2, 5, 13], best: { 1: 500 } });
  assert.deepEqual(b.unlocked, [1, 2]); assert.equal(b.highest, 2);
});
