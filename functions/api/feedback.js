// POST /api/feedback -> zero-friction player feedback stored in D1 feedback table.
// Body: { liked?, improve?, glitches?, handle?, game?, source?, level?, website? }
import { guarded, json, readJson, hashCode } from './_lib/scores.js';

export const MAX_TEXT_LEN = 1000;
export const MAX_HANDLE_LEN = 24;
export const RATE_WINDOW_MS = 10 * 60 * 1000;
export const RATE_MAX_PER_WINDOW = 5;
const ALLOWED_GAMES = ['fuchou', 'voidring', 'site'];
const ALLOWED_SOURCES = ['game', 'site'];

function stripControl(raw) {
  return String(raw ?? '').replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '').trim();
}

export async function feedback(request, db, now = Date.now()) {
  if (request.method !== 'POST') return json({ ok: false, error: 'method not allowed' }, 405, {}, request);
  const body = await readJson(request);
  if (!body) return json({ ok: false, error: 'invalid json' }, 400, {}, request);

  // Honeypot: bots filling hidden field get a silent 200 without writing to D1.
  const hp = stripControl(body.website ?? body.company ?? body.hp ?? '');
  if (hp.length > 0) return json({ ok: true, id: 0 }, 200, {}, request);

  const liked = stripControl(body.liked ?? '');
  const improve = stripControl(body.improve ?? '');
  const glitches = stripControl(body.glitches ?? '');
  if (!liked && !improve && !glitches) {
    return json({ ok: false, error: 'please fill in at least one feedback field' }, 400, {}, request);
  }
  if (liked.length > MAX_TEXT_LEN || improve.length > MAX_TEXT_LEN || glitches.length > MAX_TEXT_LEN) {
    return json({ ok: false, error: `each feedback field must be ${MAX_TEXT_LEN} characters or fewer` }, 400, {}, request);
  }

  const rawHandle = stripControl(body.handle ?? '');
  if (rawHandle.length > MAX_HANDLE_LEN) {
    return json({ ok: false, error: `handle must be ${MAX_HANDLE_LEN} characters or fewer` }, 400, {}, request);
  }
  const handle = rawHandle || null;

  const game = ALLOWED_GAMES.includes(body.game) ? body.game : 'fuchou';
  const source = ALLOWED_SOURCES.includes(body.source) ? body.source : 'game';
  const lvlNum = body.level == null || body.level === '' ? null : Math.floor(Number(body.level));
  const level = Number.isFinite(lvlNum) && lvlNum >= 0 && lvlNum <= 22 ? lvlNum : null;
  const userAgent = stripControl(request.headers.get('user-agent') || '').slice(0, 160) || null;

  const rawIp = (request.headers.get('cf-connecting-ip') || request.headers.get('x-forwarded-for') || 'anon').split(',')[0].trim();
  const day = new Date(now).toISOString().slice(0, 10);
  const ipHash = await hashCode(`fb:${day}:${rawIp}`);

  const recent = await db.prepare('SELECT COUNT(*) AS n FROM feedback WHERE ip_hash = ? AND created_at > ?')
    .bind(ipHash, now - RATE_WINDOW_MS).first();
  if ((recent?.n ?? 0) >= RATE_MAX_PER_WINDOW) {
    return json({ ok: false, error: 'too many feedback submissions, please wait a few minutes' }, 429, {}, request);
  }

  const res = await db.prepare(
    'INSERT INTO feedback (game, source, handle, liked, improve, glitches, level, user_agent, ip_hash, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
  ).bind(game, source, handle, liked, improve, glitches, level, userAgent, ipHash, now).run();

  const rawId = res?.meta?.last_row_id ?? res?.lastInsertRowid ?? null;
  return json({ ok: true, id: rawId == null ? null : Number(rawId) }, 200, {}, request);
}

export const onRequest = guarded((req, db) => feedback(req, db));
