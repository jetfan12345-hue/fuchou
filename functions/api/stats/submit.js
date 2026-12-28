// POST /api/stats/submit (Authorization: Bearer <code>) { game, board, score, meta?, cleared?, won? }
// -> { ok, bestScore, rank, stats }
import { guarded, json, readJson, playerFromRequest, validGame, validGameBoard, scoreCap, cleanMeta, rankOf, statsFor, betterGrade, SUBMIT_GAP_MS } from '../_lib/scores.js';

export async function submit(request, db, now = Date.now()) {
  if (request.method !== 'POST') return json({ ok: false, error: 'method not allowed' }, 405);
  const p = await playerFromRequest(request, db);
  if (!p) return json({ ok: false, error: 'unauthorized' }, 401);
  const body = await readJson(request);
  if (!body) return json({ ok: false, error: 'invalid json' }, 400);
  const game = body.game ?? 'fuchou', board = body.board;
  if (!validGame(game)) return json({ ok: false, error: 'invalid game' }, 400);
  if (!validGameBoard(game, board)) return json({ ok: false, error: 'invalid board' }, 400);
  const score = Math.round(Number(body.score));
  if (!Number.isFinite(score) || score < 0 || score > scoreCap(game, board)) return json({ ok: false, error: 'score out of bounds' }, 400);
  const meta = cleanMeta(body.meta);
  const cleared = body.cleared === true ? 1 : 0;
  const won = body.won === true ? 1 : 0, lost = body.won === false ? 1 : 0;

  const prev = await db.prepare('SELECT best_score, best_grade, updated_at FROM player_game_stats WHERE player_id = ? AND game = ?').bind(p.id, game).first();
  if (prev && now - prev.updated_at < SUBMIT_GAP_MS) return json({ ok: false, error: 'too many submits', retryInMs: SUBMIT_GAP_MS - (now - prev.updated_at) }, 429);

  const grade = betterGrade(prev?.best_grade ?? null, cleared ? meta.grade ?? null : null);
  await db.prepare('INSERT INTO player_game_stats (player_id, game, best_score, runs, clears, wins, losses, total_score, best_grade, updated_at) VALUES (?, ?, ?, 1, ?, ?, ?, ?, ?, ?) ON CONFLICT(player_id, game) DO UPDATE SET best_score = MAX(best_score, excluded.best_score), runs = runs + 1, clears = clears + excluded.clears, wins = wins + excluded.wins, losses = losses + excluded.losses, total_score = total_score + excluded.total_score, best_grade = excluded.best_grade, updated_at = excluded.updated_at')
    .bind(p.id, game, score, cleared, won, lost, score, grade, now).run();
  await db.prepare('INSERT INTO scores (player_id, game, board, score, meta, updated_at) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT(player_id, game, board) DO UPDATE SET score = excluded.score, meta = excluded.meta, updated_at = excluded.updated_at WHERE excluded.score > scores.score')
    .bind(p.id, game, board, score, JSON.stringify(meta), now).run();
  await db.prepare('UPDATE players SET last_seen = ? WHERE id = ?').bind(now, p.id).run();

  const row = await db.prepare('SELECT score FROM scores WHERE player_id = ? AND game = ? AND board = ?').bind(p.id, game, board).first();
  const bestScore = row?.score ?? score;
  return json({ ok: true, bestScore, rank: await rankOf(db, game, board, bestScore), stats: (await statsFor(db, p.id))[game] ?? null });
}

export const onRequest = guarded((req, db) => submit(req, db));
