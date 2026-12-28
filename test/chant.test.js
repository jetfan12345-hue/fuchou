import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { VoiceGate, VOICE_PRI, VOICE_SYNTH_DUR, CHANT, chantAt, chantDuring, SLOTS } from '../src/audio/audio.js';
import { FLOORS } from '../src/config.js';

const manifest = JSON.parse(readFileSync(new URL('../assets/audio/manifest.json', import.meta.url)));
test('legacy Loop 04 bed is retired: Floor 2 plays its own bank track, chant gating stays for the gate tests', () => {
  assert.equal(manifest.files.length, 13, 'legacy loop_* beds removed; SFX oggs kept');
  assert.equal(FLOORS[2].bgm, 'bgm_l2'); assert.equal(FLOORS[2].bossBgm, 'bgm_b2');
  assert.ok(chantAt(1) && chantAt(1 + 48) && !chantAt(7.9) && !chantAt(23.5));
});

test('Loop 04 single voice: a kiai never plays over a chant phrase; it may only use a real gap', () => {
  const g = new VoiceGate(); g.setChant(0);
  assert.equal(g.request('sfx_kiai', 2.0, 0.25), false, 'mid-phrase');
  assert.equal(g.request('sfx_kiai', 7.7, 0.25), false, 'would run into the next phrase');
  assert.equal(g.request('sfx_kiai_2', 23.2, 0.25), true, 'inside the 23.05-24.0 gap');
  assert.equal(g.duck, 0.25);
});

test('Loop 04 single voice: RUDE / boss KO / dub voice / Mei-Lan duck the chant for their whole length', () => {
  for (const slot of ['sfx_rude', 'sfx_boss_ko', 'sfx_voice', 'sfx_meilan']) {
    const g = new VoiceGate(); g.setChant(0);
    assert.equal(g.request(slot, 3, VOICE_SYNTH_DUR[slot]), true, slot);
    assert.equal(g.duck, VOICE_SYNTH_DUR[slot], `${slot} ducks the chant`);
    assert.ok(!g.chantAudible(3 + VOICE_SYNTH_DUR[slot] * 0.5), 'chant is ducked under the cue');
    assert.ok(g.chantAudible(3 + VOICE_SYNTH_DUR[slot] + 0.01), 'chant comes back after');
  }
  assert.ok(CHANT.duckDb <= -24, 'duck is deep enough to take the chant out of the mix');
});

test('no chant bed (Floor 1 loops) = no chant gating, kiai behaves as before', () => {
  const g = new VoiceGate();
  assert.equal(g.request('sfx_kiai', 2, 0.25), true); assert.equal(g.duck, 0);
});

test('Loop 04 fuzz: at most ONE audible voice at any instant (chant counts as a voice)', () => {
  let seed = 99; const rnd = () => ((seed = (seed * 1103515245 + 12345) >>> 0) / 4294967296);
  const g = new VoiceGate(); g.setChant(0);
  const slots = Object.keys(VOICE_PRI), played = [];
  let t = 0;
  for (let i = 0; i < 4000; i++) {
    t += rnd() * 0.6;
    const slot = slots[Math.floor(rnd() * slots.length)], dur = VOICE_SYNTH_DUR[slot];
    const entry = { slot, t0: t, t1: t + dur };
    if (g.request(slot, t, dur, () => { entry.t1 = Math.min(entry.t1, g.lastNow); })) played.push(entry);
    g.lastNow = t;
  }
  // sample the timeline: count sounding voices = cues still sounding + chant if audible
  let worst = 0;
  for (let s = 0; s < t; s += 0.01) {
    const cues = played.filter(p => p.t0 <= s && s < p.t1);
    // a pre-empted cue is cut at its successor's start (VoiceGate.stop)
    const live = cues.filter(p => !played.some(q => q !== p && q.t0 > p.t0 && q.t0 <= s && VOICE_PRI[q.slot] >= VOICE_PRI[p.slot]));
    const n = live.length + (g.chant && chantAt(s) && !played.some(p => p.t0 <= s && s < p.t0 + VOICE_SYNTH_DUR[p.slot]) ? 1 : 0);
    worst = Math.max(worst, n);
  }
  assert.equal(worst, 1);
});
