import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../src/sim/game.js';
import { CLUTCH } from '../src/config.js';
import { computeGrade, betterGrade } from '../src/score.js';
import { chestTier } from '../src/loot.js';
import { defaults, validate, recordGrade } from '../src/save.js';
import { Renderer } from '../src/render/renderer.js';

test('per-level grade rules (Vermilion / Ink / Brush) stay separate from gold-share chests', () => {
  assert.equal(computeGrade({ continues: 0, damageTaken: 0 }), 'vermilion');
  assert.equal(computeGrade({ continues: 0, damageTaken: 2 }), 'vermilion');
  assert.equal(computeGrade({ continues: 0, damageTaken: 3 }), 'ink');
  assert.equal(computeGrade({ continues: 1, damageTaken: 4 }), 'ink');
  assert.equal(computeGrade({ continues: 1, damageTaken: 5 }), 'brush');
  assert.equal(betterGrade('brush', 'ink'), 'ink');
  assert.equal(betterGrade('vermilion', 'ink'), 'vermilion');
  assert.equal(betterGrade(null, 'brush'), 'brush');
  assert.equal(chestTier(0, 39), 1);
  assert.equal(chestTier(32, 39), 2);
});

test('save compatibility: old saves without bestGrade load cleanly; bestGrade validates and keeps best', () => {
  const oldSave = { v: 1, highest: 3, unlocked: [1, 2, 3], best: { 1: 4200, 2: 5100 }, gold: 80 };
  const loaded = validate(oldSave);
  assert.deepEqual(loaded.bestGrade, {}, 'old save defaults bestGrade to {}');

  const d = defaults();
  assert.equal(recordGrade(d, 1, 'brush'), 'brush');
  assert.equal(recordGrade(d, 1, 'vermilion'), 'vermilion');
  assert.equal(recordGrade(d, 1, 'ink'), 'vermilion', 'never downgrades');

  const bad = validate({ v: 1, unlocked: [1], best: {}, bestGrade: { 1: 'ink', 99: 'vermilion', 2: 'gold' } });
  assert.deepEqual(bad.bestGrade, { 1: 'ink' }, 'drops unknown ids and grades');
});

test('CLUTCH 3-chain finisher: 3rd in a row adds +2 hitstop/freeze & score bonus (no HP refund); hit resets chain', () => {
  const g = new Game({ floor: 1, seed: 9 });
  g.start(); g.goons.length = 0; g.lock = null; g.player.x = 500;
  g.player.hp = 4;

  const triggerClutch = () => {
    g.freeze = null; g.hitstop = 0; g.player.state = 'idle'; g.player.t = 0;
    const e = { id: g.nextId++, x: g.player.x + 70, y: 0, vx: 0, vy: 0, hp: 10, maxHp: 10, state: 'windup', t: g.GN.windup - 2, facing: -1, heavy: false };
    g.goons.push(e);
    g.drain();
    g.doClutch({ kind: 'goon', e });
    return g.drain().find(ev => ev.type === 'clutch');
  };

  const c1 = triggerClutch();
  assert.equal(c1.chain, 1); assert.equal(c1.finisher, false);
  assert.equal(g.freeze.max, CLUTCH.freezeFrames);

  const c2 = triggerClutch();
  assert.equal(c2.chain, 2); assert.equal(c2.finisher, false);

  const scoreBefore = g.score;
  const c3 = triggerClutch();
  assert.equal(c3.chain, 3); assert.equal(c3.finisher, true);
  assert.equal(c3.chainBonus, 300);
  assert.equal(g.freeze.max, CLUTCH.freezeFrames + 2, '+2 freeze frames on 3rd CLUTCH');
  assert.ok(g.hitstop >= 2, '+2 hitstop frames on 3rd CLUTCH');
  assert.ok(g.score > scoreBefore + 100 * g.mult, 'pays chain score bonus');
  assert.equal(g.player.hp, 4, 'no health refund');

  g.player.state = 'idle'; g.player.inv = 0;
  assert.equal(g.hurtPlayer(1, -1), true);
  assert.equal(g.clutchChain, 0, 'chain resets when player takes a hit');
});

test('directional camera kick on kick/drop/clutch decays in ~6 frames, and <=1 seal banner on L12 phases', () => {
  const g = new Game({ floor: 13, seed: 5 });
  g.start();
  const r = Object.create(Renderer.prototype);
  r.g = g; r.kick = 0; r.kickY = 0; r.reduced = false; r.combo = { n: 0, pop: 1, t: 0 };
  r.fx = { trails: [], ticks: [], parts: [], ripples: [], callouts: [], slams: [], chords: [], inks: [], impacts: [], lights: [] };
  r.burst = () => {}; r.inkSpark = () => {}; r.impact = () => {}; r.flashLight = () => {}; r.comboBump = () => {};

  r.onEvent({ type: 'hit', kind: 'kick', x: 500, y: 80, dir: 1 });
  assert.equal(r.kick, 3.5);
  r.onEvent({ type: 'hit', kind: 'drop', x: 500, y: 80, dir: -1 });
  assert.equal(r.kick, -4);
  r.onEvent({ type: 'clutch', x: 500, y: 90, dir: 1, chain: 1, finisher: false });
  assert.equal(r.kick, 4);
  for (let i = 0; i < 6; i++) r.tickFx();
  assert.ok(Math.abs(r.kick) < 0.3, 'decays in ~6 frames');

  const l12Events = [
    { type: 'bossPhase', phase: 1, adds: 'FEINTS', x: 600 },
    { type: 'bossPhase', phase: 2, adds: 'THE INK RISES', x: 600 },
    { type: 'bossPhase', phase: 3, adds: 'GUARD BREAK', x: 600 },
    { type: 'duelSummon', x: 600 },
  ];
  for (const ev of l12Events) {
    r.onEvent(ev);
    const seals = r.fx.callouts.filter(c => c.style === 'seal');
    assert.ok(seals.length <= 1, 'at most 1 seal banner active at once');
  }
  assert.equal(r.fx.callouts.filter(c => c.style === 'seal')[0].text, 'HIS SHADOWS RISE!');
});
