// Audio hooks. Named slots map to OGG files in assets/audio/ (MP3 twins for iOS Safari), plus Mogul's MP3 kung fu
// pack under assets/audio/sfx + assets/audio/music (see assets/audio/README.md).
// If a file is missing from manifest.json, fails to fetch, or fails to decode (e.g. headless
// browsers without Vorbis), the slot falls back to a small procedural WebAudio synth.
// Nothing here touches window/document at import time, so node tests can import SLOTS.

export const SLOTS = {
  bgm_menu:        { file: null, kind: 'bgm', quiet: true }, // title card: the menu loop only (no synth bed)
  sfx_punch:       { file: 'sfx_punch_light.ogg',  jitter: 0 },
  sfx_kick:        { file: 'sfx_kick.ogg',         jitter: 2 },
  sfx_dropkick:    { file: 'sfx_punch_heavy.ogg',  jitter: 3 },
  sfx_clutch:      { file: 'sfx_clutch_counter.ogg', duckDb: -9, duckMs: 1600 },
  sfx_gong:        { file: 'sfx_temple_gong.ogg',  duckDb: -6, duckMs: 2100 },
  sfx_shoji:       { file: 'sfx_grab_throw.ogg',   jitter: 1 },
  sfx_wok_deflect: { file: 'sfx_block.ogg',        jitter: 2 },
  sfx_boss_ko:     { file: 'sfx_boss_stab_2.ogg',  duckDb: -9, duckMs: 1200 },
  sfx_rude:        { file: 'sfx_boss_stab_1.ogg',  duckDb: -9, duckMs: 900 },
  sfx_whoosh:      { file: 'sfx_whoosh.ogg',       jitter: 3 },
  sfx_kiai:        { file: 'sfx_kiai_1.ogg' },
  sfx_kiai_2:      { file: 'sfx_kiai_2.ogg' },
  sfx_wave_clear:  { file: 'sfx_wave_clear.ogg',   duckDb: -8, duckMs: 2000 },
  sfx_hurt:        { file: null },  // procedural only
  sfx_flash:       { file: null },  // procedural wind-up cue (short wood tick)
  sfx_voice:       { file: null },  // procedural dub "lip-flap" blips for boss taunts
  sfx_meilan:      { file: null },
  sfx_blade_hi:    { file: null },  // procedural Floor 5 HIGH-blade telegraph: rising steel whistle + chime (duck)
  sfx_blade_lo:    { file: null },  // procedural Floor 5 LOW-blade telegraph: low metallic scrape + thrum (jump)  // procedural higher-pitched dub blips for Mei-Lan's balcony line
};

// Loop 04 chant phrases (seconds into the 48 s loop). Derived from the audio pack's chant MIDI
// (midi/loop_04_full_{aah,ooh}.mid, mod-48 tail wrap, +0.30 s choir release); mirrored in
// assets/audio/loop_04_chant_windows.json (a test keeps the two in sync).
export const CHANT = { slot: 'bgm_floor2', file: 'loop_04_fuchou_epic_chant.ogg', loopS: 48, duckDb: -26,
  windows: [[0, 7.8], [8.0, 15.8], [16.0, 23.05], [24.0, 31.8], [32.0, 43.55], [44.0, 47.55]] };
export function chantAt(pos) {
  const t = ((pos % CHANT.loopS) + CHANT.loopS) % CHANT.loopS;
  return CHANT.windows.some(([a, b]) => t >= a && t < b);
}
// Does [pos, pos+dur) touch any chant phrase?
export function chantDuring(pos, dur) {
  for (let t = pos; t < pos + dur; t += 0.02) if (chantAt(t)) return true;
  return chantAt(pos + dur);
}

// One-voice-at-a-time rule. Priority: kiai < voice blips < rude / boss_ko.
// Higher (or equal) priority cues stop the active voice; lower ones are suppressed while busy.
// Loop 04's chant counts as a voice too: while it is the bed, a kiai only plays in a chant gap
// (in practice: never, the chant fills ~95% of the loop), and every higher-priority voice cue
// ducks the chant bed by CHANT.duckDb for its whole length, so only ONE voice is ever audible.
export const VOICE_PRI = { sfx_kiai: 1, sfx_kiai_2: 1, sfx_voice: 2, sfx_rude: 3, sfx_boss_ko: 3, sfx_meilan: 3 };
export const VOICE_SYNTH_DUR = { sfx_kiai: 0.25, sfx_kiai_2: 0.25, sfx_voice: 0.08, sfx_rude: 0.65, sfx_boss_ko: 1.2, sfx_meilan: 2.4 };
export class VoiceGate {
  constructor() { this.active = null; this.chant = null; this.duckUntil = -1; }
  busy(now) { return !!this.active && this.active.end > now; }
  // Loop 04 started at ctx time `start` (null = no chant bed playing).
  setChant(start, full = false) { this.chant = start == null ? null : { start, full }; }
  chantPos(now) { return this.chant ? now - this.chant.start : null; }
  chantAudible(now) { return !!this.chant && now >= this.duckUntil && (this.chant.full || chantAt(this.chantPos(now))); }
  // Returns true if the cue may play. Calls stop() on any voice it pre-empts.
  // When it returns true with a chant bed up, `this.duck` = seconds the caller must duck the chant for.
  request(slot, now, dur, stop) {
    const pri = VOICE_PRI[slot];
    this.duck = 0;
    if (!pri) return true;
    if (this.chant) {
      if (pri === 1 && now >= this.duckUntil && (this.chant.full || chantDuring(this.chantPos(now), dur))) return false; // kiai never sings over the chant
      this.duck = dur; this.duckUntil = Math.max(this.duckUntil, now + dur);
    }
    if (this.busy(now)) {
      if (pri < this.active.pri || pri === 1) return false; // kiai never cuts another voice
      try { this.active.stop?.(); } catch { /* already ended */ }
    }
    this.active = { slot, pri, end: now + dur, stop };
    return true;
  }
}

// A procedural voice cue: every oscillator / noise source it schedules is routed through ONE master gain
// and recorded, so VoiceGate can silence the whole thing (including blips not yet started) when pre-empted.
export function createSynthVoice(ctx, dest) {
  const g = ctx.createGain(); g.gain.value = 1; g.connect(dest);
  const nodes = []; let stopped = false;
  return {
    g, nodes, get stopped() { return stopped; },
    add(n) { nodes.push(n); return n; },
    stop() {
      if (stopped) return; stopped = true;
      const t = ctx.currentTime;
      try { g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(g.gain.value, t); g.gain.linearRampToValueAtTime(0, t + 0.008); } catch { /* ctx closed */ }
      for (const n of nodes) { try { n.stop(t + 0.008); } catch { /* never started / ended */ } }
      setTimeout(() => { for (const n of nodes) { try { n.disconnect(); } catch { /* gone */ } } try { g.disconnect(); } catch { /* gone */ } }, 30);
    },
  };
}

// ---------------------------------------------------------------- Mogul drop-in pack (1970s dubbed kung fu)
// Files live at assets/audio/sfx/<id>.mp3 and assets/audio/music/<id>.mp3. Only ids listed in manifest.json
// ("sfx": [...], "music": [...]) are fetched, so an empty / partial drop never 404s. Run npm run audio:scan after copying.
export const MOGUL_SFX = [
  'sfx_whoosh_light', 'sfx_whoosh_heavy', 'sfx_whoosh_kick', 'sfx_stick_swing',
  'sfx_punch_light_1', 'sfx_punch_light_2', 'sfx_punch_heavy_1', 'sfx_punch_heavy_2',
  'sfx_kick_snap', 'sfx_kick_heavy', 'sfx_kick_flying',
  'sfx_sweep_whoosh', 'sfx_sweep_hit', 'sfx_stick_hit',
  'sfx_block_1', 'sfx_block_2', 'sfx_parry', 'sfx_player_hurt', 'sfx_tank_hit',
  'sfx_ko_impact', 'sfx_gong_ko', 'sfx_gong_start',
  'sfx_kick_flying_impact', 'sfx_body_drop', 'sfx_boss_slam', 'sfx_wall_hit', // Mogul bonus SFX
];
// Final music pass (Mogul's high-energy bank, MANIFEST.md): 31 seamless loops,
// each shipped as music/<id>.mp3 + music/<id>.ogg, plus the 4 win/lose stingers (unchanged).
export const BANK = [
  'menu_loop_ace_chant',
  'ace_l01_pagoda_bridge_funk', 'ace_l02_bamboo_tea_funk', 'ace_l03_opera_stage_funk', 'ace_l04_iron_blossom_funk',
  'ace_l05_lantern_alley_jade_funk', 'ace_l06_sunken_lotus_dragon_groove', 'ace_l07_ink_scroll_iron_strut', 'ace_l08_bell_foundry_tiger_chase',
  'ace_l09_storm_cliff_funk', 'ace_l10_vermilion_vault_funk', 'ace_l11_midnight_roofs_funk', 'ace_l12_summit_funk',
  'ace_bonus_tea_house_smash',
  'ace_boss01_iron_wok_zhu', 'ace_boss02_bamboo_twins', 'ace_boss03_lady_jade_pipa', 'ace_boss04_thousand_blades',
  'ace_boss05_lantern_fang_monk', 'ace_boss06_crane_leg_wei_monk', 'ace_boss07_brushmaster_mo_monk', 'ace_boss08_iron_bell_general_monk',
  'ace_boss09_gale_fist_twins_monk', 'ace_boss10_warden_red_seal_monk', 'ace_boss11_thousand_scars_monk', 'ace_boss12_lord_black_ink_monk',
  'ace_menu_alt_lively_funk', 'ace_boss_opt1_crimson_fury', 'ace_boss_opt1_crimson_fury_monk', 'ace_boss_opt2_shogun_funk', 'ace_boss_opt2_shogun_funk_monk',
  'boss_loop_ace_monk', 'fight_loop_ace_monk', 'loop_04_fuchou_epic_chant', 'fight_loop_ace_chant', 'boss_loop_ace_chant',
];
export const MOGUL_MUSIC = [...BANK, 'stinger_win_ace', 'stinger_lose_ace', 'stinger_win_funk', 'stinger_lose_funk'];
// Beds that carry a chant voice (One-Voice Rule): the 11 VOICE_BEDS = true tracks in MANIFEST.md.
export const VOICE_BEDS = new Set(['menu_loop_ace_chant',
  'ace_boss05_lantern_fang_monk', 'ace_boss06_crane_leg_wei_monk', 'ace_boss07_brushmaster_mo_monk', 'ace_boss08_iron_bell_general_monk',
  'ace_boss09_gale_fist_twins_monk', 'ace_boss10_warden_red_seal_monk', 'ace_boss11_thousand_scars_monk', 'ace_boss12_lord_black_ink_monk',
  'ace_boss_opt1_crimson_fury_monk', 'ace_boss_opt2_shogun_funk_monk',
  'boss_loop_ace_monk', 'fight_loop_ace_monk', 'loop_04_fuchou_epic_chant', 'fight_loop_ace_chant', 'boss_loop_ace_chant']);
// Exact 48 kHz sample counts from MANIFEST.md: the seamless loop end is samples / 48000.
export const LOOP_SAMPLES = {
  menu_loop_ace_chant: 1920000,
  ace_l01_pagoda_bridge_funk: 2245044, ace_l02_bamboo_tea_funk: 2011748, ace_l03_opera_stage_funk: 2266229, ace_l04_iron_blossom_funk: 2215725,
  ace_l05_lantern_alley_jade_funk: 2043871, ace_l06_sunken_lotus_dragon_groove: 2266229, ace_l07_ink_scroll_iron_strut: 1732070, ace_l08_bell_foundry_tiger_chase: 1621333,
  ace_l09_storm_cliff_funk: 1728173, ace_l10_vermilion_vault_funk: 2269435, ace_l11_midnight_roofs_funk: 1450667, ace_l12_summit_funk: 2304000,
  ace_bonus_tea_house_smash: 2267717,
  ace_boss01_iron_wok_zhu: 1996534, ace_boss02_bamboo_twins: 2243864, ace_boss03_lady_jade_pipa: 1496104, ace_boss04_thousand_blades: 2304000,
  ace_boss05_lantern_fang_monk: 1459006, ace_boss06_crane_leg_wei_monk: 2150400, ace_boss07_brushmaster_mo_monk: 2243864, ace_boss08_iron_bell_general_monk: 1512378,
  ace_boss09_gale_fist_twins_monk: 1517882, ace_boss10_warden_red_seal_monk: 1493333, ace_boss11_thousand_scars_monk: 1457859, ace_boss12_lord_black_ink_monk: 1885091,
  ace_menu_alt_lively_funk: 2112352, ace_boss_opt1_crimson_fury: 1612800, ace_boss_opt1_crimson_fury_monk: 1612800,
  ace_boss_opt2_shogun_funk: 2274360, ace_boss_opt2_shogun_funk_monk: 2274360,
  boss_loop_ace_monk: 1920000, fight_loop_ace_monk: 1920000, loop_04_fuchou_epic_chant: 2304000, fight_loop_ace_chant: 1920000, boss_loop_ace_chant: 1920000,
};
export const LOOP_S = 40;
export const loopSeconds = (id) => (LOOP_SAMPLES[id] ?? LOOP_S * 48000) / 48000;
// Game music slot -> bank track. Every stage and boss has its own track.
export const MUSIC_MAP = { bgm_menu: 'menu_loop_ace_chant',
  bgm_l1: 'ace_l01_pagoda_bridge_funk', bgm_l2: 'fight_loop_ace_monk', bgm_l3: 'ace_l03_opera_stage_funk', bgm_l4: 'loop_04_fuchou_epic_chant',
  bgm_l5: 'ace_l05_lantern_alley_jade_funk', bgm_l6: 'ace_l06_sunken_lotus_dragon_groove', bgm_l7: 'ace_l07_ink_scroll_iron_strut', bgm_l8: 'ace_l08_bell_foundry_tiger_chase',
  bgm_l9: 'ace_l09_storm_cliff_funk', bgm_l10: 'ace_l10_vermilion_vault_funk', bgm_l11: 'ace_l11_midnight_roofs_funk', bgm_l12: 'ace_l12_summit_funk',
  bgm_bonus: 'ace_bonus_tea_house_smash',
  bgm_b1: 'boss_loop_ace_monk', bgm_b2: 'ace_boss02_bamboo_twins', bgm_b3: 'ace_boss03_lady_jade_pipa', bgm_b4: 'ace_boss04_thousand_blades',
  bgm_b5: 'ace_boss05_lantern_fang_monk', bgm_b6: 'ace_boss06_crane_leg_wei_monk', bgm_b7: 'ace_boss07_brushmaster_mo_monk', bgm_b8: 'ace_boss08_iron_bell_general_monk',
  bgm_b9: 'ace_boss09_gale_fist_twins_monk', bgm_b10: 'ace_boss10_warden_red_seal_monk', bgm_b11: 'ace_boss11_thousand_scars_monk', bgm_b12: 'ace_boss12_lord_black_ink_monk' };
for (const s of Object.keys(MUSIC_MAP)) SLOTS[s] = { file: null, kind: 'bgm' }; // no legacy file: a missing track plays the kung fu sequencer
// Mix: BGM 0.45 everywhere; 0.40 on the fast late bosses B9-B12 so SFX keep their punch (Mogul mix note).
export const BGM_LATE = new Set(['ace_boss09_gale_fist_twins_monk', 'ace_boss10_warden_red_seal_monk', 'ace_boss11_thousand_scars_monk', 'ace_boss12_lord_black_ink_monk']);
export const bgmVol = (id) => (BGM_LATE.has(id) ? 0.40 : 0.45);
export const STINGERS = { win: 'stinger_win_ace', lose: 'stinger_lose_ace', win_funk: 'stinger_win_funk', lose_funk: 'stinger_lose_funk' };
// Gameplay cue -> Mogul files (one picked at random) -> legacy slot (if any) -> built-in kung fu synth.
export const CUES = {
  whoosh_light: { files: ['sfx_whoosh_light'], synth: 'kf_whoosh_light' },
  whoosh_kick:  { files: ['sfx_whoosh_kick'], synth: 'kf_whoosh_kick' },
  whoosh_heavy: { files: ['sfx_whoosh_heavy'], synth: 'kf_whoosh_heavy' },
  flying:       { files: ['sfx_kick_flying'], synth: 'kf_flying' },
  flying_impact: { files: ['sfx_kick_flying_impact'], synth: 'kf_kick_heavy' },
  body_drop:    { files: ['sfx_body_drop'], synth: 'kf_tank' },
  wall_hit:     { files: ['sfx_wall_hit'], synth: 'kf_tank' },
  boss_slam:    { files: ['sfx_boss_slam'], synth: 'kf_ko' },
  ko_impact:    { files: ['sfx_ko_impact'], synth: 'kf_ko' },
  sweep_whoosh: { files: ['sfx_sweep_whoosh'], synth: 'kf_sweep_whoosh' },
  stick_swing:  { files: ['sfx_stick_swing'], synth: 'kf_whoosh_light' },
  punch:        { files: ['sfx_punch_light_1', 'sfx_punch_light_2'], synth: 'kf_punch' },
  punch_heavy:  { files: ['sfx_punch_heavy_1', 'sfx_punch_heavy_2'], synth: 'kf_punch_heavy' },
  kick:         { files: ['sfx_kick_snap'], synth: 'kf_kick' },
  kick_heavy:   { files: ['sfx_kick_heavy'], synth: 'kf_kick_heavy' },
  sweep_hit:    { files: ['sfx_sweep_hit'], synth: 'kf_sweep_hit' },
  stick_hit:    { files: ['sfx_stick_hit'], synth: 'kf_block' },
  block:        { files: ['sfx_block_1', 'sfx_block_2'], synth: 'kf_block' },
  parry:        { files: ['sfx_parry'], legacy: 'sfx_clutch' },
  hurt:         { files: ['sfx_player_hurt'], legacy: 'sfx_hurt' },
  tank_hit:     { files: ['sfx_tank_hit'], synth: 'kf_tank' },
  ko:           { files: ['sfx_ko_impact'], synth: 'kf_ko' },
  gong_ko:      { files: ['sfx_gong_ko'], legacy: 'sfx_boss_ko' },
  gong_start:   { files: ['sfx_gong_start'], synth: 'kf_gong_start' },
};
// ±7% pitch / ±8% gain per hit, plus up to +12% pitch and +18% gain as the combo climbs: alive, never robotic.
export function variation(combo = 0, rnd = Math.random) {
  const c = Math.min(12, Math.max(0, combo | 0));
  return { rate: (1 + (rnd() * 2 - 1) * 0.07) * (1 + c * 0.01), gain: (1 + (rnd() * 2 - 1) * 0.08) * (1 + c * 0.015) };
}

// A tiny silent WAV for the iOS < 17 ringer-switch workaround (an <audio> element moves the session to "playback").
function silentWavURI() {
  const n = 800, b = new Uint8Array(44 + n), v = new DataView(b.buffer), w = (o, s) => { for (let i = 0; i < 4; i++) b[o + i] = s.charCodeAt(i); };
  w(0, 'RIFF'); v.setUint32(4, 36 + n, true); w(8, 'WAVE'); w(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true);
  v.setUint16(22, 1, true); v.setUint32(24, 8000, true); v.setUint32(28, 8000, true); v.setUint16(32, 1, true); v.setUint16(34, 8, true);
  w(36, 'data'); v.setUint32(40, n, true); b.fill(128, 44);
  let s = ''; for (const x of b) s += String.fromCharCode(x);
  return 'data:audio/wav;base64,' + btoa(s);
}
const isIOS = () => { const n = globalThis.navigator; return !!n && (/iP(hone|ad|od)/.test(n.userAgent) || (/Macintosh/.test(n.userAgent) && n.maxTouchPoints > 1)); };

const BGM_VOL = 0.45, SFX_VOL = 1.0; // Mogul balance: bed -7 dB, hits 1.0
const MUTE_KEY = 'fuchou.muted.v2'; // v2: a mute saved by an older build no longer silences a fresh session
const GESTURES = ['touchstart', 'touchend', 'pointerdown', 'pointerup', 'mousedown', 'click', 'keydown'];

export class Audio {
  constructor(base = 'assets/audio/') {
    this.base = base; this.ctx = null; this.buffers = {}; this.kf = {}; this.muted = false;
    this.current = null; this.wantMusic = null; this.seq = null; this.musicTok = 0; this.status = {};
    this.voiceBusy = false; this.gate = new VoiceGate(); this.loaded = null; this.unlocks = 0;
    try { this.muted = globalThis.localStorage?.getItem(MUTE_KEY) === '1'; } catch { /* private mode */ }
    this.bedVol = BGM_VOL;
  }

  // iOS 17+: "playback" makes Web Audio ignore the hardware Silent/Ring switch (default "auto" = ambient = muted by it).
  setSession() { const n = globalThis.navigator; if (n?.audioSession) { try { n.audioSession.type = 'playback'; } catch { /* read-only */ } } }

  // Synchronous, idempotent, cheap once running. Call it from ANY user gesture: iOS Safari only lets
  // resume() / first sound through inside touchend / click / keydown (a touch pointerdown is not enough).
  unlock() {
    const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!AC) return;
    this.setSession();
    if (!this.ctx) {
      let c; try { c = new AC({ latencyHint: 'interactive' }); } catch { c = new AC(); }
      this.ctx = c;
      this.comp = c.createDynamicsCompressor(); this.comp.threshold.value = -6; this.comp.knee.value = 2; this.comp.ratio.value = 16;
      this.comp.attack.value = 0.002; // limiter-style: KO + gong + bed stacked to +2 dBTP in Mogul's showcase
      this.comp.release.value = 0.12;
      this.comp.connect(c.destination);
      this.master = c.createGain(); this.master.gain.value = this.muted ? 0 : 1; this.master.connect(this.comp);
      this.bgm = c.createGain(); this.bgm.gain.value = BGM_VOL; this.bgm.connect(this.master);
      this.bed = c.createGain(); this.bed.gain.value = 1; this.bed.connect(this.bgm); // chant-duck stage (separate from SFX ducks)
      this.sfx = c.createGain(); this.sfx.gain.value = SFX_VOL; this.sfx.connect(this.master);
      this.noise = c.createBuffer(1, c.sampleRate, c.sampleRate);
      const d = this.noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      this.loaded = this.loadAll().then(() => { if (this.wantMusic) this.music(this.wantMusic, true); });
    }
    const c = this.ctx;
    if (c.state !== 'running') {
      try { const p = c.resume(); p?.catch?.(() => {}); } catch { /* closed */ }
      try { const s = c.createBufferSource(); s.buffer = c.createBuffer(1, 1, 22050); s.connect(c.destination); s.start(0); } catch { /* ignore */ }
      this.unlocks++;
    }
    this.htmlUnmute();
  }
  // iOS < 17 has no audioSession: a looping silent <audio> element flips the session to playback (ringer switch ignored).
  htmlUnmute() {
    if (globalThis.navigator?.audioSession || !isIOS() || !globalThis.document) return;
    if (!this.tag) { const t = this.tag = document.createElement('audio'); t.src = silentWavURI(); t.loop = true; t.setAttribute('playsinline', ''); t.preload = 'auto'; t.volume = 0.01; }
    if (this.muted) { this.tag.pause(); return; }
    if (this.tag.paused) { try { this.tag.play()?.catch?.(() => {}); } catch { /* not allowed yet */ } }
  }
  // Wire every gesture + page-lifecycle hook once (main.js). Listeners stay on: iOS can re-suspend ("interrupted")
  // after a call, Siri, or an app switch, and the next tap must be able to bring sound back.
  arm(win = globalThis, doc = globalThis.document) {
    const h = () => { if (this.ctx?.state !== 'running' || (this.tag && this.tag.paused && !this.muted)) this.unlock(); };
    for (const ev of GESTURES) win.addEventListener(ev, h, { capture: true, passive: true });
    doc?.addEventListener('visibilitychange', () => { if (doc.hidden) { try { this.ctx?.suspend(); } catch { /* ignore */ } } else this.wake(); });
    win.addEventListener('pageshow', () => this.wake());
    win.addEventListener('focus', () => this.wake());
  }
  wake() { if (this.ctx && this.ctx.state !== 'running') { this.setSession(); try { this.ctx.resume()?.catch?.(() => {}); } catch { /* next gesture */ } } }
  get state() { return this.ctx ? this.ctx.state : 'none'; }

  // Prefer OGG where the browser decodes Vorbis; elsewhere (iOS Safari) use the MP3 twin listed under manifest.mp3.
  canOgg() { try { return !!globalThis.document?.createElement('audio').canPlayType('audio/ogg; codecs="vorbis"'); } catch { return false; } }
  async fetchBuf(path) {
    const r = await fetch(this.base + path);
    if (!r.ok) throw new Error(r.status);
    const ab = await r.arrayBuffer();
    return await new Promise((ok, no) => { const p = this.ctx.decodeAudioData(ab, ok, no); p?.then?.(ok, no); });
  }
  async loadAll() {
    let manifest = {};
    try { const r = await fetch(this.base + 'manifest.json', { cache: 'no-cache' }); if (r.ok) manifest = await r.json(); } catch { /* offline: synth only */ }
    const ogg = new Set(this.canOgg() ? manifest.files || [] : []), mp3 = new Set(manifest.mp3 || []);
    this.pick = (f) => !f ? null : ogg.has(f) ? f : mp3.has(f.replace(/\.ogg$/, '.mp3')) ? f.replace(/\.ogg$/, '.mp3') : null;
    this.files = {}; this.cache = {}; // decoded files by path: fetched once, kept
    const jobs = Object.entries(SLOTS).filter(([, s]) => s.kind !== 'bgm').map(async ([slot, s]) => {
      const file = this.pick(s.file) || this.pick(s.fallbackFile);
      if (!file) { this.status[slot] = 'synth'; return; }
      try { this.buffers[slot] = await this.fetchBuf(file); this.status[slot] = file.endsWith('.mp3') ? 'mp3' : 'ogg'; }
      catch { this.status[slot] = 'synth'; } // decode failure -> procedural fallback
    });
    const known = (list, all) => (list || []).filter(id => all.includes(id));
    for (const id of known(manifest.sfx, MOGUL_SFX)) jobs.push(this.fetchBuf('sfx/' + id + '.mp3').then(b => { this.kf[id] = b; }, () => {}));
    await Promise.all(jobs);
    this.mogulMusic = new Set(known(manifest.music, MOGUL_MUSIC));
    this.oggMusic = this.canOgg() && BANK.every(id => (manifest.musicOgg || []).includes(id)); // OGG bank where the browser decodes Vorbis, else MP3 // music is lazy: fetched when a level or the jukebox needs it
    this.status.mogul = Object.keys(this.kf).length;
  }

  setMuted(m) {
    this.muted = m;
    try { globalThis.localStorage?.setItem(MUTE_KEY, m ? '1' : '0'); } catch { /* ignore */ }
    if (this.master) this.master.gain.setTargetAtTime(m ? 0 : 1, this.ctx.currentTime, 0.02);
    if (this.tag) { if (m) this.tag.pause(); else this.htmlUnmute(); }
  }
  toggleMute() { this.setMuted(!this.muted); return this.muted; }

  duck(db, ms) {
    if (!this.ctx || !ms) return;
    const g = this.bgm.gain, t = this.ctx.currentTime, low = this.bedVol * Math.pow(10, db / 20);
    g.cancelScheduledValues(t); g.setValueAtTime(g.value, t);
    g.linearRampToValueAtTime(low, t + 0.015);              // ~15 ms down
    g.setValueAtTime(low, t + ms / 1000 - 0.25);
    g.linearRampToValueAtTime(this.bedVol, t + ms / 1000);       // ~250 ms release
  }

  // A kung fu gameplay cue (see CUES). opts.combo raises pitch / energy; opts.gain, opts.rate scale it.
  cue(name, opts = {}) {
    if (!this.ctx || this.muted) return;
    const c = CUES[name]; if (!c) return;
    const when = this.ctx.currentTime + (opts.delay || 0);
    const v = variation(opts.combo);
    const rate = v.rate * (opts.rate || 1), gain = v.gain * (opts.gain ?? 1);
    const have = c.files.filter(id => this.kf[id]);
    if (have.length) {
      const src = this.ctx.createBufferSource(); src.buffer = this.kf[have[Math.floor(Math.random() * have.length)]];
      src.playbackRate.value = rate;
      const g = this.ctx.createGain(); g.gain.value = Math.min(1.6, gain);
      src.connect(g).connect(this.sfx); src.start(when);
      return 'mogul';
    }
    if (c.legacy) { const go = () => this.play(c.legacy, { gain: opts.gain, rate: opts.rate }); if (opts.delay) setTimeout(go, opts.delay * 1000); else go(); return 'legacy'; }
    KF[c.synth]?.(this, rate, Math.min(1.5, gain));
    return 'synth';
  }
  // One fetch + decode per file; later callers share the same promise (and the decoded buffer stays cached).
  cached(path, put) {
    if (!this.cache[path]) this.cache[path] = this.fetchBuf(path).then(b => { put(b); return b; }, () => null);
    return this.cache[path];
  }
  mogulBuf(id) {
    if (!id || this.kf[id]) return Promise.resolve(this.kf[id] || null);
    if (!this.mogulMusic?.has(id)) return Promise.resolve(null);
    return this.cached('music/' + id + (this.oggMusic && BANK.includes(id) ? '.ogg' : '.mp3'), b => { this.kf[id] = b; });
  }
  // Legacy bed for a slot (used only when its Mogul loop is missing).
  legacyBuf(slot) {
    const s = SLOTS[slot];
    if (!s || this.buffers[slot] || !this.pick) return Promise.resolve(this.buffers[slot] || null);
    const file = this.pick(s.file) || this.pick(s.fallbackFile);
    if (!file) { this.status[slot] = 'synth'; return Promise.resolve(null); }
    this.files[slot] = file.replace(/\.mp3$/, '.ogg'); // chant detection keys off the OGG name
    return this.cached(file, b => { this.buffers[slot] = b; this.status[slot] = file.endsWith('.mp3') ? 'mp3' : 'ogg'; });
  }
  slotId(slot) { return MUSIC_MAP[slot] ?? null; }

  stinger(kind) {
    if (!this.ctx || this.muted) return false;
    const id = STINGERS[kind];
    if (!this.kf[id]) { this.mogulBuf(id); return false; } // not loaded yet: the caller plays its fallback; cached for next time
    const b = this.kf[id]; if (!b) return false;
    const s = this.ctx.createBufferSource(); s.buffer = b; s.connect(this.bgm); s.start(); return true;
  }

  play(slot, opts = {}) {
    if (!this.ctx || this.muted) return;
    const s = SLOTS[slot] || {};
    const buf = this.buffers[slot];
    const now = this.ctx.currentTime;
    let vg = null;
    if (VOICE_PRI[slot]) {
      const dur = buf ? buf.duration : VOICE_SYNTH_DUR[slot];
      vg = { stop: () => { if (vg.g) { vg.g.gain.cancelScheduledValues(this.ctx.currentTime); vg.g.gain.setTargetAtTime(0, this.ctx.currentTime, 0.008); try { vg.src.stop(this.ctx.currentTime + 0.04); } catch { /* ended */ } } } };
      if (!this.gate.request(slot, now, dur, () => vg.stop())) { this.voiceBusy = true; return; }
      this.voiceBusy = true;
      if (this.gate.duck) this.duckChant(this.gate.duck);
    }
    if (s.duckDb) this.duck(s.duckDb, s.duckMs);
    if (buf) {
      const src = this.ctx.createBufferSource(); src.buffer = buf;
      const st = (Math.random() * 2 - 1) * (s.jitter || 0);
      src.playbackRate.value = Math.pow(2, st / 12) * (opts.rate || 1);
      const g = this.ctx.createGain(); g.gain.value = opts.gain ?? 1;
      src.connect(g).connect(this.sfx); src.start();
      if (vg) { vg.src = src; vg.g = g; }
      return;
    }
    if (vg && SYNTH[slot]) { // procedural voice: master gain + node list = the gate's stop handle
      const sv = createSynthVoice(this.ctx, this.sfx);
      vg.stop = () => sv.stop(); this.activeSynth = sv;
      this.vbus = sv;
      try { SYNTH[slot](this, opts); } finally { this.vbus = null; }
      return;
    }
    SYNTH[slot]?.(this, opts);
  }
  // Hold the chant bed down for `sec` (+ release) so a dub line / stab is the only voice.
  duckChant(sec) {
    if (!this.ctx || !this.bed) return;
    const g = this.bed.gain, t = this.ctx.currentTime, low = Math.pow(10, CHANT.duckDb / 20);
    const until = Math.max(this.chantDuckEnd || 0, t + sec);
    this.chantDuckEnd = until;
    g.cancelScheduledValues(t); g.setValueAtTime(g.value, t);
    g.linearRampToValueAtTime(low, t + 0.03);
    g.setValueAtTime(low, until); g.linearRampToValueAtTime(1, until + 0.3);
  }
  get isVoiceBusy() { return this.ctx ? this.gate.busy(this.ctx.currentTime) : false; }

  // Every music change bumps musicTok: a load that finishes after a newer change (or a stop) is dropped, so at most one
  // music source is ever live. The old source is stopped synchronously before anything new starts.
  music(slot, force = false) {
    this.wantMusic = slot; this.juke = false;
    if (!this.ctx || (!force && this.current === slot)) return;
    this.stopMusic();
    this.current = slot;
    const tok = this.musicTok;
    this.loaded.then(() => this.startWhenReady(tok, this.slotId(slot), slot));
  }
  // Jukebox: play one Mogul loop by file id (loops like the game beds). Never falls back to the menu bed.
  playTrack(file) {
    if (!this.ctx) return;
    this.stopMusic();
    this.juke = true; this.wantMusic = null; this.current = 'jukebox:' + file;
    const tok = this.musicTok;
    this.loaded.then(() => this.startWhenReady(tok, file, null));
  }
  async startWhenReady(tok, id, slot) {
    const mog = await this.mogulBuf(id);
    if (tok !== this.musicTok || !this.ctx) return;
    if (!mog && slot && !(await this.legacyBuf(slot))) { /* fall through to synth / silence */ }
    if (tok !== this.musicTok) return;
    const buf = mog || (slot && this.buffers[slot]);
    if (buf) {
      this.stopSources();
      const src = this.ctx.createBufferSource(); src.buffer = buf; src.loop = true; // sample-exact seamless loops
      if (mog && LOOP_SAMPLES[id]) { // exact seamless loop: loop the manifest sample count; never past the decoded buffer
        const sec = LOOP_SAMPLES[id] / 48000;
        src.loopStart = 0; src.loopEnd = Math.min(sec, buf.duration);
        this.loopLen = { id, frames: buf.length, sec, trimmed: Math.abs(buf.duration - sec) > 1 / 48000 };
      }
      this.bedVol = mog ? bgmVol(id) : BGM_VOL;
      this.bgm.gain.cancelScheduledValues(this.ctx.currentTime); this.bgm.gain.setValueAtTime(this.bedVol, this.ctx.currentTime);
      src.connect(this.bed); src.start(); this.src = src;
      if (mog) this.gate.setChant(VOICE_BEDS.has(id) ? this.ctx.currentTime : null, true);
      else this.gate.setChant(SLOTS[slot]?.chant && this.files?.[slot] === CHANT.file ? this.ctx.currentTime : null);
    } else if (slot && !SLOTS[slot]?.quiet) { this.seq = startSequencer(this, slot); this.gate.setChant(null); }
  }
  stopSources() {
    if (this.src) { try { this.src.stop(); } catch { /* already stopped */ } this.src = null; }
    if (this.seq) { clearInterval(this.seq); this.seq = null; }
  }
  stopMusic() {
    this.musicTok = (this.musicTok || 0) + 1; // cancels a pending lazy start
    this.stopSources();
    this.current = null;
    this.gate.setChant(null);
  }
}

// ---------------------------------------------------------------- procedural fallback synths
function env(a, t, peak, atk, dec) { const g = a.ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + atk); g.gain.exponentialRampToValueAtTime(0.0001, t + atk + dec); return g; }
function noise(a, t, dur, f, q, peak, type = 'bandpass', dest) {
  const c = a.ctx, s = c.createBufferSource(); s.buffer = a.noise;
  const fl = c.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q;
  const g = env(a, t, peak, 0.004, dur); s.connect(fl).connect(g).connect(dest || a.vbus?.g || a.sfx); s.start(t); s.stop(t + dur + 0.05);
  a.vbus?.add(s);
  return fl;
}
function tone(a, t, f, dur, peak, type = 'sine', f2, dest) {
  const c = a.ctx, o = c.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t);
  if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur);
  const g = env(a, t, peak, 0.004, dur); o.connect(g).connect(dest || a.vbus?.g || a.sfx); o.start(t); o.stop(t + dur + 0.05);
  a.vbus?.add(o);
}
function bell(a, t, base, dur, peak) { for (const [m, p] of [[1, 1], [2.76, 0.5], [5.4, 0.3], [8.9, 0.15]]) tone(a, t, base * m, dur / m ** 0.3, peak * p); }

// ---------------------------------------------------------------- 1970s dubbed kung fu synths (Web Audio, no files)
// Leather-slap transients with a dubbed "flam" (a second slap ~20 ms later), woody body thumps, whip-crack snaps,
// bamboo-wind sweeps, wood-block clacks and a gong/thud KO. r = pitch factor, v = gain factor (see variation()).
const swoosh = (a, t, dur, f0, f1, q, peak, type = 'bandpass') => { const f = noise(a, t, dur, f0, q, peak, type); f.frequency.exponentialRampToValueAtTime(f1, t + dur); return f; };
const slap = (a, t, r, v, hi = 3200) => { noise(a, t, 0.03, hi * r, 0.8, 0.55 * v, 'highpass'); noise(a, t, 0.06, 1100 * r, 1.4, 0.45 * v); };
export const KF = {
  kf_whoosh_light: (a, r, v) => { swoosh(a, a.ctx.currentTime, 0.1, 700 * r, 2600 * r, 1.1, 0.22 * v); },
  kf_whoosh_kick: (a, r, v) => { swoosh(a, a.ctx.currentTime, 0.14, 450 * r, 2400 * r, 1.0, 0.3 * v); },
  kf_whoosh_heavy: (a, r, v) => { const t = a.ctx.currentTime; swoosh(a, t, 0.22, 300 * r, 1800 * r, 0.8, 0.38 * v); tone(a, t, 90 * r, 0.2, 0.18 * v, 'triangle', 140 * r); },
  kf_flying: (a, r, v) => { // dramatic WHOOSH ... SNAP!
    const t = a.ctx.currentTime; swoosh(a, t, 0.2, 280 * r, 3400 * r, 1.2, 0.4 * v);
    noise(a, t + 0.19, 0.02, 5200 * r, 0.7, 0.55 * v, 'highpass'); tone(a, t + 0.19, 1900 * r, 0.03, 0.12 * v, 'square', 900 * r);
  },
  kf_sweep_whoosh: (a, r, v) => { const t = a.ctx.currentTime; swoosh(a, t, 0.26, 2200 * r, 320 * r, 0.9, 0.32 * v, 'lowpass'); tone(a, t + 0.08, 240 * r, 0.12, 0.08 * v, 'triangle', 160 * r); },
  kf_punch: (a, r, v) => { const t = a.ctx.currentTime; slap(a, t, r, v); tone(a, t, 190 * r, 0.09, 0.7 * v, 'sine', 70 * r); tone(a, t, 2600 * r, 0.012, 0.14 * v, 'square'); slap(a, t + 0.018, r * 0.92, v * 0.45); },
  kf_punch_heavy: (a, r, v) => { const t = a.ctx.currentTime; slap(a, t, r, v * 1.1, 2800); tone(a, t, 120 * r, 0.22, 0.85 * v, 'sine', 40 * r); noise(a, t, 0.15, 500 * r, 0.7, 0.35 * v, 'lowpass'); slap(a, t + 0.02, r * 0.9, v * 0.5); },
  kf_kick: (a, r, v) => { // whip-crack snap + body thump
    const t = a.ctx.currentTime; noise(a, t, 0.025, 4200 * r, 0.7, 0.6 * v, 'highpass'); tone(a, t, 140 * r, 0.16, 0.85 * v, 'sine', 45 * r);
    noise(a, t, 0.1, 700 * r, 1, 0.45 * v); slap(a, t + 0.022, r * 0.9, v * 0.4);
  },
  kf_kick_heavy: (a, r, v) => { KF.kf_kick(a, r, v); const t = a.ctx.currentTime; tone(a, t, 85 * r, 0.32, 0.9 * v, 'sine', 32 * r); noise(a, t, 0.25, 350 * r, 0.7, 0.35 * v, 'lowpass'); },
  kf_sweep_hit: (a, r, v) => { const t = a.ctx.currentTime; tone(a, t, 210 * r, 0.09, 0.55 * v, 'triangle', 105 * r); noise(a, t, 0.05, 650 * r, 5, 0.5 * v); tone(a, t + 0.01, 95 * r, 0.12, 0.5 * v, 'sine', 50 * r); },
  kf_block: (a, r, v) => { const t = a.ctx.currentTime; tone(a, t, 1150 * r, 0.07, 0.42 * v); tone(a, t, 1720 * r, 0.05, 0.22 * v); noise(a, t, 0.02, 2500 * r, 6, 0.4 * v); },
  kf_tank: (a, r, v) => { const t = a.ctx.currentTime; tone(a, t, 95 * r, 0.2, 0.7 * v, 'sine', 40 * r); noise(a, t, 0.12, 400 * r, 1.2, 0.45 * v); },
  kf_ko: (a, r, v) => { const t = a.ctx.currentTime; slap(a, t, r, v * 1.1, 2600); tone(a, t, 72 * r, 0.45, 1.0 * v, 'sine', 28 * r); noise(a, t, 0.3, 420 * r, 0.7, 0.5 * v, 'lowpass'); bell(a, t + 0.02, 196 * r, 1.1, 0.08 * v); },
  kf_gong_start: (a, r, v) => { const t = a.ctx.currentTime; for (const [f, p] of [[110, 0.4], [169, 0.26], [254, 0.18], [351, 0.1]]) tone(a, t, f * r, 1.8, p * v, 'sine', f * r * 0.985); noise(a, t, 0.3, 280, 0.7, 0.12 * v); },
};

const SYNTH = {
  sfx_punch: (a) => { const t = a.ctx.currentTime; noise(a, t, 0.07, 1800, 1.2, 0.6); tone(a, t, 2400, 0.02, 0.2, 'square'); },
  sfx_kick: (a) => { const t = a.ctx.currentTime; tone(a, t, 140, 0.16, 0.8, 'sine', 50); noise(a, t, 0.1, 900, 1, 0.5); },
  sfx_dropkick: (a) => { const t = a.ctx.currentTime; const f = noise(a, t, 0.22, 400, 0.8, 0.35); f.frequency.exponentialRampToValueAtTime(3000, t + 0.2); tone(a, t + 0.05, 120, 0.22, 0.8, 'sine', 40); },
  sfx_whoosh: (a) => { const t = a.ctx.currentTime; const f = noise(a, t, 0.12, 600, 0.9, 0.25); f.frequency.exponentialRampToValueAtTime(2500, t + 0.12); },
  sfx_clutch: (a) => { const t = a.ctx.currentTime; tone(a, t, 1250, 0.04, 0.6, 'square'); bell(a, t, 660, 1.4, 0.35); },
  sfx_gong: (a) => { const t = a.ctx.currentTime; for (const [f, p] of [[98, 0.6], [151, 0.4], [227, 0.3], [313, 0.2], [446, 0.12]]) tone(a, t, f, 2.6, p, 'sine', f * 0.98); noise(a, t, 0.5, 300, 0.7, 0.2); },
  sfx_shoji: (a) => { const t = a.ctx.currentTime; for (let i = 0; i < 6; i++) noise(a, t + i * 0.025, 0.05, 2500 + i * 300, 2, 0.4); tone(a, t, 300, 0.06, 0.4, 'square', 120); },
  sfx_wok_deflect: (a) => { const t = a.ctx.currentTime; for (const f of [520, 1340, 2210, 3100]) tone(a, t, f, 0.45, 0.18, 'sine'); },
  sfx_boss_ko: (a) => { SYNTH.sfx_gong(a); const t = a.ctx.currentTime; tone(a, t, 70, 0.8, 0.9, 'sine', 30); },
  sfx_rude: (a) => { const t = a.ctx.currentTime; tone(a, t, 1400, 0.45, 0.35, 'triangle', 300); tone(a, t + 0.4, 200, 0.2, 0.4, 'square', 260); },
  sfx_kiai: (a) => { const t = a.ctx.currentTime; tone(a, t, 320, 0.22, 0.3, 'sawtooth', 220); noise(a, t, 0.15, 1100, 3, 0.25); },
  sfx_kiai_2: (a) => SYNTH.sfx_kiai(a),
  sfx_wave_clear: (a) => { const t = a.ctx.currentTime; [0, 0.12, 0.24].forEach((d, i) => tone(a, t + d, [659, 784, 988][i], 0.5, 0.25, 'triangle')); },
  sfx_hurt: (a) => { const t = a.ctx.currentTime; tone(a, t, 110, 0.18, 0.7, 'sine', 60); noise(a, t, 0.08, 500, 1, 0.4); },
  sfx_blade_hi: (a) => { const t = a.ctx.currentTime; tone(a, t, 1500, 0.28, 0.16, 'sine', 2900); bell(a, t + 0.05, 1320, 0.5, 0.08); },
  sfx_blade_lo: (a) => { const t = a.ctx.currentTime; noise(a, t, 0.32, 420, 2.5, 0.35); tone(a, t, 82, 0.34, 0.45, 'sawtooth', 64); },
  sfx_flash: (a) => { const t = a.ctx.currentTime; tone(a, t, 1800, 0.03, 0.25, 'square'); },
  sfx_meilan: (a) => { // sharp-tongued, quick: ~2.4 s of higher dub blips with a rising tag at the end
    const t = a.ctx.currentTime;
    for (let i = 0; i < 22; i++) { const f = 300 + (i * 7 % 5) * 34; tone(a, t + i * 0.1, f, 0.075, 0.1, 'triangle', f * 0.85); }
    tone(a, t + 2.2, 380, 0.18, 0.12, 'triangle', 520);
  },
  sfx_voice: (a, o) => { const t = a.ctx.currentTime; const f = 140 + (o.i || 0) % 5 * 18; tone(a, t, f, 0.07, 0.12, 'sawtooth', f * 0.8); noise(a, t, 0.05, 900, 4, 0.1); },
};

// Tiny 16-step pattern sequencer used only when a loop OGG is unavailable.
function startSequencer(a, slot) {
  const spec = { bgm_bridge: [160, 82.41, [0, 3, 5, 7, 10]], bgm_boss: [128, 73.42, [0, 3, 5, 7, 10]], bgm_frenzy: [144, 110, [0, 3, 5, 6, 7, 10]] }[slot] || [140, 82.41, [0, 3, 5, 7, 10]];
  const [bpm, root, scale] = spec, stepDur = 60 / bpm / 4;
  let next = a.ctx.currentTime + 0.05, step = 0;
  const dest = a.bgm;
  const tick = () => {
    while (next < a.ctx.currentTime + 0.12) {
      const s = step % 16;
      if (s % 4 === 0) tone(a, next, 120, 0.25, 0.5, 'sine', 45, dest);                          // taiko
      if (s === 4 || s === 12) noise(a, next, 0.12, 1800, 0.8, 0.3, 'bandpass', dest);        // snare
      if (s % 2 === 1) noise(a, next, 0.03, 8000, 1, 0.08, 'highpass', dest);                 // hat
      if ([0, 2, 3, 6, 8, 10, 11, 14].includes(s)) tone(a, next, root, stepDur * 0.9, 0.22, 'sawtooth', null, dest); // gallop bass
      if (step % 32 < 16 && s % 3 === 0) { const n = scale[(step * 7 + s) % scale.length]; tone(a, next, root * 4 * Math.pow(2, n / 12), 0.35, 0.12, 'triangle', null, dest); } // koto pluck
      next += stepDur; step++;
    }
  };
  tick();
  return setInterval(tick, 25);
}
