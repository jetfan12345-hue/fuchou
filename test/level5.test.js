import test from 'node:test';
import assert from 'node:assert/strict';
import { newGame, run, settle } from './helpers.js';
import { FLOORS, LEVELS, BLADE, HERO_TOP, MASTER, floorFromQuery, nextClimb, medalFor } from '../src/config.js';

function f5(opts = {}) { const g = newGame({ floor: 5, ...opts }); g.warp('f5'); g.lock = null; for (const w of g.waves) w.started = w.cleared = true; return g; }
const press = (g, b) => g.input.press(b);
const hold = (g, b, on) => g.input.setHeld(b, on);
// a blade aimed at Shen from the right, already launched (no telegraph wait)
function bladeAt(g, lane, dx = 120, opts = {}) { return g.launchBlade(lane, 1, { x: g.player.x + dx, warn: 0, ...opts }); }

test('Floor 5 config: Iron Blossom Spire, Master Thousand-Blades, routing, nextClimb skips the bonus slot', () => {
  assert.equal(FLOORS[5].name, 'Iron Blossom Spire'); assert.equal(FLOORS[5].sub, 'Iron Blossom Spire');
  assert.equal(FLOORS[5].bossName, 'MASTER THOUSAND-BLADES'); assert.ok(FLOORS[4].bonus);
  assert.equal(floorFromQuery('?floor=5'), 5); assert.equal(floorFromQuery('?qa=1&floor=5'), 5);
  assert.equal(nextClimb(3), 5); assert.equal(nextClimb(5), LEVELS[4].playable ? 6 : null);
  const g = newGame({ autostart: false }); g.selectFloor(5); assert.equal(g.floor, 5); assert.equal(g.mode, 'title');
  g.start(); assert.equal(g.mode, 'play'); assert.equal(g.F.boss, 'master');
});

test('duck: holding down lowers the hurtbox, stops drift; release returns to idle at once', () => {
  const g = f5(); const p = g.player;
  hold(g, 'right', true); run(g, 5); assert.equal(p.state, 'walk');
  hold(g, 'down', true); g.step(); assert.equal(p.state, 'duck'); assert.equal(p.vx, 0);
  const x0 = p.x; run(g, 10); assert.equal(p.x, x0, 'no horizontal drift while ducking'); assert.equal(g.heroTop(), HERO_TOP.duck);
  hold(g, 'right', false); hold(g, 'down', false); g.step(); assert.equal(p.state, 'idle'); assert.equal(g.heroTop(), HERO_TOP.stand);
});

test('duck cancels instantly into jump, punch, foot sweep (Down+Kick), drop kick, jump kick and jump punch', () => {
  for (const [btns, want] of [[['jump'], 'jump'], [['punch'], 'punch'], [['kick'], 'sweep'], [['punch', 'kick'], 'drop'], [['jump', 'kick'], 'airkick'], [['jump', 'punch'], 'airpunch']]) {
    const g = f5(); hold(g, 'down', true); run(g, 3); assert.equal(g.player.state, 'duck');
    for (const b of btns) press(g, b); g.step();
    assert.equal(g.player.state, want, btns.join('+'));
  }
});

test('high blade: standing gets hit, ducking passes under it for DUCK! +100', () => {
  let g = f5(); let hp = g.player.hp; bladeAt(g, 'high'); run(g, 40);
  assert.equal(g.player.hp, hp - BLADE.dmg * g.diff.bossDmg * g.easeK(), 'standing: hit');
  g = f5(); hp = g.player.hp; hold(g, 'down', true); g.step(); const s0 = g.score; bladeAt(g, 'high'); run(g, 40);
  assert.equal(g.player.hp, hp, 'ducking: clean'); assert.equal(g.score - s0, BLADE.dodge);
  assert.ok(g.events.some(e => e.type === 'bladeDodge' && e.how === 'duck'));
});

test('low blade: ducking gets hit, jumping clears it for JUMP! +100', () => {
  let g = f5(); let hp = g.player.hp; hold(g, 'down', true); g.step(); bladeAt(g, 'low'); run(g, 40);
  assert.equal(g.player.hp, hp - BLADE.dmg * g.diff.bossDmg * g.easeK(), 'ducking: hit');
  g = f5(); hp = g.player.hp; const s0 = g.score; bladeAt(g, 'low', 60); press(g, 'jump'); run(g, 50);
  assert.equal(g.player.hp, hp, 'jumping: clean'); assert.equal(g.score - s0, BLADE.dodge);
  assert.ok(g.events.some(e => e.type === 'bladeDodge' && e.how === 'jump'));
});

test('blades are telegraphed: a sight-line warning before they move, then they launch', () => {
  const g = f5(); const b = g.launchBlade('high', 1); const x0 = b.x;
  assert.ok(g.events.some(e => e.type === 'bladeWarn' && e.lane === 'high'));
  run(g, BLADE.warn - 1); assert.equal(b.x, x0, 'held still during the telegraph');
  run(g, 3); assert.ok(b.x < x0); assert.ok(g.events.some(e => e.type === 'bladeLaunch'));
});

test('white blade: CLUTCH from a duck deflects it back into Master Thousand-Blades', () => {
  const g = newGame({ floor: 5 }); g.warp('master'); run(g, MASTER.tauntFrames + 5);
  const m = g.master; m.state = 'rec'; m.t = 0; m.recT = 999; g.player.x = m.x - 300; g.player.facing = 1;
  hold(g, 'down', true); g.step(); assert.equal(g.player.state, 'duck');
  const b = g.launchBlade('high', 0, { x: m.x - 60, vx: -BLADE.speed, white: true, warn: 0 });
  let n = 0; while (!g.bladeInWindow(b) && n++ < 60) g.step();
  assert.ok(g.bladeInWindow(b), 'white blade reaches the CLUTCH window');
  const hp0 = m.hp, c0 = g.clutchCount; press(g, 'punch'); g.step(); settle(g);
  assert.equal(g.clutchCount, c0 + 1); assert.ok(b.deflected); assert.equal(g.player.state, 'clutch', 'duck cancelled into CLUTCH');
  run(g, 60); assert.ok(m.hp < hp0, 'returned blade hurt him'); assert.ok(g.events.some(e => e.type === 'bladeHit'));
});

test('Master Thousand-Blades: taunt, flash slash CLUTCH, phase 2 fan with a giant white crescent, KO -> final clear', () => {
  const g = newGame({ floor: 5 }); g.warp('master'); const m = g.master;
  assert.equal(m.state, 'taunt'); assert.equal(g.bossInfo().name, 'MASTER THOUSAND-BLADES');
  run(g, MASTER.tauntFrames + 2); assert.equal(m.state, 'idle');
  g.player.x = m.x - 120; g.player.facing = 1; g.setM('slashWind');
  run(g, MASTER.slashWind - MASTER.slashFlash + 1); assert.ok(g.masterFlashing());
  const hp0 = m.hp; press(g, 'kick'); g.step(); settle(g);
  assert.ok(m.hp <= hp0 - MASTER.clutchDmg); assert.equal(m.state, 'stagger');
  g.damageMaster(m.hp - m.maxHp * 0.5 + 0.5, 'kick'); assert.ok(m.phase2); assert.ok(g.events.some(e => e.type === 'masterPhase2'));
  run(g, 72); g.player.x = m.x - 330; m.state = 'idle'; m.t = 0; g.masterChoose();
  assert.deepEqual(m.pattern.map(s => s.lane), ['high', 'low', 'high', 'low', 'high']);
  assert.ok(m.pattern[4].white && m.pattern[4].giant);
  g.damageMaster(999, 'kick'); assert.equal(m.state, 'ko'); run(g, 200);
  const c = g.events.find(e => e.type === 'clear'); assert.equal(c.floor, 5); assert.equal(c.last, !LEVELS[4].playable, 'the climb goes on only when Level 5 is playable');
});

// A simple honest bot: walks right, ducks red blades, jumps sparks, CLUTCHes white blades + the flash slash, and
// drops goons by hand (goon combat is covered elsewhere). Proves the stage flow and that every volley is readable.
function bot(g) {
  const p = g.player; let threat = null, bd = Infinity;
  for (const b of g.blades) {
    if (b.deflected || b.warn > 0) continue;
    const dx = (b.x - p.x) * -Math.sign(b.vx); // >0 = still incoming
    if (dx > -10 && dx < bd) { bd = dx; threat = b; }
  }
  for (const e of g.goons) if (g.hittable(e)) { e.hp = 0; g.killGoon(e); }
  const want = g.lock ? 0 : 1;
  hold(g, 'right', want > 0 && !threat);
  hold(g, 'left', false);
  if (threat && threat.white && g.bladeInWindow(threat) && bd < 90) { press(g, 'punch'); return; }
  if (threat && threat.lane === 'high') { hold(g, 'down', bd < 150); return; }
  hold(g, 'down', false);
  if (threat && threat.lane === 'low' && bd < 70 && p.y === 0) press(g, 'jump');
  if (g.masterFlashing() && Math.abs(g.master.x - p.x) < 150) press(g, 'kick');
}

test('full scripted Floor 5 run: three waves (gauntlet included) -> boss -> phase 2 -> KO -> clear, every blade read', () => {
  const g = newGame({ floor: 5, seed: 11 }); const hits = [];
  g.events = [];
  let dodges = 0, gauntletSeen = false, phase2 = false, n = 0;
  while (g.mode !== 'clear' && n++ < 60 * 150) {
    bot(g);
    if (g.master && g.master.state !== 'ko' && g.master.state !== 'taunt' && n % 40 === 0) g.damageMaster(1, 'kick'); // stand-in for melee
    g.step();
    for (const e of g.drain()) {
      if (e.type === 'bladeDodge') dodges++;
      if (e.type === 'wave' && e.name === 'gauntlet') gauntletSeen = true;
      if (e.type === 'masterPhase2') phase2 = true;
      if (e.type === 'hurt') hits.push(n);
    }
    if (g.mode === 'dead') break;
  }
  assert.equal(g.mode, 'clear', 'reached the clear card (hits ' + hits.length + ')');
  assert.ok(gauntletSeen, 'gauntlet wave ran'); assert.ok(phase2, 'boss phase 2 ran');
  assert.ok(dodges >= 15, 'clean dodges: ' + dodges);
  assert.ok(hits.length <= 2, 'telegraphed blades are readable: hits ' + hits.length);
});

test('landscape span(): the Floor 5 arena widens to the visible screen at viewW 1266 / 1500 / 1700', () => {
  for (const vw of [1266, 1500, 1700]) {
    const g = newGame({ floor: 5, viewW: vw }); g.warp('master');
    const L = g.span(); assert.ok(L.max - L.min >= Math.min(vw, FLOORS[5].worldLen) - 1, vw + ' span ' + (L.max - L.min));
    g.player.x = L.max - 5; g.step(); assert.ok(g.player.x > FLOORS[5].arena[1] - 20 || L.max <= FLOORS[5].arena[1], 'Shen reaches the widened edge');
    g.master.x = L.min; g.master.state = 'idle'; g.master.t = 0; g.step(); assert.ok(g.master.x >= L.min + 70 - 0.01);
  }
});

test('Floors 2 + 3 bosses clamp to the widened span too (landscape)', () => {
  const g = newGame({ floor: 3, viewW: 1500 }); g.warp('pipa'); const L = g.span(); const b = g.pipa;
  b.state = 'idle'; b.t = 0; b.x = L.min + 81; g.step(); assert.ok(b.x < g.F.arena[0] + 80, 'Pipa may use the widened left side');
  const t = newGame({ floor: 2, viewW: 1500 }); t.warp('twins'); const L2 = t.span(); const tw = t.twins[0];
  tw.state = 'hurt'; tw.t = 0; tw.vx = 0; tw.x = L2.min + 61; t.step(); assert.ok(tw.x < t.F.arena[0] + 60);
});

test('Tea House Smash: idling at 0 arms no blessing', () => {
  assert.equal(medalFor(0), 'NO MEDAL');
  const g = newGame({ floor: 4 }); g.warp('bonus'); g.score = 0; g.endBonus(); assert.equal(g.blessing, null);
});

test('Master phase 2 regression: a CLUTCH or a blade deflect that crosses 50% ends in the rise roar, never a stagger', () => {
  for (const how of ['clutch', 'blade']) {
    const g = newGame({ floor: 5 }); g.warp('master'); const m = g.master;
    run(g, MASTER.tauntFrames + 2); g.drain();
    m.hp = Math.floor(m.maxHp * 0.51) + 1;
    if (how === 'clutch') {
      g.player.x = m.x - 120; g.player.facing = 1; g.setM('slashWind');
      run(g, MASTER.slashWind - MASTER.slashFlash + 1); assert.ok(g.masterFlashing());
      g.input.press('kick'); g.step(); settle(g);
    } else {
      g.player.x = m.x - 300; g.setM('idle'); m.t = -999;
      const b = g.launchBlade('high', 0, { x: m.x - 60, vx: 6.6, warn: 0, white: true, giant: true }); b.deflected = true;
      run(g, 6);
    }
    assert.ok(m.phase2, how + ': crossed 50%');
    assert.equal(m.state, 'rise', how + ': ends in rise');
    assert.ok(g.events.some(e => e.type === 'masterPhase2'), how + ': roar event');
  }
});

test('Master crossing 50% on a fresh boss (no volley fired yet) enters phase 2 without throwing, and fires the 5-shot fan', () => {
  const g = newGame({ floor: 5 }); g.warp('master'); run(g, 200);
  const m = g.master; assert.equal(m.pattern.length, 0, 'fresh boss: no volley yet');
  m.hp = Math.floor(m.maxHp / 2) + 1; g.damageMaster(2);
  let fan = 0;
  for (let i = 0; i < 300; i++) { g.step(); if (m.phase2 && m.state === 'volley') fan = Math.max(fan, m.fired); }
  assert.ok(m.phase2); assert.ok(fan >= 1 || m.pattern.length === 5, 'phase-2 fan pattern loaded');
  assert.equal(m.pattern.length, 5);
});

test('Master CLUTCH knockback: the counter pushes him back', () => {
  const g = newGame({ floor: 5 }); g.warp('master'); run(g, 260);
  const m = g.master; g.player.x = m.x - 110; g.player.facing = 1;
  g.setM('slashWind'); g.step(); m.feint = false;
  run(g, MASTER.slashWind - MASTER.slashFlash); assert.ok(g.masterFlashing());
  g.input.press('kick'); g.step();
  assert.equal(m.state, 'stagger'); assert.ok(Math.sign(m.vx) === g.player.facing && Math.abs(m.vx) > 2, 'knocked back away from the hero, vx=' + m.vx);
});
