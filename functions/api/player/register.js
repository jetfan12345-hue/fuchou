// POST /api/player/register { handle?, source?, externalId? } -> { handle, code, source } (code shown once).
import { guarded, json, readJson, validHandle, SOURCES, newCode, formatCode, hashCode, statsFor } from '../_lib/scores.js';

export async function register(request, db, now = Date.now()) {
  if (request.method !== 'POST') return json({ ok: false, error: 'method not allowed' }, 405);
  const body = await readJson(request);
  if (!body) return json({ ok: false, error: 'invalid json' }, 400);
  const source = body.source == null ? 'web' : String(body.source);
  if (!SOURCES.includes(source)) return json({ ok: false, error: 'invalid source' }, 400);
  let externalId = null;
  if (source === 'reddit') {
    externalId = typeof body.externalId === 'string' ? body.externalId.trim().slice(0, 32) : '';
    if (!/^[A-Za-z0-9_-]{3,32}$/.test(externalId)) return json({ ok: false, error: 'invalid externalId' }, 400);
    const ex = await db.prepare('SELECT id, handle, source FROM players WHERE source = ? AND external_id = ?').bind(source, externalId).first();
    if (ex) return json({ ok: true, existing: true, handle: ex.handle, source: ex.source, stats: await statsFor(db, ex.id) });
  }
  let want = body.handle;
  if ((want == null || want === '') && externalId) want = externalId.replace(/[^A-Za-z0-9_-]/g, '').slice(0, 16);
  const v = validHandle(want);
  if (!v.ok) return json({ ok: false, error: v.error }, 400);
  const taken = await db.prepare('SELECT id FROM players WHERE handle = ? COLLATE NOCASE').bind(v.handle).first();
  if (taken) return json({ ok: false, error: 'handle taken' }, 409);
  const code = newCode();
  const hash = await hashCode(code);
  try {
    await db.prepare('INSERT INTO players (handle, token_hash, source, external_id, created_at, last_seen) VALUES (?, ?, ?, ?, ?, ?)')
      .bind(v.handle, hash, source, externalId, now, now).run();
  } catch (e) {
    if (/UNIQUE/i.test(String(e?.message))) return json({ ok: false, error: 'handle taken' }, 409);
    throw e;
  }
  return json({ ok: true, handle: v.handle, code: formatCode(code), source });
}

export const onRequest = guarded((req, db) => register(req, db));
