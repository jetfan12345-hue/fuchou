// Voice / stinger hook registry for the upcoming ElevenLabs pass (Mogul).
// Each named slot may point at a recorded file listed in assets/audio/voice/manifest.json.
// A slot with no listed file (or a file that fails to load) falls back to a procedural Web Audio cue,
// so the game sounds complete today and plays the recorded lines automatically once they are dropped in.
// Nothing is fetched unless the manifest lists it, so an empty manifest costs zero requests.

export const HOOK_SLOTS = [
  ...Array.from({ length: 12 }, (_, i) => 'boss_intro_' + (i + 1)),
  'signature_move', 'combo_milestone', 'level_clear', 'rank_s', 'player_ko', 'hit_heavy', 'hit_light', 'parry',
];

// Procedural fallback per slot: an existing audio cue / slot name understood by src/audio/audio.js.
export const HOOK_FALLBACK = {
  signature_move: { cue: 'flying_impact', gain: 0.9 },
  combo_milestone: { play: 'sfx_kiai', gain: 0.7 },
  level_clear: { play: 'sfx_wave_clear', gain: 0.8 },
  rank_s: { play: 'sfx_gong', gain: 0.8 },
  player_ko: { cue: 'hurt', gain: 1 },
  hit_heavy: { cue: 'punch_heavy', gain: 0.9 },
  hit_light: { cue: 'punch', gain: 0.8 },
  parry: { cue: 'parry', gain: 0.9 },
};
for (let i = 1; i <= 12; i++) HOOK_FALLBACK['boss_intro_' + i] = { play: 'sfx_gong', gain: 0.9, rate: 0.92 };

export class VoiceHooks {
  constructor(audio, base = 'assets/audio/voice/') {
    this.audio = audio;
    this.base = base;
    this.files = {};      // slot -> filename (from manifest)
    this.buffers = {};    // slot -> AudioBuffer
    this.loading = null;
    this.log = [];        // last triggers, for QA: { slot, via }
    this.manifestLoaded = false;
  }
  async loadManifest(fetchFn = globalThis.fetch) {
    if (this.loading) return this.loading;
    this.loading = (async () => {
      try {
        const res = await fetchFn(this.base + 'manifest.json');
        if (res && res.ok) {
          const m = await res.json();
          for (const [slot, file] of Object.entries(m.files || {})) if (HOOK_SLOTS.includes(slot) && typeof file === 'string') this.files[slot] = file;
        }
      } catch { /* no manifest: procedural fallbacks only */ }
      this.manifestLoaded = true;
    })();
    return this.loading;
  }
  async buffer(slot) {
    if (this.buffers[slot]) return this.buffers[slot];
    const file = this.files[slot], a = this.audio;
    if (!file || !a?.ctx) return null;
    try {
      const res = await fetch(this.base + file);
      if (!res.ok) return null;
      const buf = await a.ctx.decodeAudioData(await res.arrayBuffer());
      this.buffers[slot] = buf;
      return buf;
    } catch { return null; }
  }
  fallback(slot, opts) {
    const f = HOOK_FALLBACK[slot], a = this.audio;
    if (!f || !a) return 'none';
    if (f.cue && a.cue) return a.cue(f.cue, { gain: (f.gain ?? 1) * (opts.gain ?? 1) }) || 'cue';
    if (f.play && a.play) { a.play(f.play, { gain: (f.gain ?? 1) * (opts.gain ?? 1), rate: f.rate || 1 }); return 'play'; }
    return 'none';
  }
  // Fire a hook. Recorded file wins when decoded; otherwise the procedural fallback plays now.
  trigger(slot, opts = {}) {
    const a = this.audio;
    const note = (via) => { this.log.push({ slot, via }); if (this.log.length > 40) this.log.shift(); };
    if (!HOOK_SLOTS.includes(slot)) return 'unknown';
    if (a?.muted) { note('muted'); return 'muted'; }
    if (this.files[slot] && a?.ctx) {
      if (this.buffers[slot]) { this.playBuf(this.buffers[slot], opts); note('file'); return 'file'; }
      this.buffer(slot).then(buf => { if (buf && !a.muted) this.playBuf(buf, opts); else this.fallback(slot, opts); });
      // first trigger while decoding: procedural fallback keeps the moment audible
      const via = this.fallback(slot, opts); note('fallback:' + via); return 'fallback';
    }
    const via = this.fallback(slot, opts); note('fallback:' + via); return 'fallback';
  }
  playBuf(buf, opts) {
    const a = this.audio, ctx = a.ctx;
    const src = ctx.createBufferSource(); src.buffer = buf;
    const g = ctx.createGain(); g.gain.value = opts.gain ?? 1;
    src.connect(g).connect(a.sfx || ctx.destination);
    src.start(ctx.currentTime + (opts.delay || 0));
  }
  manifest() {
    return HOOK_SLOTS.map(slot => ({ slot, file: this.files[slot] || null, fallback: HOOK_FALLBACK[slot] }));
  }
}
