// Shared helpers for the D1 player / stats / Hall of Fame / feedback endpoints (binding SC_SCORES_DB).
// Files under functions/api/_lib/ are not routed by Cloudflare Pages (underscore prefix).
import { validBoard, maxScoreForBoard, GRADES, betterGrade } from '../../../src/score.js';
import { cleanFound, cleanEquipped, emptyWardrobeEquipped, mergeFound, WARDROBE_BY_ID } from '../../../src/wardrobe.js';

export const ALLOWED_ORIGINS = [
  'https://screamingchkn.com',
  'https://www.screamingchkn.com',
  'https://red-seal-playtest.pages.dev',
  'https://fuchou-game.pages.dev',
];

export const JSON_HDR = {
  'content-type': 'application/json; charset=utf-8',
  'cache-control': 'no-store',
  'vary': 'Origin',
  'access-control-allow-methods': 'GET, POST, OPTIONS',
  'access-control-allow-headers': 'content-type, authorization',
};

export function corsHeaders(request) {
  const origin = request?.headers?.get?.('origin') || '';
  const hdrs = {
    'vary': 'Origin',
    'access-control-allow-methods': 'GET, POST, OPTIONS',
    'access-control-allow-headers': 'content-type, authorization',
  };
  if (origin && ALLOWED_ORIGINS.includes(origin)) {
    hdrs['access-control-allow-origin'] = origin;
  }
  return hdrs;
}

export function withCors(response, request) {
  if (!response) return response;
  const headers = new Headers(response.headers);
  const cors = corsHeaders(request);
  headers.delete('access-control-allow-origin');
  for (const [k, v] of Object.entries(cors)) headers.set(k, v);
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}

export const json = (body, status = 200, extra = {}, request = null) =>
  new Response(JSON.stringify(body), { status, headers: { ...JSON_HDR, ...corsHeaders(request), ...extra } });

export const preflight = (request) => {
  if (request.method !== 'OPTIONS') return null;
  const origin = request?.headers?.get?.('origin') || '';
  if (origin && !ALLOWED_ORIGINS.includes(origin)) {
    return new Response(JSON.stringify({ ok: false, error: 'origin not allowed' }), {
      status: 403,
      headers: { ...JSON_HDR },
    });
  }
  return new Response(null, { status: 204, headers: { ...JSON_HDR, ...corsHeaders(request) } });
};

export const offline = (msg = 'scores storage not bound', request = null) =>
  json({ ok: false, offline: true, error: msg }, 503, {}, request);

export const GAMES = ['fuchou', 'voidring'];
export const SOURCES = ['web', 'reddit'];
export const SUBMIT_GAP_MS = 10000;
const BLOCKLIST = ['admin', 'administrator', 'moderator', 'fuck', 'shit', 'bitch', 'cunt', 'nigger', 'faggot', 'asshole', 'hitler'];

// Wrap a handler: unbound D1 or D1 daily-limit / storage errors answer 503 so clients keep local scores.
export function guarded(fn) {
  return async (ctx) => {
    const pre = preflight(ctx.request); if (pre) return pre;
    const db = ctx.env?.SC_SCORES_DB;
    if (!db) return offline('scores storage not bound', ctx.request);
    try {
      const res = await fn(ctx.request, db, ctx);
      return withCors(res, ctx.request);
    } catch (e) {
      return offline('scores storage unavailable', ctx.request);
    }
  };
}

export async function readJson(request) {
  try { const b = await request.json(); return b && typeof b === 'object' ? b : null; } catch { return null; }
}

export function validHandle(raw) {
  if (typeof raw !== 'string') return { ok: false, error: 'invalid handle' };
  const h = raw.trim();
  if (!/^[A-Za-z0-9_-]{3,16}$/.test(h)) return { ok: false, error: 'handle must be 3-16 letters, digits, _ or -' };
  const low = h.toLowerCase();
  if (BLOCKLIST.some(w => low.includes(w))) return { ok: false, error: 'handle not allowed' };
  return { ok: true, handle: h };
}

export function validGame(g) { return typeof g === 'string' && GAMES.includes(g); }
export function validGameBoard(game, board) {
  if (game === 'fuchou') return validBoard(board);
  return typeof board === 'string' && /^[a-z0-9_]{1,16}$/.test(board);
}
export function scoreCap(game, board) {
  return game === 'fuchou' ? maxScoreForBoard(board) : 100000000;
}

// Sync code: 128 random bits as 32 hex chars, shown in 8 groups of 4.
export function newCode() {
  const b = new Uint8Array(16); crypto.getRandomValues(b);
  return [...b].map(x => x.toString(16).padStart(2, '0')).join('').toUpperCase();
}
export function formatCode(code) { return code.match(/.{4}/g).join('-'); }
export function normalizeCode(raw) {
  const c = String(raw ?? '').toUpperCase().replace(/[^0-9A-F]/g, '');
  return c.length === 32 ? c : null;
}
export async function hashCode(code) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(code));
  return [...new Uint8Array(buf)].map(x => x.toString(16).padStart(2, '0')).join('');
}

export function bearer(request) {
  const h = request.headers.get('authorization') || '';
  const m = /^Bearer\s+(.+)$/i.exec(h.trim());
  return m ? normalizeCode(m[1]) : null;
}

export async function playerFromRequest(request, db) {
  const code = bearer(request);
  if (!code) return null;
  const hash = await hashCode(code);
  return db.prepare('SELECT id, handle, source, external_id FROM players WHERE token_hash = ?').bind(hash).first();
}

export async function statsFor(db, playerId) {
  const { results } = await db.prepare('SELECT game, best_score, runs, clears, wins, losses, total_score, best_grade, updated_at FROM player_game_stats WHERE player_id = ? ORDER BY game').bind(playerId).all();
  const out = {};
  for (const r of results || []) out[r.game] = { bestScore: r.best_score, runs: r.runs, clears: r.clears, wins: r.wins, losses: r.losses, totalScore: r.total_score, bestGrade: r.best_grade ?? null, updatedAt: r.updated_at };
  return out;
}

export async function ranksFor(db, playerId) {
  const { results } = await db.prepare('SELECT game, board, score FROM scores WHERE player_id = ?').bind(playerId).all();
  const out = {};
  for (const r of results || []) {
    const c = await db.prepare('SELECT COUNT(*) AS n FROM scores WHERE game = ? AND board = ? AND score > ?').bind(r.game, r.board, r.score).first();
    (out[r.game] ||= {})[r.board] = (c?.n ?? 0) + 1;
  }
  return out;
}

export async function rankOf(db, game, board, score) {
  const c = await db.prepare('SELECT COUNT(*) AS n FROM scores WHERE game = ? AND board = ? AND score > ?').bind(game, board, score).first();
  return (c?.n ?? 0) + 1;
}

export function cleanMeta(raw) {
  const m = raw && typeof raw === 'object' ? raw : {};
  const out = {};
  const t = Math.round(Number(m.timeSec) * 10) / 10;
  if (Number.isFinite(t) && t >= 0 && t <= 36000) out.timeSec = t;
  const c = Math.floor(Number(m.maxCombo));
  if (Number.isFinite(c) && c >= 0 && c <= 500) out.maxCombo = c;
  const g = m.grade == null ? null : String(m.grade).toLowerCase();
  if (g && GRADES.includes(g)) out.grade = g;
  return out;
}

export { betterGrade };

export async function wardrobeFor(db, playerId) {
  try {
    const r = await db.prepare('SELECT found_json, equipped_json, updated_at FROM player_wardrobe WHERE player_id = ?').bind(playerId).first();
    if (!r) return { found: [], equipped: emptyWardrobeEquipped(), updatedAt: 0 };
    const found = cleanFound(JSON.parse(r.found_json || '[]'));
    const equipped = cleanEquipped(JSON.parse(r.equipped_json || '{}'), found);
    return { found, equipped, updatedAt: r.updated_at || 0 };
  } catch {
    return { found: [], equipped: emptyWardrobeEquipped(), updatedAt: 0 };
  }
}

export { cleanFound, cleanEquipped, emptyWardrobeEquipped, mergeFound, WARDROBE_BY_ID };
