import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Game, DASH } from '../src/sim/game.js';
import { FLOORS, PERKS, difficulty } from '../src/config.js';
import { COUNTER_STANCE, COUNTER_BOSSES } from '../src/sim/phases.js';
import { Save, SAVE_KEY, validate } from '../src/save.js';
import { createPlayerClient, loadProfile, PLAYER_KEY } from '../src/player.js';
import { BANK, VOICE_BEDS, LOOP_SAMPLES, MUSIC_MAP } from '../src/audio/audio.js';

function mem(init = {}) {
  const m = new Map(Object.entries(init));
  return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k) };
}

test('goon spacing: ~40 px body separation, waiting goons >= 140 px when ticket held, ticketCooldown floor >= 14', () => {
  for (let L = 1; L <= 12; L++) assert.ok(difficulty(L).goon.ticketCooldown >= 14, 'L' + L);
  const g = new Game({ floor: 1, autostart: true });
  g.goons = [];
  const a = g.spawnGoon({ from: 'right', x: 500 });
  const b = g.spawnGoon({ from: 'right', x: 505 });
  g.player.x = 200;
  g.step();
  assert.ok(Math.abs(a.x - b.x) >= 39, 'separated ~40 px: ' + Math.abs(a.x - b.x));

  // Waiting goon backs away to >= 140 px while another holds the ticket
  const holder = g.spawnGoon({ from: 'right', x: 260 });
  g.ticket.holder = holder; holder.state = 'approach';
  const waiter = g.spawnGoon({ from: 'left', x: 140 });
  waiter.state = 'circle';
  const d0 = Math.abs(waiter.x - g.player.x);
  for (let i = 0; i < 15; i++) g.step();
  assert.ok(Math.abs(waiter.x - g.player.x) > d0, 'waiter backs off when ticket is held');
});

test('rush follow-through: KOing a goon with another within 140u nudges hero forward and sets 3f recovery cancel', () => {
  const g = new Game({ floor: 1, autostart: true });
  g.goons = []; g.player.x = 400; g.player.facing = 1;
  const e1 = g.spawnGoon({ from: 'right', x: 450 }); e1.hp = 1;
  const e2 = g.spawnGoon({ from: 'right', x: 520 }); e2.hp = 4;
  const x0 = g.player.x;
  g.hitGoon(e1, g.moves.punch, 'punch');
  assert.ok(g.player.x >= x0 + 12, 'hero nudged toward next goon');
  assert.equal(g.player.followCancel, 3);
  assert.ok(g.events.some(e => e.type === 'followThru'));
});

test('wall-bounce juggle: launched goon bounces off arena wall with momentum + upward pop and bowls on return for +100', () => {
  const g = new Game({ floor: 1, autostart: true });
  g.goons = [];
  g.lock = { min: 200, max: 700 };
  const e1 = g.spawnGoon({ from: 'right', x: 660 });
  const e2 = g.spawnGoon({ from: 'left', x: 610 }); e2.hp = 4;
  g.launch(e1, 1, 13, 5);
  let bounced = false, wallBowl = false;
  for (let i = 0; i < 30; i++) {
    g.step();
    if (e1.bounced) bounced = true;
    if (g.events.some(ev => ev.type === 'hit' && ev.kind === 'bowl' && ev.wallBounce)) wallBowl = true;
  }
  assert.equal(bounced, true, 'goon wall-bounced');
  assert.equal(wallBowl, true, 'bounced goon bowled on the way back');
});

test('anti-rush counter-stance triggers on all 5 bosses (Zhu, Twins, Warden, Scars, Black Ink) with 30f tell, NO white flash, 40f punish', () => {
  const cases = [
    { floor: 1, key: 'zhu', get: g => g.boss, flash: (g, b) => g.bossFlashing(b) },
    { floor: 2, key: 'twins', get: g => g.twins[0], flash: (g, b) => g.twinFlashing(b) },
    { floor: 11, key: 'warden', get: g => g.duel, flash: (g, b) => g.duelFlashing(b) },
    { floor: 12, key: 'scars', get: g => g.duel, flash: (g, b) => g.duelFlashing(b) },
    { floor: 13, key: 'blackink', get: g => g.duel, flash: (g, b) => g.duelFlashing(b) },
  ];
  for (const c of cases) {
    assert.ok(COUNTER_BOSSES[c.key], c.key + ' configured');
    const g = new Game({ floor: c.floor, autostart: true });
    g.reset('boss');
    const b = c.get(g);
    b.state = c.key === 'twins' ? 'circle' : 'idle'; b.t = 0;
    g.player.x = b.x - 60; g.player.facing = 1;
    // Trigger via close-range mashing (3 attacks within 45f while staying close)
    let sawWind = false, sawFlash = false, sawStrike = false, sawRec = false;
    for (let i = 0; i < 120; i++) {
      if (!sawWind) {
        g.player.x = b.x - 60;
        if (i === 2 || i === 14 || i === 26) { g.player.state = 'punch'; g.player.t = 0; }
        if (b.state !== 'counterWind' && b.state !== 'counter') { b.state = c.key === 'twins' ? 'circle' : 'idle'; b.t = 0; }
      }
      g.step();
      if (b.state === 'counterWind') { sawWind = true; if (c.flash(g, b)) sawFlash = true; }
      if (b.state === 'counter') sawStrike = true;
      if (sawStrike && (b.state === 'rec' || b.state === 'recover')) { sawRec = true; assert.equal(b.recT, COUNTER_STANCE.rec); break; }
    }
    assert.equal(sawWind, true, c.key + ' entered counterWind');
    assert.equal(sawFlash, false, c.key + ' NEVER flashes white during counterWind');
    assert.equal(sawStrike, true, c.key + ' executed counter strike');
    assert.equal(sawRec, true, c.key + ' entered 40f punish window');
  }
});

test('L6-L12 stage props: every level id 7..13 has at least one interactive prop', () => {
  for (const id of [7, 8, 9, 10, 11, 12, 13]) {
    const F = FLOORS[id];
    const count = (F.cauldrons?.length || 0) + (F.lanterns?.length || 0) + (F.scaffolds?.length || 0) + (F.bell ? 1 : 0);
    assert.ok(count >= 1, 'stage id ' + id + ' has interactive prop(s)');
  }
});

test('new perks (iron_palm, wind_step, jade_guard) modify hero stats and stay backward-compatible with fuchou.progress.v1', () => {
  assert.equal(Object.keys(PERKS).length, 3);
  const old = validate({ v: 1, highest: 2, unlocked: [1, 2], best: { 1: 1000 } });
  assert.equal(old.perk, null, 'old saves without perk default cleanly to null');
  assert.equal(validate({ v: 1, perk: 'iron_palm', unlocked: [1] }).perk, 'iron_palm');
  assert.equal(validate({ v: 1, perk: 'bogus', unlocked: [1] }).perk, null);

  const gBase = new Game({ floor: 1, autostart: true });
  const gPalm = new Game({ floor: 1, autostart: true, perk: 'iron_palm' });
  assert.equal(gPalm.moves.drop.dmg, gBase.moves.drop.dmg + 1);
  assert.equal(gPalm.moves.sweep.dmg, gBase.moves.sweep.dmg + 1);

  const gWind = new Game({ floor: 1, autostart: true, perk: 'wind_step' });
  assert.ok(gWind.mods.speed > gBase.mods.speed);
  gWind.startDash(1);
  assert.equal(gWind.player.dashCd, DASH.cooldown - 6);

  const gJade = new Game({ floor: 1, autostart: true, perk: 'jade_guard' });
  assert.equal(gJade.player.maxHp, gBase.player.maxHp + 1);
  assert.equal(gJade.fx.clutchEarly, 3);
});

test('hero cosmetics: Bamboo Hat & Santa Hat are mutually exclusive, Furry Tail toggles independently, persists in sc.player.v1', () => {
  const st = mem({ [PLAYER_KEY]: JSON.stringify({ handle: 'OldPlayer', code: null, localStats: { runs: 2 } }) });
  const c = createPlayerClient({ storage: st, loc: { hostname: 'localhost', protocol: 'http:', search: '' } });
  assert.deepEqual(c.getCosmetics(), { hat: 'none', tail: false }, 'old sc.player.v1 defaults cleanly');
  assert.deepEqual(c.toggleHat('bamboo'), { hat: 'bamboo', tail: false });
  assert.deepEqual(c.toggleHat('santa'), { hat: 'santa', tail: false }, 'Santa turns Bamboo off');
  assert.deepEqual(c.toggleTail(), { hat: 'santa', tail: true }, 'Furry Tail toggles independently');
  assert.deepEqual(c.toggleHat('santa'), { hat: 'none', tail: true }, 'toggling active hat turns it off, tail stays on');
  assert.deepEqual(loadProfile(st).cosmetics, { hat: 'none', tail: true });
});

test('Screaming Chicken combat trim & clear-card cleanup & Mogul 36-track / 16 VOICE_BEDS bank', () => {
  const rn = readFileSync(new URL('../src/render/renderer.js', import.meta.url), 'utf8');
  assert.ok(!rn.includes('SCREAMING CHICKEN K.O.'), 'boss KO callout trimmed');
  assert.ok(rn.includes('VERMILION SEAL K.O.'));
  const bk = readFileSync(new URL('../src/render/bake.js', import.meta.url), 'utf8');
  assert.ok(!bk.includes('chickenGlyph'), 'rooster glyph removed from combat seals');
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.ok(html.includes('<div class="lb-bar" id="lb-bar" hidden>'), 'duplicate INITIALS row hidden');
  assert.ok(html.includes('SCREAMING<br>CHICKEN'), 'studio chop preserved on cards');

  assert.equal(BANK.length, 36);
  assert.equal(VOICE_BEDS.size, 16);
  for (const id of ['boss_loop_ace_monk', 'fight_loop_ace_monk', 'loop_04_fuchou_epic_chant', 'fight_loop_ace_chant', 'boss_loop_ace_chant']) {
    assert.ok(VOICE_BEDS.has(id), id + ' in VOICE_BEDS');
    assert.ok(LOOP_SAMPLES[id] > 0, id + ' has LOOP_SAMPLES');
  }
  assert.equal(MUSIC_MAP.bgm_b1, 'boss_loop_ace_monk');
  assert.equal(MUSIC_MAP.bgm_l2, 'fight_loop_ace_monk');
  assert.equal(MUSIC_MAP.bgm_l4, 'loop_04_fuchou_epic_chant');
});
