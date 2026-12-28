import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { FLOORS, BONUS_STAGE, BONUS_STAGES, isBonusStage, bonusById, bonusForLevel, floorFromQuery, difficulty } from '../src/config.js';
import { Save } from '../src/save.js';
import { Game } from '../src/sim/game.js';
import { WARDROBE_ITEMS, WARDROBE_IDS, migrateWardrobe, toggleEquipped, rollWardrobeDrop, isEquipped } from '../src/wardrobe.js';
import { createPlayerClient, PLAYER_KEY } from '../src/player.js';
import { register } from '../functions/api/player/register.js';
import { wardrobe } from '../functions/api/player/wardrobe.js';
import { me } from '../functions/api/player/me.js';
import { restore } from '../functions/api/player/restore.js';

function memStore() { const m = new Map(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k) }; }

// Minimal in-memory D1 mock supporting players + player_game_stats + scores + player_wardrobe (and optional missing wardrobe table)
function mockD1({ hasWardrobe = true } = {}) {
  let nextId = 1;
  const players = [], wardrobeRows = new Map();
  return {
    prepare(sql) {
      let args = [];
      const stmt = {
        bind(...a) { args = a; return stmt; },
        async first() {
          if (/SELECT id, handle, source.*FROM players WHERE token_hash/i.test(sql)) {
            return players.find(p => p.token_hash === args[0]) || null;
          }
          if (/SELECT id FROM players WHERE handle/i.test(sql)) {
            return players.find(p => p.handle.toLowerCase() === String(args[0]).toLowerCase()) || null;
          }
          if (/FROM player_wardrobe WHERE player_id/i.test(sql)) {
            if (!hasWardrobe) throw new Error('no such table: player_wardrobe');
            return wardrobeRows.get(args[0]) || null;
          }
          return null;
        },
        async all() { return { results: [] }; },
        async run() {
          if (/INSERT INTO players/i.test(sql)) {
            const p = { id: nextId++, handle: args[0], token_hash: args[1], source: args[2], external_id: args[3], created_at: args[4], last_seen: args[5] };
            players.push(p);
            return { meta: { last_row_id: p.id } };
          }
          if (/INSERT INTO player_wardrobe/i.test(sql)) {
            if (!hasWardrobe) throw new Error('no such table: player_wardrobe');
            wardrobeRows.set(args[0], { player_id: args[0], found_json: args[1], equipped_json: args[2], updated_at: args[3] });
          }
          return { success: true };
        },
      };
      return stmt;
    },
  };
}

test('Pass 2: 3 bonus stages registered (Tea House Smash, Scroll Hall Cut, Bell Tower Echo) with distinct props, music, and save compat', () => {
  assert.equal(BONUS_STAGES.length, 3);
  assert.deepEqual(BONUS_STAGES.map(b => b.id), [4, 21, 22]);
  assert.equal(isBonusStage(4), true); assert.equal(isBonusStage(21), true); assert.equal(isBonusStage(22), true); assert.equal(isBonusStage(1), false);
  assert.equal(bonusForLevel(3), 4); assert.equal(bonusForLevel(7), 21); assert.equal(bonusForLevel(10), 22);
  assert.equal(floorFromQuery('?floor=bonus'), 4);
  assert.equal(floorFromQuery('?floor=bonus2'), 21);
  assert.equal(floorFromQuery('?floor=bonus3'), 22);
  assert.equal(FLOORS[21].bgm, 'bgm_l7'); assert.equal(FLOORS[22].bgm, 'bgm_l8');

  const g21 = new Game({ floor: 21, seed: 5 }); g21.newRun(21);
  assert.ok(g21.bonus.props.some(p => p.kind === 'scroll') && g21.bonus.props.some(p => p.kind === 'inkpot'));
  const g22 = new Game({ floor: 22, seed: 5 }); g22.newRun(22);
  assert.ok(g22.bonus.props.some(p => p.kind === 'chime') && g22.bonus.props.some(p => p.kind === 'brazier'));

  // Save backward compatibility: legacy bonusBest migrates into bonusBests[4] and per-bonus bests persist
  const st = memStore();
  st.setItem('fuchou.progress.v1', JSON.stringify({ v: 1, highest: 8, unlocked: [1,2,3,5,6,7,8,9], bonusBest: 4200, bonusBests: { 21: 6100, 22: 7300 } }));
  const sv = new Save(st);
  assert.equal(sv.data.bonusBest, 4200);
  assert.equal(sv.data.bonusBests[4], 4200);
  assert.equal(sv.data.bonusBests[21], 6100);
  assert.equal(sv.data.bonusBests[22], 7300);
});

test('Pass 2: 10 ultra-rare wardrobe items, non-clashing slots, Pass 1 migration, and all 5 drop hooks', () => {
  assert.equal(WARDROBE_ITEMS.length, 10);
  assert.equal(new Set(WARDROBE_IDS).size, 10);

  // Pass 1 migration
  const mig = migrateWardrobe(null, { hat: 'santa', tail: true });
  assert.deepEqual(mig.found, ['santa_hat', 'furry_tail']);
  assert.equal(mig.equipped.head, 'santa_hat');
  assert.equal(mig.equipped.tail, true);

  // Non-clashing slot rules
  let eq = toggleEquipped(null, 'bamboo_hat');
  assert.equal(eq.head, 'bamboo_hat');
  eq = toggleEquipped(eq, 'golden_crest');
  assert.equal(eq.head, 'golden_crest', 'head slot is mutually exclusive');
  eq = toggleEquipped(eq, 'golden_gi');
  eq = toggleEquipped(eq, 'crimson_speedo');
  assert.equal(eq.outfit, 'crimson_speedo', 'outfit slot is mutually exclusive');
  eq = toggleEquipped(eq, 'furry_tail');
  eq = toggleEquipped(eq, 'long_ponytail');
  eq = toggleEquipped(eq, 'jade_sash');
  eq = toggleEquipped(eq, 'opera_mask');
  assert.ok(isEquipped(eq, 'golden_crest') && isEquipped(eq, 'crimson_speedo') && isEquipped(eq, 'furry_tail') && isEquipped(eq, 'long_ponytail') && isEquipped(eq, 'jade_sash') && isEquipped(eq, 'opera_mask'));

  // All 5 drop sources produce valid unfound items when rng hits
  const found = [];
  for (const src of ['prop', 'boss', 'clutch3', 'bonus', 'shrine']) {
    const drop = rollWardrobeDrop(src, found, () => 0.001);
    assert.ok(drop && !found.includes(drop.id), 'drop from ' + src);
    found.push(drop.id);
  }
  assert.equal(found.length, 5);

  // Gameplay hook emits wardrobeDrop
  const g = new Game({ floor: 1, seed: 1 }); g.newRun(1);
  g.rng = () => 0.001;
  const dropped = g.tryWardrobeDrop('shrine', 480, 110);
  const ev = g.drain().find(e => e.type === 'wardrobeDrop');
  assert.ok(dropped && ev && ev.id === dropped.id && ev.name === dropped.name);
});

test('Pass 2: 0002_wardrobe.sql runs cleanly twice on real SQLite after 0001_init_scores.sql', () => {
  const out = execFileSync('python3', ['-c', `
import sqlite3
con = sqlite3.connect(':memory:')
con.execute('PRAGMA foreign_keys = ON')
con.executescript(open('migrations/0001_init_scores.sql').read())
con.executescript(open('migrations/0002_wardrobe.sql').read())
con.executescript(open('migrations/0002_wardrobe.sql').read())
cols = [r[1] for r in con.execute('PRAGMA table_info(player_wardrobe)')]
print(','.join(cols))
`], { cwd: new URL('..', import.meta.url), encoding: 'utf8' }).trim();
  assert.equal(out, 'player_id,found_json,equipped_json,updated_at');
});

test('Pass 2: /api/player/wardrobe allowlist + union-merge + /me & /restore wardrobe + graceful missing table', async () => {
  const db = mockD1({ hasWardrobe: true });
  const regRes = await register(new Request('https://sc.test/api/player/register', { method: 'POST', body: JSON.stringify({ handle: 'WardrobeAce' }) }), db, 1000);
  const reg = await regRes.json();
  assert.equal(reg.ok, true);
  const auth = { authorization: 'Bearer ' + reg.code, 'content-type': 'application/json' };

  // Rejects unknown item ID
  const badRes = await wardrobe(new Request('https://sc.test/api/player/wardrobe', { method: 'POST', headers: auth, body: JSON.stringify({ found: ['fake_cape'] }) }), db, 1001);
  assert.equal(badRes.status, 400);

  // Device A syncs bamboo_hat + furry_tail
  const w1 = await (await wardrobe(new Request('https://sc.test/api/player/wardrobe', { method: 'POST', headers: auth, body: JSON.stringify({ found: ['bamboo_hat', 'furry_tail'], equipped: { head: 'bamboo_hat', tail: true } }) }), db, 1002)).json();
  assert.equal(w1.ok, true);
  assert.deepEqual(w1.found, ['bamboo_hat', 'furry_tail']);

  // Device B syncs opera_mask only -> union-merge preserves bamboo_hat + furry_tail!
  const w2 = await (await wardrobe(new Request('https://sc.test/api/player/wardrobe', { method: 'POST', headers: auth, body: JSON.stringify({ found: ['opera_mask'], equipped: { head: 'bamboo_hat', mask: true } }) }), db, 1003)).json();
  assert.equal(w2.ok, true);
  assert.deepEqual(w2.found, ['bamboo_hat', 'furry_tail', 'opera_mask']);
  assert.equal(w2.equipped.head, 'bamboo_hat');
  assert.equal(w2.equipped.mask, true);

  // /api/player/me and /api/player/restore both return wardrobe
  const meData = await (await me(new Request('https://sc.test/api/player/me', { headers: auth }), db, 1004)).json();
  assert.deepEqual(meData.wardrobe.found, ['bamboo_hat', 'furry_tail', 'opera_mask']);
  const restData = await (await restore(new Request('https://sc.test/api/player/restore', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ code: reg.code }) }), db, 1005)).json();
  assert.deepEqual(restData.wardrobe.found, ['bamboo_hat', 'furry_tail', 'opera_mask']);

  // Missing player_wardrobe table: /me still returns 200 with empty wardrobe, /wardrobe returns 503 offline
  const dbNoW = mockD1({ hasWardrobe: false });
  const r2 = await (await register(new Request('https://sc.test/api/player/register', { method: 'POST', body: JSON.stringify({ handle: 'LegacyUser' }) }), dbNoW, 2000)).json();
  const me2 = await (await me(new Request('https://sc.test/api/player/me', { headers: { authorization: 'Bearer ' + r2.code } }), dbNoW, 2001)).json();
  assert.equal(me2.ok, true);
  assert.deepEqual(me2.wardrobe.found, []);
  const w503 = await wardrobe(new Request('https://sc.test/api/player/wardrobe', { method: 'POST', headers: { authorization: 'Bearer ' + r2.code, 'content-type': 'application/json' }, body: JSON.stringify({ found: ['bamboo_hat'] }) }), dbNoW, 2002);
  assert.equal(w503.status, 503);
});

test('Pass 2: ?qa=1 client makes zero network calls and can preview/toggle all 10 cosmetics immediately', () => {
  let called = 0;
  const st = memStore();
  const client = createPlayerClient({ storage: st, fetchImpl: () => { called++; throw new Error('no fetch'); }, loc: { protocol: 'https:', hostname: 'screamingchkn.com' }, qa: true });
  assert.equal(client.remote(), false);
  for (const id of WARDROBE_IDS) client.toggleWardrobe(id, true);
  const w = client.getWardrobe();
  assert.equal(w.found.length, 0, 'QA preview toggles without falsely unlocking');
  assert.equal(w.equipped.head, 'golden_crest');
  assert.equal(w.equipped.outfit, 'crimson_speedo');
  assert.equal(w.equipped.tail, true);
  assert.equal(w.equipped.ponytail, true);
  assert.equal(w.equipped.sash, true);
  assert.equal(w.equipped.mask, true);
  assert.equal(called, 0, 'zero network calls in QA mode');
});

test('Pass 2 (Proofer Pass 1 notes): settled waiting goons stay >= 140px from hero when another holds ticket; ticketCooldown floor is 14', () => {
  for (let L = 1; L <= 12; L++) {
    assert.ok(difficulty(L).goon.ticketCooldown >= 14, 'L' + L + ' ticketCooldown >= 14');
  }
  const g = new Game({ floor: 1, seed: 3 }); g.newRun(1);
  g.player.x = 500;
  g.goons = [];
  const holder = g.spawnGoon({ x: 560 });
  const w1 = g.spawnGoon({ x: 530 });
  const w2 = g.spawnGoon({ x: 470 });
  holder.state = 'approach'; g.ticket.holder = holder;
  w1.state = 'circle'; w2.state = 'circle';
  for (let i = 0; i < 15; i++) g.updateGoons();
  assert.ok(Math.abs(w1.x - g.player.x) >= 140, 'waiting goon 1 >= 140px: ' + Math.abs(w1.x - g.player.x));
  assert.ok(Math.abs(w2.x - g.player.x) >= 140, 'waiting goon 2 >= 140px: ' + Math.abs(w2.x - g.player.x));
});

test('Pass 2 round 2: each bonus stage shows its own bonus timer HUD label', () => {
  const want = { 4: 'TEA HOUSE', 21: 'SCROLL HALL', 22: 'BELL TOWER' };
  for (const [id, label] of Object.entries(want)) {
    const g = new Game({ floor: +id, seed: 2 }); g.newRun(+id);
    assert.ok(g.bossInfo().name.startsWith(label + ' '), id + ' HUD: ' + g.bossInfo().name);
  }
});

test('Pass 2 round 2: every render file only calls helpers it imports or defines (catches missing rgba import)', async () => {
  const { readdirSync, readFileSync } = await import('node:fs');
  const dir = new URL('../src/render/', import.meta.url);
  const bad = [];
  for (const f of readdirSync(dir).filter(n => n.endsWith('.js'))) {
    const s = readFileSync(new URL(f, dir), 'utf8').replace(/\/\/[^\n]*/g, '').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(['"`])(?:\\.|(?!\1)[^\\])*\1/g, '""');
    const known = new Set([...s.matchAll(/import\s*\{([^}]*)\}/g)].flatMap(m => m[1].split(',').map(x => x.trim().split(/\s+as\s+/).pop())));
    for (const m of s.matchAll(/(?:function|const|let|var|class)\s+([A-Za-z_$][\w$]*)/g)) known.add(m[1]);
    for (const m of s.matchAll(/import\s+\*?\s*(?:as\s+)?([A-Za-z_$][\w$]*)\s+from/g)) known.add(m[1]);
    for (const m of s.matchAll(/(?:^|[,(\s])([A-Za-z_$][\w$]*)\s*(?:,\s*([A-Za-z_$][\w$]*)\s*)?\)\s*=>/g)) { known.add(m[1]); if (m[2]) known.add(m[2]); }
    for (const m of s.matchAll(/\b([A-Za-z_$][\w$]*)\s*=>/g)) known.add(m[1]);
    for (const m of s.matchAll(/function\s*\w*\s*\(([^)]*)\)/g)) for (const p of m[1].split(',')) { const n = p.trim().replace(/[=:].*$/, '').replace(/^\.\.\./, '').replace(/[{}\[\]\s]/g, ''); if (n) known.add(n); }
    for (const m of s.matchAll(/\{([^{}]*)\}\s*(?:=|\))/g)) for (const p of m[1].split(',')) { const n = p.trim().split(/[:=]/).pop().trim(); if (/^[A-Za-z_$][\w$]*$/.test(n)) known.add(n); }
    for (const m of s.matchAll(/(?<![.\w$])(rgba)\s*\(/g)) if (!known.has(m[1])) bad.push(f + ': ' + m[1]);
  }
  assert.deepEqual(bad, []);
});
