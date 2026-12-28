import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { BANK, VOICE_BEDS, LOOP_SAMPLES, MUSIC_MAP, bgmVol, VoiceGate } from '../src/audio/audio.js';
import { TRACKS, jukeboxTracks } from '../src/jukebox.js';
import { FLOORS } from '../src/config.js';

const dir = new URL('../assets/audio/music/', import.meta.url);
const manifest = JSON.parse(readFileSync(new URL('../assets/audio/manifest.json', import.meta.url)));
const LEVEL_IDS = [1, 2, 3, 5, 6, 7, 8, 9, 10, 11, 12, 13];

test('music bank: 36 tracks, each shipped as .mp3 and .ogg, listed in the manifest, no wav / private preview', () => {
  assert.equal(BANK.length, 36);
  for (const id of BANK) {
    assert.ok(existsSync(new URL(id + '.mp3', dir)), id + '.mp3');
    assert.ok(existsSync(new URL(id + '.ogg', dir)), id + '.ogg');
    assert.ok(manifest.music.includes(id) && manifest.musicOgg.includes(id), id + ' in manifest');
  }
  const files = readdirSync(dir);
  assert.equal(files.filter(f => /\.wav$/i.test(f)).length, 0);
  assert.ok(!files.some(f => /preview/i.test(f)));
  assert.equal(files.length, 36 * 2 + 4, '72 bank files + 4 stingers');
});

test('26 primary slots map to 26 distinct tracks; every stage and boss plays its own', () => {
  const primary = ['bgm_menu', ...LEVEL_IDS.map((_, i) => 'bgm_l' + (i + 1)), 'bgm_bonus', ...LEVEL_IDS.map((_, i) => 'bgm_b' + (i + 1))];
  assert.equal(primary.length, 26);
  const tracks = primary.map(s => MUSIC_MAP[s]);
  assert.equal(new Set(tracks).size, 26);
  assert.equal(MUSIC_MAP.bgm_menu, 'menu_loop_ace_chant');
  LEVEL_IDS.forEach((id, i) => {
    const n = String(i + 1).padStart(2, '0');
    assert.equal(FLOORS[id].bgm, 'bgm_l' + (i + 1));
    assert.equal(FLOORS[id].bossBgm, 'bgm_b' + (i + 1));
    if (i === 1) assert.equal(MUSIC_MAP[FLOORS[id].bgm], 'fight_loop_ace_monk', 'L2 restored monk chant');
    else if (i === 3) assert.equal(MUSIC_MAP[FLOORS[id].bgm], 'loop_04_fuchou_epic_chant', 'L4 restored epic chant');
    else assert.ok(MUSIC_MAP[FLOORS[id].bgm].startsWith('ace_l' + n + '_'), 'L' + (i + 1));
    if (i === 0) assert.equal(MUSIC_MAP[FLOORS[id].bossBgm], 'boss_loop_ace_monk', 'B1 restored monk chant');
    else assert.ok(MUSIC_MAP[FLOORS[id].bossBgm].startsWith('ace_boss' + n + '_'), 'B' + (i + 1));
  });
  assert.equal(MUSIC_MAP[FLOORS[4].bgm], 'ace_bonus_tea_house_smash');
  assert.equal(MUSIC_MAP.bgm_l12, 'ace_l12_summit_funk'); assert.equal(MUSIC_MAP.bgm_b12, 'ace_boss12_lord_black_ink_monk');
});

test('VOICE_BEDS: all 11 chant tracks registered, no instrumental bed; a kiai never plays over a chant bed', () => {
  const want = ['menu_loop_ace_chant', 'ace_boss05_lantern_fang_monk', 'ace_boss06_crane_leg_wei_monk', 'ace_boss07_brushmaster_mo_monk',
    'ace_boss08_iron_bell_general_monk', 'ace_boss09_gale_fist_twins_monk', 'ace_boss10_warden_red_seal_monk', 'ace_boss11_thousand_scars_monk',
    'ace_boss12_lord_black_ink_monk', 'ace_boss_opt1_crimson_fury_monk', 'ace_boss_opt2_shogun_funk_monk'];
  assert.equal(VOICE_BEDS.size, 16);
  for (const id of want) assert.ok(VOICE_BEDS.has(id), id);
  for (const id of VOICE_BEDS) assert.ok(BANK.includes(id), id + ' is in the bank');
  for (const id of ['ace_boss01_iron_wok_zhu', 'ace_boss_opt1_crimson_fury', 'ace_l01_pagoda_bridge_funk']) assert.ok(!VOICE_BEDS.has(id));
  const g = new VoiceGate(); g.setChant(0, true);
  assert.equal(g.request('sfx_kiai', 3, 0.25), false, 'kiai suppressed over a full chant bed');
  const h = new VoiceGate();
  assert.equal(h.request('sfx_kiai', 3, 0.25), true, 'no chant bed: kiai plays');
});

test('loop sample counts match MANIFEST.md for all 36 tracks', () => {
  const want = {
    menu_loop_ace_chant: 1920000, ace_l01_pagoda_bridge_funk: 2245044, ace_l02_bamboo_tea_funk: 2011748, ace_l03_opera_stage_funk: 2266229,
    ace_l04_iron_blossom_funk: 2215725, ace_l05_lantern_alley_jade_funk: 2043871, ace_l06_sunken_lotus_dragon_groove: 2266229,
    ace_l07_ink_scroll_iron_strut: 1732070, ace_l08_bell_foundry_tiger_chase: 1621333, ace_l09_storm_cliff_funk: 1728173,
    ace_l10_vermilion_vault_funk: 2269435, ace_l11_midnight_roofs_funk: 1450667, ace_l12_summit_funk: 2304000, ace_bonus_tea_house_smash: 2267717,
    ace_boss01_iron_wok_zhu: 1996534, ace_boss02_bamboo_twins: 2243864, ace_boss03_lady_jade_pipa: 1496104, ace_boss04_thousand_blades: 2304000,
    ace_boss05_lantern_fang_monk: 1459006, ace_boss06_crane_leg_wei_monk: 2150400, ace_boss07_brushmaster_mo_monk: 2243864,
    ace_boss08_iron_bell_general_monk: 1512378, ace_boss09_gale_fist_twins_monk: 1517882, ace_boss10_warden_red_seal_monk: 1493333,
    ace_boss11_thousand_scars_monk: 1457859, ace_boss12_lord_black_ink_monk: 1885091, ace_menu_alt_lively_funk: 2112352,
    ace_boss_opt1_crimson_fury: 1612800, ace_boss_opt1_crimson_fury_monk: 1612800, ace_boss_opt2_shogun_funk: 2274360, ace_boss_opt2_shogun_funk_monk: 2274360,
    boss_loop_ace_monk: 1920000, fight_loop_ace_monk: 1920000, loop_04_fuchou_epic_chant: 2304000, fight_loop_ace_chant: 1920000, boss_loop_ace_chant: 1920000,
  };
  assert.deepEqual(LOOP_SAMPLES, want);
  assert.deepEqual(Object.keys(LOOP_SAMPLES).sort(), [...BANK].sort());
});

test('BGM gain: 0.40 on late bosses B9-B12, 0.45 elsewhere', () => {
  for (const n of ['09', '10', '11', '12']) assert.equal(bgmVol(BANK.find(id => id.startsWith('ace_boss' + n + '_'))), 0.40);
  for (const id of BANK.filter(id => !/^ace_boss(09|10|11|12)_/.test(id))) assert.equal(bgmVol(id), 0.45, id);
});

test('jukebox exposes the full bank: 36 distinct tracks, menu chant first', () => {
  const shown = jukeboxTracks();
  assert.equal(shown.length, 36);
  assert.deepEqual([...shown.map(t => t.file)].sort(), [...BANK].sort());
  assert.equal(TRACKS[0].file, 'menu_loop_ace_chant');
  assert.equal(shown.filter(t => t.alt).length, 10);
});

test('fresh save: all 36 MUSIC tab tracks are unlocked and carry real names (no ???)', async () => {
  const { trackUnlocked, jukeboxTracks } = await import('../src/jukebox.js');
  const { defaults } = await import('../src/save.js');
  const d = defaults();
  const shown = jukeboxTracks();
  assert.equal(shown.length, 36);
  for (const t of shown) { assert.equal(trackUnlocked(d, t), true, t.id); assert.ok(t.name && !t.name.includes('???'), t.id); }
  const src = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
  assert.ok(!src.includes("'???'"), 'MUSIC tab never renders ???');
});
