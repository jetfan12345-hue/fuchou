// Right-pad finger decisions: P / K tap vs a down-diagonal sweep swipe. Pure so it can be unit-tested.
// A finger that clears SWIPE_MIN px inside the down-diagonal cone (SWIPE_DEG below horizontal) is a sweep at once;
// a still finger commits its tap after TAP_COMMIT_MS or when it lifts, whichever comes first; a finger already
// drifting down-diagonally gets up to SWIPE_WAIT_MS to become a swipe before it falls back to the tap.
export const SWIPE_MIN = 22, SWIPE_DEG = [18, 78], TAP_SLOP = 10, TAP_COMMIT_MS = 50, SWIPE_WAIT_MS = 180;

export function classifySwipe(dx, dy, min = SWIPE_MIN) {
  if (!Number.isFinite(dx) || !Number.isFinite(dy) || dy <= 0 || Math.hypot(dx, dy) < min) return null;
  const deg = Math.atan2(dy, Math.abs(dx)) * 180 / Math.PI; // degrees below horizontal
  if (deg < SWIPE_DEG[0] || deg > SWIPE_DEG[1]) return null;
  return dx > 0 ? 'sweepR' : 'sweepL';
}

// 'sweepR' | 'sweepL' | 'tap' | 'wait'
export function padDecision(dx, dy, ms, lifted = false) {
  const s = classifySwipe(dx, dy);
  if (s) return s;
  if (lifted) return 'tap';
  if (ms < TAP_COMMIT_MS) return 'wait';
  const d = Math.hypot(dx, dy);
  if (d < TAP_SLOP) return 'tap';
  const deg = Math.atan2(dy, Math.abs(dx)) * 180 / Math.PI;
  if (dy > 0 && deg >= SWIPE_DEG[0] - 8 && deg <= SWIPE_DEG[1] + 8 && ms < SWIPE_WAIT_MS) return 'wait';
  return 'tap';
}

// Every finger on the right pad, DOM-free so it can be tested. btn = the button under the finger at touch-down
// ('punch' | 'kick' | null for the open pad). fire(action) gets 'punch' | 'kick' | 'sweepR' | 'sweepL' at most once
// per finger; light(btn, on) drives the pressed look. tick(now) runs every frame so a still finger commits its tap.
export class PadFingers {
  constructor({ fire, light = () => {} }) { this.fire = fire; this.light = light; this.f = new Map(); }
  get size() { return this.f.size; }
  down(id, x, y, btn, now) {
    this.drop(id);
    this.f.set(id, { x0: x, y0: y, dx: 0, dy: 0, t0: now, btn, done: false });
    if (btn) this.light(btn, true);
  }
  move(id, x, y, now) { const f = this.f.get(id); if (!f) return; f.dx = x - f.x0; f.dy = y - f.y0; this.settle(f, now, false); }
  up(id, x, y, now) { const f = this.f.get(id); if (!f) return; f.dx = x - f.x0; f.dy = y - f.y0; this.settle(f, now, true); this.drop(id); }
  cancel(id) { this.drop(id); } // the OS took the touch: fire nothing
  tick(now) { for (const f of this.f.values()) this.settle(f, now, false); }
  reset() { for (const id of [...this.f.keys()]) this.drop(id); }
  settle(f, now, lifted) {
    if (f.done) return;
    const d = padDecision(f.dx, f.dy, now - f.t0, lifted);
    if (d === 'wait') return;
    f.done = true;
    if (d === 'tap') { if (f.btn) this.fire(f.btn); return; }
    if (f.btn) this.light(f.btn, false);
    this.fire(d);
  }
  drop(id) { const f = this.f.get(id); if (!f) return; if (f.btn) this.light(f.btn, false); this.f.delete(id); }
}
