// Boss comedy barks + shared comedy SFX (Mogul v1, assets/audio/voice/manifest.json).
// Rules: ONE voice at a time (a new bark cuts the current one with a short fade, never overlaps), random clip per
// event with no immediate repeat, music ducked ~4 dB under a bark, MP3 twin when Ogg Vorbis is unsupported (iOS Safari).
// Lazy: the manifest is read at boot (tiny); a boss's clips load only when his intro banner starts.
const BARK_EVENTS = ['tell', 'hit', 'dizzy'];

export class BossBarks {
  constructor(audio, hooks) {
    this.audio = audio;
    this.hooks = hooks;       // VoiceHooks (shares its manifest fetch)
    this.manifest = null;
    this.buffers = {};        // path -> AudioBuffer | Promise
    this.last = {};           // boss:event -> last index
    this.cur = null;          // { src, gain, end, kind, file }
    this.log = [];            // QA: { t, kind, boss, event, file, start, end, cut }
    this.overlaps = 0;
    this.ogg = null;
  }
  useOgg() {
    if (this.ogg == null) this.ogg = this.audio?.canOgg ? this.audio.canOgg() : true;
    return this.ogg;
  }
  setManifest(m) { if (m && m.bosses) this.manifest = m; }
  pick(list, key) {
    if (!list || !list.length) return null;
    let i = Math.floor(Math.random() * list.length);
    if (list.length > 1 && i === this.last[key]) i = (i + 1) % list.length;
    this.last[key] = i;
    return list[i];
  }
  pathOf(c) { return this.useOgg() ? c.file : (c.mp3 || c.file); }
  async load(path) {
    const a = this.audio;
    if (!a?.ctx || !path) return null;
    if (this.buffers[path] instanceof Promise) return this.buffers[path];
    if (this.buffers[path]) return this.buffers[path];
    this.buffers[path] = (async () => {
      try {
        const res = await fetch(path);
        if (!res.ok) return null;
        return await a.ctx.decodeAudioData(await res.arrayBuffer());
      } catch { return null; }
    })().then(buf => { this.buffers[path] = buf; return buf; });
    return this.buffers[path];
  }
  // Called on the boss intro: fetch this boss's barks + the shared comedy SFX in the background.
  preload(boss) {
    const m = this.manifest; if (!m) return;
    const b = m.bosses?.[boss];
    const clips = b ? BARK_EVENTS.flatMap(e => b[e] || []) : [];
    for (const c of clips) this.load(this.pathOf(c));
    for (const c of Object.values(m.shared_sfx || {})) this.load(this.pathOf(c));
  }
  busy() { const ctx = this.audio?.ctx; return !!(this.cur && ctx && ctx.currentTime < this.cur.end - 0.01); }
  cut(fade = 0.04) {
    const c = this.cur, ctx = this.audio?.ctx;
    if (!c || !ctx) return;
    const t = ctx.currentTime;
    try { c.gain.gain.cancelScheduledValues(t); c.gain.gain.setValueAtTime(c.gain.gain.value, t); c.gain.gain.linearRampToValueAtTime(0, t + fade); c.src.stop(t + fade + 0.005); } catch { /* already stopped */ }
    const l = this.log.find(e => e.src === c.src); if (l) { l.cut = +t.toFixed(3); l.end = +Math.min(l.end, t + fade).toFixed(3); }
    this.cur = null;
  }
  start(buf, kind, boss, event, file, gain = 1) {
    const a = this.audio, ctx = a?.ctx;
    if (!buf || !ctx || a.muted) return false;
    if (this.busy()) { this.cut(); }  // cut, never overlap
    const src = ctx.createBufferSource(); src.buffer = buf;
    const g = ctx.createGain(); g.gain.value = gain;
    src.connect(g).connect(a.sfx || ctx.destination);
    const t = ctx.currentTime + 0.005;
    src.start(t);
    const end = t + buf.duration;
    // overlap audit: compare with every earlier logged voice still sounding
    for (const e of this.log) if (e.end > t + 0.002 && (e.cut == null || e.cut > t + 0.002)) this.overlaps++;
    this.cur = { src, gain: g, end, kind };
    this.log.push({ t: +t.toFixed(3), kind, boss, event, file, start: +t.toFixed(3), end: +end.toFixed(3), cut: null, src });
    if (this.log.length > 400) this.log.shift();
    if (kind === 'bark' && a.duck) a.duck(-4, Math.round(buf.duration * 1000) + 200);
    return true;
  }
  // event: 'tell' | 'hit' | 'dizzy'
  bark(boss, event) {
    const b = this.manifest?.bosses?.[boss]; if (!b) return 'no-manifest';
    const c = this.pick(b[event], boss + ':' + event); if (!c) return 'no-clip';
    const path = this.pathOf(c);
    const buf = this.buffers[path];
    if (buf && !(buf instanceof Promise)) return this.start(buf, 'bark', boss, event, path) ? 'file' : 'skipped';
    // not decoded yet: load, play if it arrives quickly (never late enough to confuse the tell)
    const at = performance.now();
    this.load(path).then(bf => { if (bf && performance.now() - at < 350) this.start(bf, 'bark', boss, event, path); });
    return 'loading';
  }
  // Mash "nope": comedy boing through the same one-voice gate. Cuts a bark still playing so the joke is heard.
  nope(boss = null) {
    const c = this.manifest?.shared_sfx?.boing; if (!c) return 'no-clip';
    const path = this.pathOf(c), buf = this.buffers[path];
    if (buf && !(buf instanceof Promise)) return this.start(buf, 'sfx', boss, 'tell_mash', path, 0.95) ? 'file' : 'skipped';
    const at = performance.now();
    this.load(path).then(bf => { if (bf && performance.now() - at < 350) this.start(bf, 'sfx', boss, 'tell_mash', path, 0.95); });
    return 'loading';
  }
  sfx(name, boss = null, gain = 0.9) {
    const c = this.manifest?.shared_sfx?.[name]; if (!c) return 'no-clip';
    if (this.busy()) return 'busy'; // never on top of a voice
    const path = this.pathOf(c), buf = this.buffers[path];
    if (buf && !(buf instanceof Promise)) return this.start(buf, 'sfx', boss, name, path, gain) ? 'file' : 'skipped';
    this.load(path);
    return 'loading';
  }
  qa() { return { overlaps: this.overlaps, ogg: this.useOgg(), log: this.log.map(({ src, ...e }) => e) }; }
}
