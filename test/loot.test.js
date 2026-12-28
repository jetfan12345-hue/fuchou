import test from 'node:test';
import assert from 'node:assert/strict';
import { ITEM_DEFS, LEVEL_LOOT, BASE_STATS, LOOT_CAP, applyLootModifiers, chestTier, awardClear, toggleEquip, gearVisual, emptyEquipped } from '../src/loot.js';
import { defaults, validate } from '../src/save.js';
import { CLIMB, GOON_APPROACH_CAP, CFG } from '../src/config.js';
import { newGame, run, freeRoam, goonAt } from './helpers.js';

const loot = () => defaults().loot;

test('empty loot changes nothing; a fake item modifies power / speed', () => {
  const plain = (s) => { const { fx, ...rest } = s; assert.deepEqual(fx.moves, {}); assert.equal(fx.clutchEarly + fx.guard + fx.speedPct, 0); return rest; };
  assert.deepEqual(plain(applyLootModifiers(BASE_STATS, emptyEquipped())), BASE_STATS);
  assert.deepEqual(plain(applyLootModifiers(BASE_STATS, {})), BASE_STATS);
  const fake = { charm_x: { slot: 'robe', mods: { power: 0.1, speed: 0.1 } } };
  const s = applyLootModifiers(BASE_STATS, { robe: 'charm_x' }, fake);
  assert.ok(Math.abs(s.power - 1.1) < 1e-9 && Math.abs(s.speed - 4.4) < 1e-9);
  assert.deepEqual(plain(applyLootModifiers(BASE_STATS, { sash: 'charm_x' }, fake)), BASE_STATS, 'wrong slot does nothing');
});

test('hard cap: gear adds at most +30% power and +0.2 speed; hero always out-walks the goon cap', () => {
  const fake = { a: { slot: 'robe', mods: { power: 9, speed: 9 } }, b: { slot: 'sash', mods: { power: 9, speed: -9 } } };
  const s = applyLootModifiers(BASE_STATS, { robe: 'a' }, fake);
  assert.equal(s.power, 1 + LOOT_CAP.power); assert.ok(Math.abs(s.speed - 4.5) < 1e-9);
  const every = applyLootModifiers(BASE_STATS, Object.fromEntries(Object.values(ITEM_DEFS).map(it => [it.slot, it.id])));
  assert.ok(every.power <= 1.3 && every.speed <= 4.5);
  const g = newGame({ mods: { power: 50, speed: 1 } }); assert.equal(g.mods.power, 1.3); assert.ok(g.mods.speed > GOON_APPROACH_CAP && g.mods.speed === 4.15, 'slow trade-offs floor at 4.15');
});

test('items come from the research doc: sash, headband, wraps, power, light feet, robe (3 tiers each) + 12 fixed boss trophies', () => {
  const bases = new Set(Object.values(ITEM_DEFS).map(it => it.base || it.id));
  assert.deepEqual([...bases].sort(), ['charm_iron', 'charm_jade', 'feet', 'headband', 'power', 'robe', 'sash', 'tech_bell_guard', 'tech_black_ink_palm', 'tech_blade_recall', 'tech_crane_sweep', 'tech_gale_kick', 'tech_ink_brush', 'tech_lantern_feint', 'tech_pipa_step', 'tech_red_counter', 'tech_scar_rush', 'tech_twin_jab', 'tech_wok_spin', 'trophy_blossom_blade', 'trophy_bronze_bell', 'trophy_crane_feather', 'trophy_gale_ribbon', 'trophy_jade_key', 'trophy_master_brush', 'trophy_pipa_pick', 'trophy_red_bracer', 'trophy_scar_pauldron', 'trophy_shadow_lantern', 'trophy_vermilion_seal', 'trophy_wok_lid', 'wraps']);
  for (const it of Object.values(ITEM_DEFS)) assert.ok(it.src && it.name && it.slot, it.id);
  assert.deepEqual(Object.keys(LEVEL_LOOT).map(Number), CLIMB, 'every built level has a chest + trophy');
  assert.ok(Object.values(ITEM_DEFS).filter(it => it.slot === 'trophy').every(it => it.technique === null), 'boss techniques: data slot only');
});

test('chest tier by gold picked up: Brush < 80% <= Inkstone < 95% <= Vermilion Seal', () => {
  assert.equal(chestTier(10, 39), 1); assert.equal(chestTier(30, 39), 1, '77% is no longer enough'); assert.equal(chestTier(32, 39), 2); assert.equal(chestTier(38, 39), 3); assert.equal(chestTier(0, 0), 3);
});

test('floor clear: chest item + fixed trophy, auto-worn, upgrades once per tier, never duplicates', () => {
  const L = loot();
  const a = awardClear(L, 1, 20, 39);
  assert.deepEqual([a.tier, a.item, a.trophy], [1, 'sash_1', 'trophy_wok_lid']);
  assert.equal(L.equipped.sash, 'sash_1'); assert.equal(L.equipped.trophy, 'trophy_wok_lid');
  const again = awardClear(L, 1, 20, 39); assert.deepEqual([again.item, again.trophy], [null, null], 'same tier: nothing new');
  const up = awardClear(L, 1, 38, 39); assert.equal(up.item, 'sash_3'); assert.equal(L.equipped.sash, 'sash_3', 'better tier replaces the worn one');
  const b = awardClear(L, 2, 0, 30); assert.equal(b.item, 'headband_1'); assert.equal(L.equipped.trophy, 'trophy_wok_lid', 'a worn trophy is not swapped');
  assert.deepEqual(L.inv, ['sash_1', 'trophy_wok_lid', 'tech_wok_spin', 'sash_3', 'headband_1', 'trophy_jade_key', 'tech_twin_jab']);
  assert.equal(L.special, 'tech_wok_spin', 'the first technique goes on; the second does not replace it');
  toggleEquip(L, 'trophy_jade_key'); assert.equal(L.equipped.trophy, 'trophy_jade_key');
  toggleEquip(L, 'trophy_jade_key'); assert.equal(L.equipped.trophy, null);
  toggleEquip(L, 'power_3'); assert.equal(L.equipped.power, null, 'cannot wear what you do not own');
  assert.deepEqual(gearVisual(L.equipped), { sash: 3, head: 1, wraps: 0, robe: 0, trophy: null });
  const v = validate({ loot: L }); assert.deepEqual(v.loot, L, 'round-trips through the save');
});

test('power applies at the damage read; same seed + same mods = identical state', () => {
  const hit = (mods) => { const g = newGame({ floor: 1, seed: 4, mods }); freeRoam(g); g.goons.length = 0; const e = goonAt(g, g.player.x + 60); e.hp = 10; g.player.facing = 1;
    g.input.press('kick'); run(g, 20); return e.hp; };
  assert.equal(10 - hit(), 2); assert.ok(Math.abs((10 - hit({ power: 1.2 })) - 2.4) < 1e-9);
  const snap = (mods) => { const g = newGame({ floor: 1, seed: 9, mods }); g.player.x = 300; run(g, 600, (gg, i) => { if (i % 30 === 0) gg.input.press(i % 60 ? 'kick' : 'punch'); gg.input.setHeld('right', i % 90 < 50); });
    return JSON.stringify({ p: [g.player.x, g.player.hp], goons: g.goons.map(e => [e.x, e.hp, e.state]), score: g.score, coins: g.coins.map(c => [c.x, c.y]) }); };
  const m = { power: 1.15, speed: 4.4 };
  assert.equal(snap(m), snap(m)); assert.notEqual(snap(m), snap());
});
