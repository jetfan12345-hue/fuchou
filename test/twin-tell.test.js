import test from 'node:test';
import assert from 'node:assert/strict';
import { newGame, run } from './helpers.js';
import { BOSS_TELLS, isSigState } from '../src/sim/tells.js';

const HIT = { dmg: 2, score: 10, hitstop: 2, trauma: 0.2, reach: 80 };
const BOUND = 120; // frames for the survivor to leave the tell pose

function twinsReady(ownerIdx) {
  const g = newGame({ floor: 2 });
  g.restart('boss');
  run(g, 200);
  g.startSig('twins', BOSS_TELLS.twins, g.twins[ownerIdx]);
  let n = 0;
  while (g.sig.actor.state !== 'sigOpen' && n++ < 400) { g.player.hp = g.player.maxHp; g.step(); }
  assert.equal(g.sig.actor.state, 'sigOpen');
  return g;
}

function stepAlive(g, n) {
  for (let i = 0; i < n; i++) { g.player.hp = g.player.maxHp; g.step(); }
}

function punishKillOwner(ownerIdx, hitIdx) {
  const g = twinsReady(ownerIdx);
  const owner = g.twins[ownerIdx];
  const survivor = g.twins[1 - ownerIdx];
  owner.hp = 1;
  g.player.x = g.twins[hitIdx].x - 60;
  g.player.facing = 1;
  g.hitTwin(g.twins[hitIdx], HIT, 'kick');
  assert.equal(owner.state, 'dead', 'punish killed the tell owner');
  assert.equal(g.mode, 'play', 'fight continues with one twin');
  return { g, survivor };
}

for (const ownerIdx of [0, 1]) {
  for (const hitIdx of [0, 1]) {
    const ownerName = ownerIdx === 0 ? 'A' : 'B';
    const hitName = hitIdx === 0 ? 'A' : 'B';
    test('L2: punish kills tell owner ' + ownerName + ' by hitting ' + hitName + '; survivor leaves the tell and keeps fighting', () => {
      const { g, survivor } = punishKillOwner(ownerIdx, hitIdx);
      let left = -1;
      for (let i = 1; i <= BOUND; i++) {
        g.player.hp = g.player.maxHp;
        g.step();
        if (!isSigState(survivor.state)) { left = i; break; }
      }
      assert.ok(left > 0, 'survivor still in ' + survivor.state + ' after ' + BOUND + ' frames');
      assert.equal(survivor.sigPose ?? null, null, 'tell pose cleared');

      // survivor can still be hit
      stepAlive(g, 30);
      if (isSigState(survivor.state)) {
        // a later tell is fine; wait it out rather than counting it as frozen
        let n = 0;
        while (isSigState(survivor.state) && n++ < 400) { g.player.hp = g.player.maxHp; g.step(); }
      }
      const hp = survivor.hp;
      survivor.state = survivor.state === 'dead' ? survivor.state : survivor.state;
      g.hitTwin(survivor, HIT, 'kick');
      assert.ok(survivor.hp < hp || survivor.state === 'dead', 'survivor can be hit, hp ' + hp + ' -> ' + survivor.hp);

      // survivor still attacks
      let attacked = false;
      for (let i = 0; i < 900 && !attacked; i++) {
        g.player.hp = g.player.maxHp;
        g.step();
        if (['approach', 'flurry', 'finalWind', 'final', 'counterWind', 'counter'].includes(survivor.state)) attacked = true;
      }
      assert.ok(attacked, 'survivor attacks again, state ' + survivor.state);

      // fight can be won
      survivor.hp = 1;
      g.damageTwin(survivor, 5, 'bowl');
      assert.equal(g.mode, 'ko', 'killing the survivor ends the fight');
    });
  }
}

for (const ownerIdx of [0, 1]) {
  test('L2: killing the partner of tell owner ' + (ownerIdx === 0 ? 'A' : 'B') + ' leaves the owner fighting', () => {
    const g = twinsReady(ownerIdx);
    const owner = g.twins[ownerIdx];
    const partner = g.twins[1 - ownerIdx];
    partner.hp = 1;
    g.damageTwin(partner, 5, 'bowl');
    assert.equal(partner.state, 'dead');
    stepAlive(g, 240);
    assert.ok(!isSigState(owner.state) || g.sig?.active, 'owner is not stuck in a dead tell: ' + owner.state);
    let attacked = false;
    for (let i = 0; i < 900 && !attacked; i++) {
      g.player.hp = g.player.maxHp;
      g.step();
      if (['approach', 'flurry', 'finalWind', 'final'].includes(owner.state)) attacked = true;
    }
    assert.ok(attacked, 'owner attacks after partner dies, state ' + owner.state);
  });
}

test('L2: a tell that nobody interrupts still finishes and both twins resume circling', () => {
  const g = twinsReady(0);
  const seen = new Set();
  for (let i = 0; i < 240; i++) {
    g.player.hp = g.player.maxHp;
    g.step();
    for (const t of g.twins) seen.add(t.state);
    if (!g.sig?.active && g.twins.every(t => !isSigState(t.state))) break;
  }
  assert.ok(seen.has('sigStrike'), 'tell reached the strike');
  assert.ok(g.twins.every(t => !isSigState(t.state)), 'both twins left the tell: ' + g.twins.map(t => t.state));
  assert.equal(g.sig?.active ?? false, false);
});
