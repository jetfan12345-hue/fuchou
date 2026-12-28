// POST /api/player/restore { code } -> { handle, source, stats, wardrobe }
import { guarded, json, readJson, normalizeCode, hashCode, statsFor, wardrobeFor } from '../_lib/scores.js';

export async function restore(request, db, now = Date.now()) {
  if (request.method !== 'POST') return json({ ok: false, error: 'method not allowed' }, 405);
  const body = await readJson(request);
  const code = normalizeCode(body?.code);
  if (!code) return json({ ok: false, error: 'invalid code' }, 400);
  const p = await db.prepare('SELECT id, handle, source FROM players WHERE token_hash = ?').bind(await hashCode(code)).first();
  if (!p) return json({ ok: false, error: 'code not found' }, 404);
  await db.prepare('UPDATE players SET last_seen = ? WHERE id = ?').bind(now, p.id).run();
  return json({ ok: true, handle: p.handle, source: p.source, stats: await statsFor(db, p.id), wardrobe: await wardrobeFor(db, p.id) });
}

export const onRequest = guarded((req, db) => restore(req, db));
