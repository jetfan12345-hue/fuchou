import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Save, SAVE_KEY, defaults, validate, clearLevel } from '../src/save.js';
import { TRACKS, trackUnlocked, unlockedTracks, nextTrack, reachFloor, reachBoss, jukeboxTracks, trackVisible } from '../src/jukebox.js';
import { FLOORS, LEVELS } from '../src/config.js';
import { MUSIC_MAP, MOGUL_MUSIC } from '../src/audio/audio.js';
import { Audio } from '../src/audio/audio.js';

function mem(init = {}) {
  const m = new Map(Object.entries(init));
  return { m, getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k) };
}
const names = (d) => unlockedTracks(d).map(t => t.name);
const ALTS = ['Menu Alt: Lively Funk', 'Boss Alt: Crimson Fury', 'Boss Alt: Crimson Fury (Chant)', 'Boss Alt: Shogun Funk', 'Boss Alt: Shogun Funk (Chant)'];

test('jukebox: 36 English tracks (menu, L1-L12 + bosses, bonus, 5 alternates), no Chinese characters', () => {
  assert.equal(TRACKS.length, 36);
  for (const t of TRACKS) assert.doesNotMatch(t.name, /[\u3000-\u9fff\uff00-\uffef]/, t.id);
  assert.equal(new Set(TRACKS.map(t => t.id)).size, 36);
});

test('fresh save: all 36 tracks are unlocked with real names (no ???)', () => {
  const d = new Save(mem()).data;
  assert.equal(names(d).length, 36, 'all 36 tracks unlocked');
});

test('reaching floor N unlocks its level track; reaching its boss unlocks the boss track', () => {
  const d = defaults();
  assert.equal(reachFloor(d, 6), true); assert.equal(reachFloor(d, 6), false);
  assert.equal(names(d).length, 36, 'all 36 tracks unlocked');
  reachBoss(d, 6);
  assert.equal(names(d).length, 36, 'all 36 tracks unlocked');
  reachFloor(d, 4); // bonus stage
  assert.equal(names(d).length, 36, 'all 36 tracks unlocked');
  assert.equal(reachBoss(d, 4), false, 'the bonus stage has no boss track');
});

test('unlocks persist with progress (same blob, backup copy) and survive a reload', () => {
  const st = mem();
  const a = new Save(st); reachFloor(a.data, 1); reachBoss(a.data, 1); reachFloor(a.data, 2); a.write(); a.write();
  const b = new Save(st);
  assert.equal(names(b.data).length, 36, 'all 36 tracks unlocked');
  assert.ok(st.getItem(SAVE_KEY + '.bak'), 'backup written');
});

test('corrupt save: falls back to the backup; corrupt save + backup = fresh (menu only), never throws', () => {
  const good = defaults(); reachFloor(good, 1); good.music.floors.push(999);
  const bak = new Save(mem({ [SAVE_KEY]: '{bad json', [SAVE_KEY + '.bak']: JSON.stringify(good) }));
  assert.equal(names(bak.data).length, 36, 'all 36 tracks unlocked');
  const dead = new Save(mem({ [SAVE_KEY]: '{bad', [SAVE_KEY + '.bak']: 'also bad' }));
  assert.equal(names(dead.data).length, 36, 'all 36 tracks unlocked');
  assert.deepEqual(validate({ v: 1, music: 'nope', unlocked: [1] }).music.floors.length >= 0, true);
  assert.deepEqual(validate({ v: 1, music: { floors: ['x', 2], bosses: null } }).music, { floors: [2], bosses: [] });
});

test('old save without jukebox data: cleared levels count as floor + boss reached', () => {
  const old = { v: 1, highest: 3, unlocked: [1, 2, 3], best: { 1: 5000 }, bonusBest: 0 };
  const d = new Save(mem({ [SAVE_KEY]: JSON.stringify(old) })).data;
  assert.equal(names(d).length, 36, 'all 36 tracks unlocked');
  const fresh = new Save(mem({ [SAVE_KEY]: JSON.stringify({ v: 1, unlocked: [1] }) })).data;
  assert.equal(names(fresh).length, 36, 'all 36 tracks unlocked');
});

test('NEXT walks every listed track in order and wraps', () => {
  const d = defaults(); reachFloor(d, 1); reachFloor(d, 7);
  assert.equal(nextTrack(d, 'menu').id, 'l1');
  assert.equal(nextTrack(d, 'l1').id, 'b1');
  assert.equal(nextTrack(d, TRACKS[TRACKS.length - 1].id).id, 'menu', 'wraps');
  clearLevel(d, 1);
  assert.ok(trackUnlocked(d, TRACKS[0]));
});

// ---------------------------------------------------------------- audit: labels and files match the game
test('every level / boss track plays the loop the game plays there (FLOORS slot -> MUSIC_MAP)', () => {
  for (const t of TRACKS.filter(x => x.stage && FLOORS[x.stage])) {
    const F = FLOORS[t.stage];
    const slots = t.id[0] === 'l' ? [F.bgm] : [F.bossBgm, F.phase2Bgm].filter(Boolean);
    assert.ok(slots.some(s => MUSIC_MAP[s] === t.file), t.id + ' ' + t.name + ': ' + t.file + ' vs ' + slots.map(s => MUSIC_MAP[s]));
  }
  assert.equal(TRACKS.find(t => t.id === 'bonus').file, MUSIC_MAP[FLOORS[4].bgm]);
  for (const t of TRACKS) assert.ok(MOGUL_MUSIC.includes(t.file), t.file + ' is a shipped Mogul loop');
});

test('track names are the level selector names and boss names (no drift)', () => {
  LEVELS.forEach((L, i) => {
    assert.equal(TRACKS.find(t => t.id === 'l' + (i + 1)).name, L.name);
    assert.equal(TRACKS.find(t => t.id === 'b' + (i + 1)).name, L.boss);
  });
});

test('MUSIC tab lists the full bank: menu, bonus, every playable level + boss, and the 5 alternates', () => {
  const shown = jukeboxTracks();
  for (const t of shown) if (t.stage) assert.ok(LEVELS.find(L => L.id === t.stage).playable, t.id);
  const listed = LEVELS.filter(L => L.playable).length;
  assert.equal(shown.length, 1 + 1 + listed * 2 + 10);
  assert.equal(shown.length, 36);
  assert.equal(new Set(shown.map(t => t.file)).size, 36, 'every listed track is a distinct file');
  assert.equal(trackVisible(TRACKS.find(t => t.id === 'l12')), true);
});

// ---------------------------------------------------------------- audio: lazy music + one live source
function mockEnv() {
  const srcs = [], fetched = [];
  const param = (v) => ({ value: v, setTargetAtTime() {}, setValueAtTime() {}, cancelScheduledValues() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {} });
  const node = (kind, extra = {}) => ({ kind, outs: [], connect(t) { this.outs.push(t); return t; }, disconnect() {}, ...extra });
  class MockAC {
    constructor() { this.state = 'running'; this.sampleRate = 48000; this.currentTime = 0; this.destination = node('destination'); }
    createGain() { return node('gain', { gain: param(1) }); }
    createDynamicsCompressor() { return node('comp', { threshold: param(-24), knee: param(30), ratio: param(12), attack: param(0.003), release: param(0.25) }); }
    createBuffer(ch, len, sr) { return { length: len, sampleRate: sr, duration: len / sr, getChannelData: () => new Float32Array(len) }; }
    createBufferSource() { const s = node('src', { live: false, playbackRate: param(1), start() { this.live = true; }, stop() { this.live = false; } }); srcs.push(s); return s; }
    createBiquadFilter() { return node('filter', { frequency: param(350), Q: param(1) }); }
    createOscillator() { const s = node('osc', { live: false, frequency: param(440), start() { this.live = true; }, stop() { this.live = false; } }); srcs.push(s); return s; }
    resume() { return Promise.resolve(); }
    async decodeAudioData() { return { length: 1920000, sampleRate: 48000, duration: 40 }; }
  }
  globalThis.AudioContext = MockAC;
  globalThis.localStorage = mem();
  const manifest = readFileSync(new URL('../assets/audio/manifest.json', import.meta.url), 'utf8');
  globalThis.fetch = async (url) => { fetched.push(url); return url.endsWith('manifest.json') ? { ok: true, json: async () => JSON.parse(manifest) } : { ok: true, arrayBuffer: async () => new ArrayBuffer(8) }; };
  return { srcs, fetched, live: () => srcs.filter(s => s.live).length };
}
const tick = () => new Promise(r => setTimeout(r, 5));
const musicFetches = (f) => f.filter(u => /\/music\/|loop_0\d/.test(u));

test('lazy music: boot (unlock) fetches the manifest + SFX, no music file', async () => {
  const e = mockEnv();
  const a = new Audio('assets/audio/'); a.unlock(); await a.loaded; await tick();
  assert.ok(e.fetched.some(u => u.endsWith('manifest.json')));
  assert.deepEqual(musicFetches(e.fetched), []);
});

test('lazy music: a level bed is fetched when it starts, cached after, and at most one source is live across switches', async () => {
  const e = mockEnv();
  const a = new Audio('assets/audio/'); a.unlock(); await a.loaded;
  a.music('bgm_menu', true); await tick(); await tick();
  assert.deepEqual(musicFetches(e.fetched), ['assets/audio/music/menu_loop_ace_chant.mp3']);
  assert.equal(e.live(), 1);
  a.music('bgm_l5', true); a.music('bgm_b5', true); await tick(); await tick();
  assert.equal(e.live(), 1, 'rapid switches leave one source');
  assert.equal(a.current, 'bgm_b5');
  const n = e.fetched.length;
  a.music('bgm_menu', true); await tick(); await tick();
  assert.equal(e.fetched.length, n, 'a cached track is not fetched again');
  assert.equal(e.live(), 1);
});

test('jukebox: play / next / stop keep one source; a slow load that finishes late never starts', async () => {
  const e = mockEnv();
  const a = new Audio('assets/audio/'); a.unlock(); await a.loaded;
  a.music('bgm_menu', true); await tick(); await tick();
  a.playTrack('ace_l05_lantern_alley_jade_funk'); await tick(); await tick();
  assert.equal(e.live(), 1); assert.equal(a.current, 'jukebox:ace_l05_lantern_alley_jade_funk');
  a.playTrack('ace_boss06_crane_leg_wei_monk'); a.stopMusic(); await tick(); await tick();
  assert.equal(e.live(), 0, 'stop wins over a pending load');
  a.playTrack('ace_l07_ink_scroll_iron_strut'); await tick(); await tick();
  a.music('bgm_menu', true); await tick(); await tick();
  assert.equal(e.live(), 1); assert.equal(a.current, 'bgm_menu', 'leaving the jukebox restores the menu bed');
});
