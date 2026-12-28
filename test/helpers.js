import { Game } from '../src/sim/game.js';
export function newGame(opts = {}) { return new Game({ autostart: true, seed: 3, ...opts }); }
export function run(g, n, each) { for (let i = 0; i < n; i++) { if (each) each(g, i); g.step(); } }
// Step until no freeze/hitstop is pending (sim frames resume).
export function settle(g) { let n = 0; while ((g.freeze || g.hitstop > 0) && n++ < 100) g.step(); }
export function goonAt(g, x, state = 'circle') { const e = g.spawnGoon({ from: 'right', x }); e.state = state; e.t = 0; return e; }
export function freeRoam(g) { for (const w of g.waves) { w.started = w.cleared = true; } g.lock = null; }
