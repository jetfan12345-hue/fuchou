# Audio drop-in slots

`src/audio/audio.js` maps each named slot to a file in this folder. On first user gesture the game
reads `manifest.json`, fetches **only the files listed there** (so a missing file never 404s), and
decodes them with `decodeAudioData`. Any slot whose file is missing, fails to fetch, or fails to
decode falls back to a small procedural WebAudio synth, so the game is never silent and never errors.

After adding/removing files run `npm run audio:scan` to rebuild `manifest.json`.

| Slot | File (pack v2, Asian-forward mix 2026-12-03) | Used for | Notes |
|---|---|---|---|
| `bgm_bridge` | `loop_01_iron_clutch.ogg` | Bridge + gatehouse waves | 160 BPM, 48 s, `loop = true` |
| `bgm_boss` | `loop_02_ink_and_thunder.ogg` | Iron Wok Zhu fight | 128 BPM, 60 s, `loop = true` |
| `bgm_frenzy` | `loop_03_five_finger_frenzy.ogg` | Zhu under 35% HP | 144 BPM, 60 s, `loop = true` |
| `bgm_floor2` | `loop_04_fuchou_epic_chant.ogg` (fallback `loop_02_ink_and_thunder.ogg`) | Floor 2 waves + Needle Twins overdrive (rolls straight through) | 120 BPM, 48 s, `loop = true`. **Carries a sung chant = a voice**, see below |
| `bgm_floor3` | `loop_02_ink_and_thunder.ogg` | Floor 3 waves + Lady Jade Pipa phase 1 (rolls straight through); her phase 2 (curtain slash) switches to `bgm_frenzy` (`loop_03_five_finger_frenzy.ogg`) | reuses Loop 02, no new file |
| `bgm_funk_l5_l6` | none (v2 MP3 `lvl05_06_lantern_lotus`) | Levels 5-6 waves (Lantern Alley, Lotus Courtyard) | Mogul v2 funk pack; sequencer fallback |
| `bgm_funk_l7_l8` | none (v2 MP3 `lvl07_08_ink_foundry`) | Levels 7-8 waves (Scroll Hall, Bell-Tower Foundry) | Mogul v2 funk pack; sequencer fallback |
| `bgm_funk_boss_a` | none (v2 MP3 `boss_a_fang_crane`) | Shadow Lantern Fang + Crane-Leg Wei (monk chant voice bed) | Mogul v2 funk pack |
| `bgm_funk_boss_b` | none (v2 MP3 `boss_b_ink_bell`) | Brushmaster Shen + Iron Bell General (monk chant voice bed) | Mogul v2 funk pack |
| `sfx_punch` | `sfx_punch_light.ogg` | Punch connect | |
| `sfx_kick` | `sfx_kick.ogg` | Kick / air kick / bowl connect | ±2 st jitter |
| `sfx_dropkick` | `sfx_punch_heavy.ogg` | Drop-kick connect | ±3 st jitter |
| `sfx_clutch` | `sfx_clutch_counter.ogg` | CLUTCH counter, on the freeze frame | ducks BGM −9 dB for 1600 ms |
| `sfx_gong` | `sfx_temple_gong.ogg` | Temple bell gong stun | ducks −6 dB / 2.1 s |
| `sfx_shoji` | `sfx_grab_throw.ogg` | Shoji screen shatter | |
| `sfx_wok_deflect` | `sfx_block.ogg` | Wok clutched back / wok hits Zhu | |
| `sfx_boss_ko` | `sfx_boss_stab_2.ogg` | Chop-stamp KO | ducks −9 dB / 1.2 s |
| `sfx_rude` | `sfx_boss_stab_1.ogg` | RUDE! +500 taunt interrupt | ducks −9 dB / 0.9 s |
| `sfx_whoosh` | `sfx_whoosh.ogg` | Swings, wok throw, oil wave | |
| `sfx_kiai` / `sfx_kiai_2` | `sfx_kiai_1.ogg` / `sfx_kiai_2.ogg` | Drop-kick shout (50%) | one voice at a time |
| `sfx_wave_clear` | `sfx_wave_clear.ogg` | Wave cleared, Floor clear | ducks −8 dB / 2.0 s |
| `sfx_blade_hi`, `sfx_blade_lo` | (procedural only) | Floor 5 blade telegraphs: high steel whistle + chime (duck) / low scrape + thrum (jump) | add a file + slot to override |
| `sfx_hurt`, `sfx_flash`, `sfx_voice` | (procedural only) | Player hurt, wind-up tick, boss dub lip-flap blips (Zhu, Twins) | add a file + slot to override |
| `sfx_meilan` | (procedural only) | Mei-Lan's balcony line on Floor 2 (higher dub blips, ~2.4 s) | voice priority 3 |

## One voice at a time (incl. Loop 04's chant)

`VoiceGate` lets only one voice cue sound at once (kiai < dub blips < RUDE / boss KO / Mei-Lan).
Loop 04's chant counts as a voice. `loop_04_chant_windows.json` lists its chant phrases (derived from
the audio pack's `midi/loop_04_full_{aah,ooh}.mid`, mod-48 s tail wrap, +0.30 s choir release; they cover ~95 %
of the loop). While Loop 04 is the bed:
- a **kiai** only plays if it fits wholly inside a chant gap (so in practice it is skipped);
- every **higher-priority voice cue** ducks the bed by −26 dB (30 ms down, 300 ms release) for its whole
  length, so the dub line / stab is the only voice heard. Covered by `test/chant.test.js`.

To swap a sound: drop an `.ogg` with the filename above (or edit the `file` in `SLOTS`), make its MP3 twin
(`ffmpeg -i x.ogg -codec:a libmp3lame -b:a 128k x.mp3`), run `npm run audio:scan`, reload. No WAVs in the web build.
iOS Safari cannot decode Ogg Vorbis, so wherever the browser says it cannot play Vorbis the loader fetches the `.mp3`
twin (listed under `mp3` in the manifest). Each browser fetches one format only.

| Slot | File | Used for | Notes |
|---|---|---|---|
| `bgm_menu` | (none: Mogul `menu_loop_ace_chant` only) | Title card after the first tap | `quiet`: no synth bed when the file is missing |

## Mogul's 1970s dubbed kung fu pack (MP3 drop-in)

Copy files to `assets/audio/sfx/<id>.mp3` and `assets/audio/music/<id>.mp3`, then run `npm run audio:scan`.
The scan writes the ids it finds into `manifest.json` (`"sfx": [...]`, `"music": [...]`). Only listed ids are fetched,
so a partial drop never 404s. A cue with no file plays the built-in kung fu synth (`KF` in `src/audio/audio.js`).
Every hit gets ±7% pitch and ±8% gain, plus up to +12% pitch and +18% gain as the combo climbs.

| Cue (`audio.cue`) | Mogul file ids (random pick) | Game event |
|---|---|---|
| `whoosh_light` | `sfx_whoosh_light` | punch / high punch swing |
| `whoosh_kick` | `sfx_whoosh_kick` | kick swing |
| `whoosh_heavy` | `sfx_whoosh_heavy` | P+K flying drop kick launch |
| `flying` | `sfx_kick_flying` | Bruce Lee flying side kick (stick up-diagonal / J+K) |
| `sweep_whoosh` | `sfx_sweep_whoosh` | foot sweep swing |
| `punch` | `sfx_punch_light_1`, `sfx_punch_light_2` | punch connects |
| `punch_heavy` | `sfx_punch_heavy_1`, `sfx_punch_heavy_2` | rising high punch connects; layered on drop kick hits |
| `kick` | `sfx_kick_snap` | kick / bowled goon connects |
| `kick_heavy` | `sfx_kick_heavy` | flying side kick / drop kick connects |
| `sweep_hit` | `sfx_sweep_hit` | foot sweep trips a goon |
| `block` | `sfx_block_1`, `sfx_block_2` | wok / note / blade deflects, too-early clack |
| `parry` | `sfx_parry` | CLUTCH counter (falls back to `sfx_clutch`) |
| `hurt` | `sfx_player_hurt` | Shen takes a hit (falls back to `sfx_hurt`) |
| `tank_hit` | `sfx_tank_hit` | any hit on a boss (layered under the hit) |
| `ko` | `sfx_ko_impact` | goon KO |
| `gong_ko` | `sfx_gong_ko` | boss KO (falls back to `sfx_boss_ko`) |
| `gong_start` | `sfx_gong_start` | floor start |
| `stick_swing`, `stick_hit` | `sfx_stick_swing`, `sfx_stick_hit` | reserved for staff weapons (wired, not triggered yet) |

| Music id | Plays as |
|---|---|
| `menu_loop_ace_chant` | `bgm_menu` (title) |
| `fight_loop_ace_monk` | `bgm_bridge` (Floor 1 waves) |
| `boss_loop_ace_monk` | `bgm_boss` |
| `fight_loop_ace_hybrid` | `bgm_floor2`, `bgm_floor3` (Floor 2 chant gating switches off while it plays) |
| `boss_loop_ace_hybrid` | `bgm_frenzy` |
| `stinger_win_ace` | floor clear (else `sfx_wave_clear`) |
| `stinger_lose_ace` | death card |
| `lvl05_06_lantern_lotus` / `lvl07_08_ink_foundry` | `bgm_funk_l5_l6` / `bgm_funk_l7_l8` (40 s, 1920000 samples @48 kHz) |
| `boss_a_fang_crane` / `boss_b_ink_bell` | `bgm_funk_boss_a` (38.4 s, 1843200) / `bgm_funk_boss_b` (36 s, 1728000); loopEnd = samples / 48000 |
| `stinger_win_funk` / `stinger_lose_funk` | Levels 5-8 clear / death card (FLOORS funk: true) |

## iOS Safari

Sound unlocks on the first tap. `unlock()` runs synchronously inside every gesture (touchstart, touchend, pointerdown,
pointerup, mousedown, click, keydown), calls `resume()`, plays a 1-sample silent buffer, and sets
`navigator.audioSession.type = 'playback'` (iOS 17+) so the hardware Silent switch does not mute the game. iOS < 17 gets a
looping silent `<audio>` element instead. `visibilitychange` / `pageshow` / `focus` re-resume after an app switch, and the
gesture listeners stay on, so the next tap brings sound back after a call or Siri.

## Final music pass (Mogul high-energy bank)

Every stage and boss now has its own loop from Mogul's bank in `music/` (`.mp3` + `.ogg`, lazy-loaded on demand).
Slots: `bgm_menu` (menu_loop_ace_chant), `bgm_l1`..`bgm_l12`, `bgm_bonus` (ace_bonus_tea_house_smash), `bgm_b1`..`bgm_b12`.
Loops use the exact 48 kHz sample counts from the bank manifest (`loopStart = 0`, `loopEnd = samples / 48000`, clamped to the decoded buffer).
BGM gain is 0.45, and 0.40 on bosses B9-B12. The 11 chant beds are in `VOICE_BEDS` (One-Voice Rule).
Legacy `loop_0*` beds and the older Mogul loops were removed; SFX and the win/lose stingers are unchanged.

Slot list: `bgm_menu`, `bgm_l1`, `bgm_l2`, `bgm_l3`, `bgm_l4`, `bgm_l5`, `bgm_l6`, `bgm_l7`, `bgm_l8`, `bgm_l9`, `bgm_l10`, `bgm_l11`, `bgm_l12`, `bgm_bonus`, `bgm_b1`, `bgm_b2`, `bgm_b3`, `bgm_b4`, `bgm_b5`, `bgm_b6`, `bgm_b7`, `bgm_b8`, `bgm_b9`, `bgm_b10`, `bgm_b11`, `bgm_b12`
