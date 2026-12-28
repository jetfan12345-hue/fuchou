// GET /api/player/me (Authorization: Bearer <code>) -> { handle, source, stats, ranks, wardrobe }
import { guarded, json, playerFromRequest, statsFor, ranksFor, wardrobeFor } from '../_lib/scores.js';

export async function me(request, db, now = Date.now()) {
  if (request.method !== 'GET') return json({ ok: false, error: 'method not allowed' }, 405);
  const p = await playerFromRequest(request, db);
  if (!p) return json({ ok: false, error: 'unauthorized' }, 401);
  await db.prepare('UPDATE players SET last_seen = ? WHERE id = ?').bind(now, p.id).run();
  return json({ ok: true, handle: p.handle, source: p.source, stats: await statsFor(db, p.id), ranks: await ranksFor(db, p.id), wardrobe: await wardrobeFor(db, p.id) });
}

export const onRequest = guarded((req, db) => me(req, db));
