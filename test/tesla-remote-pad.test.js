import test from 'node:test';
import assert from 'node:assert/strict';
import { installRemotePad, isAllowedOrigin, isPadPacket, DEADZONE } from '../src/tesla/remotePadBridge.js';

test('origin allowlist: screamingchkn.com, *.pages.dev, localhost / 127.0.0.1 only', () => {
  for (const o of ['https://screamingchkn.com', 'https://www.screamingchkn.com', 'https://screamingchkn-site.pages.dev', 'https://abc.screamingchkn-site.pages.dev', 'http://localhost:8791', 'http://127.0.0.1:5500'])
    assert.equal(isAllowedOrigin(o), true, o);
  for (const o of ['https://evil.com', 'https://screamingchkn.com.evil.com', 'http://screamingchkn.com', 'https://pages.dev', 'https://evilpages.dev', 'https://localhost', 'http://192.168.1.5', 'null', '', undefined, 'https://xscreamingchkn.com'])
    assert.equal(isAllowedOrigin(o), false, String(o));
});

test('packet check', () => {
  assert.equal(isPadPacket({ type: 'sc-pad' }), true);
  assert.equal(isPadPacket({ type: 'other' }), false);
  assert.equal(isPadPacket(null), false);
});

// ---- Round 3: native sideways-phone parity (stick sectors via StickPointer, P / K / sweep counters)
test('pad stick uses the native touch stick deadzone (0.3) and sectors', () => {
  assert.equal(DEADZONE, 0.3);
  let h = harness(false);
  const send = (d) => h.fire({ origin: 'https://screamingchkn.com', source: h.w.parent, data: { type: 'sc-pad', ...d } });
  send({ moveX: 0.25, moveY: 0 });
  assert.deepEqual(h.calls, []); // inside deadzone
  send({ moveX: 0.9, moveY: 0 });
  assert.deepEqual(h.calls, ['press:right']);
  send({ moveX: 0.8, moveY: 0.1 });
  assert.deepEqual(h.calls, ['press:right']); // still held, no repeat
  send({ moveX: 0, moveY: 0.9 });
  assert.deepEqual(h.calls.slice(1), ['release:right', 'press:down']);
  send({ moveX: 0, moveY: 0 });
  assert.deepEqual(h.calls.slice(3), ['release:down']);
});

test('stick up jumps once on entry, up-diagonals flying kick, down-diagonals walk (native cones)', () => {
  const h = harness(false);
  const send = (d) => h.fire({ origin: 'https://screamingchkn.com', source: h.w.parent, data: { type: 'sc-pad', ...d } });
  send({ moveX: 0, moveY: -0.9 });
  send({ moveX: 0, moveY: -0.95 });
  assert.deepEqual(h.calls, ['press:jump']);
  send({ moveX: 0, moveY: 0 });
  send({ moveX: 0.8, moveY: -0.8 });
  assert.deepEqual(h.calls.slice(1), ['press:right', 'press:jkR']);
  send({ moveX: 0, moveY: 0 });
  h.calls.length = 0;
  send({ moveX: -0.8, moveY: 0.8 }); // down-left walks left, never ducks
  assert.deepEqual(h.calls, ['press:left']);
});

test('right pad counters: P / K / sweepR / sweepL fire once per increment, repeats never double', () => {
  const h = harness(false);
  const send = (d) => h.fire({ origin: 'https://screamingchkn.com', source: h.w.parent, data: { type: 'sc-pad', ...d } });
  send({ pn: 0, kn: 0 });            // baseline
  send({ pn: 1 });
  send({ pn: 1 });                  // repeat packet
  send({ kn: 1, pn: 1 });
  send({ pn: 1, kn: 1, srn: 1 });
  send({ pn: 1, kn: 1, srn: 1, sln: 2 }); // two sweeps between packets -> fires
  assert.deepEqual(h.calls, ['press:punch', 'press:kick', 'press:sweepR', 'press:sweepL']);
  send({ pn: 1, kn: 1, srn: 1, sln: 2, buttons: { pause: true } });
  send({ pn: 1, kn: 1, srn: 1, sln: 2, buttons: { pause: true } });
  assert.deepEqual(h.calls.slice(4), ['pause']);
});

// ---- Round 2: strict source check + lookalike origins
function fakeWin(parentIsSelf) {
  const w = { listeners: [], parent: null, addEventListener(t, f) { if (t === 'message') this.listeners.push(f); }, removeEventListener() {} };
  w.parent = parentIsSelf ? w : { name: 'tesla-parent' };
  return w;
}
function harness(parentIsSelf) {
  const w = fakeWin(parentIsSelf);
  const calls = [];
  const api = installRemotePad({
    press: (b) => calls.push('press:' + b), release: (b) => calls.push('release:' + b),
    isTitle: () => false, startGame: () => calls.push('start'), togglePause: () => calls.push('pause'),
  }, w);
  const fire = (ev) => { for (const f of w.listeners) f(ev); };
  return { w, calls, api, fire };
}

test('lookalike origins are rejected', () => {
  for (const o of ['https://evil.example', 'https://pages.dev.evil.example', 'https://screamingchkn.com.evil.example', 'https://x.pages.dev.evil.example'])
    assert.equal(isAllowedOrigin(o), false, o);
});

test('message source must be the embedding parent; top-level window is never controlled', () => {
  const pad = { type: 'sc-pad', moveX: 1, buttons: { attack: true } };
  // framed, from parent, allowed origin -> accepted
  let h = harness(false);
  h.fire({ origin: 'https://screamingchkn.com', source: h.w.parent, data: pad });
  assert.equal(h.api.active, true);
  // framed, allowed origin, but source is not the parent (e.g. opener / sibling) -> rejected
  h = harness(false);
  h.fire({ origin: 'https://screamingchkn.com', source: { name: 'opener' }, data: pad });
  h.fire({ origin: 'https://abc.pages.dev', source: null, data: pad });
  assert.equal(h.api.active, false);
  assert.deepEqual(h.calls, []);
  // top-level (parent === self), allowed origin opener -> rejected
  h = harness(true);
  h.fire({ origin: 'https://screamingchkn.com', source: { name: 'opener' }, data: pad });
  h.fire({ origin: 'http://localhost:8891', source: h.w, data: pad });
  assert.equal(h.api.active, false);
  assert.deepEqual(h.calls, []);
});
