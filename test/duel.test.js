import test from 'node:test';
import assert from 'node:assert/strict';
import { newGame, run, settle } from './helpers.js';
import { FLOORS, LEVELS, CLIMB, BLADE, floorFromQuery, nextClimb } from '../src/config.js';
import { DUEL, DUELISTS } from '../src/sim/duel.js';
import { BOSS_PHASES } from '../src/sim/phases.js';
import { LEVEL_LOOT, ITEM_DEFS } from '../src/loot.js';
import { MUSIC_MAP, STINGERS, MOGUL_MUSIC, LOOP_SAMPLES, loopSeconds } from '../src/audio/audio.js';

const LV = [[6, 'fang', 5], [7, 'wei', 6], [8, 'shen', 7], [9, 'bell', 8]];
const WARP = { fang: 'fang', wei: 'wei', shen: 'shen', bell: 'general' };
function duel(id, key) { const g = newGame({ floor: id }); g.warp(WARP[key]); return g; }
const toState = (g, s, max = 4000) => { for (let i = 0; i < max && g.duel.state !== s; i++) { g.player.hp = g.player.maxHp; g.player.inv = 0; g.step(); } return g.duel.state === s; };

test('Levels 5-8: built on stage ids 6-9 with a duelist boss, funk music, warps, query and climb', () => {
  for (const [id, key, n] of LV) {
    const L = LEVELS[n - 1]; assert.equal(L.id, id); assert.ok(L.built && L.sub && L.tip && L.story, 'level ' + n);
    assert.equal(FLOORS[id].boss, key); assert.equal(FLOORS[id].bossName, DUELISTS[key].name); assert.ok(FLOORS[id].funk);
    assert.ok(MUSIC_MAP[FLOORS[id].bgm] && MUSIC_MAP[FLOORS[id].bossBgm], 'v2 loops wired');
    assert.equal(floorFromQuery('?level=' + n), L.playable ? id : 1, 'reachable only under MAX_PLAYABLE_LEVEL');
    const g = duel(id, key); assert.equal(g.floor, id); assert.ok(g.duel && g.duel.state === 'taunt'); assert.equal(g.bossInfo().name, DUELISTS[key].name);
  }
  assert.deepEqual(CLIMB.slice(4, 8), [6, 7, 8, 9]); assert.equal(nextClimb(9), 10);
  assert.equal(MUSIC_MAP[FLOORS[6].bgm], 'ace_l05_lantern_alley_jade_funk'); assert.equal(MUSIC_MAP[FLOORS[9].bossBgm], 'ace_boss08_iron_bell_general_monk');
});

test('music: v2 loops use their own sample counts (not 40 s for all); funk stingers listed', () => {
  assert.equal(LOOP_SAMPLES.ace_boss08_iron_bell_general_monk, 1512378);
  assert.equal(loopSeconds('ace_l12_summit_funk'), 48); assert.equal(loopSeconds('menu_loop_ace_chant'), 40);
  for (const id of ['stinger_win_funk', 'stinger_lose_funk']) { assert.ok(MOGUL_MUSIC.includes(id)); assert.ok(Object.values(STINGERS).includes(id)); }
});

test('loot: one chest line + one fixed trophy per new level; L6-L8 chests start at Inkstone', () => {
  for (const [id] of LV) { const L = LEVEL_LOOT[id]; assert.ok(ITEM_DEFS[L.trophy] && ITEM_DEFS[L.trophy].slot === 'trophy' && ITEM_DEFS[L.chest + '_1']); }
  assert.equal(LEVEL_LOOT[6].chest, 'feet'); for (const id of [7, 8, 9]) assert.equal(LEVEL_LOOT[id].minTier, 2);
  for (let t = 1; t <= 3; t++) assert.ok(ITEM_DEFS['feet_' + t].mods.speed <= 0.2);
});

test('every duelist: taunt -> fight; the strike flashes white for >= 16 frames, only at the end of its wind-up', () => {
  assert.ok(DUEL.flash >= 16 && DUEL.strikeWind - DUEL.flash >= 16, 'learnable: a tell before the flash, a flash long enough to read');
  for (const [id, key] of LV) {
    const g = duel(id, key);
    assert.ok(toState(g, 'strikeWind'), key + ' strikes');
    let on = 0, first = null;
    for (let i = 0; i < 200 && g.duel.state === 'strikeWind'; i++) { if (g.duelFlashing()) { on++; first ??= g.duel.t; } g.step(); }
    if (!g.duel.feint) { assert.equal(on, DUEL.flash, key + ' flash length'); assert.equal(first, DUEL.strikeWind - DUEL.flash); }
  }
});

test('CLUTCH on the flash: damage + stagger for every duelist', () => {
  for (const [id, key] of LV) {
    const g = duel(id, key), d = g.duel, p = g.player;
    toState(g, 'strikeWind'); d.feint = false;
    while (!g.duelFlashing()) g.step();
    p.x = d.x - d.facing * 120; p.facing = d.facing * -1;
    const hp = d.hp; g.input.press('kick'); g.step(); settle(g);
    assert.equal(d.state, 'stagger', key); assert.ok(d.hp <= hp - DUEL.clutchDmg + 1e-9, key + ' clutch damage');
  }
});

test('phases: feints from 66%, the rise at 50% (locked: no stagger), guard breaks from 33%', () => {
  for (const [id, key] of LV) {
    const ph = BOSS_PHASES[key]; assert.equal(ph[0].at, 0.66); assert.ok(ph[0].feint > 0); assert.equal(ph[1].enter, 'rise'); assert.equal(ph[2].at, 0.33); assert.ok(ph[2].guardBreak > 0);
    const g = duel(id, key), d = g.duel; g.hitDuel({ dmg: 0, score: 0, hitstop: 0, trauma: 0 }, 'punch'); // ends the taunt
    assert.equal(g.bossKnobs(key, d).feint, 0, 'phase 1: no feints');
    g.damageDuel(d.maxHp * 0.35, 'clutch'); assert.ok(g.bossKnobs(key, d).feint > 0, 'feints from 66%');
    g.damageDuel(d.maxHp * 0.16, 'clutch'); assert.equal(d.state, 'rise'); assert.ok(d.phase2);
    assert.ok(g.events.some(e => e.type === 'duelPhase2' && e.text === DUELISTS[key].phase2));
    g.clutchDuel(d); assert.equal(d.state, 'rise', 'the rise cannot be staggered');
    g.damageDuel(d.maxHp * 0.2, 'clutch'); assert.ok(g.bossKnobs(key, d).guardBreak > 0, 'guard break from 33%');
    g.damageDuel(999, 'clutch'); assert.equal(d.state, 'ko'); assert.ok(g.events.some(e => e.type === 'bossKO' && e.boss === key));
  }
});

test('Wei sweep: grounded hero is hit, a jumping hero clears it', () => {
  for (const jump of [false, true]) {
    const g = duel(7, 'wei'), d = g.duel, p = g.player;
    g.hitDuel({ dmg: 0, score: 0, hitstop: 0, trauma: 0 }, 'punch');
    p.x = d.x + 120; d.facing = 1; g.setD('sweepWind'); d.t = 1;
    const hp = p.hp;
    for (let i = 0; i < DUEL.sweepWind + DUEL.sweepActive + 2; i++) { if (jump && d.state === 'sweepWind' && d.t === DUEL.sweepWind - 8) g.input.press('jump'); g.step(); d.facing = 1; }
    if (jump) assert.equal(p.hp, hp, 'jumped the sweep'); else assert.ok(p.hp < hp, 'swept');
  }
});

test('throws ride the blade lanes with their own art; a white one punched back hurts and staggers', () => {
  const g = duel(6, 'fang'), d = g.duel;
  assert.ok(toState(g, 'throw'));
  run(g, 3); assert.ok(g.blades.length && g.blades.every(b => b.look === 'lantern'));
  const g2 = duel(8, 'shen'), d2 = g2.duel; g2.hitDuel({ dmg: 0, score: 0, hitstop: 0, trauma: 0 }, 'punch'); g2.setD('idle');
  const b = g2.launchBlade('high', 0, { x: d2.x - 40, vx: BLADE.speed, white: true, warn: 0 }); b.look = 'ink'; b.deflected = true;
  const hp = d2.hp; g2.step(); assert.ok(d2.hp < hp && d2.state === 'stagger');
});

test('Iron Bell General armor: plain hits glance until a CLUTCH / deflect / drop kick staggers him', () => {
  const g = duel(9, 'bell'), d = g.duel;
  g.hitDuel({ dmg: 0, score: 0, hitstop: 0, trauma: 0 }, 'punch'); g.setD('idle');
  let hp = d.hp; g.damageDuel(2, 'kick'); assert.ok(Math.abs(hp - d.hp - 2 * DUELISTS.bell.armor) < 1e-9);
  g.setD('stagger'); d.stagT = 60; hp = d.hp; g.damageDuel(2, 'kick'); assert.ok(Math.abs(hp - d.hp - 2) < 1e-9, 'full damage while staggered');
});

test('full scripted climbs: every new floor runs waves -> duel -> KO -> clear without throwing', () => {
  for (const [id, key] of LV) {
    const g = newGame({ floor: id }); let f = 0;
    while (g.mode !== 'clear' && f++ < 60 * 400) {
      const p = g.player; p.hp = p.maxHp;
      const d = g.duel, foes = [...g.goons.filter(e => e.hp > 0 && e.state !== 'dead'), ...(d && d.hp > 0 ? [d] : [])];
      const near = foes.sort((a, b) => Math.abs(a.x - p.x) - Math.abs(b.x - p.x))[0];
      g.input.setHeld('right', false); g.input.setHeld('left', false);
      if (d && g.duelFlashing() && Math.abs(d.x - p.x) < 200) g.input.press('kick');
      else if (near && Math.abs(near.x - p.x) < 90) { p.facing = Math.sign(near.x - p.x) || p.facing; g.input.press(f % 3 ? 'punch' : 'kick'); }
      else g.input.setHeld(near && near.x < p.x ? 'left' : 'right', true);
      g.step();
    }
    assert.equal(g.mode, 'clear', key + ' floor clears');
    const c = g.events.find(e => e.type === 'clear'); assert.equal(c.floor, id); assert.equal(c.last, nextClimb(id) === null);
  }
});

test('Batch 1 ramp: effective boss HP never drops L5 -> L8 (armor counts), so L8 is never the shorter fight', () => {
  const eff = ['fang', 'wei', 'shen', 'bell'].map(k => DUELISTS[k].hp / (DUELISTS[k].armor || 1));
  for (let i = 1; i < eff.length; i++) assert.ok(eff[i] >= eff[i - 1], 'L' + (i + 5) + ' ' + eff.join(','));
  assert.deepEqual(['fang', 'wei', 'shen', 'bell'].map(k => DUELISTS[k].hp), [64, 72, 72, 78], 'bossbot-tuned 2026-12-17');
});
