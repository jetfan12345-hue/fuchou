import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { DatabaseSync } from 'node:sqlite';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { ALLOWED_ORIGINS, corsHeaders, preflight } from '../functions/api/_lib/scores.js';
import { onRequest as hofOnRequest } from '../functions/api/hof.js';
import { feedback, onRequest as feedbackOnRequest, MAX_TEXT_LEN, MAX_HANDLE_LEN, RATE_MAX_PER_WINDOW } from '../functions/api/feedback.js';
import { handleLeaderboard } from '../functions/api/leaderboard.js';
import { register } from '../functions/api/player/register.js';
import { submit } from '../functions/api/stats/submit.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SQL1 = readFileSync(path.join(ROOT, 'migrations/0001_init_scores.sql'), 'utf8');
const SQL2 = readFileSync(path.join(ROOT, 'migrations/0002_wardrobe.sql'), 'utf8');
const SQL3 = readFileSync(path.join(ROOT, 'migrations/0003_feedback.sql'), 'utf8');

function makeD1(withFeedback = true) {
  const db = new DatabaseSync(':memory:');
  db.exec(SQL1);
  db.exec(SQL2);
  if (withFeedback) db.exec(SQL3);
  return {
    raw: db,
    prepare(sql) {
      let args = [];
      const st = {
        bind(...a) { args = a; return st; },
        async first() { return db.prepare(sql).get(...args) ?? null; },
        async all() { return { results: db.prepare(sql).all(...args) }; },
        async run() { return db.prepare(sql).run(...args); },
      };
      return st;
    },
  };
}

function mkReq(method, url, { body, origin, ip, ua, code } = {}) {
  const headers = {};
  if (body !== undefined) headers['content-type'] = 'application/json';
  if (origin) headers['origin'] = origin;
  if (ip) headers['cf-connecting-ip'] = ip;
  if (ua) headers['user-agent'] = ua;
  if (code) headers['authorization'] = 'Bearer ' + code;
  return new Request('https://red-seal-playtest.pages.dev' + url, {
    method,
    headers,
    body: body !== undefined ? (typeof body === 'string' ? body : JSON.stringify(body)) : undefined,
  });
}

test('migrations 0001 + 0002 + 0003 run twice cleanly on SQLite', () => {
  const db = new DatabaseSync(':memory:');
  for (let i = 0; i < 2; i++) {
    db.exec(SQL1);
    db.exec(SQL2);
    db.exec(SQL3);
  }
  const names = db.prepare("SELECT name FROM sqlite_master WHERE type IN ('table','index')").all().map(r => r.name);
  for (const n of ['players', 'player_game_stats', 'scores', 'player_wardrobe', 'feedback', 'idx_feedback_created', 'idx_feedback_ip_time']) {
    assert.ok(names.includes(n), 'missing ' + n);
  }
});

test('CORS allowlist permits only the 3 public origins and blocks wildcard *', async () => {
  // Static guard: no Access-Control-Allow-Origin: * anywhere under functions/api/
  function walk(dir) {
    const out = [];
    for (const ent of readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, ent.name);
      if (ent.isDirectory()) out.push(...walk(p));
      else if (ent.name.endsWith('.js')) out.push(p);
    }
    return out;
  }
  for (const file of walk(path.join(ROOT, 'functions/api'))) {
    const src = readFileSync(file, 'utf8');
    assert.doesNotMatch(src, /access-control-allow-origin['"]?\s*:\s*['"]\*['"]/i, 'wildcard CORS in ' + file);
  }

  assert.deepEqual(ALLOWED_ORIGINS, [
    'https://screamingchkn.com',
    'https://www.screamingchkn.com',
    'https://red-seal-playtest.pages.dev',
    'https://fuchou-game.pages.dev',
  ]);

  const db = makeD1();
  for (const origin of ALLOWED_ORIGINS) {
    const pre = preflight(mkReq('OPTIONS', '/api/feedback', { origin }));
    assert.equal(pre.status, 204);
    assert.equal(pre.headers.get('access-control-allow-origin'), origin);
    assert.equal(pre.headers.get('vary'), 'Origin');

    const res = await hofOnRequest({ request: mkReq('GET', '/api/hof?game=fuchou&board=all', { origin }), env: { SC_SCORES_DB: db } });
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('access-control-allow-origin'), origin);
    assert.equal(res.headers.get('vary'), 'Origin');
  }

  // Disallowed origin: preflight 403, GET omits ACAO
  const badPre = preflight(mkReq('OPTIONS', '/api/feedback', { origin: 'https://evil.example' }));
  assert.equal(badPre.status, 403);
  assert.equal(badPre.headers.get('access-control-allow-origin'), null);

  const badGet = await hofOnRequest({ request: mkReq('GET', '/api/hof?game=fuchou&board=all', { origin: 'https://evil.example' }), env: { SC_SCORES_DB: db } });
  assert.equal(badGet.status, 200);
  assert.equal(badGet.headers.get('access-control-allow-origin'), null);
  assert.equal(badGet.headers.get('vary'), 'Origin');

  // Same-origin (no Origin header): allowed without ACAO
  const sameGet = await handleLeaderboard(mkReq('GET', '/api/leaderboard?board=L1'), { SC_SCORES_DB: db });
  assert.equal(sameGet.status, 200);
  assert.equal(sameGet.headers.get('access-control-allow-origin'), null);
  assert.equal(sameGet.headers.get('vary'), 'Origin');
});

test('POST /api/feedback validates fields, handles honeypot, rate-limits, and degrades to 503', async () => {
  const db = makeD1(true);
  const now = 1700000000000;

  // Reject empty submission
  let res = await feedback(mkReq('POST', '/api/feedback', { body: { liked: '  ', improve: '', glitches: '' }, ip: '1.2.3.4' }), db, now);
  assert.equal(res.status, 400);

  // Reject overlong text
  res = await feedback(mkReq('POST', '/api/feedback', { body: { liked: 'x'.repeat(MAX_TEXT_LEN + 1) }, ip: '1.2.3.4' }), db, now);
  assert.equal(res.status, 400);

  // Reject overlong handle
  res = await feedback(mkReq('POST', '/api/feedback', { body: { liked: 'fun!', handle: 'a'.repeat(MAX_HANDLE_LEN + 1) }, ip: '1.2.3.4' }), db, now);
  assert.equal(res.status, 400);

  // Honeypot returns 200 without inserting
  res = await feedback(mkReq('POST', '/api/feedback', { body: { liked: 'spam', website: 'https://bot.spam' }, ip: '1.2.3.4' }), db, now);
  assert.equal(res.status, 200);
  assert.equal((await res.json()).id, 0);
  assert.equal(db.raw.prepare('SELECT COUNT(*) AS n FROM feedback').get().n, 0);

  // Valid submissions up to RATE_MAX_PER_WINDOW succeed, next returns 429
  for (let i = 0; i < RATE_MAX_PER_WINDOW; i++) {
    res = await feedback(mkReq('POST', '/api/feedback', {
      body: { liked: 'Great combat #' + i, improve: 'More bosses', glitches: 'None\u0000here', handle: 'Don', source: 'site', level: 5 },
      ip: '1.2.3.4',
      ua: 'TestAgent/1.0',
    }), db, now + i * 1000);
    assert.equal(res.status, 200);
    const j = await res.json();
    assert.equal(j.ok, true);
    assert.ok(j.id > 0);
  }
  // Control char stripped
  const stored = db.raw.prepare('SELECT glitches, handle, source, level FROM feedback ORDER BY id ASC LIMIT 1').get();
  assert.equal(stored.glitches, 'Nonehere');
  assert.equal(stored.handle, 'Don');
  assert.equal(stored.source, 'site');
  assert.equal(stored.level, 5);

  // 6th from same IP within window -> 429
  res = await feedback(mkReq('POST', '/api/feedback', { body: { liked: 'Too fast' }, ip: '1.2.3.4' }), db, now + 60000);
  assert.equal(res.status, 429);

  // Different IP still succeeds
  res = await feedback(mkReq('POST', '/api/feedback', { body: { liked: 'Another player' }, ip: '9.8.7.6' }), db, now + 60000);
  assert.equal(res.status, 200);

  // Unbound D1 -> 503
  const unbound = await feedbackOnRequest({ request: mkReq('POST', '/api/feedback', { body: { liked: 'hi' }, origin: 'https://screamingchkn.com' }), env: {} });
  assert.equal(unbound.status, 503);
  assert.equal(unbound.headers.get('access-control-allow-origin'), 'https://screamingchkn.com');

  // Unmigrated D1 (missing feedback table) -> 503
  const unmig = await feedbackOnRequest({ request: mkReq('POST', '/api/feedback', { body: { liked: 'hi' } }), env: { SC_SCORES_DB: makeD1(false) } });
  assert.equal(unmig.status, 503);
});

test('GET /api/hof?view=levels ranks players by highest cleared level and default view attaches highestLevel', async () => {
  const db = makeD1(true);
  const r1 = await (await register(mkReq('POST', '/api/player/register', { body: { handle: 'Alpha' } }), db, 1000)).json();
  const r2 = await (await register(mkReq('POST', '/api/player/register', { body: { handle: 'Beta' } }), db, 2000)).json();

  await submit(mkReq('POST', '/api/stats/submit', { body: { game: 'fuchou', board: 'L2', score: 4000, cleared: true }, code: r1.code }), db, 3000);
  await submit(mkReq('POST', '/api/stats/submit', { body: { game: 'fuchou', board: 'all', score: 9000, cleared: true }, code: r1.code }), db, 20000);
  await submit(mkReq('POST', '/api/stats/submit', { body: { game: 'fuchou', board: 'L7', score: 3500, cleared: true }, code: r2.code }), db, 4000);
  await submit(mkReq('POST', '/api/stats/submit', { body: { game: 'fuchou', board: 'all', score: 7000, cleared: true }, code: r2.code }), db, 21000);

  const lvlRes = await hofOnRequest({ request: mkReq('GET', '/api/hof?game=fuchou&view=levels&limit=10', { origin: 'https://screamingchkn.com' }), env: { SC_SCORES_DB: db } });
  assert.equal(lvlRes.status, 200);
  const lvlBody = await lvlRes.json();
  assert.equal(lvlBody.rows[0].handle, 'Beta');
  assert.equal(lvlBody.rows[0].highestLevel, 7);
  assert.equal(lvlBody.rows[1].handle, 'Alpha');
  assert.equal(lvlBody.rows[1].highestLevel, 2);

  const allRes = await hofOnRequest({ request: mkReq('GET', '/api/hof?game=fuchou&board=all&limit=10'), env: { SC_SCORES_DB: db } });
  const allBody = await allRes.json();
  assert.equal(allBody.rows[0].handle, 'Alpha');
  assert.equal(allBody.rows[0].highestLevel, 2);
});

test('public deploy hygiene: .assetsignore and stage-deploy.mjs exclude migrations/ and wrangler.toml', () => {
  const ignore = readFileSync(path.join(ROOT, '.assetsignore'), 'utf8');
  assert.match(ignore, /^migrations$/m);
  assert.match(ignore, /^wrangler\.toml$/m);

  const outDir = '/tmp/fuchou-stage-test-' + process.pid;
  try {
    execFileSync(process.execPath, [path.join(ROOT, 'scripts/stage-deploy.mjs'), outDir], { stdio: 'pipe' });
    assert.ok(existsSync(path.join(outDir, 'index.html')));
    assert.ok(existsSync(path.join(outDir, 'functions/api/feedback.js')));
    assert.equal(existsSync(path.join(outDir, 'migrations')), false);
    assert.equal(existsSync(path.join(outDir, 'wrangler.toml')), false);
    assert.equal(existsSync(path.join(outDir, 'test')), false);
  } finally {
    rmSync(outDir, { recursive: true, force: true });
  }
});

test('static CSS [hidden] guard and render bake.js import guard', () => {
  const css = readFileSync(path.join(ROOT, 'style.css'), 'utf8');
  for (const sel of ['.bonus-picker[hidden]', '#feedback-modal[hidden]', '.lb-bar[hidden]', '.pl-set[hidden]']) {
    assert.ok(css.includes(sel), 'missing [hidden] rule for ' + sel);
  }

  // Every helper exported by src/render/bake.js that is called in src/render/*.js must be imported there
  const bakeSrc = readFileSync(path.join(ROOT, 'src/render/bake.js'), 'utf8');
  const bakeExports = [...bakeSrc.matchAll(/export\s+(?:function|const)\s+([A-Za-z_$][\w$]*)/g)].map(m => m[1]);
  const renderDir = path.join(ROOT, 'src/render');
  for (const f of readdirSync(renderDir)) {
    if (!f.endsWith('.js') || f === 'bake.js') continue;
    const src = readFileSync(path.join(renderDir, f), 'utf8');
    const importMatch = src.match(/import\s*\{([^}]*)\}\s*from\s*['"]\.\/bake\.js['"]/);
    const imported = new Set(importMatch ? importMatch[1].split(',').map(s => s.trim().split(/\s+as\s+/).pop()).filter(Boolean) : []);
    for (const fn of bakeExports) {
      if (new RegExp('(?<![.\\w$])' + fn + '\\s*\\(').test(src)) {
        const localDef = new RegExp('(?:function|const|let|var)\s+' + fn + '\b').test(src);
        assert.ok(imported.has(fn) || localDef, `${f} calls ${fn}() without importing it from ./bake.js`);
      }
    }
  }
});
