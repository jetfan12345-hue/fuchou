import test from 'node:test';
import assert from 'node:assert/strict';
import { computeRunScore, formatBreakdown, validateEntry, maxScoreForBoard, normalizeName } from '../src/score.js';
import { isRemoteEnabled, loadLocalBoard, saveLocalEntry, fetchLeaderboard, submitLeaderboard } from '../src/leaderboard.js';
import { handleLeaderboard } from '../functions/api/leaderboard.js';

function memStorage() {
  const m = new Map();
  return { getItem: k => m.has(k) ? m.get(k) : null, setItem: (k, v) => m.set(k, String(v)) };
}
function fakeKV() {
  const m = new Map();
  return {
    async get(k, type) { if (!m.has(k)) return null; return type === 'json' ? JSON.parse(m.get(k)) : m.get(k); },
    async put(k, v) { m.set(k, String(v)); },
  };
}

test('deterministic post-game score calculation and breakdown', () => {
  const a = computeRunScore({ combatScore: 2000, levelNum: 1, timeSec: 40, gold: 39, goldDropped: 39, damageTaken: 0, continues: 0, maxCombo: 10 });
  const b = computeRunScore({ combatScore: 2000, levelNum: 1, timeSec: 40, gold: 39, goldDropped: 39, damageTaken: 0, continues: 0, maxCombo: 10 });
  assert.deepEqual(a, b, 'deterministic');
  assert.equal(a.clearBonus, 500);
  assert.equal(a.goldBonus, 1000);
  assert.equal(a.speedBonus, 300); // par 55s - 40s = 15 * 20
  assert.equal(a.noHitBonus, 1500);
  assert.equal(a.comboBonus, 400);
  assert.equal(a.total, 2000 + 500 + 1000 + 300 + 1500 + 400);
  const txt = formatBreakdown(a);
  assert.ok(txt.includes('COMBAT 2,000') && txt.includes('NO-HIT +1,500') && txt.includes('COMBO +400'));

  const c = computeRunScore({ combatScore: 5000, levelNum: 12, timeSec: 200, gold: 10, goldDropped: 20, damageTaken: 2, continues: 0, maxCombo: 30 });
  assert.equal(c.clearBonus, 6000);
  assert.equal(c.goldBonus, 500);
  assert.equal(c.speedBonus, 0);
  assert.equal(c.noHitBonus, 600);
  assert.equal(c.comboBonus, 1000); // capped at 1000
});

test('leaderboard payload validation and bounds', () => {
  assert.equal(normalizeName('  don!@# '), 'DON');
  assert.equal(normalizeName('   '), 'SHEN');
  assert.equal(validateEntry({ board: 'L1', name: 'DON', score: 5000, timeSec: 42.3, clutch: 5, maxCombo: 8 }).ok, true);
  assert.equal(validateEntry({ board: 'L99', name: 'DON', score: 5000, timeSec: 42 }).ok, false);
  assert.equal(validateEntry({ board: 'L1', name: 'DON', score: maxScoreForBoard('L1') + 1, timeSec: 42 }).ok, false);
  assert.equal(validateEntry({ board: 'L1', name: 'DON', score: -1, timeSec: 42 }).ok, false);
  assert.equal(validateEntry({ board: 'L1', name: 'DON', score: 5000, timeSec: 1 }).ok, false, 'too fast');
  assert.equal(validateEntry({ board: 'L1', name: 'DON', score: 5000, timeSec: 42, grade: 'diamond' }).ok, false);
  assert.equal(validateEntry({ board: 'L1', name: 'DON', score: 5000, timeSec: 42, grade: 'vermilion' }).ok, true);
});

test('local/offline leaderboard fallback and remote gating', async () => {
  assert.equal(isRemoteEnabled({ hostname: '127.0.0.1', protocol: 'http:', search: '' }), false);
  assert.equal(isRemoteEnabled({ hostname: 'localhost', protocol: 'http:', search: '' }), false);
  assert.equal(isRemoteEnabled({ hostname: 'red-seal-playtest.pages.dev', protocol: 'https:', search: '?qa=1' }), false);
  assert.equal(isRemoteEnabled({ hostname: 'red-seal-playtest.pages.dev', protocol: 'https:', search: '' }), true);
  assert.equal(isRemoteEnabled({ hostname: 'fuchou-game.pages.dev', protocol: 'https:', search: '?qa=1' }), false);
  assert.equal(isRemoteEnabled({ hostname: 'fuchou-game.pages.dev', protocol: 'https:', search: '' }), true);

  const storage = memStorage();
  const s1 = saveLocalEntry({ board: 'L1', name: 'ACE', score: 4200, timeSec: 50 }, { storage, now: () => 100 });
  const s2 = saveLocalEntry({ board: 'L1', name: 'DON', score: 6100, timeSec: 45 }, { storage, now: () => 200 });
  assert.equal(s1.ok, true);
  assert.equal(s2.rank, 1);
  const top = loadLocalBoard('L1', { storage });
  assert.deepEqual(top.map(e => e.name), ['DON', 'ACE']);

  // Remote failure falls back cleanly to local without throwing
  const failFetch = async () => { throw new Error('offline'); };
  const loc = { hostname: 'screamingchkn.com', protocol: 'https:', search: '' };
  const fetched = await fetchLeaderboard('L1', { storage, fetchImpl: failFetch, loc });
  assert.equal(fetched.mode, 'local');
  assert.equal(fetched.entries.length, 2);
  const sub = await submitLeaderboard({ board: 'L1', name: 'RAE', score: 5500, timeSec: 48 }, { storage, fetchImpl: failFetch, loc, now: () => 300 });
  assert.equal(sub.ok, true);
  assert.equal(sub.mode, 'local');
  assert.equal(sub.rank, 2);
});

test('Cloudflare Pages Function handler: GET, POST, validation, and unbound KV 503', async () => {
  // Unbound KV -> 503 offline
  const r503 = await handleLeaderboard(new Request('https://example.com/api/leaderboard?board=L1'), {});
  assert.equal(r503.status, 503);
  assert.equal((await r503.json()).offline, true);

  const env = { FUCHOU_LB: fakeKV() };
  // Empty GET
  const r0 = await handleLeaderboard(new Request('https://example.com/api/leaderboard?board=L1'), env);
  assert.equal(r0.status, 200);
  assert.deepEqual((await r0.json()).entries, []);

  // Invalid POST -> 400
  const rBad = await handleLeaderboard(new Request('https://example.com/api/leaderboard', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ board: 'L1', name: 'CHEAT', score: 9999999, timeSec: 40 }),
  }), env);
  assert.equal(rBad.status, 400);

  // Valid POSTs -> sorted by score desc
  await handleLeaderboard(new Request('https://example.com/api/leaderboard', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ board: 'L1', name: 'A', score: 3000, timeSec: 55 }),
  }), env, () => 1000);
  const rPost = await handleLeaderboard(new Request('https://example.com/api/leaderboard', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ board: 'L1', name: 'B', score: 5000, timeSec: 42 }),
  }), env, () => 2000);
  assert.equal(rPost.status, 200);
  const bPost = await rPost.json();
  assert.equal(bPost.rank, 1);
  assert.deepEqual(bPost.entries.map(e => e.name), ['B', 'A']);
});
