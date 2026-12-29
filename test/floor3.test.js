import test from 'node:test';
import assert from 'node:assert/strict';
import { newGame, run, settle, goonAt, freeRoam } from './helpers.js';
import { CFG, CFG3, FLOORS, PIPA, LANTERN, MAX_WORLD, floorFromQuery } from '../src/config.js';

function bossFight(seed = 3) { const g = newGame({ floor: 3, seed }); g.warp('pipa'); run(g, 2); return g; }
function setPi(g, state, t = 0, dx = 160) { const b = g.pipa; b.state = state; b.t = t; b.spoiled = false; b.x = g.player.x + dx; b.facing = -1; g.notes = []; return b; }

test('Floor 3 is in the per-floor tables: config, world length, final floor', () => {
  assert.equal(FLOORS[3].name, 'Crimson Opera Stage'); assert.equal(FLOORS[3].boss, 'pipa');
  assert.equal(MAX_WORLD, Math.max(...Object.values(FLOORS).map(F => F.worldLen)));
  assert.ok(FLOORS[4].bonus, 'slot 4 is only the bonus stage'); assert.equal(FLOORS[5].boss, 'master', 'Floor 5 follows Floor 3 on the climb');
  assert.equal(floorFromQuery('?floor=3'), 3);
  const g = newGame({ autostart: false }); g.selectFloor(3); assert.equal(g.floor, 3); assert.equal(g.mode, 'title');
});

test('Floor 2 clear -> Floor 3 carries the score; a Floor 3 death restarts with the score it started with', () => {
  const g = newGame({ floor: 2 }); g.warp('twins'); g.score = 4321;
  for (const t of g.twins) g.damageTwin(t, 999, 'kick');
  run(g, 200); assert.equal(g.mode, 'clear');
  const s = g.score; run(g, 50); g.input.press('punch'); g.step();
  assert.equal(g.floor, 3); assert.equal(g.score, s); assert.equal(g.player.x, CFG3.player.startX);
  assert.equal(g.player.hp, CFG.player.hp);
  g.score += 777; g.restart('start');
  assert.equal(g.floor, 3); assert.equal(g.score, s, 'death restart keeps the F3 entry score');
});

test('every Floor 3 warp lands on Floor 3; inBoss() is true only for the Pipa fight', () => {
  for (const w of ['f3', 'foyer', 'banquet', 'wings', 'pipa']) {
    const g = newGame(); g.warp(w); assert.equal(g.floor, 3, w);
    assert.equal(g.inBoss(), w === 'pipa', `inBoss on ${w}`);
  }
  const g = newGame(); g.warp('pipa');
  assert.equal(g.pipa.state, 'taunt'); assert.ok(g.lock); assert.equal(g.checkpoint, 'boss');
  assert.ok(Math.abs(g.pipa.x - g.player.x) <= 400, 'she enters close enough to frame both on a portrait phone');
  assert.equal(g.bossInfo().name, 'LADY JADE PIPA');
  const f1 = newGame(); f1.warp('boss'); assert.equal(f1.floor, 1); assert.ok(f1.inBoss());
});

test('three waves: foyer, banquet, wings; lanterns hang in the halls and over the stage', () => {
  const g = newGame({ floor: 3 });
  assert.deepEqual(g.waves.map(w => w.id || w.name || w.trigger), CFG3.waves.map(w => w.id || w.name || w.trigger));
  assert.equal(g.lanterns.filter(l => !l.arena).length, CFG3.lanterns.length);
  assert.equal(g.lanterns.filter(l => l.arena).length, CFG3.arenaLanterns.length);
  assert.ok(g.lanterns.every(l => l.state === 'hang'));
  assert.equal(newGame({ floor: 1 }).lanterns.length, 0);
});

test('a jump kick knocks a hall lantern down; the crash stuns goons under it and scores', () => {
  const g = newGame({ floor: 3, seed: 2 }); freeRoam(g); g.goons.length = 0;
  const l = g.lanterns.find(x => !x.arena);
  g.player.x = l.x - 45; g.player.facing = 1;
  const e = goonAt(g, l.x + 30); e.hp = 99;
  const s0 = g.score;
  g.input.press('jump'); g.input.press('kick');
  let n = 0; while (l.state === 'hang' && n++ < 60) { g.step(); e.x = l.x + 30; e.vx = 0; }
  assert.equal(l.state, 'fall', 'lantern knocked loose');
  n = 0; while (l.state !== 'down' && n++ < 120) { g.step(); e.x = l.x + 30; e.vx = 0; }
  assert.equal(l.state, 'down');
  const crash = g.events.find(x => x.type === 'lantern'); assert.ok(crash && crash.hit >= 1, 'crash hit the goon');
  assert.ok(['stunned', 'dead', 'launched'].includes(e.state) || e.hp < 99, `goon state ${e.state}`);
  assert.ok(g.score > s0);
});

test('stage lanterns cannot be kicked down; only the CLUTCHed power chord drops them', () => {
  const g = bossFight(); setPi(g, 'idle', 0, 300);
  const al = g.lanterns.filter(l => l.arena);
  for (const l of al) { g.player.x = l.x - 45; g.lanternAttack({ dmg: 1 }, 0, 600); }
  assert.ok(al.every(l => l.state === 'hang'));
});

test('notes: a low note hits a standing hero (jump it); a high note sails over him but hits a jumper', () => {
  const g = bossFight(); setPi(g, 'rec', 0, 380); g.pipa.recT = 999; g.player.inv = 0;
  const p = g.player;
  const fire = (high) => { g.notes.push({ id: 900, kind: 'note', x: p.x + 120, y: high ? PIPA.highY : PIPA.lowY, baseY: high ? PIPA.highY : PIPA.lowY, vx: -PIPA.noteSpeed, t: 0, high, deflected: false, flash: false }); };
  let hp = p.hp; fire(false); run(g, 40); assert.ok(p.hp < hp, 'low note hit a standing hero');
  g.notes = []; p.hp = hp = 8; p.inv = 0; run(g, 80);
  fire(true); run(g, 40); assert.equal(p.hp, hp, 'high note passed over a standing hero');
  g.notes = []; p.inv = 0; fire(true); run(g, 12); p.y = 120; p.vy = 0; p.state = 'jump'; const h2 = p.hp;
  let n = 0; while (g.notes.length && n++ < 30) { p.y = 120; p.vy = 0; g.step(); }
  assert.ok(p.hp < h2, 'a jumper meets the high note');
});

test('note CLUTCH: punch on the flash sends it back into her (+300, stagger)', () => {
  const g = bossFight(); const b = setPi(g, 'rec', 0, 360); b.recT = 999;
  const p = g.player;
  g.notes.push({ id: 901, kind: 'note', x: p.x + 220, y: PIPA.lowY, baseY: PIPA.lowY, vx: -PIPA.noteSpeed, t: 0, high: false, deflected: false, flash: false });
  let n = 0; while (!g.notes[0].flash && n++ < 60) g.step();
  assert.ok(g.notes[0].flash, 'note enters the CLUTCH window');
  const hp0 = b.hp, s0 = g.score;
  g.input.press('punch'); g.step(); settle(g);
  assert.ok(g.notes[0]?.deflected, 'deflected');
  n = 0; while (g.notes.length && n++ < 120) g.step();
  assert.ok(b.hp < hp0, 'it hurt her'); assert.ok(g.events.some(e => e.type === 'noteHit'));
  assert.ok(g.score - s0 >= 300);
});

test('power chord: CLUTCH on the flash shatters the stage lanterns, staggers her for a drop-kick punish', () => {
  const g = bossFight(); const b = setPi(g, 'chordWind', 0, 200);
  run(g, PIPA.chordWind - PIPA.chordFlash - 1);
  assert.ok(!g.pipaFlashing());
  g.step(); assert.ok(g.pipaFlashing(), 'flash window opens');
  const hp0 = b.hp, p0 = g.player.hp;
  g.input.press('punch'); g.step(); settle(g); run(g, 2);
  assert.equal(b.state, 'stagger'); assert.ok(b.hp < hp0); assert.equal(g.player.hp, p0, 'no blast');
  assert.ok(g.events.some(e => e.type === 'chordBreak'));
  run(g, 40);
  assert.ok(g.lanterns.filter(l => l.arena).every(l => l.state !== 'hang'), 'all stage lanterns knocked down');
  assert.ok(b.state === 'stagger', 'stagger lasts long enough to close in');
  const hp1 = b.hp; g.player.x = b.x - 70; g.player.facing = 1; g.input.press('drop'); run(g, 20);
  assert.ok(hp1 - b.hp >= 3 * 1.5 - 0.01 || b.state === 'slash', 'staggered drop kick lands for x1.5');
});

test('power chord: ignore it and the blast hurts at close range; poke before the flash and the counter is spoiled', () => {
  const g = bossFight(); setPi(g, 'chordWind', 0, 180); g.player.inv = 0;
  const hp = g.player.hp; run(g, PIPA.chordWind + 2);
  assert.equal(g.player.hp, hp - 2 * g.diff.bossDmg * g.easeK(), 'the blast hit for 2 (x level boss damage x gentle ease)');
  const h = bossFight(); const b = setPi(h, 'chordWind', 0, 70); h.player.facing = 1;
  run(h, 6); h.input.press('kick'); run(h, 12);
  assert.ok(h.events.some(e => e.type === 'tooEarly'), 'early poke flagged');
  assert.ok(b.spoiled);
  while (b.state === 'chordWind' && b.t < PIPA.chordWind - 1) { assert.ok(!h.pipaFlashing()); h.step(); }
});

test('phase 2 at 50%: she slashes the curtain open, clears notes, then fires four-note volleys', () => {
  const g = bossFight(); const b = setPi(g, 'idle', 0, 380);
  g.notes.push({ id: 1, kind: 'note', x: b.x - 100, y: 40, baseY: 40, vx: -5, t: 0, high: false, deflected: false, flash: false });
  g.damagePipa(b.hp - b.maxHp * 0.5, 'kick');
  assert.ok(b.phase2); assert.equal(b.state, 'slash'); assert.equal(g.notes.length, 0);
  run(g, 45); assert.ok(g.curtain.torn); assert.ok(g.events.some(e => e.type === 'phase2'));
  run(g, PIPA.slashFrames);
  setPi(g, 'noteWind', 0, 380); g.player.inv = 999; let fired = 0;
  for (let i = 0; i < 200 && g.pipa.state !== 'rec'; i++) { g.step(); fired += g.events.filter(e => e.type === 'note').length; g.events.length = 0; }
  assert.equal(fired, PIPA.notes + 1);
});

test('KO: chop-stamp, clear card climbs past the bonus slot: any press goes to Floor 5 with the score carried', () => {
  const g = bossFight(); g.score = 9000;
  g.damagePipa(999, 'kick'); assert.equal(g.pipa.state, 'ko');
  assert.ok(g.stamps.some(s => s.kind === 'chop' || s.type === 'chop'));
  run(g, 200); assert.equal(g.mode, 'clear');
  const c = g.events.find(e => e.type === 'clear'); assert.equal(c.floor, 3); assert.equal(c.last, false);
  const s0 = g.score; run(g, 50); g.input.press('punch'); g.step();
  assert.equal(g.floor, 5); assert.equal(g.score, s0); assert.equal(g.mode, 'play');
});

test('RUDE: drop-kick her mid-taunt for +500', () => {
  const g = bossFight(); const b = g.pipa; g.player.x = b.x - 120; g.player.facing = 1;
  g.input.press('drop'); run(g, 30);
  assert.ok(g.rude); assert.ok(g.events.some(e => e.type === 'rude'));
});

// A patient bot: brawl the three waves (kicking lanterns when one hangs ahead), then fight Pipa:
// jump low notes, CLUTCH flashes, back off an unanswered chord, punish staggers. It must clear Floor 3.
test('full scripted Floor 3 playthrough: foyer -> banquet -> wings -> Lady Jade Pipa -> clear', () => {
  const g = newGame({ floor: 3, seed: 5 });
  g.player.hp = 999; g.player.maxHp = 999;
  let t = 0, lanterns = 0, chordBreaks = 0, phase2 = false;
  while (g.mode !== 'clear' && t < 60 * 300) {
    const p = g.player, inp = g.input, b = g.pipa;
    inp.held.left = inp.held.right = false;
    const flash = g.goons.find(e => g.goonFlashing(e) && Math.abs(e.x - p.x) < 140) || (g.pipaFlashing() && Math.abs(b.x - p.x) < 200);
    const low = g.notes.find(n => !n.deflected && !n.high && Math.sign(p.x - n.x) === Math.sign(n.vx) && Math.abs(n.x - p.x) < 70);
    const foes = [...g.goons.filter(e => g.hittable(e)), ...(b && g.pipaHittable(b) && b.state !== 'taunt' ? [b] : b && b.state === 'taunt' ? [b] : [])];
    const near = foes.sort((a, c) => Math.abs(a.x - p.x) - Math.abs(c.x - p.x))[0];
    if (flash && t % 3 === 0) inp.press('punch');
    else if (low && p.y === 0 && t % 2 === 0) inp.press('jump');
    else if (b && b.state === 'chordWind' && Math.abs(b.x - p.x) < 260 && !g.pipaFlashing()) inp.held[b.x > p.x ? 'left' : 'right'] = true;
    else if (near) {
      const dx = near.x - p.x;
      if (Math.abs(dx) > 90) inp.held[dx > 0 ? 'right' : 'left'] = true;
      else if (t % 8 === 0) { p.facing = Math.sign(dx) || 1; inp.press(t % 24 === 0 ? 'drop' : 'kick'); }
    } else inp.held.right = true;
    g.step(); t++;
    for (const e of g.events) { if (e.type === 'lantern') lanterns++; if (e.type === 'chordBreak') chordBreaks++; if (e.type === 'phase2') phase2 = true; }
    g.events.length = 0;
  }
  assert.equal(g.mode, 'clear', `cleared Floor 3 (t=${t}, x=${Math.round(g.player.x)}, pipa=${g.pipa && [g.pipa.state, g.pipa.hp]})`);
  assert.ok(phase2, 'phase 2 happened');
  if (process.env.F3_STATS) console.log({ secs: (t / 60).toFixed(1), dmgTaken: 999 - g.player.hp, lanterns, chordBreaks, clutch: g.clutchCount, score: g.score });
});

// --- Samwise review fixes ---

test('regression: Pipa interrupted mid-hop across 50% HP (into slash) falls back to the floor', () => {
  const g = bossFight(); const b = setPi(g, 'hop', 0, 300);
  b.vx = 7; b.vy = 7; b.y = 40;
  g.damagePipa(b.hp - b.maxHp * 0.5, 'kick');
  assert.equal(b.state, 'slash');
  let peak = b.y;
  run(g, 90);
  assert.ok(peak > 0);
  assert.equal(b.y, 0, 'landed after being interrupted mid-hop');
  assert.equal(b.vy, 0);
});

test('regression: Pipa put into stagger by a deflected note mid-hop also lands', () => {
  const g = bossFight(); const b = setPi(g, 'hop', 0, 300);
  b.vx = 7; b.vy = 6; b.y = 50;
  g.setPi('stagger'); b.stagT = 30;
  run(g, 90);
  assert.equal(b.y, 0);
});

test('P+K on a white flash CLUTCHes instead of throwing a drop kick (Pipa power chord flash)', () => {
  const g = bossFight(); const b = setPi(g, 'chordWind', 0, 160);
  run(g, PIPA.chordWind - PIPA.chordFlash + 2);
  assert.ok(g.pipaFlashing());
  g.input.press('punch'); g.input.press('kick'); g.step();
  assert.equal(g.player.state, 'clutch');
  settle(g);
  assert.ok(g.events.some(e => e.type === 'chordBreak'));
  assert.notEqual(b.state, 'chordWind');
});

test('P+K with nothing flashing still throws the drop kick', () => {
  const g = bossFight(); setPi(g, 'idle', 0, 400);
  g.input.press('punch'); g.input.press('kick'); g.step();
  assert.equal(g.player.state, 'drop');
});

test('note window height: a high note over a grounded hero is not clutchable; a low note, or a high note at jump height, is', () => {
  const g = bossFight(); setPi(g, 'rec', 0, 400);
  const p = g.player;
  const note = (y, high) => ({ id: 950, kind: 'note', x: p.x + 100, y, baseY: y, vx: -PIPA.noteSpeed, t: 0, high, deflected: false, flash: false });
  const hi = note(PIPA.highY, true), lo = note(PIPA.lowY, false);
  p.y = 0;
  assert.equal(g.noteInWindow(hi), false, 'high note sails over a grounded hero');
  assert.equal(g.noteInWindow(lo), true, 'low note threatens a grounded hero');
  p.y = 100;
  assert.equal(g.noteInWindow(hi), true, 'a jumping hero can CLUTCH the high note');
  p.y = 0;
  g.notes = [note(PIPA.highY, true)];
  g.input.press('punch'); g.step();
  assert.notEqual(g.player.state, 'clutch', 'P does not waste a CLUTCH on a harmless high note');
});
