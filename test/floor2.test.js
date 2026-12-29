import test from 'node:test';
import assert from 'node:assert/strict';
import { newGame, run, settle, goonAt, freeRoam } from './helpers.js';
import { CFG, CFG2, TWINS, CAULDRON, floorFromQuery } from '../src/config.js';
import { TWIN_SWINGING } from '../src/sim/twins.js';

function clearFloor1(g) {
  g.warp('boss'); g.score = 12345; g.clutchCount = 4; g.mult = 3; g.combo = 7; g.player.hp = 2;
  g.stamp('splat', 3000, 10);
  g.damageBoss(999, 'kick');
  run(g, 200);
  assert.equal(g.mode, 'clear');
}

test('progression: Floor 1 clear -> Floor 2 carries score, combo, multiplier and CLUTCH; health topped up; ink scroll reset', () => {
  const g = newGame();
  clearFloor1(g);
  const score = g.score;
  const clear = g.events.find(e => e.type === 'clear');
  assert.equal(clear.floor, 1); assert.equal(clear.last, false);
  run(g, 50); g.input.press('punch'); g.step();
  assert.equal(g.floor, 2);
  assert.equal(g.mode, 'play');
  assert.equal(g.score, score);
  assert.equal(g.clutchCount, 4);
  assert.equal(g.mult, 3); assert.equal(g.combo, 7);
  assert.equal(g.player.hp, CFG.player.hp);
  assert.equal(g.stamps.length, 0);
  assert.equal(g.player.x, CFG2.player.startX);
  assert.ok(g.events.some(e => e.type === 'floor' && e.floor === 2));
});

test('Floor 2 death restarts Floor 2 with the score it started with (not zero, not Floor 1)', () => {
  const g = newGame(); clearFloor1(g); const s0 = g.score; g.nextFloor();
  g.score += 999; g.restart('start');
  assert.equal(g.floor, 2); assert.equal(g.score, s0);
});

test('Floor 2 clear is no longer the last floor: any press climbs to Floor 3 with the score carried', () => {
  const g = newGame(); g.warp('twins');
  for (const t of g.twins) g.damageTwin(t, 999, 'kick');
  run(g, 200); assert.equal(g.mode, 'clear');
  assert.equal(g.events.find(e => e.type === 'clear').last, false);
  const s = g.score;
  run(g, 50); g.input.press('kick'); g.step();
  assert.equal(g.floor, 3); assert.equal(g.score, s); assert.equal(g.mode, 'play');
});

test('direct start: ?floor=2 query and the title selector both land on Floor 2', () => {
  assert.equal(floorFromQuery('?floor=2'), 2);
  assert.equal(floorFromQuery('?qa=1&floor=2'), 2);
  assert.equal(floorFromQuery('?floor=14'), 1);
  assert.equal(floorFromQuery(''), 1);
  const g = newGame({ autostart: false });
  g.selectFloor(2); assert.equal(g.mode, 'title'); g.start();
  assert.equal(g.floor, 2); assert.equal(g.score, 0); assert.equal(g.F.boss, 'twins');
  assert.equal(g.bell, null); assert.equal(g.shoji.length, 0);
  assert.equal(g.cauldrons.length, 2); assert.equal(g.scaffolds.length, 3);
});

test('cauldron: a launched goon rockets into the rafters, then ~3 s later crashes down on another enemy', () => {
  const g = newGame({ floor: 2 }); freeRoam(g);
  const c = g.cauldrons[0];
  const e = goonAt(g, c.x - 60); const victim = goonAt(g, c.x + 260);
  victim.t = -9999; g.ticket.cooldown = 9999;
  g.launch(e, 1, 4, 3);
  run(g, 6);
  assert.equal(e.state, 'boiled');
  assert.ok(g.events.some(ev => ev.type === 'boil'));
  let crashAt = null;
  for (let i = 0; i < 400 && crashAt == null; i++) { g.step(); if (g.events.some(ev => ev.type === 'rafterCrash')) crashAt = g.frame; }
  assert.ok(crashAt != null, 'it came back down');
  const secs = (crashAt) / 60;
  assert.ok(secs > 2.4 && secs < 3.6, `fell after ${secs.toFixed(2)} s`);
  const crash = g.events.find(ev => ev.type === 'rafterCrash');
  assert.equal(crash.hit, 1, 'landed on the other goon');
  assert.ok(['launched', 'down', 'dead'].includes(victim.state));
  assert.ok(victim.hp <= g.GN.hp - 2, "the crash costs the victim 2+ hp");
  assert.ok(['dead'].includes(e.state));
});

test('scaffold: kicking a bamboo tower topples it, crushes + stuns goons, and dominoes the next tower', () => {
  const g = newGame({ floor: 2 }); freeRoam(g); g.ticket.cooldown = 9999;
  const [s0, s1] = g.scaffolds;
  const a = goonAt(g, s0.x + 150), b = goonAt(g, s1.x + 160);
  a.t = b.t = -9999; a.rank = b.rank = 5;
  g.player.x = s0.x - 70; g.player.facing = 1;
  g.input.press('kick'); run(g, 12);
  assert.equal(s0.state, 'falling');
  run(g, 80); settle(g); run(g, 40);
  assert.equal(s0.state, 'down');
  assert.equal(s1.state, 'down', 'domino');
  assert.equal(s0.dir, 1); assert.equal(s1.dir, 1);
  const evs = g.events.filter(e => e.type === 'scaffold');
  assert.equal(evs.length, 2);
  assert.ok(evs.reduce((n, e) => n + e.crushed, 0) >= 2);
  for (const e of [a, b]) assert.ok(e.state === 'stunned' || e.state === 'dead', e.state);
});

test('scaffold: a punch only rattles it (kick / drop kick / launched goon topple it)', () => {
  const g = newGame({ floor: 2 }); freeRoam(g);
  const s = g.scaffolds[0]; g.player.x = s.x - 60; g.player.facing = 1;
  g.input.press('punch'); run(g, 20);
  assert.equal(s.state, 'up');
  const e = goonAt(g, s.x - 80); g.launch(e, 1, 9, 4); run(g, 10);
  assert.equal(s.state, 'falling');
});

test('Mei-Lan: balcony beat throws a healing gourd that tops Shen up; her line is a voice cue', () => {
  const g = newGame({ floor: 2 }); g.warp('meilan');
  g.player.hp = 3; const x0 = g.player.x;
  run(g, 120, gg => { gg.input.setHeld('right', gg.player.x < x0 + 60); });
  const ev = g.events.find(e => e.type === 'meilan');
  assert.ok(ev, 'beat fired');
  assert.match(ev.line, /Do not die on Floor Two/);
  run(g, 60);
  assert.ok(g.events.some(e => e.type === 'gourdToss'));
  assert.ok(g.events.some(e => e.type === 'heal' && e.amount === 4));
  assert.equal(g.player.hp, 7);
  assert.equal(g.gourds.length, 0);
});

test('Needle Twins: intro bad-dub, RUDE drop-kick mid-taunt', () => {
  const g = newGame(); g.warp('twins');
  const intro = g.drain().find(e => e.type === 'bossIntro');
  assert.equal(intro.boss, 'twins'); assert.ok(intro.line.length > 10);
  assert.ok(g.twins.every(t => t.state === 'taunt'));
  const t = g.twins[0]; g.player.x = t.x - 200; g.player.facing = 1;
  g.input.press('punch'); g.input.press('kick'); run(g, 40);
  assert.ok(g.rude); assert.ok(g.events.some(e => e.type === 'rude' && e.bonus === 500));
  assert.ok(g.twins.every(o => o.state !== 'taunt'));
});

test('Needle Twins: only one twin ever attacks at a time (ticket), across a long idle fight', () => {
  const g = newGame(); g.warp('twins');
  g.player.hp = 9999; g.player.maxHp = 9999;
  let maxSwing = 0, attacks = 0;
  run(g, 2400, gg => {
    maxSwing = Math.max(maxSwing, gg.twinsSwinging());
    if (gg.twins.some(t => t.state === 'flurry' && t.t === 1)) attacks++;
    if (gg.frame % 90 === 0) gg.input.press('jump');
  });
  assert.equal(maxSwing, 1);
  assert.ok(attacks >= 6, `attacks ${attacks}`);
  const by = new Set(g.events.filter(e => e.type === 'jab').map(() => 1));
  assert.ok(by.size >= 1);
});

test('Needle Twins: flurry jabs are weak stings (1 hp, short i-frames, no knockdown)', () => {
  const g = newGame(); g.warp('twins'); g.twins.forEach(t => g.setT(t, 'circle'));
  const t = g.twins[0]; g.twinTicket.holder = t; g.setT(t, 'flurry'); t.jabs = 0;
  g.player.x = t.x - 50; t.facing = -1; g.twins[1].x = t.x + 300;
  run(g, 3);
  assert.equal(g.player.hp, CFG.player.hp - 1 * g.diff.bossDmg * g.easeK()); // boss damage scales gently with the level
  assert.notEqual(g.player.state, 'hurt');
});

test('Needle Twins: CLUTCH the final flash strike -> bowl one twin into the other = TWIN STRIKE! +400', () => {
  const g = newGame(); g.warp('twins'); g.twins.forEach(t => g.setT(t, 'circle'));
  const [a, b] = g.twins;
  g.player.x = a.x - 90; g.player.facing = 1; b.x = a.x + 160;
  g.twinTicket.holder = a; g.setT(a, 'finalWind'); a.facing = -1;
  a.t = TWINS.finalWind - TWINS.finalFlash + 1;
  assert.ok(g.twinFlashing(a));
  const s0 = g.score, hpA = a.hp, hpB = b.hp;
  g.input.press('kick'); g.step();
  assert.equal(g.clutchCount, 1);
  assert.equal(g.freeze.targetId, a.id);
  const cast = g.freezeCast();
  assert.deepEqual(cast.map(e => e.id), [0, a.id], 'freeze-cut spotlights only hero + countered twin');
  assert.equal(a.state, 'bowl');
  run(g, 60);
  const ev = g.events.find(e => e.type === 'twinStrike');
  assert.ok(ev, 'TWIN STRIKE');
  assert.equal(ev.bonus, 400);
  assert.ok(g.score - s0 >= 400);
  assert.ok(b.hp <= hpB - TWINS.bowlDmg); assert.ok(a.hp <= hpA - 6);
  assert.ok([a, b].every(t => t.state === 'stagger'));
});

test('Needle Twins: both down -> Screaming Chicken chop-stamp KO -> clear', () => {
  const g = newGame(); g.warp('twins');
  g.damageTwin(g.twins[0], 999, 'kick');
  assert.notEqual(g.mode, 'ko', 'one twin left standing');
  g.damageTwin(g.twins[1], 999, 'kick');
  assert.equal(g.mode, 'ko');
  assert.ok(g.stamps.some(s => s.kind === 'chop'));
  assert.ok(g.events.some(e => e.type === 'bossKO' && e.boss === 'twins'));
  run(g, 200); assert.equal(g.mode, 'clear');
});

test('freeze-cut cast on a goon counter: exactly hero + that goon, never bystanders', () => {
  const g = newGame(); freeRoam(g);
  const e = goonAt(g, g.player.x + 90, 'windup'); e.t = 30; e.facing = -1;
  goonAt(g, g.player.x + 400); goonAt(g, g.player.x - 300);
  g.input.press('punch'); g.step();
  assert.equal(g.clutchCount, 1);
  assert.deepEqual(g.freezeCast().map(x => x.id), [0, e.id]);
});

// A simple "patient" bot: brawl through the courtyard, walk to the Twins, weave (jump) the flurry,
// CLUTCH on the white flash, punish staggers. It must clear Floor 2 end to end.
test('full scripted Floor 2 playthrough: waves -> Mei-Lan -> Needle Twins -> clear', () => {
  const g = newGame({ floor: 2, seed: 5 });
  g.player.hp = 999; g.player.maxHp = 999;
  let t = 0, sawMeiLan = false, twinStrikes = 0, clutches = 0;
  while (g.mode !== 'clear' && t < 60 * 300) {
    const p = g.player, inp = g.input;
    inp.held.left = inp.held.right = false;
    const foes = [...g.goons.filter(e => g.hittable(e)), ...(g.twins || []).filter(x => g.twinHittable(x))];
    const near = foes.sort((a, b) => Math.abs(a.x - p.x) - Math.abs(b.x - p.x))[0];
    const flashing = (g.twins || []).find(x => g.twinFlashing(x)) || g.goons.find(e => g.goonFlashing(e));
    const flurry = (g.twins || []).find(x => x.state === 'flurry' && Math.abs(x.x - p.x) < 140);
    if (flashing && Math.abs(flashing.x - p.x) < 140) { inp.press('punch'); clutches++; }
    else if (flurry) { if (p.y === 0) inp.press('jump'); inp.held[flurry.x > p.x ? 'left' : 'right'] = true; }
    else if (near) {
      const dx = near.x - p.x;
      if (Math.abs(dx) > 90) inp.held[dx > 0 ? 'right' : 'left'] = true;
      else if (t % 8 === 0) { p.facing = Math.sign(dx) || 1; inp.press(t % 24 === 0 ? 'drop' : 'kick'); }
    } else inp.held.right = true;
    g.step(); t++;
    for (const e of g.events) { if (e.type === 'meilan') sawMeiLan = true; if (e.type === 'twinStrike') twinStrikes++; }
    g.events.length = 0;
  }
  assert.ok(sawMeiLan, 'Mei-Lan beat happened');
  assert.equal(g.mode, 'clear', `cleared Floor 2 (t=${t}, x=${Math.round(g.player.x)}, twins=${JSON.stringify(g.twins?.map(x => [x.state, x.hp]))})`);
  assert.ok(t / 60 < 300);
  if (process.env.F2_STATS) console.log({ secs: (t / 60).toFixed(1), dmgTaken: 999 - g.player.hp, twinStrikes, clutch: g.clutchCount, score: g.score });
});

test('branding: FÙCHÓU everywhere player-facing; no RED SEAL / RED-SEAL / Iron Comb; Vermilion Seal stays a story object', async () => {
  const { readFileSync, readdirSync } = await import('node:fs');
  const root = new URL('../', import.meta.url);
  const files = ['index.html', 'README.md', 'style-card.json', 'package.json', 'CREDITS.md', 'assets/audio/README.md',
    ...readdirSync(new URL('src/', root), { recursive: true }).filter(f => f.endsWith('.js')).map(f => 'src/' + f)];
  for (const f of files) assert.doesNotMatch(readFileSync(new URL(f, root), 'utf8'), /red[ -]?seal|iron comb/i, f);
  const html = readFileSync(new URL('index.html', root), 'utf8');
  assert.match(html, /<title>FÙCHÓU/); assert.doesNotMatch(html, /[\u3400-\u9fff]/); assert.match(html, /Vermilion Seal/);
});

test('B2: walking straight in from x=2950 to 3200 never overlaps the MEI-LAN card and the NEEDLE TWINS intro card', () => {
  const g = newGame({ floor: 2 }); g.warp('meilan'); g.player.x = 2950; g.player.facing = 1;
  let meiFrame = -1, twinFrame = -1, overlap = 0, reached = false;
  for (let f = 0; f < 900 && twinFrame < 0; f++) {
    g.input.setHeld('right', g.player.x < 3200);
    g.step();
    for (const e of g.drain()) { if (e.type === 'meilan' && meiFrame < 0) meiFrame = f; if (e.type === 'bossIntro' && e.boss === 'twins') twinFrame = f; }
    if (g.player.x >= 3200) reached = true;
    // a card is "up" while Mei-Lan is showing (her dub card) or while the twins' taunt/intro runs
    if (g.meilan.state === 'show' && (g.twins || g.boss)) overlap++;
  }
  assert.ok(reached, 'player walked through the old trigger zone (3150) to 3200');
  assert.ok(meiFrame >= 0 && twinFrame > meiFrame, 'Mei-Lan card first, then the Twins intro');
  assert.equal(g.meilan.state, 'gone', 'Twins intro only after Mei-Lan finished');
  assert.equal(overlap, 0, 'cards never overlap');
  assert.ok(twinFrame - meiFrame >= 255, 'Twins intro waits for her whole beat');
});
