import test from 'node:test';
import assert from 'node:assert/strict';
import { stickState, sectorOf, stickTransition, StickPointer, STICK_DEAD } from '../src/sim/stick.js';
import { classifySwipe, padDecision, PadFingers, SWIPE_MIN, TAP_COMMIT_MS, SWIPE_WAIT_MS } from '../src/sim/swipe.js';
import { MOVES, GOON, HERO_TOP } from '../src/config.js';
import { newGame, run, goonAt, freeRoam } from './helpers.js';

const R = 40;
const at = (deg, m = 1) => stickState(Math.cos(deg * Math.PI / 180) * R * m, -Math.sin(deg * Math.PI / 180) * R * m, R).sector;

// ---------------------------------------------------------------- tank stick sector math
test('stick: dead zone holds nothing; the 8 directions map to walk / jump / duck / flying kicks', () => {
  assert.equal(stickState(0, 0, R).sector, 'none');
  for (const deg of [0, 45, 90, 135, 180, 225, 270, 315]) assert.equal(at(deg, STICK_DEAD * 0.9), 'none', 'inside dead zone at ' + deg);
  assert.deepEqual([0, 45, 90, 135, 180, 270].map(d => at(d)), ['right', 'upright', 'up', 'upleft', 'left', 'down']);
  assert.equal(at(-45), 'downright'); assert.equal(at(-135), 'downleft');
});

test('stick: angle boundaries (walk cones ±30°, up-diagonals 30°-65°, down 60°-120° below)', () => {
  assert.equal(sectorOf(30), 'right'); assert.equal(sectorOf(30.5), 'upright');
  assert.equal(sectorOf(64.9), 'upright'); assert.equal(sectorOf(65), 'up'); assert.equal(sectorOf(115), 'up'); assert.equal(sectorOf(115.1), 'upleft');
  assert.equal(sectorOf(150), 'left'); assert.equal(sectorOf(149.9), 'upleft');
  assert.equal(sectorOf(-59.9), 'downright'); assert.equal(sectorOf(-60), 'down'); assert.equal(sectorOf(-120), 'down'); assert.equal(sectorOf(-120.1), 'downleft');
});

test('stick: walking sideways with a sloppy thumb never ducks or flies (±29° and down-diagonals still walk)', () => {
  for (const d of [-29, -20, 0, 20, 29]) assert.equal(at(d), 'right', 'right at ' + d);
  for (const d of [151, 160, 180, 200, 209]) assert.equal(at(d), 'left', 'left at ' + d);
  for (const d of [-35, -55]) assert.deepEqual(stickTransition('none', at(d)).press, ['right']);
  for (const d of [-125, -145]) assert.deepEqual(stickTransition('none', at(d)).press, ['left']);
  for (const d of [-55, -35, -20, 0, 20, 29]) assert.ok(!stickTransition('none', at(d)).press.includes('down') && !stickTransition('none', at(d)).fire, 'no duck / fire at ' + d);
});

test('stick: knob clamps to the ring however far the thumb strays; degenerate input is neutral', () => {
  const s = stickState(400, -300, R); assert.ok(Math.abs(Math.hypot(s.nx, s.ny) - 1) < 1e-9); assert.equal(s.mag, 1);
  assert.equal(stickState(NaN, 0, R).sector, 'none'); assert.equal(stickState(10, 10, 0).sector, 'none');
});

test('stick: Up / Up-Right / Up-Left fire on entry only (no pogo); easing diagonal -> up never re-jumps', () => {
  assert.equal(stickTransition('none', 'up').fire, 'jump');
  assert.equal(stickTransition('up', 'up').fire, null);
  assert.equal(stickTransition('none', 'upright').fire, 'jkR');
  assert.equal(stickTransition('right', 'upright').fire, 'jkR');
  assert.equal(stickTransition('up', 'upleft').fire, 'jkL');
  assert.equal(stickTransition('upright', 'up').fire, null);
  assert.deepEqual(stickTransition('down', 'none'), { release: ['down'], press: [], fire: null });
  assert.deepEqual(stickTransition('down', 'right'), { release: ['down'], press: ['right'], fire: null });
});

// ---------------------------------------------------------------- stick lifecycle (pointer cancel / blur / visibility)
function stickRig() {
  const held = new Set(), fired = [];
  const s = new StickPointer((t) => { for (const b of t.release) held.delete(b); for (const b of t.press) held.add(b); if (t.fire) fired.push(t.fire); });
  return { s, held, fired };
}
test('stick pointer: drag walks, release springs home and lets go; a stranger pointer is ignored', () => {
  const { s, held } = stickRig();
  s.down(1, 30, 0, R); assert.deepEqual([...held], ['right']); assert.ok(s.nx > 0.7);
  s.move(1, 0, 35, R); assert.deepEqual([...held], ['down']);
  s.move(2, -30, 0, R); assert.deepEqual([...held], ['down'], 'other finger cannot steer');
  assert.equal(s.up(2), false); assert.deepEqual([...held], ['down']);
  assert.equal(s.up(1), true); assert.equal(held.size, 0); assert.equal(s.sector, 'none'); assert.equal(s.nx, 0); assert.equal(s.ny, 0); assert.equal(s.id, null);
});
test('stick pointer: pointercancel / blur / visibilitychange (reset) never leave a direction stuck; fresh touch takes over', () => {
  const { s, held, fired } = stickRig();
  s.down(5, -30, 0, R); s.reset(); assert.equal(held.size, 0, 'reset (cancel/blur/hidden) releases');
  s.down(6, 0, 30, R); assert.deepEqual([...held], ['down']);
  s.down(7, 30, 0, R); assert.deepEqual([...held], ['right'], 'new touch owns it, old hold released'); assert.equal(s.id, 7);
  s.move(6, 0, 30, R); assert.deepEqual([...held], ['right'], 'the stale pointer is dead');
  s.move(7, 0, -35, R); assert.deepEqual(fired, ['jump']); s.move(7, 1, -36, R); assert.deepEqual(fired, ['jump'], 'holding up = one jump');
  s.reset(); assert.equal(held.size, 0);
});

// ---------------------------------------------------------------- right pad: tap vs sweep swipe
test('swipe: down-forward / down-back diagonals (18°-78° below horizontal, >= 22 px) are sweeps', () => {
  assert.equal(SWIPE_MIN, 22);
  assert.equal(classifySwipe(20, 20), 'sweepR'); assert.equal(classifySwipe(-20, 20), 'sweepL');
  assert.equal(classifySwipe(10, 10), null, 'too short');
  assert.equal(classifySwipe(30, 5), null, 'too flat (~9°)'); assert.equal(classifySwipe(3, 30), null, 'too steep (~84°)');
  assert.equal(classifySwipe(20, -20), null, 'up-diagonals are not sweeps');
  assert.equal(classifySwipe(30, 30 * Math.tan(19 * Math.PI / 180)), 'sweepR'); assert.equal(classifySwipe(-30, 30 * Math.tan(77 * Math.PI / 180)), 'sweepL');
});
test('pad decision: a still finger is a tap after the commit window or on lift; a drifting finger waits to become a swipe', () => {
  assert.equal(padDecision(0, 0, 0), 'wait'); assert.equal(padDecision(0, 0, TAP_COMMIT_MS), 'tap');
  assert.equal(padDecision(0, 0, 5, true), 'tap', 'quick tap commits on lift');
  assert.equal(padDecision(12, 12, TAP_COMMIT_MS + 10), 'wait', 'heading down-diagonal: give it time');
  assert.equal(padDecision(12, 12, SWIPE_WAIT_MS), 'tap', 'never became a swipe');
  assert.equal(padDecision(14, -14, TAP_COMMIT_MS), 'tap', 'sloppy upward drift is still the tap');
  assert.equal(padDecision(25, 25, 10), 'sweepR', 'a flick fires before the tap window');
});
function padRig() { const fired = [], lit = new Set(); const p = new PadFingers({ fire: (a) => fired.push(a), light: (b, on) => on ? lit.add(b) : lit.delete(b) }); return { p, fired, lit }; }
test('pad fingers: tap P / K fires once; a flick that starts on P fires ONLY the sweep (no punch first)', () => {
  let { p, fired, lit } = padRig();
  p.down(1, 100, 100, 'punch', 0); assert.ok(lit.has('punch')); p.tick(20); assert.deepEqual(fired, []);
  p.tick(TAP_COMMIT_MS); assert.deepEqual(fired, ['punch']); p.tick(200); p.up(1, 100, 100, 300); assert.deepEqual(fired, ['punch']); assert.equal(lit.size, 0);
  ({ p, fired, lit } = padRig());
  p.down(1, 100, 100, 'kick', 0); p.up(1, 101, 100, 30); assert.deepEqual(fired, ['kick'], 'fast tap commits on lift');
  ({ p, fired, lit } = padRig());
  p.down(1, 100, 100, 'punch', 0); p.move(1, 108, 108, 16); p.move(1, 118, 120, 33); assert.deepEqual(fired, ['sweepR']); assert.equal(lit.size, 0);
  p.tick(400); p.up(1, 130, 140, 400); assert.deepEqual(fired, ['sweepR'], 'one action per finger');
  ({ p, fired } = padRig());
  p.down(1, 100, 100, 'kick', 0); p.move(1, 80, 118, 33); assert.deepEqual(fired, ['sweepL']);
  ({ p, fired } = padRig());
  p.down(1, 100, 100, null, 0); p.tick(100); p.up(1, 100, 100, 120); assert.deepEqual(fired, [], 'open-pad tap does nothing');
});
test('pad fingers: two-finger P+K both fire (CLUTCH chord); cancel / reset (blur, visibilitychange) fire nothing and unlight', () => {
  let { p, fired, lit } = padRig();
  p.down(1, 100, 100, 'punch', 0); p.down(2, 170, 90, 'kick', 8); p.tick(TAP_COMMIT_MS + 8); assert.deepEqual(fired.sort(), ['kick', 'punch']);
  ({ p, fired, lit } = padRig());
  p.down(1, 100, 100, 'punch', 0); p.cancel(1); p.tick(500); assert.deepEqual(fired, []); assert.equal(lit.size, 0); assert.equal(p.size, 0);
  p.down(2, 100, 100, 'kick', 0); p.down(3, 160, 100, 'punch', 0); p.reset(); p.tick(500); assert.deepEqual(fired, []); assert.equal(lit.size, 0); assert.equal(p.size, 0);
});

// ---------------------------------------------------------------- moves in the sim
const fresh = () => { const g = newGame(); freeRoam(g); g.goons.length = 0; return g; };
test('stick Up-Right = flying jump kick right (Bruce Lee leap): airborne, moving right, airkick, hits a goon ahead', () => {
  const g = fresh(), p = g.player; p.facing = -1;
  const e = goonAt(g, p.x + 150);
  g.input.press('jkR'); g.step();
  assert.equal(p.state, 'airkick'); assert.equal(p.facing, 1); assert.equal(p.fly, 1); assert.ok(p.vx > 5 && p.y > 0 && p.vy > 0);
  const x0 = p.x; run(g, 14 + MOVES.airkick.hitstop); assert.ok(p.x - x0 > 60, 'flies forward');
  assert.ok(e.hp < GOON.hp || e.state === 'launched', 'the flying kick connects');
});
test('stick Up-Left = mirrored flying jump kick left: facing -1, vx < 0, hits a goon behind', () => {
  const g = fresh(), p = g.player; p.facing = 1;
  const e = goonAt(g, p.x - 150);
  g.input.press('jkL'); g.step();
  assert.equal(p.state, 'airkick'); assert.equal(p.facing, -1); assert.equal(p.fly, -1); assert.ok(p.vx < -5 && p.vy > 0);
  run(g, 14); assert.ok(e.hp < GOON.hp || e.state === 'launched');
});
test('flying kick keeps its line with the stick let go, then lands back to idle', () => {
  const g = fresh(), p = g.player; g.input.press('jkR'); g.step();
  run(g, 10); assert.ok(p.vx > 4, 'momentum held'); let n = 0; while (p.y > 0 && n++ < 120) g.step();
  g.step(); assert.equal(p.state, 'idle'); assert.equal(p.fly, 0);
});
test('stick Up = straight jump (no drift); sliding Up -> Up-Left in the air turns it into the left flying kick, once', () => {
  const g = fresh(), p = g.player; g.input.press('jump'); g.step();
  assert.equal(p.state, 'jump'); assert.equal(p.vx, 0);
  run(g, 4); g.input.press('jkL'); g.step(); assert.equal(p.state, 'airkick'); assert.equal(p.facing, -1);
  run(g, 25); g.input.press('jkR'); g.step(); assert.notEqual(p.facing, 1, 'one air attack per jump');
});
test('keyboard Up+Right+Kick = flying kick right; Space+Kick is still the straight-up jump kick', () => {
  let g = fresh(), p = g.player; p.facing = -1; g.input.setHeld('right', true); g.input.press('jump'); g.input.press('kick'); g.step();
  assert.equal(p.state, 'airkick'); assert.equal(p.facing, 1); assert.ok(p.vx > 5);
  g = fresh(); p = g.player; g.input.press('jump'); g.input.press('kick'); g.step(); assert.equal(p.state, 'airkick'); assert.equal(p.fly, 0); assert.equal(p.vx, 0);
});
test('forward-down swipe = foot sweep right: facing +1, low, trips the goon in front to the right', () => {
  const g = fresh(), p = g.player; p.facing = -1;
  const e = goonAt(g, p.x + 90), behind = goonAt(g, p.x - 90);
  const seen = new Set(); g.input.press('sweepR');
  run(g, 14, () => seen.add(p.state));
  assert.ok(seen.has('sweep')); assert.ok(!seen.has('punch') && !seen.has('kick'), 'no P/K misfire');
  assert.equal(p.facing, 1); assert.equal(e.launchedBy, 'sweep'); assert.ok(e.vx > 0 || e.state === 'down'); assert.equal(e.hp, GOON.hp - MOVES.sweep.dmg);
  assert.equal(behind.hp, GOON.hp, 'the goon behind is untouched');
});
test('backward-down swipe = foot sweep behind to the left: facing -1, trips the goon on the left', () => {
  const g = fresh(), p = g.player; p.facing = 1;
  const e = goonAt(g, p.x - 90), ahead = goonAt(g, p.x + 90);
  g.input.press('sweepL'); g.step(); assert.equal(p.state, 'sweep'); assert.equal(p.facing, -1);
  run(g, 12); assert.equal(e.launchedBy, 'sweep'); assert.ok(e.vx < 0 || e.state === 'down'); assert.equal(ahead.hp, GOON.hp);
});
test('sweep is low: it passes under the high lane like a duck, and runs its course back to idle', () => {
  const g = fresh(), p = g.player; g.input.press('sweepR'); g.step();
  assert.equal(g.heroTop(), HERO_TOP.duck); assert.ok(MOVES.sweep.yHi <= 40);
  const m = MOVES.sweep; run(g, m.startup + m.active + m.recover + 1); assert.equal(p.state, 'idle');
});
test('a slow swipe that already started a punch cancels into the sweep before it lands (no free hit)', () => {
  const g = fresh(), p = g.player; g.input.press('punch'); g.step(); assert.equal(p.state, 'punch');
  g.input.press('sweepL'); g.step(); assert.equal(p.state, 'sweep'); assert.equal(p.facing, -1);
});
test('keyboard Down+Right+Kick / Down+Left+Kick sweep that way; Down+Kick sweeps the way Shen faces', () => {
  for (const [hold, f0, want] of [['right', -1, 1], ['left', 1, -1], [null, -1, -1], [null, 1, 1]]) {
    const g = fresh(), p = g.player; p.facing = f0; g.input.setHeld('down', true); if (hold) g.input.setHeld(hold, true);
    g.step(); g.input.press('kick'); g.step();
    assert.equal(p.state, 'sweep', String(hold)); assert.equal(p.facing, want, String(hold));
  }
});
test('a sweep pressed mid-air is not a sweep (no air sweeps), P+K is still the drop kick, taps are untouched', () => {
  let g = fresh(), p = g.player; g.input.press('jump'); g.step(); run(g, 3); g.input.press('sweepR'); g.step(); assert.equal(p.state, 'jump');
  g = fresh(); p = g.player; g.input.press('punch'); g.input.press('kick'); g.step(); assert.equal(p.state, 'drop');
  g = fresh(); p = g.player; g.input.press('punch'); g.step(); assert.equal(p.state, 'punch');
  g = fresh(); p = g.player; g.input.press('kick'); g.step(); assert.equal(p.state, 'kick');
});
