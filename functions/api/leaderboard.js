// Cloudflare Pages Function: /api/leaderboard
// Storage: D1 binding SC_SCORES_DB if bound (reads Hall of Fame rows), else KV binding FUCHOU_LB, else 503.
// KV binding on Cloudflare Pages: FUCHOU_LB (see LEADERBOARD.md).
// Free tier ($0): 100k reads/day, 1k writes/day. No external DB or spend.
import { validBoard, validateEntry, sortEntries } from '../../src/score.js';
import { json as baseJson, preflight } from './_lib/scores.js';

const MAX_STORED = 25;
const json = (body, status = 200, request = null) => baseJson(body, status, {}, request);
const kvKey = (board) => `lb:v1:${board}`;

export async function handleLeaderboard(request, env, now = () => Date.now()) {
  const pre = preflight(request);
  if (pre) return pre;
  const kv = env?.FUCHOU_LB;
  const d1 = env?.SC_SCORES_DB;
  if (d1 && request.method === 'GET') {
    try { return await d1Get(d1, request); } catch { if (!kv) return json({ ok: false, offline: true, error: 'leaderboard storage unavailable', entries: [] }, 503, request); }
  }
  if (!kv) return json({ ok: false, offline: true, error: d1 && request.method === 'POST' ? 'legacy posts need FUCHOU_LB; use /api/stats/submit' : 'leaderboard storage not bound', entries: [] }, 503, request);

  const url = new URL(request.url);
  if (request.method === 'GET') {
    const board = url.searchParams.get('board') || 'L1';
    if (!validBoard(board)) return json({ ok: false, error: 'invalid board' }, 400, request);
    const limit = Math.max(1, Math.min(MAX_STORED, Math.floor(Number(url.searchParams.get('limit')) || 10)));
    const raw = await kv.get(kvKey(board), 'json');
    const entries = sortEntries(Array.isArray(raw) ? raw : []).slice(0, limit);
    return json({ ok: true, board, entries }, 200, request);
  }

  if (request.method === 'POST') {
    let body;
    try { body = await request.json(); } catch { return json({ ok: false, error: 'invalid json' }, 400, request); }
    const v = validateEntry(body);
    if (!v.ok) return json({ ok: false, error: v.error }, 400, request);
    const key = kvKey(v.entry.board);
    const raw = await kv.get(key, 'json');
    const list = Array.isArray(raw) ? [...raw] : [];
    const entry = { ...v.entry, ts: now() };
    list.push(entry);
    const sorted = sortEntries(list).slice(0, MAX_STORED);
    await kv.put(key, JSON.stringify(sorted));
    const rank = sorted.findIndex(e => e === entry) + 1;
    return json({ ok: true, board: v.entry.board, rank: rank || null, entries: sorted.slice(0, 10) }, 200, request);
  }

  return json({ ok: false, error: 'method not allowed' }, 405, request);
}

export const onRequestGet = (ctx) => handleLeaderboard(ctx.request, ctx.env);
export const onRequestPost = (ctx) => handleLeaderboard(ctx.request, ctx.env);
export const onRequestOptions = (ctx) => handleLeaderboard(ctx.request, ctx.env);

// D1 read path: same response shape as KV ({ ok, board, entries: [{ board, name, score, timeSec, ... }] }).
async function d1Get(d1, request) {
  const url = new URL(request.url);
  const board = url.searchParams.get('board') || 'L1';
  if (!validBoard(board)) return json({ ok: false, error: 'invalid board' }, 400, request);
  const limit = Math.max(1, Math.min(MAX_STORED, Math.floor(Number(url.searchParams.get('limit')) || 10)));
  const { results } = await d1.prepare('SELECT p.handle AS name, s.score AS score, s.meta AS meta, s.updated_at AS ts FROM scores s JOIN players p ON p.id = s.player_id WHERE s.game = ? AND s.board = ? ORDER BY s.score DESC, s.updated_at ASC LIMIT ?')
    .bind('fuchou', board, limit).all();
  const entries = (results || []).map(r => { let m = {}; try { m = r.meta ? JSON.parse(r.meta) : {}; } catch { m = {}; } return { board, name: r.name, score: r.score, timeSec: m.timeSec ?? 0, maxCombo: m.maxCombo ?? 0, grade: m.grade ?? null, ts: r.ts }; });
  return json({ ok: true, board, entries: sortEntries(entries) }, 200, request);
}
