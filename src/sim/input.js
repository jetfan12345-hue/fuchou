// Frame-stamped input buffer. Presses live BUFFER_FRAMES sim frames (8 = ~133 ms) so an
// attack queued during hit-stop or recovery still comes out, and the first half of a chord is
// still buffered when the second half lands. Chords (~110 ms = CHORD_FRAMES 7, same on touch and
// keyboard): Punch+Kick = Flying Drop Kick, Jump+Kick = Jump Kick, Jump+Punch = high punch. Drop kick wins a three-way tie.
export const BUFFER_FRAMES = 8;
export const CHORD_FRAMES = 7;
// PC double-tap dash window: 14 sim frames (~233 ms at 60 Hz) from first tap press to second tap press.
// First press must be released within TAP_MAX_HOLD_FRAMES (12 frames = ~200 ms) so normal walking never triggers a dash.
export const DOUBLE_TAP_FRAMES = 14;
export const TAP_MAX_HOLD_FRAMES = 12;
export const BUTTONS = ['punch', 'kick', 'jump', 'drop', 'jkR', 'jkL', 'sweepR', 'sweepL', 'jumpL', 'jumpR', 'dashL', 'dashR'];
// Directional one-shots: jkR / jkL = flying jump kick right / left (stick up-diagonals, Q / E), sweepR / sweepL =
// low foot sweep right / left (right-pad down-diagonal swipes, . / , / N).
export const DIR_MOVES = ['jkR', 'jkL', 'sweepR', 'sweepL'];
// PC angled jump keys (U / O, Numpad 7 / 9): launch a clean diagonal jump arc while keeping the mid-air attack open.
export const ANGLE_JUMPS = ['jumpL', 'jumpR'];
export const DASH_BTNS = ['dashL', 'dashR'];

export class InputBuffer {
  constructor() {
    this.frame = 0;
    this.presses = [];
    this.held = { left: false, right: false, down: false, punch: false, kick: false, jump: false };
    this.tap = { dir: null, pressF: -999, relF: -999, heldFrames: 0 };
  }
  press(btn) { this.presses.push({ btn, f: this.frame }); }
  setHeld(btn, on, allowTap = true) {
    const prev = !!this.held[btn];
    this.held[btn] = !!on;
    if (!allowTap || (btn !== 'left' && btn !== 'right')) return;
    if (on && !prev) {
      const t = this.tap;
      if (t.dir === btn && t.relF >= t.pressF && t.heldFrames <= TAP_MAX_HOLD_FRAMES && (this.frame - t.pressF) <= DOUBLE_TAP_FRAMES) {
        this.press(btn === 'right' ? 'dashR' : 'dashL');
        this.tap = { dir: null, pressF: -999, relF: -999, heldFrames: 0 };
      } else {
        this.tap = { dir: btn, pressF: this.frame, relF: -999, heldFrames: 0 };
      }
    } else if (!on && prev) {
      const t = this.tap;
      if (t.dir === btn && t.relF < t.pressF) {
        t.relF = this.frame;
        t.heldFrames = this.frame - t.pressF;
      }
    }
  }
  tick() {
    this.frame++;
    this.presses = this.presses.filter(p => this.frame - p.f <= BUFFER_FRAMES);
  }
  peek(btn) { return this.presses.find(p => p.btn === btn) || null; }
  take(btn) {
    const i = this.presses.findIndex(p => p.btn === btn);
    return i < 0 ? null : this.presses.splice(i, 1)[0];
  }
  pair(a, b) {
    const p = this.peek(a), k = this.peek(b);
    return !!(p && k && Math.abs(p.f - k.f) <= CHORD_FRAMES);
  }
  chord() { return this.pair('punch', 'kick'); }   // drop kick
  jkChord() { return this.pair('jump', 'kick'); }  // jump kick
  jpChord() { return this.pair('jump', 'punch'); } // jump punch (rising high punch)
  any() { return this.presses.length > 0; }
  clear() { this.presses = []; this.tap = { dir: null, pressF: -999, relF: -999, heldFrames: 0 }; }
  releaseAll() {
    for (const k of Object.keys(this.held)) this.held[k] = false;
    this.tap = { dir: null, pressF: -999, relF: -999, heldFrames: 0 };
  }
}
