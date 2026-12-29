// Shared tuning for the Floor 1 slice. Sim units: 1 unit ~ 1 logical px, 60 Hz frames.
export const INK = {
  paper: '#F3EBD8', clear: '#E4D9C0', pale: '#C4B49A', heavy: '#6B5E52',
  thick: '#3A342F', charred: '#161310', verm: '#C5261A', vermOnBlack: '#E24A2A',
  // Story-only accent: Mei-Lan's jade ribbon + the faint green-ink bamboo tint on Floor 2. Never used for UI or hit cues.
  jade: '#4F7A66', jadeWash: '#AFC2B0',
  gold: '#C9962B', goldDeep: '#8A6418', // gold coins / ingots only (pickups + the HUD chip)
};

export const VIEW = { h: 540, wMin: 720, wMax: 1180, ground: 76 }; // ground = px from bottom of view

export const CFG = {
  gravity: 0.62,
  worldLen: 3600,
  player: { hp: 8, speed: 4.3, jumpV: 12.5, startX: 160, bossStartX: 2760 },
  shojiXs: [1700, 2620],
  bell: { x: 2250, yLo: 70, yHi: 210 },
  bossTrigger: 2800,
  arena: [2700, 3500],
  waves: [
    { name: 'bridge', trigger: 260, lock: [0, 1000],
      caption: 'Strike on the WHITE FLASH = CLUTCH COUNTER',
      spawns: [{ from: 'right', delay: 20 }, { from: 'left', delay: 100 }] },
    { name: 'shoji', trigger: 1180, lock: [1060, 1680],
      caption: 'PUNCH + KICK together = FLYING DROP KICK. Send them through the shoji!',
      spawns: [{ from: 'leap', dx: 240, delay: 10 }, { from: 'left', delay: 70 }, { from: 'right', delay: 170 }] },
    { name: 'bell', trigger: 1960, lock: [1760, 2600],
      caption: 'Drop-kick a goon into the TEMPLE BELL!',
      spawns: [{ from: 'right', delay: 10 }, { from: 'leap', dx: -200, delay: 40 },
               { from: 'right', delay: 120 }, { from: 'left', delay: 190 }] },
  ],
};

// Floor 2 - Bamboo Courtyard & Boiling Tea Hall.
export const CFG2 = {
  worldLen: 3800,
  player: { startX: 160, bossStartX: 3170 },
  shojiXs: [], bell: null, lanterns: [], arenaLanterns: [], curtain: false,
  cauldrons: [760, 2700],
  scaffolds: [{ x: 1460, h: 250 }, { x: 1700, h: 250 }, { x: 2420, h: 240 }],
  meilan: { trigger: 3000, balconyX: 3160 },
  bossTrigger: 3150,
  arena: [3050, 3760],
  waves: [
    { name: 'courtyard', trigger: 300, lock: [0, 1120],
      caption: 'Drop-kick a goon into the BOILING CAULDRON!',
      spawns: [{ from: 'right', delay: 20 }, { from: 'left', delay: 90 }, { from: 'right', delay: 180 }] },
    { name: 'scaffold', trigger: 1240, lock: [1180, 2120],
      caption: 'KICK a bamboo SCAFFOLD - topple it onto them!',
      spawns: [{ from: 'right', delay: 10 }, { from: 'right', delay: 40 }, { from: 'leap', dx: 520, delay: 90 }, { from: 'left', delay: 200 }] },
    { name: 'teahall', trigger: 2260, lock: [2200, 2960],
      caption: 'Tea-hall ambush! Use the whole room.',
      spawns: [{ from: 'right', delay: 10 }, { from: 'leap', dx: 260, delay: 50 }, { from: 'left', delay: 110 },
               { from: 'right', delay: 170 }, { from: 'leap', dx: -240, delay: 240 }] },
  ],
};

// Floor 3 - Crimson Opera Stage. Lacquered banquet theatre, rain at the open windows, paper stage lanterns
// hung just above head height (a JUMP KICK or drop-kicked goon knocks one down onto whoever stands under it).
// The arena lanterns hang higher: only CLUTCH-countering Lady Jade Pipa's power chord shatters them.
export const CFG3 = {
  worldLen: 3700,
  player: { startX: 160, bossStartX: 2980 },
  shojiXs: [], bell: null, cauldrons: [], scaffolds: [], meilan: null,
  lanterns: [640, 940, 1560, 1900, 2420, 2700],
  arenaLanterns: [3120, 3300, 3480],
  curtain: true,
  bossTrigger: 3000,
  arena: [2880, 3660],
  waves: [
    { name: 'foyer', trigger: 300, lock: [0, 1180],
      caption: 'JUMP + KICK a hanging LANTERN down onto them!',
      spawns: [{ from: 'right', delay: 20 }, { from: 'left', delay: 90 }, { from: 'right', delay: 170 }] },
    { name: 'banquet', trigger: 1320, lock: [1260, 2160],
      caption: 'Banquet ambush! Drop-kick them into the lanterns.',
      spawns: [{ from: 'right', delay: 10 }, { from: 'leap', dx: 300, delay: 50 }, { from: 'left', delay: 120 }, { from: 'right', delay: 200 }] },
    { name: 'wings', trigger: 2300, lock: [2240, 2860],
      caption: 'Backstage in the rain. Answer every white flash.',
      spawns: [{ from: 'right', delay: 10 }, { from: 'leap', dx: -220, delay: 60 }, { from: 'right', delay: 120 },
               { from: 'left', delay: 180 }, { from: 'leap', dx: 240, delay: 250 }] },
  ],
};

// Floor 5 - Iron Blossom Spire. A windswept armory roof where flying weapons streak along two lanes:
// HIGH blades (head height, vermilion ribbon) = DUCK under them; LOW blades (ankle height, ground sparks) = JUMP.
// A rare WHITE blade can be CLUTCH-deflected back. Wave 2 is the Flying-Weaponry Gauntlet. Boss: Master Thousand-Blades.
// volleys: { at: wave frame, lane: 'high' | 'low', side: +1 from the right / -1 from the left, white }
const V = (at, lane, side = 1, white = false, look = null) => ({ at, lane, side, white, look }); // look: projectile art (blades by default)
export const CFG5 = {
  worldLen: 3700,
  player: { startX: 160, bossStartX: 2980 },
  shojiXs: [], bell: null, cauldrons: [], scaffolds: [], meilan: null, lanterns: [], arenaLanterns: [], curtain: false,
  bossTrigger: 3000,
  arena: [2880, 3660],
  waves: [
    { name: 'armory', trigger: 300, lock: [0, 1180],
      caption: 'RED blade HIGH = DUCK (↓) · SPARKS LOW = JUMP',
      spawns: [{ from: 'right', delay: 200 }, { from: 'left', delay: 280 }],
      volleys: [V(30, 'high'), V(130, 'low'), V(230, 'high', -1)] },
    { name: 'gauntlet', trigger: 1320, lock: [1260, 2160],
      caption: 'THE GAUNTLET! Duck the red, jump the sparks, CLUTCH the WHITE blade.',
      spawns: [{ from: 'right', delay: 640 }, { from: 'leap', dx: -240, delay: 700 }],
      volleys: [V(30, 'high'), V(95, 'low'), V(160, 'high'), V(225, 'low'), V(290, 'high', 1, true),
                V(360, 'low', -1), V(410, 'high', -1), V(460, 'low'), V(510, 'high'), V(570, 'high', 1, true)] },
    { name: 'eaves', trigger: 2300, lock: [2240, 2860],
      caption: 'Under the pagoda eaves. Read every blade.',
      spawns: [{ from: 'right', delay: 10 }, { from: 'leap', dx: -220, delay: 60 }, { from: 'right', delay: 160 }],
      volleys: [V(110, 'low', -1), V(230, 'high'), V(330, 'low')] },
  ],
};

// Levels 5-8 (stage ids 6-9) share one floor shape: three goon waves on the way up, then a duel arena (sim/duel.js).
const DUEL_FLOOR = { worldLen: 3700, player: { startX: 160, bossStartX: 2980 }, shojiXs: [], bell: null, cauldrons: [], scaffolds: [],
  meilan: null, lanterns: [], arenaLanterns: [], curtain: false, bossTrigger: 3000, arena: [2880, 3660] };
const LOCKS = [[0, 1180], [1260, 2160], [2240, 2860]], TRIG = [300, 1320, 2300];
const W = (i, name, caption, spawns, volleys) => ({ name, trigger: TRIG[i], lock: LOCKS[i], caption, spawns, ...(volleys ? { volleys } : {}) });
const R = (delay, x = {}) => ({ from: 'right', delay, ...x }), Lf = (delay, x = {}) => ({ from: 'left', delay, ...x });
const LP = (dx, delay, x = {}) => ({ from: 'leap', dx, delay, ...x });
// L5 Lantern Alley Ambush: night rain, swaying lanterns to punch down, ambushers dropping off the roofs.
export const CFG6 = { ...DUEL_FLOOR, lanterns: [640, 1560, 1900, 2420],
  waves: [
    W(0, 'alley', 'Night rain in Lantern Alley. Punch a lantern down onto them!', [R(20), Lf(90), LP(-200, 160)]),
    W(1, 'ambush', 'AMBUSH! They drop off the roofs. Duck the high lantern, jump the low one.',
      [LP(220, 30), LP(-220, 70), R(200), LP(180, 300)], [V(120, 'high', 1, false, 'lantern'), V(250, 'low', -1, false, 'lantern')]),
    W(2, 'gate', 'The alley gate. Shadow Lantern Fang waits in the dark beyond.', [R(10), Lf(40), LP(-200, 120), R(200)]),
  ] };
// L6 Sunken Lotus Courtyard: stone stepping-pillars over ink water, pincers and polearm sweeps along the stones.
export const CFG7 = { ...DUEL_FLOOR, cauldrons: [1100, 2150],
  waves: [
    W(0, 'pillars', 'Sunken Lotus Courtyard. Stone pillars over ink water: hold your ground.', [R(20), Lf(60), R(140)]),
    W(1, 'pond', 'Pincer! Polearm sweeps skim the stones: JUMP them.',
      [Lf(10), R(10), Lf(170), R(230)], [V(90, 'low', 1, false, 'wave'), V(210, 'low', -1, false, 'wave'), V(330, 'low', 1, false, 'wave')]),
    W(2, 'moon gate', 'The moon gate. Crane-Leg Wei stands on one leg, waiting.', [R(10), LP(-220, 60), Lf(100), R(180)]),
  ] };
// L7 Black-Ink Scroll Hall: hanging scrolls, acrobats leaping off the shelves, ink flung from the brush stands.
export const CFG8 = { ...DUEL_FLOOR, lanterns: [720, 1480, 2240],
  waves: [
    W(0, 'stacks', 'The Black-Ink Scroll Hall. Acrobats leap from the shelves!', [LP(200, 20), LP(-200, 80), R(160)]),
    W(1, 'scrolls', 'Ink flies off the scrolls: duck the high, jump the low, CLUTCH the white one back.',
      [LP(220, 40), LP(-220, 120), LP(160, 260)], [V(60, 'high', 1, false, 'ink'), V(160, 'low', -1, false, 'ink'), V(280, 'high', 1, true, 'ink')]),
    W(2, 'gallery', 'The long gallery. Brushmaster Mo is still painting.', [LP(-200, 10), R(40), LP(200, 120), Lf(180)]),
  ] };
// L8 Bell-Tower Foundry: vermilion embers, armored heavies, two-sided pressure under the great bell.
export const CFG9 = { ...DUEL_FLOOR, bell: { x: 1680, yLo: 70, yHi: 210 },
  waves: [
    W(0, 'furnace', 'The Bell-Tower Foundry. The big ones wear iron: knock them down, keep moving.', [R(20, { heavy: true }), Lf(90), R(160)]),
    W(1, 'casting floor', 'Both sides at once! Jump the shockwaves rolling off the anvils.',
      [R(10, { heavy: true }), Lf(10), R(150), Lf(150, { heavy: true })], [V(110, 'low', 1, false, 'wave'), V(260, 'low', -1, false, 'wave')]),
    W(2, 'bell stair', 'Under the great bell. The Iron Bell General is waiting.', [R(10, { heavy: true }), Lf(40, { heavy: true }), LP(-200, 140)]),
  ] };

// L9 Storm-Swept Cliff Walk: driving rain, pincer waves on a narrow ledge, gusts off the cliff (duck high, jump low).
export const CFG10 = { ...DUEL_FLOOR, scaffolds: [{ x: 960, h: 240 }, { x: 2040, h: 240 }],
  waves: [
    W(0, 'cliff path', 'Storm-Swept Cliff Walk. They come from both sides: keep moving.', [Lf(10), R(10), R(130), Lf(190)]),
    W(1, 'gale', 'The gale hits the ledge! Duck the high gusts, jump the low ones.',
      [LP(220, 40), Lf(110), R(230)], [V(70, 'high', 1, false, 'gust'), V(170, 'low', -1, false, 'gust'), V(290, 'high', -1, false, 'gust')]),
    W(2, 'rope bridge', 'The rope bridge. The Gale-Fist Twins block the far end.', [Lf(10), R(10), LP(-200, 90), LP(200, 170)]),
  ] };
// L10 Vermilion Vault Corridor: armored palace guards, seal stamps flung down the corridor (CLUTCH the white ones back).
export const CFG11 = { ...DUEL_FLOOR, scaffolds: [{ x: 1120, h: 240 }, { x: 2180, h: 240 }],
  waves: [
    W(0, 'vault gate', 'The Vermilion Vault. Palace guards in iron: knock them down, keep your feet.', [R(20, { heavy: true }), Lf(80), R(150)]),
    W(1, 'seal hall', 'Seal stamps fly down the hall: duck the high, jump the low, CLUTCH the white one back.',
      [R(10, { heavy: true }), Lf(60), LP(200, 220)], [V(80, 'high', 1, false, 'seal'), V(180, 'low', -1, false, 'seal'), V(300, 'high', 1, true, 'seal')]),
    W(2, 'strong room', 'The strong room. Warden Bronze-Lock guards the stair.', [R(10, { heavy: true }), Lf(30, { heavy: true }), R(120), Lf(170)]),
  ] };
// L11 Midnight Pagoda Roofs: moonlit tiles, a relentless gauntlet of leapers off the eaves.
export const CFG12 = { ...DUEL_FLOOR, lanterns: [680, 1520, 2360],
  waves: [
    W(0, 'eaves', 'Midnight on the pagoda roofs. They leap off every eave.', [LP(220, 10), LP(-220, 50), R(110), LP(180, 170)]),
    W(1, 'ridge', 'Along the ridge! Gusts and leapers at once: duck high, jump low.',
      [LP(-200, 20), R(60, { heavy: true }), LP(220, 140), Lf(220)], [V(100, 'low', 1, false, 'gust'), V(210, 'high', -1, false, 'gust'), V(320, 'low', -1, false, 'gust')]),
    W(2, 'bell roof', 'The last roof. General Thousand-Scars waits under the moon.', [R(10, { heavy: true }), LP(-220, 40), Lf(90), LP(200, 150), R(210)]),
  ] };
// L12 Summit of the Black Pagoda (finale): ink rising off the floor, his best guards, then Lord Black Ink.
export const CFG13 = { ...DUEL_FLOOR, cauldrons: [1080, 2260],
  waves: [
    W(0, 'summit stair', 'The summit of the Black Pagoda. His last guards stand in the ink.', [R(10, { heavy: true }), Lf(40), LP(200, 120)]),
    W(1, 'ink pool', 'Ink flies off the floor: duck the high, jump the low, CLUTCH the white one back.',
      [LP(-220, 30), R(80, { heavy: true }), Lf(160)], [V(60, 'high', 1, false, 'ink'), V(170, 'low', -1, false, 'ink'), V(290, 'high', 1, true, 'ink')]),
    W(2, 'throne', 'The throne room. Lord Black Ink holds the Vermilion Seal. Mei-Lan is chained behind him.', [R(10, { heavy: true }), Lf(10, { heavy: true }), LP(-200, 100)]),
  ] };

export const FLOORS = {
  1: { n: 1, name: 'Misty Pagoda Bridge', boss: 'zhu', bgm: 'bgm_l1', bossBgm: 'bgm_b1',
       worldLen: CFG.worldLen, player: CFG.player, shojiXs: CFG.shojiXs, bell: CFG.bell, cauldrons: [], scaffolds: [],
       lanterns: [], arenaLanterns: [], curtain: false,
       meilan: null, bossTrigger: CFG.bossTrigger, arena: CFG.arena, waves: CFG.waves },
  2: { n: 2, name: 'Bamboo Courtyard & Boiling Tea Hall', boss: 'twins', bgm: 'bgm_l2', bossBgm: 'bgm_b2', ...CFG2 },
  3: { n: 3, name: 'Crimson Opera Stage', boss: 'pipa', bgm: 'bgm_l3', bossBgm: 'bgm_b3', phase2Bgm: 'bgm_b3', ...CFG3 },
  // Bonus stage: one open tea-house pavilion, a 35 s score attack. Not part of the climb (nextFloor skips it).
  4: { n: 4, bonus: true, bonusKey: 'teahouse', name: 'BONUS · TEA HOUSE SMASH', sub: '35s ARCADE', boss: null, bgm: 'bgm_bonus', bossBgm: 'bgm_bonus',
       worldLen: 1700, player: { startX: 850, bossStartX: 850 }, shojiXs: [], bell: { x: 850, yLo: 70, yHi: 210 },
       cauldrons: [], scaffolds: [], lanterns: [300, 560, 1140, 1400], arenaLanterns: [], curtain: false, meilan: null,
       bossTrigger: Infinity, arena: [0, 1700], waves: [] },
  21: { n: 21, bonus: true, bonusKey: 'scrollhall', name: 'BONUS · SCROLL HALL CUT', sub: '35s ARCADE · L7', boss: null, bgm: 'bgm_l7', bossBgm: 'bgm_l7',
       worldLen: 1700, player: { startX: 850, bossStartX: 850 }, shojiXs: [], bell: { x: 850, yLo: 70, yHi: 210 },
       cauldrons: [], scaffolds: [], lanterns: [280, 590, 1110, 1420], arenaLanterns: [], curtain: false, meilan: null,
       bossTrigger: Infinity, arena: [0, 1700], waves: [] },
  22: { n: 22, bonus: true, bonusKey: 'belltower', name: 'BONUS · BELL TOWER ECHO', sub: '35s ARCADE · L10', boss: null, bgm: 'bgm_l8', bossBgm: 'bgm_l8',
       worldLen: 1700, player: { startX: 850, bossStartX: 850 }, shojiXs: [], bell: { x: 850, yLo: 70, yHi: 210 },
       cauldrons: [], scaffolds: [], lanterns: [320, 610, 1090, 1380], arenaLanterns: [], curtain: false, meilan: null,
       bossTrigger: Infinity, arena: [0, 1700], waves: [] },
  5: { n: 5, name: 'Iron Blossom Spire', sub: 'Iron Blossom Spire', bossName: 'MASTER THOUSAND-BLADES', boss: 'master',
       bgm: 'bgm_l4', bossBgm: 'bgm_b4', phase2Bgm: 'bgm_b4', ...CFG5 },
  // Levels 5-8: Mogul's v2 funk pack (funk: true picks the funk stingers too).
  6: { n: 6, name: 'Lantern Alley Ambush', bossName: 'SHADOW LANTERN FANG', boss: 'fang', bgm: 'bgm_l5', bossBgm: 'bgm_b5', funk: true, ...CFG6 },
  7: { n: 7, name: 'Sunken Lotus Courtyard', bossName: 'CRANE-LEG WEI', boss: 'wei', bgm: 'bgm_l6', bossBgm: 'bgm_b6', funk: true, ...CFG7 },
  8: { n: 8, name: 'Black-Ink Scroll Hall', bossName: 'BRUSHMASTER MO', boss: 'shen', bgm: 'bgm_l7', bossBgm: 'bgm_b7', funk: true, ...CFG8 },
  9: { n: 9, name: 'Bell-Tower Foundry', bossName: 'IRON BELL GENERAL', boss: 'bell', bgm: 'bgm_l8', bossBgm: 'bgm_b8', funk: true, ...CFG9 },
  // Levels 9-12: final music pass, each level and boss has its own bank track.
  10: { n: 10, name: 'Storm-Swept Cliff Walk', bossName: 'GALE-FIST TWINS', boss: 'gale', bgm: 'bgm_l9', bossBgm: 'bgm_b9', funk: true, ...CFG10 },
  11: { n: 11, name: 'Vermilion Vault Corridor', bossName: 'WARDEN BRONZE-LOCK', boss: 'warden', bgm: 'bgm_l10', bossBgm: 'bgm_b10', funk: true, ...CFG11 },
  12: { n: 12, name: 'Midnight Pagoda Roofs', bossName: 'GENERAL THOUSAND-SCARS', boss: 'scars', bgm: 'bgm_l11', bossBgm: 'bgm_b11', funk: true, ...CFG12 },
  13: { n: 13, name: 'Summit of the Black Pagoda', bossName: 'LORD BLACK INK', boss: 'blackink', bgm: 'bgm_l12', bossBgm: 'bgm_b12', funk: true, ...CFG13 },
};
// The campaign. One row per level (level number = index + 1). id = the stage key in FLOORS: legacy ids 1, 2, 3, 5 stay
// stable so old URLs (?floor=5) and saves keep working; levels 5-12 hold their planned ids (6-13) until they are built.
// built = a stage config exists (art, waves, boss). playable = built and within MAX_PLAYABLE_LEVEL: everything a player can
// reach (selector, climb, ?level=, continue) reads playable. Raise the cap once a built level has been eyeballed.
export const MAX_PLAYABLE_LEVEL = 12; // Batch 2: the whole climb, L1-L12
export const LEVELS = [
  { id: 1, name: 'Misty Pagoda Bridge', boss: 'Iron Wok Zhu', sub: 'GATEHOUSE STRONGMAN',
    tip: 'Retry from Iron Wok Zhu. Clutch the woks back into his jaw.',
    story: "A torn strip of Mei-Lan's jade ribbon flutters on the stairs, pointing up. She's fighting her way up too." },
  { id: 2, name: 'Bamboo Tea Hall', boss: 'The Bamboo Twins', sub: 'TEA-HALL ASSASSINS',
    tip: 'Retry the Bamboo Twins. Weave the jabs, CLUTCH the final flash.',
    story: 'The Twins drop a key on a jade cord. Mei-Lan is chained higher up, still glaring down the stairwell.' },
  { id: 3, name: 'Crimson Opera Stage', boss: 'Lady Jade Pipa', sub: 'OPERA ASSASSIN',
    tip: 'Retry Lady Jade Pipa. Jump the low notes, stay down for the high ones, CLUTCH her power chord on the flash.',
    story: "Lady Jade Pipa's last chord rings out over the rain. A snapped pipa string points up the stairs." },
  { id: 5, name: 'Iron Blossom Spire', boss: 'Master Thousand-Blades', sub: 'IRON BLOSSOM SPIRE',
    tip: 'Retry Master Thousand-Blades. DUCK the red blades, JUMP the sparks, CLUTCH the white ones and his flash slash.',
    story: 'A thousand blades ring on the deck and fall still. Above the spire, a jade ribbon snaps in the wind: Mei-Lan is still climbing.' },
  { id: 6, name: 'Lantern Alley Ambush', boss: 'Shadow Lantern Fang', sub: 'ALLEY ASSASSIN',
    tip: 'Retry Shadow Lantern Fang. Duck the high lanterns, jump the low ones, CLUTCH his lunge on the flash.',
    story: "Fang's lantern gutters out in the rain. Up the alley, a jade ribbon is tied to a drainpipe: Mei-Lan passed this way." },
  { id: 7, name: 'Sunken Lotus Courtyard', boss: 'Crane-Leg Wei', sub: 'POLEARM CRANE',
    tip: 'Retry Crane-Leg Wei. JUMP the long sweeps, then punish. CLUTCH the high strike on the flash.',
    story: 'Wei topples into the lotus water. A white feather floats to the stair, and footprints lead on toward the scroll hall.' },
  { id: 8, name: 'Black-Ink Scroll Hall', boss: 'Brushmaster Mo', sub: 'SCROLL-HALL CALLIGRAPHER',
    tip: 'Retry Brushmaster Mo. Read the ink lanes, CLUTCH the white ink back, and jump his floor stroke.',
    story: "Mo's brush snaps. One unrolled scroll shows a map of the tower, the top floor circled in fresh ink." },
  { id: 9, name: 'Bell-Tower Foundry', boss: 'Iron Bell General', sub: 'FOUNDRY WARLORD',
    tip: 'Retry the Iron Bell General. Plain hits glance off his armor: CLUTCH his flash or kick the shockwave back to crack it.',
    story: 'The great bell cracks and rings out over the city. Somewhere above, Mei-Lan answers with a shout. Higher still.' },
  { id: 10, name: 'Storm-Swept Cliff Walk', boss: 'Gale-Fist Twins', sub: 'STORM BROTHERS',
    tip: 'Retry the Gale-Fist Twins. When one vanishes, the other is already behind you: turn, wait for the flash, CLUTCH.',
    story: 'The Twins tumble off the rope bridge into the storm. On the far cliff, a jade ribbon is knotted to the rail.' },
  { id: 11, name: 'Vermilion Vault Corridor', boss: 'Warden Bronze-Lock', sub: 'KEEPER OF THE VAULT',
    tip: 'Retry Warden Bronze-Lock. Plain hits glance off his lacquer and he answers fast: CLUTCH his flash or send a white seal back.',
    story: "The Warden's keys spill across the vault floor. The empty seal case is still warm: Lord Black Ink is close." },
  { id: 12, name: 'Midnight Pagoda Roofs', boss: 'General Thousand-Scars', sub: 'THE LAST GENERAL',
    tip: 'Retry General Thousand-Scars. He chains his moves without a breath: jump the sweep, duck the high, wait for the flash.',
    story: 'The General kneels on the ridge tiles. Above, at the summit, the Vermilion Seal glows red through the ink.' },
  { id: 13, name: 'Summit of the Black Pagoda', boss: 'Lord Black Ink', sub: 'THE THIEF OF THE SEAL',
    tip: 'Retry Lord Black Ink. Four phases: feints, the ink rising, guard breaks, then his shadows. Every real strike still flashes white.',
    story: "Lord Black Ink dissolves into the rain. Mei-Lan breaks her chain, the Vermilion Seal is home, and your Master's dojo stands again." },
].map((L, i) => { const built = !!FLOORS[L.id] && !FLOORS[L.id].bonus; return { ...L, n: i + 1, built, playable: built && i < MAX_PLAYABLE_LEVEL }; });
export const BONUS_STAGE = 4;
export const BONUS_STAGES = [
  { id: 4,  key: 'teahouse',   name: 'Tea House Smash', short: 'TEA HOUSE SMASH', sub: '35s ARCADE · L3',  afterLevel: 3,  bgm: 'bgm_bonus',
    caption: 'TEA HOUSE SMASH · 35s · WRECK EVERYTHING', propA: 'table', propB: 'vase', hud: 'TEA HOUSE' },
  { id: 21, key: 'scrollhall', name: 'Scroll Hall Cut', short: 'SCROLL HALL CUT', sub: '35s ARCADE · L7',  afterLevel: 7,  bgm: 'bgm_l7',
    caption: 'SCROLL HALL CUT · 35s · SLASH SCROLLS & INK POTS', hud: 'SCROLL HALL', propA: 'scroll', propB: 'inkpot', respawn: 150, spawnGap: 64, wokGap: 78, gong: 850 },
  { id: 22, key: 'belltower',  name: 'Bell Tower Echo', short: 'BELL TOWER ECHO', sub: '35s ARCADE · L10', afterLevel: 10, bgm: 'bgm_l8',
    caption: 'BELL TOWER ECHO · 35s · RING THE FOUNDRY', hud: 'BELL TOWER', propA: 'chime', propB: 'brazier', respawn: 165, spawnGap: 56, wokGap: 84, gong: 950 },
];
export const isBonusStage = (id) => BONUS_STAGES.some(b => b.id === id);
export const bonusById = (id) => BONUS_STAGES.find(b => b.id === id) || BONUS_STAGES[0];
export const bonusForLevel = (levelN) => levelN >= 10 ? 22 : levelN >= 7 ? 21 : 4;
export const levelById = (id) => LEVELS.find(L => L.id === id) || null;
// Level number of a stage id (bonus / unknown play at L1).
export const levelOf = (id) => levelById(id)?.n ?? 1;
// The next built level of the climb after id (the bonus stage is a side trip); null at the top of what is built.
export function nextClimb(id) {
  const L = levelById(id), nx = L && LEVELS[L.n];
  return nx?.playable ? nx.id : null;
}
export const CLIMB = LEVELS.filter(L => L.built).map(L => L.id); // content order (balance, loot); reachability is nextClimb / playable
// Tea House Smash tuning. Timer and every spawn run on sim ticks (60 Hz), never the wall clock.
export const BONUS = { secs: 35, frenzyAt: 10, slots: [170, 420, 660, 1040, 1280, 1530], table: 300, vase: 150, bowl: 500,
  gong: 400, respawn: 70, goons: 3, frenzyGoons: 4, spawnGap: 70, wokGap: 230, frenzyWokGap: 40, maxWoks: 3, relight: 200,
  medals: [['SCREAMING CHICKEN', 185000], ['GOLD', 110000], ['SILVER', 50000], ['BRONZE', 1]] };
// Idling at 0 earns nothing (no free blessing): BRONZE needs at least one point.
export const medalFor = (score) => BONUS.medals.find(([, min]) => score >= min)?.[0] ?? 'NO MEDAL';
// Next-Run Blessing: the Tea House Smash medal arms one reward, spent on the next climb run (any level).
export const BLESSINGS = {
  BRONZE: { score: 1000 },
  SILVER: { hp: 1, score: 1500 },
  GOLD: { hp: 2, mult: 1.25 },
  'SCREAMING CHICKEN': { hp: 2, mult: 1.5, dmg: 1 },
};
export const blessingRank = (medal) => Object.keys(BLESSINGS).indexOf(medal);
export function blessingText(medal) {
  const b = BLESSINGS[medal]; if (!b) return '';
  return [b.hp && `+${b.hp} MAX HP`, b.score && `+${b.score.toLocaleString('en-US')} SCORE`, b.mult && `×${b.mult} SCORE`, b.dmg && `+${b.dmg} CLUTCH / DROP-KICK DMG`].filter(Boolean).join(' · ');
}

// Selectable martial perks (PLAYER tab; optional perk id stored in fuchou.progress.v1, default null).
export const PERKS = {
  iron_palm: { id: 'iron_palm', name: 'Iron Palm', desc: '+1 damage on drop kicks and foot sweeps' },
  wind_step: { id: 'wind_step', name: 'Wind Step', desc: '+12% move speed and faster dash recovery' },
  jade_guard: { id: 'jade_guard', name: 'Jade Guard', desc: '+1 max HP and wider CLUTCH counter window' },
};
export const MAX_WORLD = Math.max(...Object.values(FLOORS).map(F => F.worldLen));

// ?level=4 (campaign number) or the legacy ?floor=5 / #floor=2 / ?floor=bonus (stage id) jumps to a stage.
export function floorFromQuery(qs = '') {
  const lv = /(?:^|[?&#])level=(\d{1,2})\b/.exec(qs);
  if (lv) { const L = LEVELS[Number(lv[1]) - 1]; return L?.playable ? L.id : 1; }
  const m = /(?:^|[?&#])floor=(\d{1,2}|bonus[23]?)\b/.exec(qs);
  const n = !m ? 1 : m[1] === 'bonus' ? 4 : m[1] === 'bonus2' ? 21 : m[1] === 'bonus3' ? 22 : Number(m[1]);
  return FLOORS[n] ? n : 1;
}

// Gold drops. coin / ingot = value; goons drop goonCoins, bosses an ingot burst. Frames at 60 Hz.
// settle: no pickup until the pop arc lands; magnet: pull from this many px beyond pick; life: then it fades away.
export const GOLD = { coin: 1, ingot: 5, goonCoins: 2, bossCoins: 6, bossIngots: 3, popVx: 2.6, popVy: [5, 8],
  settle: 14, pick: 22, magnet: 40, pull: 3.5, reachY: 90, life: 600, blink: 120 };

export const CAULDRON = { reach: 54, launchVy: 15, hangY: 250, hang: 150, crashR: 125, cool: 50 }; // up ~0.4s + hang 2.5s + fall ~0.3s = ~3s
export const SCAFFOLD = { fallFrames: 26, crushDmg: 2, stun: 150 };
export const TWINS = { hp: 26, speed: 3.3, jabs: 5, jabEvery: 8, jabReach: 86, finalWind: 34, finalFlash: 18,
  finalReach: 118, recover: 46, cooldown: 36, tauntFrames: 210, bowlDmg: 6 };

// Lady Jade Pipa (Floor 3 boss). Notes: calligraphy-note arcs, LOW ones skim the floor (jump them), HIGH ones
// fly at head height over a grounded fighter (stay down). Any note flashes white inside the CLUTCH window:
// punch/kick it then and it flies back into her. Power chord: a long red-ink wind-up, white flash, then a
// blast around her; CLUTCH the flash = the arena lanterns shatter down on her + a long stagger (drop-kick punish).
export const PIPA = { hp: 72, tauntFrames: 230, noteWind: 30, noteGap: 22, notes: 3, noteSpeed: 5.0, lowY: 40, highY: 178,
  noteR: 16, chordWind: 52, chordFlash: 18, chordReach: 230, chordStagger: 160, chordDmg: 6, lanternDmg: 4, noteDmg: 5,
  slashFrames: 80, keepAway: [280, 400], speed: 1.9, pressure: 4 };
// Flying weapons (Floor 5). Hero hurtbox top: standing 95, ducking 48. HIGH lane flies at y 78-102 (centre 90) (duck under it),
// LOW lane at y 10-36 (jump over it). warn = telegraph frames (sight line + audio) before the blade launches.
export const HERO_TOP = { stand: 95, duck: 48 };
export const BLADE = { highY: 90, lowY: 22, r: 12, speed: 6.6, warn: 38, dmg: 1, dodge: 100, deflectDmg: 5, giantDmg: 9,
  deflectScore: 300, giantR: 18 };
export const MASTER = { hp: 64, tauntFrames: 230, volleyWind: 30, volleyGap: 52, volleys: 3, slashWind: 40, slashFlash: 18,
  slashReach: 150, slashDmg: 2, clutchDmg: 6, stagger: 110, keepAway: [240, 380], speed: 2.1, pressure: 4, fanGap: 46 };
export const LANTERN = { hangY: 168, arenaHangY: 300, reach: 46, crashR: 84, crashDmg: 2, stun: 130, fallG: 0.9 };

export const MOVES = {
  punch:   { startup: 3, active: 4, recover: 8,  reach: 88,  yLo: 60, yHi: 120, dmg: 1, kb: 3, score: 10, hitstop: 3, trauma: 0.18 },
  kick:    { startup: 5, active: 5, recover: 12, reach: 112, yLo: 30, yHi: 100, dmg: 2, kb: 7, score: 20, hitstop: 6, trauma: 0.28 },
  airkick: { flyVx: 6.4, reach: 96, yLo: 0, yHi: 90, dmg: 2, kb: 6, score: 20, hitstop: 7, trauma: 0.32 },
  airpunch: { reach: 84, yLo: 70, yHi: 175, dmg: 1, kb: 4, score: 15, hitstop: 3, trauma: 0.2 }, // rising high punch: overhead lanterns / bell
  sweep:   { startup: 4, active: 6, recover: 12, reach: 118, yLo: 0, yHi: 34, dmg: 2, kb: 5, score: 25, hitstop: 6, trauma: 0.28 }, // low foot sweep: trips goons
  drop:    { reach: 104, yLo: 10, yHi: 110, dmg: 3, kb: 12, score: 50, hitstop: 8, trauma: 0.42 },
};

export const GOON_DEAD_T = 11; // frames a KO goon takes to burst away (ink splash + coins). Was 50, then 26: Don wants them gone fast
export const GOON = { hp: 4, speed: 2.3, windup: 36, flash: 16, strikeActive: 6, strikeReach: 96, recover: 28, hurt: 14, ticketCooldown: 24 };
export const BOSS = { hp: 70, tauntFrames: 250, wokWind: 36, oilWind: 40, slamWind: 46, slamFlash: 18, slamReach: 160 };
export const CLUTCH = { range: 150, wokWindow: 150, freezeFrames: 9 }; // 9 frames = 150 ms freeze-cut

// ---------------------------------------------------------------- difficulty: +20% per level of the climb
// Level = position in the climb (Floor 1 = L1, 2 = L2, 3 = L3, 5 = L4); the bonus stage plays at L1.
// m = 1.2 ** (level - 1). Goon toughness (hp) and speed scale by m; their wind-up before the white flash,
// recovery and the director's attack-ticket cooldown divide by m (more pressure, quicker swings). The white
// CLUTCH flash itself never shrinks, so every strike stays readable and counterable. Boss hp scales by m.
// Walk speed is capped below the hero's so goons can always be out-walked.
export const DIFF_STEP = 1.2; // legacy pressure reference (kept for old tests / docs); the live ramp is below
export const GOON_SPEED_CAP = 3.6;
export const GOON_APPROACH_CAP = 4.1; // approach runs at speed * 1.2 (4.32 on L4): clamped below the hero's 4.3
// Don's ruling (2026-12-13): "+20%" means each level FEELS ~20% harder, not 20% more hits, and no boss drags on.
// HP is gentle (1.12 per level) and boss HP is capped at BOSS_HP_CAP x its L1 value, so hits-to-kill grow slowly.
// The ramp lives in pressure: boss damage, boss idle pace, feint / guard-break odds, denser waves.
// Steady through L11; L12 (final boss, later) gets one extra step on the pressure knobs.
export const HP_STEP = 1.12;
export const BOSS_HP_CAP = 1.6; // x L1 boss HP (fight-length budget: L12 final boss <= ~3 min for a competent player)
export const L12_BUMP = 1.1;
export const hpMult = (L) => HP_STEP ** (L - 1);
const bump = (L) => (L >= 12 ? L12_BUMP : 1);
// Hard-fixed at every level (never scaled): the CLUTCH flash windows, goon wind-up / recovery (telegraph + punish window),
// blade warn / speed, volley + fan gaps (>= jump air time), projectile speeds, hero speed and hurtboxes.
export function difficulty(level) {
  const L = Math.max(1, Math.floor(Number(level)) || 1), m = DIFF_STEP ** (L - 1), b = bump(L);
  return {
    level: L, mult: m, hpMult: hpMult(L), bossHp: Math.min(BOSS_HP_CAP, hpMult(L)),
    bossDmg: Math.min(1.5, (1 + 0.045 * (L - 1)) * b), // boss hits on the hero (capped: 2-damage hits stay <= 3, hero survives 3)
    spawnPace: Math.max(0.6, 1 - 0.035 * (L - 1)) / b ** 0.5, // wave spawn delays shrink (waves without blade volleys only)
    bossPace: Math.max(0.75, 1 - 0.022 * (L - 1)) / b ** 0.5, // boss idle gaps between attacks (never wind-ups, flashes, recoveries)
    trickMult: Math.min(1.6, (1 + 0.05 * (L - 1)) * b), // feint / guard-break odds in later boss phases
    extraGoons: Math.min(4, Math.floor((L - 1) / 3) + (L >= 12 ? 1 : 0)), // extra goons per wave
    goon: { ...GOON,
      hp: Math.round(GOON.hp * hpMult(L)),
      speed: Math.min(GOON_SPEED_CAP, GOON.speed * (1 + 0.06 * (L - 1))),
      ticketCooldown: Math.max(14, Math.round(GOON.ticketCooldown * Math.max(0.6, 1 - 0.035 * (L - 1)))) },
  };
}
export const scaleHp = (hp, diff) => Math.max(1, Math.round(hp * (diff?.bossHp || 1)));
// The whole ramp as one table keyed by level (1-12).
export const DIFF_TABLE = Array.from({ length: 12 }, (_, i) => difficulty(i + 1));
