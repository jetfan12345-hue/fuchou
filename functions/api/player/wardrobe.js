// POST /api/player/wardrobe (Authorization: Bearer <code>) { found?, equipped? } -> { ok, wardrobe: { found, equipped, updatedAt } }
// Validates all item IDs against the 10-item allowlist and union-merges found so cross-device sync never loses an unlock.
import { guarded, json, offline, readJson, playerFromRequest, cleanFound, cleanEquipped, mergeFound, WARDROBE_BY_ID } from '../_lib/scores.js';

function badAllowlist(body) {
  if (body.found !== undefined) {
    if (!Array.isArray(body.found)) return 'found must be an array';
    for (const id of body.found) if (typeof id !== 'string' || !WARDROBE_BY_ID[id]) return 'unknown wardrobe item: ' + String(id);
  }
  if (body.equipped !== undefined && (typeof body.equipped !== 'object' || body.equipped === null || Array.isArray(body.equipped))) {
    return 'equipped must be an object';
  }
  if (body.equipped) {
    if (body.equipped.head != null && !WARDROBE_BY_ID[body.equipped.head]) return 'unknown head item';
    if (body.equipped.outfit != null && !WARDROBE_BY_ID[body.equipped.outfit]) return 'unknown outfit item';
  }
  return null;
}

export async function wardrobe(request, db, now = Date.now()) {
  if (request.method !== 'POST') return json({ ok: false, error: 'method not allowed' }, 405);
  const p = await playerFromRequest(request, db);
  if (!p) return json({ ok: false, error: 'unauthorized' }, 401);
  const body = await readJson(request);
  if (!body) return json({ ok: false, error: 'invalid json' }, 400);
  const err = badAllowlist(body);
  if (err) return json({ ok: false, error: err }, 400);

  let curFound = [], curEq = {};
  try {
    const row = await db.prepare('SELECT found_json, equipped_json FROM player_wardrobe WHERE player_id = ?').bind(p.id).first();
    if (row) {
      curFound = cleanFound(JSON.parse(row.found_json || '[]'));
      curEq = JSON.parse(row.equipped_json || '{}');
    }
  } catch {
    return offline('wardrobe storage not migrated');
  }

  const found = mergeFound(curFound, body.found || []);
  const equipped = cleanEquipped(body.equipped !== undefined ? body.equipped : curEq, found);

  try {
    await db.prepare(
      'INSERT INTO player_wardrobe (player_id, found_json, equipped_json, updated_at) VALUES (?, ?, ?, ?) ' +
      'ON CONFLICT(player_id) DO UPDATE SET found_json = excluded.found_json, equipped_json = excluded.equipped_json, updated_at = excluded.updated_at'
    ).bind(p.id, JSON.stringify(found), JSON.stringify(equipped), now).run();
    await db.prepare('UPDATE players SET last_seen = ? WHERE id = ?').bind(now, p.id).run();
  } catch {
    return offline('wardrobe storage not migrated');
  }

  return json({ ok: true, found, equipped, wardrobe: { found, equipped, updatedAt: now } });
}

export const onRequest = guarded((req, db) => wardrobe(req, db));
