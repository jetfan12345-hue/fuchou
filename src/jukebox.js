// Jukebox track list + unlock rules. Pure data + pure functions (no DOM, no audio).
// A level track unlocks once that floor has been started; a boss track once that boss has been reached (boss intro).
// Progress lives in the save blob (music: { floors, bosses }). Saves from before the jukebox are derived once:
// a cleared level (a best score, or the next level unlocked) counts as its floor and its boss reached.
import { LEVELS, BONUS_STAGE } from './config.js';

const IDS = LEVELS.map(L => L.id);

// file = Mogul loop id in assets/audio/music (the loop the game plays for that slot by default; test/jukebox.test.js
// checks it against FLOORS + MUSIC_MAP). floors / bosses = stage ids that unlock it (any one is enough).
// Names come from LEVELS so a track label can never drift from the level selector.
const lv = (n, file) => { const L = LEVELS[n - 1]; return { id: 'l' + n, name: L.name, file, floors: [L.id], stage: L.id }; };
const bs = (n, file) => { const L = LEVELS[n - 1]; return { id: 'b' + n, name: L.boss, file, bosses: [L.id], stage: L.id }; };
export const TRACKS = [
  { id: 'menu', name: 'Menu Theme', file: 'menu_loop_ace_chant', always: true },
  lv(1, 'ace_l01_pagoda_bridge_funk'), bs(1, 'boss_loop_ace_monk'),
  lv(2, 'fight_loop_ace_monk'), bs(2, 'ace_boss02_bamboo_twins'),
  lv(3, 'ace_l03_opera_stage_funk'), bs(3, 'ace_boss03_lady_jade_pipa'),
  { id: 'bonus', name: 'Tea House Smash', file: 'ace_bonus_tea_house_smash', floors: [BONUS_STAGE] },
  lv(4, 'loop_04_fuchou_epic_chant'), bs(4, 'ace_boss04_thousand_blades'),
  lv(5, 'ace_l05_lantern_alley_jade_funk'), bs(5, 'ace_boss05_lantern_fang_monk'),
  lv(6, 'ace_l06_sunken_lotus_dragon_groove'), bs(6, 'ace_boss06_crane_leg_wei_monk'),
  lv(7, 'ace_l07_ink_scroll_iron_strut'), bs(7, 'ace_boss07_brushmaster_mo_monk'),
  lv(8, 'ace_l08_bell_foundry_tiger_chase'), bs(8, 'ace_boss08_iron_bell_general_monk'),
  lv(9, 'ace_l09_storm_cliff_funk'), bs(9, 'ace_boss09_gale_fist_twins_monk'),
  lv(10, 'ace_l10_vermilion_vault_funk'), bs(10, 'ace_boss10_warden_red_seal_monk'),
  lv(11, 'ace_l11_midnight_roofs_funk'), bs(11, 'ace_boss11_thousand_scars_monk'),
  lv(12, 'ace_l12_summit_funk'), bs(12, 'ace_boss12_lord_black_ink_monk'),
  // alternates from Mogul's bank: always listed and playable
  { id: 'alt_menu', name: 'Menu Alt: Lively Funk', file: 'ace_menu_alt_lively_funk', always: true, alt: true },
  { id: 'alt_b1', name: 'Boss Alt: Crimson Fury', file: 'ace_boss_opt1_crimson_fury', always: true, alt: true },
  { id: 'alt_b1m', name: 'Boss Alt: Crimson Fury (Chant)', file: 'ace_boss_opt1_crimson_fury_monk', always: true, alt: true },
  { id: 'alt_b2', name: 'Boss Alt: Shogun Funk', file: 'ace_boss_opt2_shogun_funk', always: true, alt: true },
  { id: 'alt_b2m', name: 'Boss Alt: Shogun Funk (Chant)', file: 'ace_boss_opt2_shogun_funk_monk', always: true, alt: true },
  { id: 'alt_b1_zhu', name: 'Boss Alt: Iron Wok Funk', file: 'ace_boss01_iron_wok_zhu', always: true, alt: true },
  { id: 'alt_l2', name: 'Stage Alt: Bamboo Tea Funk', file: 'ace_l02_bamboo_tea_funk', always: true, alt: true },
  { id: 'alt_l4', name: 'Stage Alt: Iron Blossom Funk', file: 'ace_l04_iron_blossom_funk', always: true, alt: true },
  { id: 'cls_fight', name: 'Classic: Pagoda Chant Fight', file: 'fight_loop_ace_chant', always: true, alt: true },
  { id: 'cls_boss', name: 'Classic: Pagoda Chant Boss', file: 'boss_loop_ace_chant', always: true, alt: true },
]
// Shown in the MUSIC tab: the menu, the bonus stage, tracks of levels a player can reach, and the 5 alternates.
export const trackVisible = (t) => !t.stage || !!LEVELS.find(L => L.id === t.stage)?.playable;
export const jukeboxTracks = () => TRACKS.filter(trackVisible);

const ids = (v, ok) => [...new Set((Array.isArray(v) ? v : []).map(Number))].filter(id => ok.includes(id));

// Schema-check the saved music progress; an old save (no music field) is derived from what it cleared.
export function validateMusic(o, d) {
  if (o && typeof o === 'object' && !Array.isArray(o)) return { floors: ids(o.floors, IDS.concat(BONUS_STAGE)), bosses: ids(o.bosses, IDS) };
  const cleared = IDS.filter((id, i) => (d.best[id] || 0) > 0 || d.unlocked.includes(IDS[i + 1]));
  if (d.lastRun && IDS.includes(d.lastRun.levelId) && !cleared.includes(d.lastRun.levelId)) cleared.push(d.lastRun.levelId);
  return { floors: [...cleared, ...(d.bonusBest > 0 ? [BONUS_STAGE] : [])], bosses: [...cleared] };
}

export function reachFloor(d, id) {
  if (id !== BONUS_STAGE && !IDS.includes(id)) return false;
  if (d.music.floors.includes(id)) return false;
  d.music.floors.push(id); return true;
}
export function reachBoss(d, id) {
  if (!IDS.includes(id) || d.music.bosses.includes(id)) return false;
  d.music.bosses.push(id); return true;
}

// Don (Dec 17, 2026): every MUSIC tab track is unlocked and playable from a fresh save. Save progress is still
// recorded (music.floors / bosses) so fuchou.progress.v1 stays compatible, but it no longer gates the jukebox.
export function trackUnlocked(d, t) { return !!t; }
export const unlockedTracks = (d) => TRACKS.filter(t => trackUnlocked(d, t));
// NEXT: the following unlocked, listed track after `id`, wrapping around.
export function nextTrack(d, id) {
  const open = unlockedTracks(d).filter(trackVisible), i = open.findIndex(t => t.id === id);
  return open.length ? open[(i + 1) % open.length] : TRACKS[0];
}
