import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { register } from '../functions/api/player/register.js';
import { restore } from '../functions/api/player/restore.js';
import { me } from '../functions/api/player/me.js';
import { rotate } from '../functions/api/player/rotate.js';
import { submit } from '../functions/api/stats/submit.js';
import { hof } from '../functions/api/hof.js';
import { hashCode } from '../functions/api/_lib/scores.js';
import { onRequest as hofOnRequest } from '../functions/api/hof.js';
import { handleLeaderboard } from '../functions/api/leaderboard.js';
import { createPlayerClient, PLAYER_KEY, loadProfile, handleProblem } from '../src/player.js';

const SQL = readFileSync(new URL('../migrations/0001_init_scores.sql', import.meta.url), 'utf8');

// Minimal D1-shaped wrapper over node:sqlite (prepare/bind/first/all/run).
function d1(db = new DatabaseSync(':memory:')) {
  db.exec(SQL);
  return {
    raw: db,
    prepare(sql) {
      let args = [];
      const st = { bind(...a) { args = a; return st; },
        async first() { return db.prepare(sql).get(...args) ?? null; },
        async all() { return { results: db.prepare(sql).all(...args) }; },
        async run() { return db.prepare(sql).run(...args); } };
      return st;
    },
  };
}
const req = (method, url, body, code) => new Request('https://game.test' + url, {
  method, headers: { ...(body ? { 'content-type': 'application/json' } : {}), ...(code ? { authorization: 'Bearer ' + code } : {}) },
  body: body ? JSON.stringify(body) : undefined,
});
const out = async (res) => ({ status: res.status, headers: res.headers, body: await res.json() });

test('migration SQL runs twice cleanly on real SQLite with the expected tables and indexes', () => {
  const db = new DatabaseSync(':memory:');
  db.exec(SQL); db.exec(SQL);
  const names = db.prepare("SELECT name FROM sqlite_master WHERE type IN ('table','index')").all().map(r => r.name);
  for (const n of ['players', 'player_game_stats', 'scores', 'idx_players_source_ext', 'idx_scores_board']) assert.ok(names.includes(n), n);
  db.prepare("INSERT INTO players (handle, token_hash, created_at, last_seen) VALUES ('Shen', 'h1', 1, 1)").run();
  assert.throws(() => db.prepare("INSERT INTO players (handle, token_hash, created_at, last_seen) VALUES ('SHEN', 'h2', 1, 1)").run(), /UNIQUE/);
});

test('register: web player gets a grouped 128-bit code once, only its SHA-256 is stored; duplicates are case-insensitive 409', async () => {
  const db = d1();
  const r = await out(await register(req('POST', '/api/player/register', { handle: 'IronFist' }), db, 1000));
  assert.equal(r.status, 200);
  assert.equal(r.body.handle, 'IronFist'); assert.equal(r.body.source, 'web');
  assert.match(r.body.code, /^[0-9A-F]{4}(-[0-9A-F]{4}){7}$/);
  const row = db.raw.prepare('SELECT token_hash, source FROM players WHERE handle = ?').get('IronFist');
  assert.equal(row.token_hash, await hashCode(r.body.code.replace(/-/g, '')));
  assert.notEqual(row.token_hash, r.body.code.replace(/-/g, ''));
  const dup = await out(await register(req('POST', '/api/player/register', { handle: 'ironfist' }), db, 1001));
  assert.equal(dup.status, 409);
});

test('register: invalid and blocked handles are 400; reddit carryover uses externalId and returns the existing player', async () => {
  const db = d1();
  for (const h of ['ab', 'a'.repeat(17), 'bad handle', 'x!y', 'admin', 'BigShit']) {
    const r = await out(await register(req('POST', '/api/player/register', { handle: h }), db, 1));
    assert.equal(r.status, 400, h);
  }
  const a = await out(await register(req('POST', '/api/player/register', { source: 'reddit', externalId: 'kungfu_cat' }), db, 2));
  assert.equal(a.status, 200); assert.equal(a.body.handle, 'kungfu_cat'); assert.equal(a.body.source, 'reddit'); assert.ok(a.body.code);
  const b = await out(await register(req('POST', '/api/player/register', { handle: 'OtherName', source: 'reddit', externalId: 'kungfu_cat' }), db, 3));
  assert.equal(b.status, 200); assert.equal(b.body.existing, true); assert.equal(b.body.handle, 'kungfu_cat'); assert.equal(b.body.code, undefined);
  const bad = await out(await register(req('POST', '/api/player/register', { source: 'reddit' }), db, 4));
  assert.equal(bad.status, 400);
  const src = await out(await register(req('POST', '/api/player/register', { handle: 'ValidGuy', source: 'mars' }), db, 5));
  assert.equal(src.status, 400);
});

async function newPlayer(db, handle) {
  const r = await out(await register(req('POST', '/api/player/register', { handle }), db, 1));
  return r.body.code;
}

test('restore + me: code lookup returns handle and stats; bad or missing auth is rejected', async () => {
  const db = d1();
  const code = await newPlayer(db, 'MeiLan');
  const r = await out(await restore(req('POST', '/api/player/restore', { code: code.toLowerCase() }), db, 5));
  assert.equal(r.status, 200); assert.equal(r.body.handle, 'MeiLan'); assert.deepEqual(r.body.stats, {});
  assert.equal((await out(await restore(req('POST', '/api/player/restore', { code: 'nope' }), db, 5))).status, 400);
  assert.equal((await out(await restore(req('POST', '/api/player/restore', { code: 'AAAA-'.repeat(8).slice(0, 39) }), db, 5))).status, 404);
  const m = await out(await me(req('GET', '/api/player/me', null, code), db, 6));
  assert.equal(m.status, 200); assert.equal(m.body.handle, 'MeiLan'); assert.deepEqual(m.body.ranks, {});
  assert.equal((await out(await me(req('GET', '/api/player/me'), db, 6))).status, 401);
});

test('rotate: new code works, old code stops working', async () => {
  const db = d1();
  const code = await newPlayer(db, 'RotateMe');
  const r = await out(await rotate(req('POST', '/api/player/rotate', null, code), db, 9));
  assert.equal(r.status, 200); assert.match(r.body.code, /^[0-9A-F]{4}(-[0-9A-F]{4}){7}$/); assert.notEqual(r.body.code, code);
  assert.equal((await out(await me(req('GET', '/api/player/me', null, code), db, 10))).status, 401);
  assert.equal((await out(await me(req('GET', '/api/player/me', null, r.body.code), db, 10))).status, 200);
  assert.equal((await out(await rotate(req('POST', '/api/player/rotate'), db, 9))).status, 401);
});

test('submit: bounds, best-score upsert keeps the higher score, lifetime counters, 10 s throttle, auth', async () => {
  const db = d1();
  const code = await newPlayer(db, 'HighKick');
  const sub = (body, t, c = code) => submit(req('POST', '/api/stats/submit', body, c), db, t).then(out);
  assert.equal((await sub({ board: 'L1', score: 100 }, 0, null)).status, 401);
  assert.equal((await sub({ board: 'L1', score: 99999999 }, 1000)).status, 400);
  assert.equal((await sub({ board: 'L1', score: -1 }, 1000)).status, 400);
  assert.equal((await sub({ board: 'L99', score: 10 }, 1000)).status, 400);
  assert.equal((await sub({ game: 'chess', board: 'L1', score: 10 }, 1000)).status, 400);
  const a = await sub({ game: 'fuchou', board: 'L1', score: 5000, meta: { timeSec: 40, maxCombo: 9, grade: 'ink' }, cleared: true }, 1000);
  assert.equal(a.status, 200); assert.equal(a.body.bestScore, 5000); assert.equal(a.body.rank, 1);
  assert.equal(a.body.stats.runs, 1); assert.equal(a.body.stats.clears, 1); assert.equal(a.body.stats.bestGrade, 'ink');
  assert.equal((await sub({ board: 'L1', score: 100 }, 5000)).status, 429);
  const b = await sub({ board: 'L1', score: 3000, meta: { grade: 'vermilion' }, cleared: true }, 12000);
  assert.equal(b.status, 200); assert.equal(b.body.bestScore, 5000, 'lower score keeps best');
  assert.equal(b.body.stats.runs, 2); assert.equal(b.body.stats.totalScore, 8000); assert.equal(b.body.stats.bestGrade, 'vermilion');
  const c = await sub({ board: 'L1', score: 7000, meta: { grade: 'brush' }, cleared: true }, 23000);
  assert.equal(c.body.bestScore, 7000); assert.equal(c.body.stats.bestGrade, 'vermilion', 'best grade never drops');
  const row = db.raw.prepare("SELECT score, meta FROM scores WHERE board = 'L1'").get();
  assert.equal(row.score, 7000);
});

test('hof: ordered by score desc, respects limit, joins handle + source, Cache-Control 30 s; bad board 400', async () => {
  const db = d1();
  const names = ['Alpha', 'Bravo', 'Charlie'];
  for (let i = 0; i < names.length; i++) {
    const code = await newPlayer(db, names[i]);
    await submit(req('POST', '/api/stats/submit', { board: 'L' + (i + 1), score: 1000 * (i + 1), meta: { grade: 'brush' }, cleared: true }, code), db, 1000);
  }
  const r = await hof(req('GET', '/api/hof?game=fuchou&board=all&limit=2'), db);
  assert.equal(r.headers.get('cache-control'), 'public, max-age=30');
  const body = await r.json();
  assert.deepEqual(body.rows.map(x => x.handle), ['Charlie', 'Bravo']);
  assert.equal(body.rows[0].score, 3000); assert.equal(body.rows[0].source, 'web'); assert.equal(body.rows[0].highestLevel, 3); assert.equal(body.rows[0].levelsCleared, 1);
  assert.equal((await hof(req('GET', '/api/hof?board=zz'), db)).status, 400);
  const rank = await out(await me(req('GET', '/api/player/me', null, await (async () => null)()), db, 1));
  assert.equal(rank.status, 401);
});

test('endpoints answer 503 when SC_SCORES_DB is unbound or D1 throws (daily limit)', async () => {
  const r1 = await hofOnRequest({ request: req('GET', '/api/hof'), env: {} });
  assert.equal(r1.status, 503); assert.equal((await r1.json()).offline, true);
  const broken = { prepare() { throw new Error('D1_ERROR: daily limit exceeded'); } };
  const r2 = await hofOnRequest({ request: req('GET', '/api/hof'), env: { SC_SCORES_DB: broken } });
  assert.equal(r2.status, 503);
  const pre = await hofOnRequest({ request: req('OPTIONS', '/api/hof'), env: {} });
  assert.equal(pre.status, 204);
});

test('legacy /api/leaderboard: D1 read when SC_SCORES_DB bound, KV fallback, 503 when neither', async () => {
  const db = d1();
  const code = await newPlayer(db, 'D1Hero');
  await submit(req('POST', '/api/stats/submit', { board: 'L1', score: 4200, meta: { timeSec: 33 }, cleared: true }, code), db, 1000);
  const g = await out(await handleLeaderboard(req('GET', '/api/leaderboard?board=L1'), { SC_SCORES_DB: db }));
  assert.equal(g.status, 200); assert.equal(g.body.entries[0].name, 'D1Hero'); assert.equal(g.body.entries[0].score, 4200);
  const p = await out(await handleLeaderboard(req('POST', '/api/leaderboard', { board: 'L1', name: 'X', score: 10, timeSec: 30 }), { SC_SCORES_DB: db }));
  assert.equal(p.status, 503);
  const none = await out(await handleLeaderboard(req('GET', '/api/leaderboard?board=L1'), {}));
  assert.equal(none.status, 503);
  const m = new Map();
  const kv = { async get(k, t) { return m.has(k) ? JSON.parse(m.get(k)) : null; }, async put(k, v) { m.set(k, v); } };
  const k = await out(await handleLeaderboard(req('POST', '/api/leaderboard', { board: 'L1', name: 'KV', score: 10, timeSec: 30 }), { FUCHOU_LB: kv }));
  assert.equal(k.status, 200); assert.equal(k.body.entries[0].name, 'KV');
});

function memStorage(init = {}) {
  const m = new Map(Object.entries(init));
  return { getItem: k => m.has(k) ? m.get(k) : null, setItem: (k, v) => m.set(k, String(v)), map: m };
}
function countingFetch(handler) {
  const calls = [];
  const f = async (url, opt) => { calls.push({ url, opt }); return handler ? handler(url, opt) : new Response('{}', { status: 503 }); };
  f.calls = calls; return f;
}
const remoteLoc = { hostname: 'fuchou-game.pages.dev', protocol: 'https:', search: '' };

test('client: first clear prompt saves handle once, then every run auto-saves with zero clicks', async () => {
  const storage = memStorage({ 'fuchou.progress.v1': '{"v":1}' });
  const submits = [];
  const f = countingFetch(async (url, opt) => {
    if (url === '/api/player/register') return Response.json({ ok: true, handle: 'Shen', code: 'AAAA-BBBB-CCCC-DDDD-EEEE-FFFF-0000-1111', source: 'web' });
    if (url === '/api/stats/submit') { submits.push(JSON.parse(opt.body)); assert.equal(opt.headers.authorization, 'Bearer AAAA-BBBB-CCCC-DDDD-EEEE-FFFF-0000-1111'); return Response.json({ ok: true, bestScore: 500, rank: 3, stats: { runs: submits.length, clears: submits.length, bestScore: 500, totalScore: 500 * submits.length, bestGrade: 'ink' } }); }
    return new Response('{}', { status: 404 });
  });
  const c = createPlayerClient({ storage, fetchImpl: f, loc: remoteLoc });
  assert.equal(c.get(), null, 'no profile before first run');
  const r = await c.setHandle('Shen');
  assert.equal(r.ok, true); assert.equal(r.mode, 'online');
  const s1 = await c.submitRun({ board: 'L1', score: 500, cleared: true, grade: 'ink' });
  const s2 = await c.submitRun({ board: 'L2', score: 700, cleared: true, grade: 'brush' });
  assert.equal(s1.mode, 'online'); assert.equal(s2.rank, 3); assert.equal(submits.length, 2);
  assert.equal(c.get().localStats.runs, 2);
  assert.equal(storage.getItem('fuchou.progress.v1'), '{"v":1}', 'progress save untouched');
  assert.ok(storage.getItem(PLAYER_KEY));
});

test('client: localhost / ?qa=1 make zero network calls and keep a local-only profile; 503 falls back locally', async () => {
  for (const loc of [{ hostname: 'localhost', protocol: 'http:', search: '' }, { hostname: 'red-seal-playtest.pages.dev', protocol: 'https:', search: '?qa=1' }, { hostname: 'fuchou-game.pages.dev', protocol: 'https:', search: '?qa=1' }]) {
    const storage = memStorage();
    const f = countingFetch();
    const c = createPlayerClient({ storage, fetchImpl: f, loc });
    const r = await c.setHandle('LocalGuy');
    assert.equal(r.mode, 'local');
    const s = await c.submitRun({ board: 'L1', score: 900, cleared: true, grade: 'vermilion' });
    assert.equal(s.mode, 'local');
    const h = await c.hallOfFame('L1', { localFallback: () => [{ name: 'OLD', score: 5 }] });
    assert.equal(h.mode, 'local'); assert.equal(h.rows[0].handle, 'LocalGuy'); assert.equal(h.rows[1].handle, 'OLD');
    await c.refresh(); await c.restore('AAAA-BBBB-CCCC-DDDD-EEEE-FFFF-0000-1111'); await c.rotate();
    assert.equal(f.calls.length, 0, 'zero network on ' + loc.hostname + loc.search);
    const p = loadProfile(storage);
    assert.equal(p.handle, 'LocalGuy'); assert.equal(p.localStats.runs, 1); assert.equal(p.localStats.bestGrade, 'vermilion');
  }
  const storage = memStorage();
  const c = createPlayerClient({ storage, fetchImpl: countingFetch(), loc: remoteLoc });
  assert.equal((await c.setHandle('OfflineGuy')).mode, 'local');
  assert.equal((await c.submitRun({ board: 'L1', score: 10, cleared: true })).mode, 'local');
  assert.equal(c.get().localStats.runs, 1);
});

test('client: no saved handle means no run is recorded; skip is remembered; bad handles rejected', async () => {
  const storage = memStorage();
  const c = createPlayerClient({ storage, fetchImpl: countingFetch(), loc: { hostname: 'localhost', protocol: 'http:', search: '' } });
  assert.equal((await c.submitRun({ board: 'L1', score: 5 })).mode, 'none');
  assert.equal((await c.setHandle('ab')).ok, false);
  assert.ok(handleProblem('a b'));
  c.skip();
  assert.equal(loadProfile(storage).skipped, true);
});
