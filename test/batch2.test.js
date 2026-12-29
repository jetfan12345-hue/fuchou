import test from 'node:test';
import assert from 'node:assert/strict';
import { FLOORS, LEVELS, MOVES, CFG } from '../src/config.js';
import { DUELISTS } from '../src/sim/duel.js';
import { BOSS_PHASES } from '../src/sim/phases.js';
import { ITEM_DEFS, BASE_STATS, applyLootModifiers, awardClear } from '../src/loot.js';
import { defaults, validate } from '../src/save.js';
import { drawEntity } from '../src/render/fighters.js';
import * as S10 from '../src/render/stage10.js';
import { L9_LAYERS, L10_LAYERS, L11_LAYERS, L12_LAYERS } from '../src/render/layers.js';
import { newGame, run, freeRoam, goonAt } from './helpers.js';

const B2 = [[10, 'gale', 'galetwins', 9], [11, 'warden', 'warden', 10], [12, 'scars', 'scars', 11], [13, 'blackink', 'blackink', 12]];
const ctx = () => new Proxy({}, { get: (t, k) => (k in t ? t[k] : () => ({ addColorStop() {} })), set: (t, k, v) => { t[k] = v; return true; } });
const duel = (id, warp) => { const g = newGame({ floor: id, seed: 7 }); g.warp(warp); run(g, 2); return g; };
const modsFor = (tech, charm = null) => applyLootModifiers(BASE_STATS, { charm }, ITEM_DEFS, tech);
const noHit = { dmg: 0, score: 0, hitstop: 0, trauma: 0 };

test('L9-L12: stage ids 10-13 with a duelist boss each, story text, warps, and a stage renderer', () => {
  for (const [id, key, warp, n] of B2) {
    const L = LEVELS[n - 1]; assert.equal(L.id, id); assert.ok(L.built && L.playable && L.sub && L.tip && L.story, 'level ' + n);
    assert.equal(FLOORS[id].boss, key); assert.equal(FLOORS[id].bossName, DUELISTS[key].name); assert.equal(FLOORS[id].waves.length, 3);
    const g = duel(id, warp); assert.ok(g.duel && g.duel.state === 'taunt'); assert.equal(g.bossInfo().name, DUELISTS[key].name);
  }
  assert.equal(LEVELS[11].boss, 'Lord Black Ink');
});

test('Gale-Fist Twins: the other twin steps out behind you, then the normal wind-up and white flash', () => {
  const g = duel(10, 'galetwins'), d = g.duel, p = g.player; g.setD('idle'); g.drain();
  d.def = { ...d.def, swap: 1 }; const before = Math.sign(d.x - p.x);
  g.duelChoose();
  assert.equal(d.state, 'strikeWind'); assert.equal(Math.sign(d.x - p.x), -before, 'now on the other side');
  assert.ok(g.drain().some(e => e.type === 'duelSwap'));
  run(g, 30); assert.ok(g.duelFlashing() || d.state !== 'strikeWind' || d.feint, 'the flash still comes');
});

test('Warden Bronze-Lock answers plain hits after 3 (others after 5); armor glances plain hits', () => {
  const g = duel(11, 'warden'), d = g.duel; g.setD('idle');
  const hp0 = d.hp; g.hitDuel({ ...noHit, dmg: 2 }, 'kick'); assert.ok(Math.abs(hp0 - d.hp - 2 * DUELISTS.warden.armor) < 1e-9, 'kick lands at 70%');
  g.setD('idle'); g.hitDuel(noHit, 'punch'); g.setD('idle'); g.hitDuel(noHit, 'punch');
  assert.equal(d.state, 'strikeWind', 'third plain hit: he answers with a strike');
});

test('Lord Black Ink: four phases, his shadows on the last one, and they go down with him', () => {
  assert.deepEqual(BOSS_PHASES.blackink.map(p => p.at), [0.75, 0.5, 0.33, 0.15]);
  const g = duel(13, 'blackink'), d = g.duel; g.setD('idle'); g.goons.length = 0;
  g.damageDuel(d.hp - d.maxHp * 0.14, 'clutch');
  assert.equal(d.phase, 4); assert.equal(g.goons.filter(e => e.ink && e.hp > 0).length, 2);
  g.damageDuel(9999, 'clutch');
  assert.equal(d.state, 'ko'); assert.equal(g.goons.filter(e => e.ink && e.hp > 0).length, 0);
});

test('every L9-L12 duelist and his projectiles draw in every state and mode without throwing', () => {
  for (const [, key] of B2) for (const state of ['taunt', 'idle', 'strikeWind', 'strike', 'sweepWind', 'sweep', 'throwWind', 'throw', 'rec', 'stagger', 'rise', 'ko'])
    for (const mode of ['normal', 'flash', 'mono']) assert.doesNotThrow(() => drawEntity(ctx(), 'duel', { kind: 'duel', style: key, def: DUELISTS[key], state, t: 12, facing: -1, x: 0, y: 0 }, 100, mode), key + ' ' + state + ' ' + mode);
  for (const n of [10, 11, 12, 13]) {
    assert.doesNotThrow(() => S10['drawMid' + n](ctx(), 3000, 1280, 464, 50)); assert.doesNotThrow(() => S10['drawStage' + n](ctx(), 3000, 1280, 720, 464, 50));
  }
  for (const L of [L9_LAYERS, L10_LAYERS, L11_LAYERS, L12_LAYERS]) for (const l of L.lamps(464, null, 2800, 1280)) assert.ok(Number.isFinite(l.x + l.y + l.r));
});

test('L9-L12 drops (spec C6): robe chests by gold, L10/L11 at least Inkstone/Seal, charms granted but never auto-worn, L12 power then robe', () => {
  const fresh = () => defaults().loot;
  let L = fresh(), a = awardClear(L, 10, 32, 39);
  assert.deepEqual([a.item, a.trophy, a.technique, a.charm], ['robe_2', 'trophy_gale_ribbon', 'tech_gale_kick', null]); assert.equal(L.equipped.robe, 'robe_2');
  L = fresh(); a = awardClear(L, 11, 0, 39);
  assert.deepEqual([a.item, a.trophy, a.technique, a.charm], ['robe_2', 'trophy_red_bracer', 'tech_red_counter', 'charm_jade']); assert.equal(L.equipped.charm, null, 'a trade-off charm is the player\'s pick');
  L = fresh(); a = awardClear(L, 12, 0, 39); assert.deepEqual([a.item, a.charm], ['robe_3', 'charm_iron']);
  L = fresh(); a = awardClear(L, 13, 0, 39); assert.equal(a.item, 'power_3'); assert.equal(a.trophy, 'trophy_vermilion_seal');
  L = fresh(); L.inv.push('power_3'); a = awardClear(L, 13, 0, 39); assert.equal(a.item, 'robe_3', 'power 3 already owned: the Seal robe instead');
  assert.equal(awardClear(L, 11, 0, 39).charm, 'charm_jade'); assert.equal(awardClear(L, 11, 0, 39).charm, null, 'never twice');
});

test('L9-L12 techniques: Gale Kick, Red Counter, Scar Rush, Black Ink Palm', () => {
  const gk = newGame({ floor: 1, mods: modsFor('tech_gale_kick') });
  assert.ok(Math.abs(gk.moves.airkick.flyVx - (MOVES.airkick.flyVx - 0.64)) < 1e-9); assert.equal(gk.moves.airkick.dmg, MOVES.airkick.dmg + 1);
  assert.equal(MOVES.airkick.flyVx, 6.4, 'the shared move table is never mutated');
  const at = (mods, t) => { const g = newGame({ floor: 1, seed: 4, mods }); freeRoam(g); g.goons.length = 0; const e = goonAt(g, g.player.x + 80); g.setG(e, 'windup'); e.t = t; return [g, !!g.findClutchTarget()]; };
  const first = newGame({ floor: 1 }).GN.windup - newGame({ floor: 1 }).GN.flash;
  assert.equal(at(undefined, first)[1], true); assert.equal(at(modsFor('tech_red_counter'), first)[1], false, 'first flash frame no longer counts');
  const [rc, ok] = at(modsFor('tech_red_counter'), first + 1); assert.ok(ok); assert.equal(rc.clutchBonus(), 1);
  assert.equal(modsFor('tech_red_counter', 'charm_jade').fx.clutchEarly, 1, 'with the Jade Charm: net +1 grace');
  assert.equal(modsFor('tech_scar_rush').speed, +(CFG.player.speed * 1.04).toFixed(4)); assert.ok(modsFor('tech_scar_rush').speed <= CFG.player.speed + 0.2);
  const palm = (hp) => { const g = newGame({ floor: 1, seed: 4, mods: modsFor('tech_black_ink_palm') }); freeRoam(g); g.goons.length = 0; g.player.facing = 1; g.player.hp = hp;
    const e = goonAt(g, g.player.x + 60); e.hp = 20; g.input.press('kick'); run(g, 30); return 20 - e.hp; };
  assert.equal(palm(8), 2); assert.equal(palm(2), 3, '+1 on every hit at 2 HP or less');
});

test('save: an L12 clear writes nothing past L12; unknown ids (14+) never survive validate', () => {
  const d = validate({ v: 1, unlocked: [1, 2, 3, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15], best: { 13: 900 } });
  assert.deepEqual(d.unlocked, LEVELS.map(L => L.id)); assert.equal(d.highest, 12);
});
