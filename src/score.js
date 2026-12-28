// Deterministic post-game score breakdown and leaderboard entry validation.
// Shared between the browser client and functions/api/leaderboard.js (Cloudflare Pages Function).

export const BOARDS = ['all', 'L1', 'L2', 'L3', 'L4', 'L5', 'L6', 'L7', 'L8', 'L9', 'L10', 'L11', 'L12'];
export const GRADES = ['vermilion', 'ink', 'brush'];
export const GRADE_RANK = { brush: 1, ink: 2, vermilion: 3 };
export const GRADE_LABEL = { vermilion: 'VERMILION', ink: 'INK', brush: 'BRUSH' };

// Per-level clear grade (separate from gold-share chests):
// Vermilion = 0 continues and damageTaken <= 2; Ink = 0 continues or damageTaken <= 4; Brush = cleared.
export function computeGrade({ continues = 0, damageTaken = 0 } = {}) {
  const cont = Math.max(0, Math.floor(Number(continues) || 0));
  const dmg = Math.max(0, Number(damageTaken) || 0);
  if (cont === 0 && dmg <= 2) return 'vermilion';
  if (cont === 0 || dmg <= 4) return 'ink';
  return 'brush';
}

export function betterGrade(a, b) {
  const ra = GRADE_RANK[a] || 0, rb = GRADE_RANK[b] || 0;
  return rb > ra ? b : ra > 0 ? a : null;
}

// Upper bound per board used for server-side sanity checks (generous for real runs, blocks forged payloads).
export function maxScoreForBoard(board) {
  if (board === 'all') return 12 * 250000;
  const m = /^L([1-9]|1[0-2])$/.exec(board);
  if (!m) return 0;
  const n = +m[1];
  return 50000 + n * 15000;
}

export function validBoard(board) {
  return typeof board === 'string' && BOARDS.includes(board);
}

export function normalizeName(raw) {
  const clean = String(raw ?? '').toUpperCase().replace(/[^A-Z0-9 _-]/g, '').replace(/\s+/g, ' ').trim().slice(0, 12);
  return clean || 'SHEN';
}

// Compute the deterministic post-game score for a cleared level.
// Inputs: { combatScore, levelNum (1..12), timeSec, gold, goldDropped, damageTaken, continues, maxCombo }
export function computeRunScore({ combatScore = 0, levelNum = 1, timeSec = 60, gold = 0, goldDropped = 0, damageTaken = 0, continues = 0, maxCombo = 0 } = {}) {
  const n = Math.max(1, Math.min(12, Math.floor(Number(levelNum) || 1)));
  const combat = Math.max(0, Math.round(Number(combatScore) || 0));
  const clearBonus = n * 500;
  const share = goldDropped > 0 ? Math.max(0, Math.min(1, (Number(gold) || 0) / Number(goldDropped))) : 1;
  const goldBonus = Math.round(share * 1000);
  const parSecs = 45 + n * 10;
  const secs = Math.max(0, Number(timeSec) || 0);
  const speedBonus = Math.min(1500, Math.max(0, Math.round((parSecs - secs) * 20)));
  const dmg = Math.max(0, Number(damageTaken) || 0);
  const cont = Math.max(0, Math.floor(Number(continues) || 0));
  const noHitBonus = cont === 0 && dmg === 0 ? 1500 : cont === 0 && dmg <= 2 ? 600 : 0;
  const combo = Math.max(0, Math.floor(Number(maxCombo) || 0));
  const comboBonus = Math.min(1000, combo * 40);
  const total = combat + clearBonus + goldBonus + speedBonus + noHitBonus + comboBonus;
  return { levelNum: n, combat, clearBonus, goldBonus, speedBonus, noHitBonus, comboBonus, total };
}

export function formatBreakdown(b) {
  const parts = [
    `COMBAT ${b.combat.toLocaleString()}`,
    `CLEAR +${b.clearBonus.toLocaleString()}`,
    `GOLD +${b.goldBonus.toLocaleString()}`,
  ];
  if (b.speedBonus > 0) parts.push(`SPEED +${b.speedBonus.toLocaleString()}`);
  if (b.noHitBonus > 0) parts.push(`${b.noHitBonus >= 1500 ? 'NO-HIT' : 'CLEAN'} +${b.noHitBonus.toLocaleString()}`);
  if (b.comboBonus > 0) parts.push(`COMBO +${b.comboBonus.toLocaleString()}`);
  return parts.join(' · ');
}

export function sortEntries(entries) {
  return [...entries].sort((a, b) => (b.score - a.score) || ((a.timeSec ?? 9999) - (b.timeSec ?? 9999)) || ((a.ts ?? 0) - (b.ts ?? 0)));
}

// Validate and sanitize a leaderboard submission payload. Returns { ok: true, entry } or { ok: false, error }.
export function validateEntry(raw) {
  if (!raw || typeof raw !== 'object') return { ok: false, error: 'invalid payload' };
  const board = raw.board;
  if (!validBoard(board)) return { ok: false, error: 'invalid board' };
  const score = Math.round(Number(raw.score));
  const cap = maxScoreForBoard(board);
  if (!Number.isFinite(score) || score < 0 || score > cap) return { ok: false, error: 'score out of bounds' };
  const timeSec = Math.round(Number(raw.timeSec) * 10) / 10;
  if (!Number.isFinite(timeSec) || timeSec < 3 || timeSec > 3600) return { ok: false, error: 'time out of bounds' };
  const clutch = Math.floor(Number(raw.clutch ?? 0));
  if (!Number.isFinite(clutch) || clutch < 0 || clutch > 500) return { ok: false, error: 'clutch out of bounds' };
  const maxCombo = Math.floor(Number(raw.maxCombo ?? 0));
  if (!Number.isFinite(maxCombo) || maxCombo < 0 || maxCombo > 500) return { ok: false, error: 'combo out of bounds' };
  const grade = raw.grade == null || raw.grade === '' ? null : String(raw.grade).toLowerCase();
  if (grade !== null && !GRADES.includes(grade)) return { ok: false, error: 'invalid grade' };
  const name = normalizeName(raw.name);
  return { ok: true, entry: { board, name, score, timeSec, clutch, maxCombo, grade } };
}
