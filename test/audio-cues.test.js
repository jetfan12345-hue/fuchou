import { TRACKS } from '../src/jukebox.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { Audio, CUES, MOGUL_SFX, MOGUL_MUSIC, MUSIC_MAP, STINGERS, KF, SLOTS, variation } from '../src/audio/audio.js';

const root = new URL('../', import.meta.url);
const manifest = JSON.parse(readFileSync(new URL('assets/audio/manifest.json', root)));

test("Mogul's kung fu pack: every id has a cue / music slot, every cue has a working fallback", () => {
  const used = new Set(Object.values(CUES).flatMap(c => c.files));
  for (const id of MOGUL_SFX) assert.ok(used.has(id), `${id} is wired to a cue`);
  for (const [name, c] of Object.entries(CUES)) {
    for (const id of c.files) assert.ok(MOGUL_SFX.includes(id), `${name}: ${id} is a Mogul id`);
    assert.ok(c.legacy ? SLOTS[c.legacy] : typeof KF[c.synth] === 'function', `${name} has a fallback`);
  }
  const music = new Set([...Object.values(MUSIC_MAP), ...Object.values(STINGERS), 'menu_loop_ace_hybrid', ...TRACKS.map(t => t.file)]); // title bed when ?music=hybrid + jukebox tracks
  for (const id of MOGUL_MUSIC) assert.ok(music.has(id), `${id} plays somewhere`);
  for (const slot of Object.keys(MUSIC_MAP)) assert.ok(SLOTS[slot], slot);
});

test('manifest: only files that exist are listed (no 404s), every OGG has an iOS-safe MP3 twin', () => {
  for (const k of ['files', 'mp3', 'sfx', 'music']) assert.ok(Array.isArray(manifest[k]), k);
  for (const f of [...manifest.files, ...manifest.mp3]) assert.ok(existsSync(new URL('assets/audio/' + f, root)), f);
  for (const id of manifest.sfx) assert.ok(existsSync(new URL(`assets/audio/sfx/${id}.mp3`, root)), id);
  for (const id of manifest.music) assert.ok(existsSync(new URL(`assets/audio/music/${id}.mp3`, root)), id);
  for (const f of manifest.files) assert.ok(manifest.mp3.includes(f.replace(/\.ogg$/, '.mp3')), `${f} has an mp3 twin`);
});

test('hit variation: ±7% pitch, ±8% gain, rising (capped) with the combo', () => {
  const lo = variation(0, () => 0), hi = variation(0, () => 1);
  assert.ok(Math.abs(lo.rate - 0.93) < 1e-9 && Math.abs(hi.rate - 1.07) < 1e-9);
  assert.ok(Math.abs(lo.gain - 0.92) < 1e-9 && Math.abs(hi.gain - 1.08) < 1e-9);
  const mid = (c) => variation(c, () => 0.5);
  assert.ok(mid(6).rate > mid(0).rate && mid(12).rate > mid(6).rate);
  assert.equal(mid(12).rate, mid(40).rate, 'capped at 12');
  assert.ok(Math.abs(mid(12).rate - 1.12) < 1e-9);
});

test('iOS unlock rules are in place: sync unlock, silent buffer, audioSession playback, page-lifecycle re-resume', () => {
  const src = readFileSync(new URL('src/audio/audio.js', root), 'utf8');
  assert.match(src, /audioSession\.type = 'playback'/);
  assert.match(src, /createBuffer\(1, 1, 22050\)/);
  for (const ev of ['touchstart', 'touchend', 'pointerdown', 'click', 'keydown', 'visibilitychange', 'pageshow']) assert.ok(src.includes(`'${ev}'`), ev);
  assert.doesNotMatch(src, /async unlock\(/, 'unlock stays synchronous inside the gesture');
});

// ---------------------------------------------------------------- mock AudioContext: graph, limiter, mute, persistence
function mockEnv(store = new Map()) {
  const nodes = [];
  const param = (v) => ({ value: v, setTargetAtTime(x) { this.value = x; }, setValueAtTime(x) { this.value = x; }, cancelScheduledValues() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {} });
  const node = (kind, extra = {}) => { const n = { kind, outs: [], connect(t) { this.outs.push(t); return t; }, disconnect() {}, ...extra }; nodes.push(n); return n; };
  class MockAC {
    constructor() { this.state = 'running'; this.sampleRate = 48000; this.currentTime = 0; this.destination = node('destination'); }
    createGain() { return node('gain', { gain: param(1) }); }
    createDynamicsCompressor() { return node('comp', { threshold: param(-24), knee: param(30), ratio: param(12), attack: param(0.003), release: param(0.25) }); }
    createBuffer(ch, len, sr) { return { length: len, sampleRate: sr, duration: len / sr, getChannelData: () => new Float32Array(len) }; }
    createBufferSource() { return node('src', { playbackRate: param(1), start() {}, stop() {} }); }
    createBiquadFilter() { return node('filter', { type: '', frequency: param(350), Q: param(1) }); }
    createOscillator() { return node('osc', { type: '', frequency: param(440), start() {}, stop() {} }); }
    resume() { this.state = 'running'; return Promise.resolve(); }
    suspend() { this.state = 'suspended'; return Promise.resolve(); }
    decodeAudioData() { return Promise.reject(new Error('no decode in mock')); }
  }
  globalThis.AudioContext = MockAC;
  globalThis.localStorage = { getItem: (k) => store.has(k) ? store.get(k) : null, setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) };
  globalThis.fetch = async () => ({ ok: false });
  return { store, nodes };
}
const reaches = (from, to, seen = new Set()) => from === to || (!seen.has(from) && seen.add(from) && from.outs.some(n => reaches(n, to, seen)));

test('audio graph reaches the speakers: sfx + bgm -> master -> comp -> ctx.destination, limiter -6 / 16:1, mute 0 <-> 1', async () => {
  mockEnv();
  const a = new Audio('assets/audio/');
  a.unlock(); await a.loaded;
  const dest = a.ctx.destination;
  assert.ok(a.comp.outs.includes(dest), 'comp connects to ctx.destination');
  assert.ok(reaches(a.sfx, dest), 'sfx bus reaches ctx.destination');
  assert.ok(reaches(a.bgm, dest) && reaches(a.bed, dest), 'music bus reaches ctx.destination');
  assert.ok(a.master.outs.includes(a.comp) && a.sfx.outs.includes(a.master) && a.bgm.outs.includes(a.master));
  assert.equal(a.comp.threshold.value, -6); assert.equal(a.comp.ratio.value, 16);
  assert.equal(a.comp.release.value, 0.12);
  assert.equal(a.bgm.gain.value, 0.45); assert.equal(a.sfx.gain.value, 1.0);
  assert.equal(a.muted, false); assert.equal(a.master.gain.value, 1, 'starts unmuted');
  a.setMuted(true); assert.equal(a.master.gain.value, 0);
  a.setMuted(false); assert.equal(a.master.gain.value, 1);
  assert.equal(a.toggleMute(), true); assert.equal(a.master.gain.value, 0);
  assert.equal(a.toggleMute(), false); assert.equal(a.master.gain.value, 1);
});

test('mute persists under fuchou.muted.v2 only (an old fuchou.muted=1 does not silence a fresh session)', async () => {
  const { store } = mockEnv(new Map([['fuchou.muted', '1']]));
  const a = new Audio('assets/audio/');
  assert.equal(a.muted, false, 'legacy key ignored');
  a.unlock(); await a.loaded;
  a.setMuted(true);
  assert.equal(store.get('fuchou.muted.v2'), '1');
  const b = new Audio('assets/audio/');
  assert.equal(b.muted, true, 'v2 mute survives a reload');
  b.unlock(); await b.loaded;
  assert.equal(b.master.gain.value, 0);
  b.setMuted(false);
  assert.equal(store.get('fuchou.muted.v2'), '0');
  assert.equal(new Audio('assets/audio/').muted, false);
});

test('flying side kick cues: launch = sfx_kick_flying, contact = sfx_kick_flying_impact, both with synth fallbacks', () => {
  assert.deepEqual(CUES.flying.files, ['sfx_kick_flying']);
  assert.deepEqual(CUES.flying_impact.files, ['sfx_kick_flying_impact']);
  for (const id of ['sfx_kick_flying', 'sfx_kick_flying_impact']) {
    assert.ok(MOGUL_SFX.includes(id), id + ' is loaded');
    assert.ok(manifest.sfx.includes(id) && existsSync(new URL('assets/audio/sfx/' + id + '.mp3', root)), id + ' shipped');
  }
  assert.equal(typeof KF[CUES.flying.synth], 'function'); assert.equal(typeof KF[CUES.flying_impact.synth], 'function');
  const main = readFileSync(new URL('src/main.js', root), 'utf8');
  assert.match(main, /case 'jumpkick': whooshed = 'kick'; if \(game\.player\.fly\) audio\.cue\('flying'\)/, 'launch plays flying');
  assert.match(main, /k === 'airkick'\) audio\.cue\(game\.player\.fly \? 'flying_impact' : 'kick_heavy'/, 'contact plays flying_impact');
});
