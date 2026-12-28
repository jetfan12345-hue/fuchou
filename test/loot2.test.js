import test from 'node:test';
import assert from 'node:assert/strict';
import { ITEM_DEFS, LEVEL_LOOT, BASE_STATS, SLOTS, SPEED_FLOOR, applyLootModifiers, awardClear, toggleEquip } from '../src/loot.js';
import { defaults, validate, Save, SAVE_KEY } from '../src/save.js';
import { MOVES, GOON_APPROACH_CAP } from '../src/config.js';
import { drawEntity } from '../src/render/fighters.js';
import { newGame, run, freeRoam, goonAt } from './helpers.js';

const modsFor = (tech, charm = null) => applyLootModifiers(BASE_STATS, { charm }, ITEM_DEFS, tech);
const arena = (mods) => { const g = newGame({ floor: 1, seed: 4, mods }); freeRoam(g); g.goons.length = 0; g.player.facing = 1; return g; };
const dealt = (mods, act, dx = 60) => { const g = arena(mods); const e = goonAt(g, g.player.x + dx); e.hp = 20; act(g); run(g, 30); return 20 - e.hp; };
const kick = (g) => g.input.press('kick');
const sweep = (g) => g.startSweep(1);

test('loot v2 data: 12 techniques (one per boss, L1-L12), 2 charms, 3 robe tiers', () => {
  const techs = Object.values(ITEM_DEFS).filter(it => it.slot === 'special');
  assert.equal(techs.length, 12);
  assert.deepEqual(Object.values(LEVEL_LOOT).map(L => L.tech), techs.map(t => t.id), 'every built level teaches its own boss technique');
  for (const t of techs) assert.ok(t.desc && t.fx && LEVEL_LOOT[t.boss]?.tech === t.id, t.id);
  assert.deepEqual(Object.values(ITEM_DEFS).filter(it => it.slot === 'charm').map(c => c.id), ['charm_jade', 'charm_iron']);
  assert.deepEqual(['robe_1', 'robe_2', 'robe_3'].map(id => ITEM_DEFS[id]?.slot), ['robe', 'robe', 'robe']);
  assert.ok(!ITEM_DEFS.robe_1.mods, 'robes are cosmetic only');
  assert.ok(SLOTS.includes('charm'));
  for (const id of [10, 11, 12, 13]) assert.ok(ITEM_DEFS[LEVEL_LOOT[id].trophy] && ITEM_DEFS[LEVEL_LOOT[id].tech], 'L9-L12 rows ship with those levels');
  assert.deepEqual([LEVEL_LOOT[11].charm, LEVEL_LOOT[12].charm], ['charm_jade', 'charm_iron']);
  for (const it of Object.values(ITEM_DEFS)) assert.doesNotMatch(it.name + (it.desc || ''), /[\u3000-\u9fff]/);
});

test('Wok Spin: sweep +1 damage and +2 frames recovery; Crane Sweep: +12 reach, +1 startup', () => {
  assert.equal(dealt(undefined, sweep), 2); assert.equal(dealt(modsFor('tech_wok_spin'), sweep), 3);
  const g = arena(modsFor('tech_wok_spin')); assert.equal(g.moves.sweep.recover, MOVES.sweep.recover + 2);
  const c = arena(modsFor('tech_crane_sweep')); assert.equal(c.moves.sweep.reach, MOVES.sweep.reach + 12); assert.equal(c.moves.sweep.startup, MOVES.sweep.startup + 1);
  assert.equal(dealt(undefined, sweep, 140), 0, 'out of plain sweep reach'); assert.equal(dealt(modsFor("tech_crane_sweep"), sweep, 140), 2, 'Crane Sweep reaches it');
});

test('Twin Jab: punch 1 frame faster, 6 px shorter; Blade Recall: drop kick kb +3, landing +2 frames', () => {
  const g = arena(modsFor('tech_twin_jab')); assert.deepEqual([g.moves.punch.startup, g.moves.punch.reach], [MOVES.punch.startup - 1, MOVES.punch.reach - 6]);
  const b = arena(modsFor('tech_blade_recall')); assert.equal(b.moves.drop.kb, MOVES.drop.kb + 3); assert.equal(b.fx.landExtra, 2);
  assert.equal(MOVES.punch.startup, 3, 'the shared move table is never mutated');
});

test('Pipa Step: a CLUTCH press 2 frames before the white flash lands; without it the same press does not; kick recovers 1 frame slower', () => {
  const tryAt = (mods, early) => { const g = arena(mods); const e = goonAt(g, g.player.x + 80); g.setG(e, 'windup'); e.t = g.GN.windup - g.GN.flash - early; return !!g.findClutchTarget(); };
  assert.equal(tryAt(undefined, 2), false); assert.equal(tryAt(modsFor('tech_pipa_step'), 2), true); assert.equal(tryAt(modsFor('tech_pipa_step'), 3), false);
  assert.equal(tryAt(undefined, 0), true, 'the real flash still works');
  assert.equal(dealt(modsFor('tech_pipa_step'), kick), 2, 'kick damage unchanged (tuned: -1 was a trap)');
  { const g = arena(modsFor('tech_pipa_step')); assert.equal(g.moves.kick.recover, MOVES.kick.recover + 1); }
  assert.equal(modsFor('tech_pipa_step', 'charm_jade').fx.clutchEarly, 3, 'Pipa Step + Jade Charm grace caps at 3 frames');
});

test('Lantern Feint: the first hit after a whiff deals +1, once', () => {
  const g = arena(modsFor('tech_lantern_feint'));
  g.input.press('punch'); run(g, 20); assert.equal(g.player.whiffed, true, 'a punch into air is a whiff');
  const e = goonAt(g, g.player.x + 60); e.hp = 20; g.input.press('punch'); run(g, 20); assert.equal(20 - e.hp, 2);
  e.hp = 20; g.setG(e, 'idle'); e.x = g.player.x + 60; g.input.press('punch'); run(g, 20); assert.equal(20 - e.hp, 1, 'charge spent');
});

test('Ink Brush: every 5th hit of a combo deals +1', () => {
  const g = arena(modsFor('tech_ink_brush')); const e = goonAt(g, g.player.x + 60); e.hp = 99; const hits = [];
  for (let i = 0; i < 5; i++) { const h = e.hp; e.x = g.player.x + 60; g.setG(e, 'idle'); g.input.press('punch'); run(g, 18); hits.push(+(h - e.hp).toFixed(2)); }
  assert.deepEqual(hits, [1, 1, 1, 1, 2]);
});

test('Bell Guard: the first hit taken each wave is 1 lighter (never under 1); walk 3% slower, still above the goon cap', () => {
  const g = arena(modsFor('tech_bell_guard')); g.mode = 'play';
  const hp0 = g.player.hp; g.hurtPlayer(2, 1); assert.equal(hp0 - g.player.hp, 1);
  g.player.inv = 0; const hp1 = g.player.hp; g.hurtPlayer(2, 1); assert.equal(hp1 - g.player.hp, 2, 'only the first hit');
  const h = arena(modsFor('tech_bell_guard')); h.mode = 'play'; const hp2 = h.player.hp; h.hurtPlayer(1, 1); assert.equal(hp2 - h.player.hp, 1, 'min 1');
  assert.ok(Math.abs(g.mods.speed - 4.3 * 0.97) < 1e-3 && g.mods.speed > GOON_APPROACH_CAP);
});

test('charms: Jade = CLUTCH +2, damage x0.95; Iron = kick +1, walk -4%; stacked trade-offs never walk under 4.15', () => {
  const j = modsFor(null, 'charm_jade'); assert.equal(j.fx.clutchEarly, 2); assert.equal(j.power, 0.95);
  assert.equal(dealt(modsFor(null, 'charm_iron'), kick), 3);
  const slow = modsFor('tech_bell_guard', 'charm_iron'); assert.equal(slow.speed, SPEED_FLOOR); assert.ok(SPEED_FLOOR > GOON_APPROACH_CAP);
  const max = applyLootModifiers(BASE_STATS, { power: 'power_3', feet: 'feet_3', charm: 'charm_iron' }, ITEM_DEFS, 'tech_wok_spin');
  assert.ok(max.power <= 1.3 && max.speed <= 4.5);
});

test('drops: a clear teaches the boss technique once; the first goes into an empty special, later ones never replace a pick', () => {
  const L = defaults().loot;
  const a = awardClear(L, 1, 39, 39); assert.equal(a.technique, 'tech_wok_spin'); assert.equal(L.special, 'tech_wok_spin');
  assert.equal(awardClear(L, 1, 39, 39).technique, null, 'replay: no duplicate');
  toggleEquip(L, 'tech_wok_spin'); assert.equal(L.special, null, 'player takes it off');
  awardClear(L, 2, 0, 30); assert.equal(L.special, null, 'a new technique does not override the player choosing none');
  toggleEquip(L, 'tech_twin_jab'); assert.equal(L.special, 'tech_twin_jab');
  toggleEquip(L, 'tech_ink_brush'); assert.equal(L.special, 'tech_twin_jab', 'cannot use what you do not own');
  const v = validate({ loot: L }); assert.equal(v.loot.special, 'tech_twin_jab');
});

test('old saves (fuchou.progress.v1, no charm slot, special: null) migrate: techniques for cleared levels, first one in use', () => {
  const mem = (init) => { const m = new Map(Object.entries(init)); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k) }; };
  const old = { v: 1, unlocked: [1, 2, 3, 5], best: { 1: 900 }, loot: { inv: ['sash_1', 'trophy_wok_lid', 'trophy_jade_key', 'trophy_pipa_pick'],
    equipped: { head: null, robe: null, sash: 'sash_1', wraps: null, feet: null, trophy: 'trophy_wok_lid', power: null }, chests: { 1: 1, 2: 1, 3: 1 }, special: null } };
  const s = new Save(mem({ [SAVE_KEY]: JSON.stringify(old) }));
  assert.equal(SAVE_KEY, 'fuchou.progress.v1'); assert.equal(s.readOnly, false);
  assert.deepEqual(s.data.loot.inv.filter(id => id.startsWith('tech_')), ['tech_wok_spin', 'tech_twin_jab', 'tech_pipa_step']);
  assert.equal(s.data.loot.special, 'tech_wok_spin'); assert.equal(s.data.loot.equipped.charm, null); assert.equal(s.data.loot.equipped.sash, 'sash_1');
  const again = validate(JSON.parse(JSON.stringify(s.data))); assert.deepEqual(again.loot, s.data.loot, 'migration is idempotent');
  const none = validate({ ...JSON.parse(JSON.stringify(s.data)), loot: { ...s.data.loot, special: null } }); assert.equal(none.loot.special, null, 'a saved "none" stays none');
});

test('robe tiers draw on the hero (normal + mono) without throwing', () => {
  const ctx = () => new Proxy({}, { get: (t, k) => (k in t ? t[k] : () => ({ addColorStop() {} })), set: (t, k, v) => { t[k] = v; return true; } });
  const g = newGame({ floor: 1 }); for (const robe of [0, 1, 2, 3]) { g.player.gear = { robe }; for (const m of ['normal', 'mono']) assert.doesNotThrow(() => drawEntity(ctx(), 'hero', g.player, 50, m)); }
});
