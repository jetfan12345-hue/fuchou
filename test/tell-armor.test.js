import test from 'node:test';
import assert from 'node:assert/strict';
import { newGame, run } from './helpers.js';
import { BOSS_TELLS, TELL } from '../src/sim/tells.js';

function bossReady() {
  const g = newGame({ floor: 8 });
  g.restart('boss');
  run(g, 200);
  const b = g.duel;
  b.state = 'idle'; b.t = 0;
  g.sigWait = 0;
  g.player.x = b.x - 70;
  g.player.facing = 1;
  g.startSig('shen', BOSS_TELLS.shen, b);
  return g;
}

test('mash during a tell: boss armored and takes no damage, hero guard-broken with no i-frames', () => {
  const g = bossReady();
  const b = g.duel;
  assert.equal(b.state, 'sigTell');
  const hp = b.hp;
  const php = g.player.hp;
  g.hitDuel({ dmg: 2, score: 10, hitstop: 2, trauma: 0.2, reach: 80 }, 'punch');
  assert.equal(b.hp, hp, 'armored boss takes no damage');
  assert.ok((b.sigArmor || 0) > 0, 'armor is up');
  assert.ok(g.player.gb > 0, 'hero is guard-broken');
  assert.equal(g.player.inv, 0, 'guard-break grants no i-frames');
  assert.ok(g.player.hp < php, 'mash still stings');
  assert.ok(g.events.some(e => e.type === 'tellMash'));
  const locked = g.player.state;
  g.input.press('kick');
  run(g, 4);
  assert.equal(g.player.state, 'hurt', 'guard-break holds the hero open, was ' + locked);
});

test('punish inside the window still dizzies, stamps, and damages through armor', () => {
  const g = bossReady();
  const b = g.duel;
  g.hitDuel({ dmg: 2, score: 10, hitstop: 2, trauma: 0.2, reach: 80 }, 'punch');
  assert.ok((b.sigArmor || 0) > 0);
  // advance into the punish window
  let n = 0;
  while (b.state !== 'sigOpen' && n++ < 200) g.step();
  assert.equal(b.state, 'sigOpen');
  g.player.gb = 0;
  g.player.x = b.x - 70;
  g.player.facing = 1;
  const hp = b.hp;
  g.hitDuel({ dmg: 2, score: 10, hitstop: 2, trauma: 0.2, reach: 80 }, 'kick');
  assert.ok(b.hp < hp, 'punish damages the boss');
  assert.equal(b.state, 'sigDizzy');
  assert.equal(b.sigArmor || 0, 0, 'punish clears the armor');
  assert.ok(g.events.some(e => e.type === 'tellPunish'));
  assert.ok(TELL.armor > 0 && TELL.guardBreak > 0);
});
