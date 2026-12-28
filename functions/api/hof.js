// GET /api/hof?game=fuchou&board=all&limit=25 -> top Hall of Fame rows (cached 30 s)
// Optional view=levels -> players ranked by highest cleared level (L1..L12) + best score.
// Fuchou only submits L1..L12 rows, so for game=fuchou the default board=all view aggregates
// each player's L1..L12 rows (combined campaign score). view=speed -> players who cleared all
// 12 levels, ranked by total clear time (sum of each level's best-score run timeSec).
const F_LEVELS = "('L1','L2','L3','L4','L5','L6','L7','L8','L9','L10','L11','L12')";
const CACHE = { 'cache-control': 'public, max-age=30' };
import { guarded, json, validGame, validGameBoard } from './_lib/scores.js';

export async function hof(request, db) {
  if (request.method !== 'GET') return json({ ok: false, error: 'method not allowed' }, 405, {}, request);
  const url = new URL(request.url);
  const game = url.searchParams.get('game') || 'fuchou';
  const view = url.searchParams.get('view') || 'scores';
  if (!validGame(game)) return json({ ok: false, error: 'invalid game' }, 400, {}, request);
  const limit = Math.max(1, Math.min(100, Math.floor(Number(url.searchParams.get('limit')) || 25)));

  if (view === 'levels') {
    const { results } = await db.prepare(
      "SELECT p.handle AS handle, MAX(CASE WHEN s.board LIKE 'L%' THEN CAST(SUBSTR(s.board, 2) AS INTEGER) ELSE 0 END) AS highestLevel, MAX(s.score) AS score, p.source AS source, MAX(s.updated_at) AS updatedAt FROM scores s JOIN players p ON p.id = s.player_id WHERE s.game = ? AND s.board LIKE 'L%' GROUP BY s.player_id, p.handle, p.source ORDER BY highestLevel DESC, score DESC, updatedAt ASC LIMIT ?"
    ).bind(game, limit).all();
    const rows = (results || []).map(r => ({
      handle: r.handle,
      highestLevel: Number(r.highestLevel) || 0,
      score: Number(r.score) || 0,
      source: r.source,
      updatedAt: r.updatedAt,
    }));
    return json({ ok: true, game, view: 'levels', rows }, 200, { 'cache-control': 'public, max-age=30' }, request);
  }

  if (view === 'speed' && game === 'fuchou') {
    const { results } = await db.prepare(
      `SELECT p.handle AS handle, ROUND(SUM(CAST(json_extract(s.meta, '$.timeSec') AS REAL)), 3) AS totalTimeSec, SUM(s.score) AS score, COUNT(DISTINCT s.board) AS levelsCleared, p.source AS source, MAX(s.updated_at) AS updatedAt FROM scores s JOIN players p ON p.id = s.player_id WHERE s.game = ? AND s.board IN ${F_LEVELS} AND CAST(json_extract(s.meta, '$.timeSec') AS REAL) > 0 GROUP BY s.player_id, p.handle, p.source HAVING COUNT(DISTINCT s.board) = 12 ORDER BY totalTimeSec ASC, updatedAt ASC LIMIT ?`
    ).bind(game, limit).all();
    const rows = (results || []).map(r => ({
      handle: r.handle,
      totalTimeSec: Number(r.totalTimeSec) || 0,
      score: Number(r.score) || 0,
      levelsCleared: Number(r.levelsCleared) || 0,
      source: r.source,
      updatedAt: r.updatedAt,
    }));
    return json({ ok: true, game, view: 'speed', rows }, 200, CACHE, request);
  }

  const board = url.searchParams.get('board') || 'all';
  if (!validGameBoard(game, board)) return json({ ok: false, error: 'invalid board' }, 400, {}, request);
  if (game === 'fuchou' && board === 'all') {
    const { results } = await db.prepare(
      `SELECT p.handle AS handle, SUM(s.score) AS score, MAX(CAST(SUBSTR(s.board, 2) AS INTEGER)) AS highestLevel, COUNT(DISTINCT s.board) AS levelsCleared, p.source AS source, MAX(s.updated_at) AS updatedAt FROM scores s JOIN players p ON p.id = s.player_id WHERE s.game = ? AND s.board IN ${F_LEVELS} GROUP BY s.player_id, p.handle, p.source ORDER BY score DESC, updatedAt ASC LIMIT ?`
    ).bind(game, limit).all();
    const rows = (results || []).map(r => ({
      handle: r.handle,
      score: Number(r.score) || 0,
      meta: {},
      source: r.source,
      updatedAt: r.updatedAt,
      highestLevel: Number(r.highestLevel) || 0,
      levelsCleared: Number(r.levelsCleared) || 0,
    }));
    return json({ ok: true, game, board, rows }, 200, CACHE, request);
  }

  const { results } = await db.prepare(
    "SELECT p.handle AS handle, s.score AS score, s.meta AS meta, p.source AS source, s.updated_at AS updatedAt, (SELECT MAX(CASE WHEN s2.board LIKE 'L%' THEN CAST(SUBSTR(s2.board, 2) AS INTEGER) ELSE 0 END) FROM scores s2 WHERE s2.player_id = s.player_id AND s2.game = s.game) AS highestLevel FROM scores s JOIN players p ON p.id = s.player_id WHERE s.game = ? AND s.board = ? ORDER BY s.score DESC, s.updated_at ASC LIMIT ?"
  ).bind(game, board, limit).all();
  const rows = (results || []).map(r => {
    let meta = {};
    try { meta = r.meta ? JSON.parse(r.meta) : {}; } catch { meta = {}; }
    return {
      handle: r.handle,
      score: r.score,
      meta,
      source: r.source,
      updatedAt: r.updatedAt,
      highestLevel: Number(r.highestLevel) || 0,
    };
  });
  return json({ ok: true, game, board, rows }, 200, { 'cache-control': 'public, max-age=30' }, request);
}

export const onRequest = guarded((req, db) => hof(req, db));
