// Player profile + lifetime stats client (D1 endpoints /api/player/*, /api/stats/submit, /api/hof).
// Profile lives in its own key sc.player.v1 { handle, code, source, localStats, skipped }.
// fuchou.progress.v1 and fuchou.leaderboard.v1 are never touched here.
// Network stays off on localhost / 127.0.0.1 / file: / ?qa=1 (same gate as the leaderboard), so local
// playtests keep a local-only profile with zero requests.
import { isRemoteEnabled } from './leaderboard.js';
import { betterGrade } from './score.js';
import { migrateWardrobe, cleanEquipped, mergeFound, toggleEquipped, WARDROBE_BY_ID } from './wardrobe.js';

export const PLAYER_KEY = 'sc.player.v1';
export const GAME = 'fuchou';
const EMPTY_STATS = () => ({ runs: 0, clears: 0, wins: 0, losses: 0, bestScore: 0, bestGrade: null, totalScore: 0 });
const EMPTY_COSMETICS = () => ({ hat: 'none', tail: false });
const cleanCosmetics = (c) => ({ hat: c?.hat === 'bamboo' || c?.hat === 'santa' ? c.hat : 'none', tail: !!c?.tail });

export function normalizeHandle(raw) {
  return String(raw ?? '').trim().replace(/[^A-Za-z0-9_-]/g, '').slice(0, 16);
}
export function handleProblem(raw) {
  const h = String(raw ?? '').trim();
  if (!/^[A-Za-z0-9_-]{3,16}$/.test(h)) return 'Use 3-16 letters, digits, _ or -';
  return null;
}
export function normalizeCode(raw) {
  const c = String(raw ?? '').toUpperCase().replace(/[^0-9A-F]/g, '');
  return c.length === 32 ? c.match(/.{4}/g).join('-') : null;
}

export function loadProfile(storage = globalThis.localStorage) {
  try {
    const p = JSON.parse(storage?.getItem(PLAYER_KEY) || 'null');
    if (!p || typeof p !== 'object') return null;
    return { handle: typeof p.handle === 'string' ? p.handle : null, code: typeof p.code === 'string' ? p.code : null,
      source: typeof p.source === 'string' ? p.source : 'web', skipped: !!p.skipped,
      cosmetics: cleanCosmetics(p.cosmetics), wardrobe: migrateWardrobe(p.wardrobe, p.cosmetics, true),
      localRuns: Array.isArray(p.localRuns) ? p.localRuns.slice(0, 50) : [],
      localStats: { ...EMPTY_STATS(), ...(p.localStats && typeof p.localStats === 'object' ? p.localStats : {}) } };
  } catch { return null; }
}
export function saveProfile(p, storage = globalThis.localStorage) {
  try { storage?.setItem(PLAYER_KEY, JSON.stringify(p)); return true; } catch { return false; }
}
export const hasHandle = (p) => !!(p && p.handle);

// Fold one finished run into local lifetime stats (kept even when the server is unreachable).
export function recordLocalRun(p, run) {
  const s = { ...EMPTY_STATS(), ...(p.localStats || {}) };
  const score = Math.max(0, Math.round(Number(run.score) || 0));
  s.runs += 1; if (run.cleared) s.clears += 1;
  if (run.won === true) s.wins += 1; if (run.won === false) s.losses += 1;
  s.bestScore = Math.max(s.bestScore, score); s.totalScore += score;
  if (run.cleared && run.grade) s.bestGrade = betterGrade(s.bestGrade, run.grade);
  const runs = Array.isArray(p.localRuns) ? [...p.localRuns] : [];
  if (run.board && p.handle) { runs.push({ board: run.board, handle: p.handle, score, grade: run.grade ?? null, ts: Date.now() }); runs.sort((a, b) => b.score - a.score); }
  return { ...p, localStats: s, localRuns: runs.slice(0, 50) };
}
// Merge server stats (authoritative when reachable) into the local copy.
export function mergeServerStats(local, server) {
  if (!server) return local;
  return { runs: server.runs ?? local.runs, clears: server.clears ?? local.clears, wins: server.wins ?? local.wins, losses: server.losses ?? local.losses,
    bestScore: Math.max(local.bestScore || 0, server.bestScore || 0), bestGrade: betterGrade(local.bestGrade, server.bestGrade) ?? local.bestGrade ?? null,
    totalScore: server.totalScore ?? local.totalScore };
}

async function call(path, { method = 'GET', body, code, fetchImpl = globalThis.fetch, timeout = 4000 } = {}) {
  const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = ctrl ? setTimeout(() => ctrl.abort(), timeout) : null;
  try {
    const headers = {};
    if (body) headers['content-type'] = 'application/json';
    if (code) headers.authorization = 'Bearer ' + code;
    const res = await fetchImpl(path, { method, headers, body: body ? JSON.stringify(body) : undefined, signal: ctrl?.signal });
    let data = null; try { data = await res.json(); } catch { data = null; }
    return { status: res.status, ok: res.ok, data };
  } catch { return { status: 0, ok: false, data: null }; }
  finally { if (timer) clearTimeout(timer); }
}

export function createPlayerClient({ storage = globalThis.localStorage, fetchImpl = globalThis.fetch, loc = globalThis.location, qa = false } = {}) {
  const remote = () => !qa && !!fetchImpl && isRemoteEnabled(loc);
  const get = () => loadProfile(storage);
  const put = (p) => { saveProfile(p, storage); return p; };

  // Save a handle once. Registers online when allowed; otherwise keeps a local-only profile.
  async function setHandle(raw, { source = 'web', externalId } = {}) {
    const handle = String(raw ?? '').trim();
    const problem = handleProblem(handle);
    if (problem) return { ok: false, error: problem, profile: get() };
    let p = get() || { handle: null, code: null, source: 'web', skipped: false, cosmetics: EMPTY_COSMETICS(), localRuns: [], localStats: EMPTY_STATS() };
    if (remote()) {
      const r = await call('/api/player/register', { method: 'POST', body: { handle, source, ...(externalId ? { externalId } : {}) }, fetchImpl });
      if (r.ok && r.data?.code) { p = put({ ...p, handle: r.data.handle, code: r.data.code, source: r.data.source || source, skipped: false }); return { ok: true, mode: 'online', profile: p }; }
      if (r.status === 409) return { ok: false, error: 'That handle is taken', profile: p };
      if (r.status === 400) return { ok: false, error: r.data?.error || 'Handle not allowed', profile: p };
    }
    p = put({ ...p, handle: normalizeHandle(handle), code: null, source, skipped: false });
    return { ok: true, mode: 'local', profile: p };
  }

  function skip() {
    const p = get() || { handle: null, code: null, source: 'web', cosmetics: EMPTY_COSMETICS(), localRuns: [], localStats: EMPTY_STATS() };
    return put({ ...p, skipped: true });
  }

  // Auto-save a finished run. No-op without a saved handle. Always records locally; submits online when a sync code exists.
  async function submitRun(run) {
    let p = get();
    if (!hasHandle(p)) return { ok: false, mode: 'none', profile: p };
    p = put(recordLocalRun(p, run));
    if (!remote() || !p.code) return { ok: true, mode: 'local', profile: p, rank: null };
    const meta = { timeSec: run.timeSec, maxCombo: run.maxCombo, grade: run.grade };
    const r = await call('/api/stats/submit', { method: 'POST', code: p.code, fetchImpl,
      body: { game: GAME, board: run.board, score: run.score, meta, cleared: !!run.cleared, ...(run.won === undefined ? {} : { won: run.won }) } });
    if (r.ok && r.data?.ok) {
      p = put({ ...p, localStats: mergeServerStats(p.localStats, r.data.stats) });
      return { ok: true, mode: 'online', profile: p, rank: r.data.rank ?? null, bestScore: r.data.bestScore };
    }
    if (r.status === 401) { p = put({ ...p, code: null }); return { ok: true, mode: 'local', profile: p, rank: null, note: 'sync code no longer valid' }; }
    return { ok: true, mode: 'local', profile: p, rank: null, throttled: r.status === 429 };
  }

  // Hall of Fame: server rows when reachable, else the local leaderboard fallback supplied by the caller.
  async function hallOfFame(board = 'all', { limit = 10, localFallback = () => [] } = {}) {
    if (remote()) {
      const r = await call('/api/hof?game=' + GAME + '&board=' + encodeURIComponent(board) + '&limit=' + limit, { fetchImpl });
      if (r.ok && Array.isArray(r.data?.rows)) return { mode: 'global', rows: r.data.rows.map(x => ({ handle: x.handle, score: x.score, grade: x.meta?.grade ?? null })) };
    }
    const p = get();
    const mine = (p?.localRuns || []).filter(r => board === 'all' || r.board === board).map(r => ({ handle: r.handle, score: r.score, grade: r.grade ?? null }));
    const fb = (localFallback() || []).map(e => ({ handle: e.name, score: e.score, grade: e.grade ?? null }));
    const rows = [...mine, ...fb].sort((a, b) => b.score - a.score).slice(0, limit);
    return { mode: 'local', rows };
  }

  async function refresh() {
    const p = get();
    if (!hasHandle(p) || !p.code || !remote()) return { mode: 'local', profile: p, ranks: {} };
    const r = await call('/api/player/me', { code: p.code, fetchImpl });
    if (r.ok && r.data?.ok) {
      const curW = migrateWardrobe(p.wardrobe, p.cosmetics), remW = r.data.wardrobe;
      const mergedFound = mergeFound(curW.found, remW?.found || []);
      const wardrobe = { found: mergedFound, equipped: cleanEquipped(curW.equipped, mergedFound) };
      const next = put({ ...p, handle: r.data.handle, localStats: mergeServerStats(p.localStats, r.data.stats?.[GAME]), wardrobe });
      if (mergedFound.length > (remW?.found?.length || 0)) syncWardrobe();
      return { mode: 'online', profile: next, ranks: r.data.ranks?.[GAME] || {} };
    }
    return { mode: 'local', profile: p, ranks: {} };
  }

  async function restore(rawCode) {
    const code = normalizeCode(rawCode);
    if (!code) return { ok: false, error: 'Enter the 32-character sync code' };
    if (!remote()) return { ok: false, error: 'Sync is off in this local playtest' };
    const r = await call('/api/player/restore', { method: 'POST', body: { code }, fetchImpl });
    if (r.ok && r.data?.ok) {
      const prev = get();
      const curW = migrateWardrobe(prev?.wardrobe, prev?.cosmetics), remW = r.data.wardrobe;
      const mergedFound = mergeFound(curW.found, remW?.found || []);
      const wardrobe = { found: mergedFound, equipped: cleanEquipped(remW?.equipped || curW.equipped, mergedFound) };
      const p = put({ handle: r.data.handle, code, source: r.data.source || 'web', skipped: false, localStats: mergeServerStats(prev?.localStats || EMPTY_STATS(), r.data.stats?.[GAME]), wardrobe });
      return { ok: true, profile: p };
    }
    return { ok: false, error: r.status === 404 ? 'Code not found' : 'Could not reach the server' };
  }

  async function rotate() {
    const p = get();
    if (!hasHandle(p) || !p.code) return { ok: false, error: 'No sync code on this device' };
    if (!remote()) return { ok: false, error: 'Sync is off in this local playtest' };
    const r = await call('/api/player/rotate', { method: 'POST', code: p.code, fetchImpl });
    if (r.ok && r.data?.code) return { ok: true, profile: put({ ...p, code: r.data.code }) };
    return { ok: false, error: 'Could not rotate the code' };
  }

  function ensure() { return get() || { handle: null, code: null, source: 'web', skipped: false, cosmetics: EMPTY_COSMETICS(), localRuns: [], localStats: EMPTY_STATS() }; }
  function getCosmetics() { return cleanCosmetics(get()?.cosmetics); }
  function toggleHat(hat) {
    if (hat !== 'bamboo' && hat !== 'santa') return getCosmetics();
    const p = ensure(), cur = cleanCosmetics(p.cosmetics);
    const next = { ...cur, hat: cur.hat === hat ? 'none' : hat };
    put({ ...p, cosmetics: next });
    return next;
  }
  function toggleTail() {
    const p = ensure(), cur = cleanCosmetics(p.cosmetics);
    const next = { ...cur, tail: !cur.tail };
    put({ ...p, cosmetics: next });
    return next;
  }

  function getWardrobe() { return migrateWardrobe(get()?.wardrobe, get()?.cosmetics, qa); }
  async function syncWardrobe() {
    const p = ensure(), w = migrateWardrobe(p.wardrobe, p.cosmetics);
    if (!p.code || !remote()) return { mode: 'local', wardrobe: w };
    const r = await call('/api/player/wardrobe', { method: 'POST', code: p.code, body: { found: w.found, equipped: w.equipped }, fetchImpl });
    if (r.ok && r.data?.wardrobe) {
      const mergedFound = mergeFound(w.found, r.data.wardrobe.found);
      const merged = { found: mergedFound, equipped: cleanEquipped(r.data.wardrobe.equipped, mergedFound) };
      put({ ...p, wardrobe: merged });
      return { mode: 'online', wardrobe: merged };
    }
    return { mode: 'local', wardrobe: w };
  }
  function unlockWardrobe(id) {
    if (!WARDROBE_BY_ID[id]) return { added: false, wardrobe: getWardrobe() };
    const p = ensure(), w = migrateWardrobe(p.wardrobe, p.cosmetics);
    if (w.found.includes(id)) return { added: false, wardrobe: w };
    const next = { found: mergeFound(w.found, [id]), equipped: w.equipped };
    put({ ...p, wardrobe: next });
    if (p.code && remote()) syncWardrobe();
    return { added: true, wardrobe: next };
  }
  function toggleWardrobe(id, qaAll = false) {
    if (!WARDROBE_BY_ID[id]) return getWardrobe();
    const p = ensure(), w = migrateWardrobe(p.wardrobe, p.cosmetics, qaAll || qa);
    if (!qaAll && !w.found.includes(id)) return w;
    const eq = toggleEquipped(w.equipped, id);
    const next = { found: w.found, equipped: qaAll ? cleanEquipped(eq) : cleanEquipped(eq, w.found) };
    put({ ...p, wardrobe: next });
    if (!qaAll && p.code && remote()) syncWardrobe();
    return next;
  }

  return { remote, get, setHandle, skip, submitRun, hallOfFame, refresh, restore, rotate,
    getWardrobe, unlockWardrobe, toggleWardrobe, syncWardrobe, getCosmetics, toggleHat, toggleTail };
}
