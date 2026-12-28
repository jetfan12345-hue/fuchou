// Tank-style circular thumbstick (touch move control). Pure so it can be unit-tested.
// dx, dy = finger offset from the stick centre in css px (screen y grows DOWN); radius = knob travel.
// Sectors are not equal 45° wedges: the walk cones are widened (±30° off horizontal, and the two down-diagonals also
// walk) so a thumb walking sideways never ducks or flies by accident. Up-diagonals are 30°-65° above horizontal.
export const STICK_DEAD = 0.3; // ratio of radius: a resting or barely-moved thumb holds nothing
export const STICK_CONES = { walk: 30, upDiag: 65, down: 60 }; // degrees from horizontal

export function stickState(dx, dy, radius, dead = STICK_DEAD) {
  if (!(radius > 0) || !Number.isFinite(dx) || !Number.isFinite(dy)) return { sector: 'none', nx: 0, ny: 0, mag: 0 };
  const d = Math.hypot(dx, dy), k = d > radius ? radius / d : 1;
  const nx = dx * k / radius, ny = dy * k / radius, mag = Math.min(1, d / radius);
  if (mag <= dead) return { sector: 'none', nx, ny, mag };
  return { sector: sectorOf(Math.atan2(-dy, dx) * 180 / Math.PI), nx, ny, mag };
}

// deg: 0 = right, 90 = up, -90 = down, ±180 = left
export function sectorOf(deg) {
  const a = Math.abs(deg), { walk, upDiag, down } = STICK_CONES;
  if (a <= walk) return 'right';
  if (a >= 180 - walk) return 'left';
  if (deg > 0) return a < upDiag ? 'upright' : a <= 180 - upDiag ? 'up' : 'upleft';
  return a < down ? 'downright' : a <= 180 - down ? 'down' : 'downleft';
}

// Held inputs each sector keeps on, and the one-shot press fired on ENTERING a sector (edge-triggered: holding Up
// never pogo-jumps; sliding Up -> Up-Right in the air turns the jump into the flying kick).
export const SECTOR_HOLDS = { none: [], right: ['right'], left: ['left'], up: [], down: ['down'],
  upright: ['right'], upleft: ['left'], downright: ['right'], downleft: ['left'] };
export const SECTOR_FIRE = { up: 'jump', upright: 'jkR', upleft: 'jkL' };
const UP = new Set(['up', 'upright', 'upleft']);

export function stickTransition(prev, next) {
  if (prev === next) return { release: [], press: [], fire: null };
  const a = SECTOR_HOLDS[prev] || [], b = SECTOR_HOLDS[next] || [];
  let fire = SECTOR_FIRE[next] || null;
  if (fire === 'jump' && UP.has(prev)) fire = null; // easing back from a diagonal to straight up never re-jumps
  return { release: a.filter(h => !b.includes(h)), press: b.filter(h => !a.includes(h)), fire };
}

// One-thumb pointer lifecycle, DOM-free so it can be tested. The newest touch on the stick always takes over (a lost
// "up" on iOS can never deadlock it); up / cancel of the owning pointer, blur, visibilitychange, cards and
// all-fingers-off all end in reset(), which springs the knob home and releases exactly what the stick held.
// apply(t) receives each stickTransition (release / press holds, then the one-shot fire).
export class StickPointer {
  constructor(apply) { this.apply = apply; this.id = null; this.sector = 'none'; this.nx = 0; this.ny = 0; }
  set(sector) { const t = stickTransition(this.sector, sector); this.sector = sector; this.apply(t); return t; }
  down(id, dx, dy, r) { this.id = id; return this.move(id, dx, dy, r); }
  move(id, dx, dy, r) {
    if (id !== this.id) return null;
    const s = stickState(dx, dy, r); this.nx = s.nx; this.ny = s.ny; this.set(s.sector); return s;
  }
  up(id) { if (id !== this.id) return false; this.reset(); return true; }
  reset() { this.id = null; this.nx = 0; this.ny = 0; this.set('none'); }
}
