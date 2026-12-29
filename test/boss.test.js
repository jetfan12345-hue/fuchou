import test from 'node:test';
import assert from 'node:assert/strict';
import { newGame, run, settle } from './helpers.js';
import { BOSS, CFG } from '../src/config.js';

function bossGame() { const g = newGame(); g.warp('boss'); return g; }

test('boss intro: Iron Wok Zhu taunts with the bad-dub line', () => {
  const g = bossGame();
  assert.equal(g.boss.state, 'taunt');
  const ev = g.drain().find(e => e.type === 'bossIntro');
  assert.equal(ev.line, "Your master's tea is cold! And so is your kung fu!");
});

test('drop-kicking Zhu mid-taunt = RUDE! +500 and an instant stagger', () => {
  const g = bossGame();
  g.player.x = g.boss.x - 200; g.player.facing = 1;
  const before = g.score;
  g.input.press('punch'); g.input.press('kick');
  run(g, 40);
  assert.ok(g.rude);
  assert.ok(g.score - before >= 500);
  assert.ok(g.events.some(e => e.type === 'rude' && e.bonus === 500));
  assert.notEqual(g.boss.state, 'taunt');
});

test('taunt ends on its own if you are polite', () => {
  const g = bossGame();
  run(g, BOSS.tauntFrames + 2);
  assert.notEqual(g.boss.state, 'taunt');
  assert.equal(g.rude, false);
});

test('wok: CLUTCH-countering a spinning wok sends it back into Zhu\'s jaw', () => {
  const g = bossGame();
  const b = g.boss; g.setB('idle');
  g.player.x = b.x - 400; g.player.facing = 1;
  g.woks.push({ id: 99, x: g.player.x + 120, y: 100, vx: -6.4, spin: 0, deflected: false });
  const hp = b.hp;
  g.input.press('kick'); g.step();
  assert.equal(g.clutchCount, 1, 'wok clutch');
  assert.ok(g.woks[0].deflected);
  run(g, 120);
  assert.ok(b.hp <= hp - 8, 'wok hit Zhu');
  assert.ok(g.events.some(e => e.type === 'wokHit'));
});

test('wok: ignoring it hurts', () => {
  const g = bossGame(); g.setB('idle'); g.boss.t = -999;
  g.player.x = g.boss.x - 400;
  g.woks.push({ id: 99, x: g.player.x + 200, y: 100, vx: -6.4, spin: 0, deflected: false });
  run(g, 60);
  assert.equal(g.player.hp, CFG.player.hp - 1 * g.easeK()); // gentle ease, Dec 28
});

test('oil wave: jumping over it dodges (+100), standing in it hurts', () => {
  const g = bossGame(); g.setB('idle'); g.boss.t = -999;
  g.player.x = g.boss.x - 400;
  g.oils.push({ x: g.player.x + 150, dir: -1, speed: 6.2, w: 90, h: 38, t: 0, hit: false, dodged: false });
  run(g, 8); g.input.press('jump');
  run(g, 40);
  assert.equal(g.oilDodges, 1);
  assert.equal(g.player.hp, CFG.player.hp);
  g.player.inv = 0;
  g.oils.push({ x: g.player.x + 150, dir: -1, speed: 6.2, w: 90, h: 38, t: 0, hit: false, dodged: false });
  run(g, 40);
  assert.equal(g.player.hp, CFG.player.hp - 1 * g.easeK()); // gentle ease, Dec 28
});

test('drop kick also clears the oil wave', () => {
  const g = bossGame(); g.setB('idle'); g.boss.t = -999;
  g.player.x = g.boss.x - 420; g.player.facing = 1;
  g.oils.push({ x: g.player.x + 110, dir: -1, speed: 6.2, w: 90, h: 38, t: 0, hit: false, dodged: false });
  g.input.press('drop'); run(g, 30);
  assert.equal(g.oilDodges, 1);
});

test('slam: CLUTCH on the slam flash staggers Zhu', () => {
  const g = bossGame(); const b = g.boss;
  g.player.x = b.x - 140; g.setB('slamWind'); b.t = BOSS.slamWind - BOSS.slamFlash + 1;
  g.input.press('punch'); g.step();
  assert.equal(g.clutchCount, 1);
  settle(g); g.step();
  assert.equal(b.state, 'stagger');
});

test('boss KO: chop-stamp KO, then Floor 1 clear card with score + CLUTCH count', () => {
  const g = bossGame(); const b = g.boss;
  g.setB('idle'); b.hp = 2;
  g.player.x = b.x - 90; g.player.facing = 1;
  g.input.press('kick'); run(g, 20);
  assert.equal(g.mode, 'ko');
  assert.ok(g.stamps.some(s => s.kind === 'chop'));
  assert.ok(g.events.some(e => e.type === 'bossKO'));
  run(g, 160);
  assert.equal(g.mode, 'clear');
  const c = g.events.find(e => e.type === 'clear');
  assert.ok(c && c.score > 2000 && c.clutch === g.clutchCount);
});

test('restart is instant (<2 s) from clear, death, or the R key', () => {
  const g = bossGame(); g.mode = 'clear'; g.clearT = 999;
  const ms = g.restart('start');
  assert.ok(ms < 2000, `${ms}ms`);
  assert.equal(g.mode, 'play'); assert.equal(g.score, 0); assert.equal(g.boss, null);
  assert.equal(g.player.x, CFG.player.startX);
  // death -> any press -> checkpoint retry within 1 s of sim time
  const d = bossGame(); d.player.hp = 1; d.setB('idle'); d.boss.t = -999;
  d.hurtPlayer(1, 1); assert.equal(d.mode, 'dead');
  let frames = 0;
  while (d.mode === 'dead' && frames < 120) { d.input.press('punch'); d.step(); frames++; }
  assert.equal(d.mode, 'play');
  assert.ok(frames / 60 < 2, `${frames} frames`);
  assert.equal(d.boss.state, 'taunt', 'retry from the boss checkpoint');
});

test('full scripted playthrough reaches the boss (waves clear, shoji + bell reachable)', () => {
  const g = newGame({ seed: 11 });
  g.player.hp = 999; g.player.maxHp = 999;
  let t = 0;
  while (!g.boss && t < 60 * 240) {
    const p = g.player;
    const near = g.goons.filter(e => e.state !== 'dead').sort((a, b) => Math.abs(a.x - p.x) - Math.abs(b.x - p.x))[0];
    g.input.held.left = g.input.held.right = false;
    if (near) {
      const dx = near.x - p.x;
      if (Math.abs(dx) > 90) g.input.held[dx > 0 ? 'right' : 'left'] = true;
      else { p.facing = Math.sign(dx) || 1; if (t % 8 === 0) g.input.press(t % 24 === 0 ? 'drop' : 'kick'); }
    } else {
      g.input.held.right = true;
      const sh = g.shoji.find(s => !s.broken && s.x > p.x && s.x - p.x < 70);
      if (sh && t % 10 === 0) g.input.press('punch');
    }
    g.step(); t++;
  }
  assert.ok(g.boss, `reached boss (x=${Math.round(g.player.x)})`);
  assert.ok(g.shoji.every(s => s.broken));
});
