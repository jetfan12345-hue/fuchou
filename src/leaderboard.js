// Client leaderboard store with graceful offline/local fallback.
// On localhost / 127.0.0.1 / file: / ?qa=1, remote fetches stay off by default so local playtests
// and headless verify runs produce zero failed network requests.
import { validBoard, validateEntry, sortEntries } from './score.js';

export const LB_KEY = 'fuchou.leaderboard.v1';
export const LB_MAX_LOCAL = 25;

export function isRemoteEnabled(loc = globalThis.location) {
  if (!loc) return false;
  try {
    const sp = new URLSearchParams(loc.search || '');
    if (sp.get('lb') === 'remote') return true;
    if (sp.get('qa') === '1' || sp.get('lb') === 'local') return false;
    const h = loc.hostname || '';
    if (!h || loc.protocol === 'file:' || h === 'localhost' || h === '127.0.0.1' || h === '::1') return false;
    return true;
  } catch { return false; }
}

function readLocalAll(storage, key) {
  if (!storage) return {};
  try {
    const raw = storage.getItem(key);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch { return {}; }
}

function writeLocalAll(storage, key, data) {
  if (!storage) return false;
  try { storage.setItem(key, JSON.stringify(data)); return true; } catch { return false; }
}

export function loadLocalBoard(board, { storage = globalThis.localStorage, key = LB_KEY, limit = 10 } = {}) {
  if (!validBoard(board)) return [];
  const all = readLocalAll(storage, key);
  const list = Array.isArray(all[board]) ? all[board] : [];
  return sortEntries(list).slice(0, limit);
}

export function saveLocalEntry(raw, { storage = globalThis.localStorage, key = LB_KEY, limit = 10, now = () => Date.now() } = {}) {
  const v = validateEntry(raw);
  if (!v.ok) return { ok: false, error: v.error, entries: [] };
  const all = readLocalAll(storage, key);
  const list = Array.isArray(all[v.entry.board]) ? [...all[v.entry.board]] : [];
  const entry = { ...v.entry, ts: now() };
  list.push(entry);
  const sorted = sortEntries(list).slice(0, LB_MAX_LOCAL);
  all[v.entry.board] = sorted;
  writeLocalAll(storage, key, all);
  const rank = sorted.findIndex(e => e === entry) + 1;
  return { ok: true, mode: 'local', rank: rank || null, entries: sorted.slice(0, limit), entry };
}

export async function fetchLeaderboard(board, { storage = globalThis.localStorage, key = LB_KEY, limit = 10, fetchImpl = globalThis.fetch, loc = globalThis.location, endpoint = '/api/leaderboard' } = {}) {
  if (!validBoard(board)) return { ok: false, mode: 'local', entries: [] };
  if (fetchImpl && isRemoteEnabled(loc)) {
    try {
      const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
      const timer = ctrl ? setTimeout(() => ctrl.abort(), 3000) : null;
      const res = await fetchImpl(`${endpoint}?board=${encodeURIComponent(board)}&limit=${limit}`, { signal: ctrl?.signal });
      if (timer) clearTimeout(timer);
      if (res.ok) {
        const body = await res.json();
        if (body && body.ok && Array.isArray(body.entries)) {
          return { ok: true, mode: 'global', entries: sortEntries(body.entries).slice(0, limit) };
        }
      }
    } catch { /* fall through to local */ }
  }
  return { ok: true, mode: 'local', entries: loadLocalBoard(board, { storage, key, limit }) };
}

export async function submitLeaderboard(raw, { storage = globalThis.localStorage, key = LB_KEY, limit = 10, fetchImpl = globalThis.fetch, loc = globalThis.location, endpoint = '/api/leaderboard', now = () => Date.now() } = {}) {
  const local = saveLocalEntry(raw, { storage, key, limit, now });
  if (!local.ok) return local;
  if (fetchImpl && isRemoteEnabled(loc)) {
    try {
      const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
      const timer = ctrl ? setTimeout(() => ctrl.abort(), 3000) : null;
      const res = await fetchImpl(endpoint, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(local.entry),
        signal: ctrl?.signal,
      });
      if (timer) clearTimeout(timer);
      if (res.ok) {
        const body = await res.json();
        if (body && body.ok && Array.isArray(body.entries)) {
          return { ok: true, mode: 'global', rank: body.rank ?? null, entries: sortEntries(body.entries).slice(0, limit), entry: local.entry };
        }
      }
    } catch { /* graceful fallback to local */ }
  }
  return local;
}
