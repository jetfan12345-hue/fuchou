// One versioned save blob in localStorage: level progress, bests, the armed blessing, gold and loot.
// Mute stays in its own key (audio owns it). Storage comes from globalThis so tests can stub it.
// Reads never throw: bad JSON falls back to the last good backup, then to defaults. A save from a NEWER version is
// never overwritten (defaults in memory, read-only). Old per-feature keys migrate once and are left in place.
import { LEVELS, BLESSINGS, PERKS, BONUS_STAGE, BONUS_STAGES, isBonusStage, levelById } from './config.js';
import { ITEM_DEFS, SLOTS, emptyEquipped, LEVEL_LOOT } from './loot.js';
import { validateMusic } from './jukebox.js';
import { GRADES, betterGrade } from './score.js';

export const SAVE_KEY = 'fuchou.progress.v1', SAVE_BAK = 'fuchou.progress.v1.bak', SAVE_V = 1;
const IDS = LEVELS.map(L => L.id);
export const RUN_KEYS = ['levelId', 'gold', 'clearFrames', 'damageTaken', 'maxCombo', 'continues', 'bossDamageTaken'];

export function defaults() {
  return { v: SAVE_V, highest: 1, unlocked: [IDS[0]], best: {}, bestGrade: {}, bonusBest: 0, bonusBests: {}, blessing: null, perk: null, gold: 0,
    loot: { inv: [], equipped: emptyEquipped(), chests: {}, special: null }, lastRun: null, music: { floors: [], bosses: [] } };
}
const num = (v, max = 1e9) => (Number.isFinite(Number(v)) ? Math.max(0, Math.min(max, Math.floor(Number(v)))) : 0);
const obj = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});

// Schema-check anything (parsed JSON, a stale object) into a clean save. Unknown ids and items are dropped.
export function validate(o, defs = ITEM_DEFS) {
  const d = defaults(); if (!o || typeof o !== 'object') return d;
  const un = new Set((Array.isArray(o.unlocked) ? o.unlocked : []).map(Number));
  const clearedBefore = (i) => i > 0 && d.unlocked.includes(IDS[i - 1]) && (Number(o.best?.[IDS[i - 1]]) || 0) > 0;
  d.unlocked = [IDS[0]];
  for (let i = 1; i < IDS.length; i++) {
    if (!LEVELS[i].built) break;
    if (un.has(IDS[i]) || clearedBefore(i)) d.unlocked.push(IDS[i]);
    else break; // reject stray unlock ids when prior level is not unlocked/cleared
  }
  d.highest = Math.max(...d.unlocked.map(id => IDS.indexOf(id) + 1)); // derived: never ahead of what is unlocked
  for (const [k, v] of Object.entries(obj(o.best))) if (IDS.includes(Number(k))) d.best[k] = num(v);
  for (const [k, v] of Object.entries(obj(o.bestGrade))) if (IDS.includes(Number(k)) && GRADES.includes(String(v))) d.bestGrade[k] = String(v);
  d.bonusBest = num(o.bonusBest);
  if (o.bonusBests && typeof o.bonusBests === 'object') {
    for (const bs of BONUS_STAGES) {
      const v = num(o.bonusBests[bs.id] ?? o.bonusBests[String(bs.id)]);
      if (v > 0) d.bonusBests[bs.id] = v;
    }
  }
  if (d.bonusBest > (d.bonusBests[BONUS_STAGE] || 0)) d.bonusBests[BONUS_STAGE] = d.bonusBest;
  d.bonusBest = Math.max(d.bonusBest, d.bonusBests[BONUS_STAGE] || 0);
  d.blessing = BLESSINGS[o.blessing] ? o.blessing : null;
  d.perk = typeof o.perk === 'string' && o.perk in PERKS ? o.perk : null;
  d.gold = num(o.gold);
  const L = obj(o.loot);
  d.loot.inv = [...new Set((Array.isArray(L.inv) ? L.inv : []).filter(id => defs[id]))];
  const eq = obj(L.equipped);
  for (const s of SLOTS) d.loot.equipped[s] = defs[eq[s]]?.slot === s && d.loot.inv.includes(eq[s]) ? eq[s] : null;
  for (const [k, v] of Object.entries(obj(L.chests))) if (IDS.includes(Number(k))) d.loot.chests[k] = num(v, 3);
  // Loot v2: saves from before boss techniques get the technique of every level they already cleared (its chest is
  // open or its trophy is owned); the first one goes into an empty special. Idempotent, same key, no version bump.
  const isTech = (id) => defs[id]?.slot === 'special', hadTech = d.loot.inv.some(isTech);
  for (const [id, LL] of Object.entries(LEVEL_LOOT)) {
    if (!LL.tech || !defs[LL.tech] || d.loot.inv.includes(LL.tech)) continue;
    if (d.loot.chests[id] > 0 || d.loot.inv.includes(LL.trophy)) d.loot.inv.push(LL.tech);
  }
  d.loot.special = isTech(L.special) && d.loot.inv.includes(L.special) ? L.special
    : hadTech ? null : d.loot.inv.find(isTech) || null; // a player's own "none" is kept; a migrated save wears its first
  // Last floor clear's plain stats (input for the future run score). Numbers only.
  if (o.lastRun && typeof o.lastRun === 'object') {
    d.lastRun = {}; for (const k of RUN_KEYS) d.lastRun[k] = num(o.lastRun[k]);
    if (!IDS.includes(d.lastRun.levelId)) d.lastRun = null;
  }
  d.music = validateMusic(o.music, d); // jukebox unlocks (old saves: derived from clears)
  return d;
}

const parse = (raw) => { try { return raw == null ? null : JSON.parse(raw); } catch { return null; } };
const get = (st, k) => { try { return st?.getItem(k) ?? null; } catch { return null; } };

// Old keys from before the blob: fuchou.best (one global best), fuchou.bonusBest, fuchou.blessing.
function migrate(st) {
  const d = defaults();
  const best = num(get(st, 'fuchou.best')); if (best) d.best[IDS[0]] = best;
  d.bonusBest = num(get(st, 'fuchou.bonusBest'));
  d.music = validateMusic(undefined, d);
  const b = get(st, 'fuchou.blessing'); d.blessing = BLESSINGS[b] ? b : null;
  return d;
}

export function loadSave(st, key = SAVE_KEY) {
  const raw = get(st, key);
  if (raw == null) return { data: migrate(st), readOnly: false, from: 'migrate' };
  const p = parse(raw);
  if (p && p.v === SAVE_V) return { data: validate(p), readOnly: false, from: 'save' };
  if (p && Number(p.v) > SAVE_V) return { data: defaults(), readOnly: true, from: 'newer' };
  const bak = parse(get(st, key + '.bak'));
  if (bak && bak.v === SAVE_V) return { data: validate(bak), readOnly: false, from: 'backup' };
  return { data: defaults(), readOnly: false, from: 'defaults' };
}

// ---- pure progress rules
export const isUnlocked = (d, id) => d.unlocked.includes(id);
// The selector's gate: the bonus stage is always open; a level must be built AND unlocked in this save.
export const canPlayLevel = (d, id) => isBonusStage(id) || (!!levelById(id)?.playable && isUnlocked(d, id));
// Clearing a level unlocks the next built level of the campaign. An unbuilt next level is never written to the save
// (Batch 1 wrote id 10 on the L8 clear before L9 existed); validate() derives it from the clear once it is built.
export function clearLevel(d, id) {
  const i = IDS.indexOf(id); if (i < 0) return d;
  const nx = LEVELS[i + 1]?.built ? IDS[i + 1] : null;
  if (nx != null && !d.unlocked.includes(nx)) d.unlocked = IDS.filter(x => d.unlocked.includes(x) || x === nx);
  d.highest = Math.max(...d.unlocked.map(x => IDS.indexOf(x) + 1)); // never ahead of what is unlocked
  return d;
}
// "Continue": the highest unlocked level that is built.
export function recordGrade(d, id, grade) {
  if (!IDS.includes(Number(id)) || !GRADES.includes(grade)) return d.bestGrade?.[id] || null;
  if (!d.bestGrade || typeof d.bestGrade !== 'object') d.bestGrade = {};
  d.bestGrade[id] = betterGrade(d.bestGrade[id], grade);
  return d.bestGrade[id];
}
export function continueLevel(d) {
  const ok = LEVELS.filter(L => L.playable && d.unlocked.includes(L.id));
  return (ok[ok.length - 1] || LEVELS[0]).id;
}

export class Save {
  // key: QA runs (?qa=1) pass a namespaced key so test warps never touch the player's real progress.
  constructor(storage = globalThis.localStorage, key = SAVE_KEY) {
    this.st = storage; this.key = key; this.bak = key + '.bak';
    const r = loadSave(storage, key); this.data = r.data; this.readOnly = r.readOnly; this.from = r.from;
  }
  // Writes never throw (private mode, quota): the in-memory copy stays the truth for this session.
  write() {
    if (this.readOnly || !this.st) return false;
    try {
      const prev = this.st.getItem(this.key);
      if (prev && parse(prev)?.v === SAVE_V) this.st.setItem(this.bak, prev);
      this.st.setItem(this.key, JSON.stringify(validate(this.data)));
      return true;
    } catch { return false; }
  }
}
