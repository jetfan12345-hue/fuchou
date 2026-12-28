// POST /api/player/rotate (Authorization: Bearer <code>) -> { code } (new code shown once; old code stops working)
import { guarded, json, playerFromRequest, newCode, formatCode, hashCode } from '../_lib/scores.js';

export async function rotate(request, db, now = Date.now()) {
  if (request.method !== 'POST') return json({ ok: false, error: 'method not allowed' }, 405);
  const p = await playerFromRequest(request, db);
  if (!p) return json({ ok: false, error: 'unauthorized' }, 401);
  const code = newCode();
  await db.prepare('UPDATE players SET token_hash = ?, last_seen = ? WHERE id = ?').bind(await hashCode(code), now, p.id).run();
  return json({ ok: true, code: formatCode(code) });
}

export const onRequest = guarded((req, db) => rotate(req, db));
