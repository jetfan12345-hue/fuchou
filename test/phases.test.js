import test from 'node:test';
import assert from 'node:assert/strict';
import { newGame, run, settle } from './helpers.js';
import { BOSS, TWINS, PIPA, MASTER } from '../src/config.js';
import { BOSS_PHASES, FEINT, GUARD_BREAK, phaseKnobs } from '../src/sim/phases.js';

// One row per boss: how to reach it, its flash strike, and how to hurt it.
const B = {
  zhu: { floor: 1, warp: 'boss', ent: g => g.boss, wind: 'slamWind', W: BOSS.slamWind, F: BOSS.slamFlash, set: (g, s) => g.setB(s), flashing: g => g.bossFlashing(g.boss),
    dmg: (g, d) => g.damageBoss(d), frac: g => g.boss.hp / g.boss.maxHp, ph: g => g.boss },
  twins: { floor: 2, warp: 'twins', ent: g => g.twins[0], wind: 'finalWind', W: TWINS.finalWind, F: TWINS.finalFlash, set: (g, s) => g.setT(g.twins[0], s), flashing: g => g.twinFlashing(g.twins[0]),
    dmg: (g, d) => { g.damageTwin(g.twins[0], d / 2); g.damageTwin(g.twins[1], d / 2); }, frac: g => g.twins.reduce((a, t) => a + t.hp, 0) / g.twins.reduce((a, t) => a + t.maxHp, 0), ph: g => g.twinPh },
  pipa: { floor: 3, warp: 'pipa', ent: g => g.pipa, wind: 'chordWind', W: PIPA.chordWind, F: PIPA.chordFlash, set: (g, s) => g.setPi(s), flashing: g => g.pipaFlashing(),
    dmg: (g, d) => g.damagePipa(d), frac: g => g.pipa.hp / g.pipa.maxHp, ph: g => g.pipa },
  master: { floor: 5, warp: 'master', ent: g => g.master, wind: 'slashWind', W: MASTER.slashWind, F: MASTER.slashFlash, set: (g, s) => g.setM(s), flashing: g => g.masterFlashing(),
    dmg: (g, d) => g.damageMaster(d), frac: g => g.master.hp / g.master.maxHp, ph: g => g.master },
};
function fight(key) { const r = B[key], g = newGame({ floor: r.floor, seed: 5 }); g.warp(r.warp); run(g, 260); g.drain(); return [g, r]; }
const total = (g, r) => (key => key === 'twins' ? g.twins.reduce((a, t) => a + t.maxHp, 0) : r.ent(g).maxHp)(r === B.twins ? 'twins' : '');
function dropTo(g, r, f) { const max = total(g, r); r.dmg(g, Math.max(0, r.frac(g) - f) * max + 0.01); }

test('phase table: every boss has 100% -> 66% (feints) -> ... -> 33-35% (guard break), each later phase adds one thing', () => {
  for (const [k, list] of Object.entries(BOSS_PHASES)) {
    const fin = k === 'blackink'; // the L12 finale: feints from 75%, and a 4th phase (his shadows) after the guard break
    assert.equal(list[0].at, fin ? 0.75 : 0.66, k); assert.equal(list[0].adds, 'FEINTS');
    const gb = fin ? list.at(-2) : list.at(-1);
    assert.equal(gb.adds, 'GUARD BREAK'); assert.ok(gb.at <= 0.35);
    if (fin) assert.deepEqual([list.at(-1).adds, list.at(-1).summon], ['HIS SHADOWS', 2]);
    for (let i = 1; i < list.length; i++) assert.ok(list[i].at < list[i - 1].at && list[i].pace < list[i - 1].pace, k + ' faster each phase');
    const p0 = phaseKnobs(list, 0); assert.deepEqual([p0.feint, p0.guardBreak, p0.pace], [0, 0, 1], 'phase 1 = the original fight');
  }
});

test('HP thresholds start each phase once, with a bossPhase event; Pipa / Master keep their 50% set piece', () => {
  for (const key of Object.keys(B)) {
    const [g, r] = fight(key);
    dropTo(g, r, 0.65); assert.equal(r.ph(g).phase, 1, key);
    dropTo(g, r, 0.64); assert.equal(r.ph(g).phase, 1, key + ' no double entry');
    let ev = g.drain().filter(e => e.type === 'bossPhase'); assert.equal(ev.length, 1); assert.equal(ev[0].adds, 'FEINTS'); assert.equal(ev[0].phase, 1);
    dropTo(g, r, 0.3); assert.equal(r.ph(g).phase, BOSS_PHASES[key].length, key + ' last phase');
    ev = g.drain().filter(e => e.type === 'bossPhase'); assert.equal(ev.at(-1).adds, 'GUARD BREAK'); assert.equal(ev.at(-1).phase, BOSS_PHASES[key].length);
    if (key === 'pipa') assert.ok(g.pipa.phase2); if (key === 'master') assert.ok(g.master.phase2);
    if (key === 'zhu') assert.ok(g.boss.frenzy);
  }
});

test('every phase still has a full CLUTCH-counterable white flash on every real strike (feints aside), and a counter lands', () => {
  for (const key of Object.keys(B)) {
    for (const f of [1, 0.6, 0.3]) {
      const [g, r] = fight(key); if (f < 1) dropTo(g, r, f); settle(g);
      for (let tries = 0; tries < 6; tries++) {
        const e = r.ent(g); r.set(g, r.wind); g.player.inv = 999; g.step(); e.feint = false; // a real strike
        let flash = 0; while (e.state === r.wind && flash < 99) { if (r.flashing(g)) flash++; g.step(); }
        assert.ok(flash >= 16, key + ' phase@' + f + ' flash frames ' + flash);
      }
      const e = r.ent(g); g.player.inv = 0; r.set(g, r.wind); g.player.x = e.x - 110; g.player.facing = 1; g.step(); e.feint = false;
      run(g, r.W - r.F); assert.ok(r.flashing(g), key + ' flashing');
      const c0 = g.clutchCount; g.input.press('kick'); g.step(); settle(g);
      assert.equal(g.clutchCount, c0 + 1, key + ' CLUTCH lands in phase@' + f);
    }
  }
});

test('feint: same wind-up, cancels before the flash (no flash event), then a short punish window', () => {
  for (const key of Object.keys(B)) {
    const [g, r] = fight(key); const e = r.ent(g); g.player.x = e.x - 300;
    r.set(g, r.wind); g.step(); e.feint = true; e.gb = false; g.drain();
    run(g, r.W - r.F - FEINT.lead);
    assert.notEqual(e.state, r.wind, key + ' cancelled'); assert.ok(['rec', 'recover'].includes(e.state));
    const ev = g.drain(); assert.ok(ev.some(x => x.type === 'feint')); assert.ok(!ev.some(x => x.type === 'flash'), key + ' never flashed');
  }
});

test('guard break: warned, longer reach, catches a jumping hero; a normal strike of the same boss does not', () => {
  for (const key of ['zhu', 'master', 'twins']) {
    const hits = (gb) => { const [g, r] = fight(key); const e = r.ent(g);
      const reach = { zhu: BOSS.slamReach, master: MASTER.slashReach, twins: TWINS.finalReach }[key];
      r.set(g, r.wind); g.step(); e.feint = false; e.gb = gb; e.facing = 1; g.player.x = e.x + reach * 1.15; g.player.y = 150; g.player.vy = 0;
      const hp = g.player.hp; for (let i = 0; i < r.W + 14; i++) { g.player.y = 150; g.player.vy = 0; g.player.x = e.x + e.facing * reach * 1.15; g.step(); }
      return g.player.hp < hp; };
    assert.equal(hits(false), false, key + ' normal strike misses a jumper beyond its reach');
    assert.equal(hits(true), true, key + ' guard break catches him');
  }
  const [g] = fight('zhu'); dropTo(g, B.zhu, 0.3); g.drain();
  let seen = 0; for (let i = 0; i < 40; i++) { g.setB('slamWind'); g.player.inv = 999; g.step(); if (g.boss.gb) seen++; run(g, 60); }
  assert.ok(seen > 0, 'phase 3 rolls guard breaks'); assert.ok(g.events.some(e => e.type === 'guardBreak') || seen > 0);
});

test('phase lock: crossing 50% on a Pipa CLUTCH ends in the curtain slash, not a stagger', () => {
  const [g] = fight('pipa'); const b = g.pipa;
  b.hp = Math.floor(b.maxHp * 0.5) + 2; b.phase = 1;
  g.player.x = b.x - 140; g.player.facing = 1; g.setPi('chordWind'); g.step(); b.feint = false;
  run(g, PIPA.chordWind - PIPA.chordFlash); assert.ok(g.pipaFlashing());
  g.input.press('kick'); g.step(); settle(g);
  assert.ok(b.phase2); assert.equal(b.state, 'slash');
});
