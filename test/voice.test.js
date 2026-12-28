import test from 'node:test';
import assert from 'node:assert/strict';
import { VoiceGate } from '../src/audio/audio.js';

test('RUDE! interrupt: kiai fires, sfx_rude 88 ms later stops kiai; they never overlap', () => {
  const g = new VoiceGate(); const log = [];
  assert.ok(g.request('sfx_kiai', 10.0, 0.265, () => log.push('kiai stopped @rude')));
  assert.ok(g.request('sfx_rude', 10.088, 0.905, () => log.push('rude stopped')));
  assert.deepEqual(log, ['kiai stopped @rude']);
  assert.equal(g.active.slot, 'sfx_rude');
});
test('kiai is suppressed while a higher-priority voice is busy, allowed after it ends', () => {
  const g = new VoiceGate();
  g.request('sfx_rude', 5, 0.905, () => {});
  assert.equal(g.request('sfx_kiai_2', 5.3, 0.225, () => {}), false);
  assert.equal(g.request('sfx_kiai_2', 5.91, 0.225, () => {}), true);
});
test('kiai suppresses kiai; boss_ko and lip-flap voice pre-empt kiai; rude not cut by blips', () => {
  const g = new VoiceGate(); let cut = 0;
  g.request('sfx_kiai', 1, 0.265, () => cut++);
  assert.equal(g.request('sfx_kiai_2', 1.1, 0.225, () => {}), false);
  assert.ok(g.request('sfx_voice', 1.12, 0.08, () => {})); assert.equal(cut, 1);
  assert.ok(g.request('sfx_rude', 1.15, 0.905, () => {}));
  assert.equal(g.request('sfx_voice', 1.3, 0.08, () => {}), false);
  assert.ok(g.request('sfx_boss_ko', 1.4, 1.205, () => {}));
});
test('randomized fuzz: active voice windows never overlap', () => {
  const g = new VoiceGate(); const slots = Object.keys({ sfx_kiai: 1, sfx_kiai_2: 1, sfx_voice: 1, sfx_rude: 1, sfx_boss_ko: 1 });
  const dur = { sfx_kiai: 0.265, sfx_kiai_2: 0.225, sfx_voice: 0.08, sfx_rude: 0.905, sfx_boss_ko: 1.205 };
  let t = 0, seed = 5; const r = () => (seed = (seed * 1103515245 + 12345) >>> 0) / 4294967296;
  let live = null;
  for (let i = 0; i < 2000; i++) {
    t += r() * 0.3; const s = slots[Math.floor(r() * slots.length)];
    const rec = { end: t + dur[s], stopped: false };
    if (g.request(s, t, dur[s], () => { if (live) live.end = t; })) { if (live && live.end > t + 1e-9) assert.fail('overlap'); live = rec; }
  }
});

import { createSynthVoice } from '../src/audio/audio.js';
// Fake WebAudio just rich enough to prove every scheduled node and the master gain get halted.
function fakeCtx() {
  const mk = (kind) => ({ kind, stopped: null, disconnected: false, connect(n) { return n; }, disconnect() { this.disconnected = true; }, stop(t) { this.stopped = t; } });
  const ctx = { currentTime: 4, log: [], createGain() { const n = mk('gain'); n.gain = { value: 1, ramps: [], cancelScheduledValues() {}, setValueAtTime() {}, linearRampToValueAtTime(v, t) { this.ramps.push([v, t]); } }; return n; } };
  return ctx;
}
test('B1: RUDE! pre-empting a procedural synth voice ramps its master gain to 0 and stops every scheduled oscillator', async () => {
  const ctx = fakeCtx(), dest = ctx.createGain();
  const voice = createSynthVoice(ctx, dest);
  const osc = []; for (let i = 0; i < 22; i++) osc.push(voice.add({ stopped: null, disconnected: false, stop(t) { this.stopped = t; }, disconnect() { this.disconnected = true; } }));
  const g = new VoiceGate();
  assert.ok(g.request('sfx_meilan', 10.0, 2.4, () => voice.stop()));
  assert.ok(g.request('sfx_rude', 10.755, 0.905, () => {}), 'RUDE pre-empts Mei-Lan 755 ms in');
  assert.ok(voice.stopped, 'stop handle invoked by the gate');
  assert.equal(voice.g.gain.ramps.at(-1)[0], 0, 'master gain ramps to 0');
  assert.ok(Math.abs(voice.g.gain.ramps.at(-1)[1] - (ctx.currentTime + 0.008)) < 1e-9, 'in ~8 ms');
  assert.ok(osc.every(o => o.stopped !== null && o.stopped <= ctx.currentTime + 0.0081), 'all 22 scheduled blips stopped, incl. not-yet-started ones');
  assert.equal(g.active.slot, 'sfx_rude');
  await new Promise(r => setTimeout(r, 60));
  assert.ok(osc.every(o => o.disconnected) && voice.g.disconnected, 'everything disconnected');
  voice.stop(); // idempotent
});
test('B1: sfx_voice / synth kiai handles are stopped the same way (kiai pre-empted by a voice blip)', () => {
  const ctx = fakeCtx(), dest = ctx.createGain(), g = new VoiceGate();
  const kiai = createSynthVoice(ctx, dest), o = kiai.add({ stopped: null, stop(t) { this.stopped = t; }, disconnect() {} });
  g.request('sfx_kiai', 1, 0.25, () => kiai.stop());
  assert.ok(g.request('sfx_voice', 1.05, 0.08, () => {}));
  assert.ok(kiai.stopped && o.stopped !== null);
});
