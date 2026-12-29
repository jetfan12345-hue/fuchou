// Fuchou Top Scores (board=all aggregate of L1..L12) + Fastest Clear (view=speed), on real in-memory SQLite.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { onRequest as hofOnRequest } from '../functions/api/hof.js';
import { register } from '../functions/api/player/register.js';
import { submit } from '../functions/api/stats/submit.js';
import { ALLOWED_ORIGINS } from '../functions/api/_lib/scores.js';

const sql = (f) => readFileSync(new URL('../migrations/' + f, import.meta.url), 'utf8');
function makeD1() {
  const db = new DatabaseSync(':memory:');
  db.exec(sql('0001_init_scores.sql'));
  db.exec(sql('0002_wardrobe.sql'));
  return {
    raw: db,
    prepare(q) {
      let args = [];
      const st = { bind(...a) { args = a; return st; },
        async first() { return db.prepare(q).get(...args) ?? null; },
        async all() { return { results: db.prepare(q).all(...args) }; },
        async run() { return db.prepare(q).run(...args); } };
      return st;
    },
  };
}
const req = (method, url, { body, origin, code } = {}) => new Request('https://red-seal-playtest.pages.dev' + url, {
  method,
  headers: { ...(body ? { 'content-type': 'application/json' } : {}), ...(origin ? { origin } : {}), ...(code ? { authorization: 'Bearer ' + code } : {}) },
  body: body ? JSON.stringify(body) : undefined,
});
async function player(db, handle) {
  return (await (await register(req('POST', '/api/player/register', { body: { handle } }), db, 1000)).json()).code;
}
async function lvl(db, code, n, score, meta, at) {
  const r = await submit(req('POST', '/api/stats/submit', { body: { game: 'fuchou', board: 'L' + n, score, meta, cleared: true }, code }), db, at);
  assert.equal(r.status, 200);
}
async function hof(db, qs, origin) {
  const res = await hofOnRequest({ request: req('GET', '/api/hof?' + qs, { origin }), env: { SC_SCORES_DB: db } });
  return { status: res.status, headers: res.headers, body: await res.json() };
}
const all12 = async (db, code, perLevelTime, scoreEach, at) => {
  for (let n = 1; n <= 12; n++) await lvl(db, code, n, scoreEach, perLevelTime === null ? {} : { timeSec: perLevelTime, grade: 'ink' }, at + n * 60000);
};

test('board=all aggregates L1..L3 rows for a player with no board=all row; that player is excluded from view=speed', async () => {
  const db = makeD1();
  const c = await player(db, 'Partial');
  await lvl(db, c, 1, 1000, { timeSec: 40 }, 2000);
  await lvl(db, c, 2, 1500, { timeSec: 50 }, 62000);
  await lvl(db, c, 3, 2500, { timeSec: 60 }, 122000);
  assert.equal(db.raw.prepare("SELECT COUNT(*) AS n FROM scores WHERE board = 'all'").get().n, 0);

  const all = await hof(db, 'game=fuchou&board=all&limit=10');
  assert.equal(all.status, 200);
  assert.equal(all.headers.get('cache-control'), 'public, max-age=30');
  assert.equal(all.body.rows.length, 1);
  const r = all.body.rows[0];
  assert.equal(r.handle, 'Partial'); assert.equal(r.score, 5000);
  assert.equal(r.highestLevel, 3); assert.equal(r.levelsCleared, 3); assert.equal(r.updatedAt, 122000);

  const dflt = await hof(db, 'game=fuchou'); // default board=all
  assert.deepEqual(dflt.body.rows.map(x => x.handle), ['Partial']);

  const speed = await hof(db, 'game=fuchou&view=speed&limit=10');
  assert.equal(speed.status, 200); assert.equal(speed.body.view, 'speed');
  assert.deepEqual(speed.body.rows, []);
});

test('board=all sums across players, ordered by combined score desc then updatedAt asc, respects limit; per-level boards unchanged', async () => {
  const db = makeD1();
  const a = await player(db, 'Aaa'), b = await player(db, 'Bbb'), d = await player(db, 'Ccc');
  await lvl(db, a, 1, 3000, { timeSec: 30 }, 5000); await lvl(db, a, 2, 3000, { timeSec: 30 }, 65000);
  await lvl(db, b, 1, 2000, { timeSec: 30 }, 4000); await lvl(db, b, 4, 4000, { timeSec: 30 }, 64000);
  await lvl(db, d, 1, 6000, { timeSec: 30 }, 6000);
  // legacy board='all' row must not leak into the aggregate
  await submit(req('POST', '/api/stats/submit', { body: { game: 'fuchou', board: 'all', score: 99999, cleared: true }, code: a }), db, 7000);
  const all = await hof(db, 'game=fuchou&board=all&limit=10');
  assert.deepEqual(all.body.rows.map(x => [x.handle, x.score, x.highestLevel, x.levelsCleared]),
    [['Ccc', 6000, 1, 1], ['Bbb', 6000, 4, 2], ['Aaa', 6000, 2, 2]]);
  assert.deepEqual((await hof(db, 'game=fuchou&board=all&limit=2')).body.rows.map(x => x.handle), ['Ccc', 'Bbb']);
  const l1 = await hof(db, 'game=fuchou&board=L1&limit=10');
  assert.deepEqual(l1.body.rows.map(x => [x.handle, x.score]), [['Ccc', 6000], ['Aaa', 3000], ['Bbb', 2000]]);
  assert.equal(l1.body.rows[0].meta.timeSec, 30);
});

test('view=speed ranks players who cleared all 12 levels by totalTimeSec asc, then updatedAt asc', async () => {
  const db = makeD1();
  const slow = await player(db, 'Slow'), fast = await player(db, 'Fast'), tie = await player(db, 'TieLater'), tieFirst = await player(db, 'TieFirst');
  await all12(db, slow, 20, 1000, 10000);      // 240.0
  await all12(db, fast, 10.5, 2000, 11000);    // 126.0
  await all12(db, tie, 15, 1500, 13000);       // 180.0, later
  await all12(db, tieFirst, 15, 1500, 12000);  // 180.0, earlier
  const speed = await hof(db, 'game=fuchou&view=speed&limit=10');
  assert.deepEqual(speed.body.rows.map(x => x.handle), ['Fast', 'TieFirst', 'TieLater', 'Slow']);
  assert.equal(speed.body.rows[0].totalTimeSec, 126);
  assert.equal(speed.body.rows[0].score, 24000);
  assert.equal(speed.body.rows[0].levelsCleared, 12);
  assert.equal(speed.body.rows[3].totalTimeSec, 240);
  assert.deepEqual((await hof(db, 'game=fuchou&view=speed&limit=1')).body.rows.map(x => x.handle), ['Fast']);
});

test('view=speed excludes a player with 12 rows when one level has missing, zero, or null timeSec', async () => {
  for (const bad of [{}, { timeSec: 0 }, { timeSec: null }, { grade: 'ink' }]) {
    const db = makeD1();
    const c = await player(db, 'NoTime');
    for (let n = 1; n <= 11; n++) await lvl(db, c, n, 1000, { timeSec: 30 }, 2000 + n * 60000);
    await lvl(db, c, 12, 1000, bad, 2000 + 12 * 60000);
    assert.equal(db.raw.prepare('SELECT COUNT(*) AS n FROM scores').get().n, 12, JSON.stringify(bad));
    assert.deepEqual((await hof(db, 'game=fuchou&view=speed&limit=10')).body.rows, [], JSON.stringify(bad));
    assert.equal((await hof(db, 'game=fuchou&board=all')).body.rows[0].levelsCleared, 12);
  }
});

test('view=levels still ranks by highest cleared level; CORS allowlist intact on the new views', async () => {
  const db = makeD1();
  const a = await player(db, 'Alpha'), b = await player(db, 'Beta');
  await lvl(db, a, 2, 4000, { timeSec: 30 }, 3000);
  await lvl(db, b, 7, 3500, { timeSec: 30 }, 4000);
  const lv = await hof(db, 'game=fuchou&view=levels&limit=10');
  assert.equal(lv.body.view, 'levels');
  assert.deepEqual(lv.body.rows.map(x => [x.handle, x.highestLevel, x.score]), [['Beta', 7, 3500], ['Alpha', 2, 4000]]);

  assert.deepEqual(ALLOWED_ORIGINS, ['https://screamingchkn.com', 'https://www.screamingchkn.com', 'https://red-seal-playtest.pages.dev', 'https://fuchou-game.pages.dev']);
  for (const qs of ['game=fuchou&board=all', 'game=fuchou&view=speed']) {
    for (const o of ALLOWED_ORIGINS) {
      const r = await hof(db, qs, o);
      assert.equal(r.status, 200); assert.equal(r.headers.get('access-control-allow-origin'), o); assert.equal(r.headers.get('vary'), 'Origin');
    }
    assert.equal((await hof(db, qs, 'https://evil.example')).headers.get('access-control-allow-origin'), null);
  }
  assert.equal((await hof(db, 'game=fuchou&board=zz')).status, 400);
});
