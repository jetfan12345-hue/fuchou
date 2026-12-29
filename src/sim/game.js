// Pure simulation (no DOM): runs in the browser and under `node --test`.
// y is height above the floor (up = +). One fixed 60 Hz step per call.
import { InputBuffer, CHORD_FRAMES, DIR_MOVES, ANGLE_JUMPS, DASH_BTNS } from './input.js';
export const DASH = { speed: 10.5, frames: 11, cooldown: 26, invFrames: 5 };
import { CFG, FLOORS, MOVES, GOON, GOON_DEAD_T, BOSS, difficulty, levelOf, scaleHp, CLUTCH, CAULDRON, SCAFFOLD, PIPA, BLESSINGS, PERKS, blessingRank, nextClimb, GOON_APPROACH_CAP, GOLD, bonusById } from '../config.js';
import { TwinsMixin } from './twins.js';
import { PipaMixin } from './pipa.js';
import { BonusMixin } from './bonus.js';
import { rollWardrobeDrop, emptyWardrobeEquipped, cleanFound, cleanEquipped } from '../wardrobe.js';
import { BladesMixin } from './blades.js';
import { GoldMixin } from './gold.js';
import { PhaseMixin, FEINT, GUARD_BREAK, COUNTER_STANCE, COUNTER_BOSSES } from './phases.js';
import { DuelMixin, DUELISTS } from './duel.js';
import { TellMixin } from './tells.js';

const G = CFG.gravity;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const ATTACKING = ['approach', 'windup', 'strike', 'recover'];

function rngFrom(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// QA / test warps per floor: wave index, -1 = floor start, 'boss' = boss checkpoint.
const WARPS = {
  1: { bridge: 0, shoji: 1, bell: 2, boss: 'boss' },
  2: { f2: -1, courtyard: 0, scaffold: 1, teahall: 2, meilan: 3, twins: 'boss' },
  3: { f3: -1, foyer: 0, banquet: 1, wings: 2, pipa: 'boss' },
  4: { bonus: -1 },
  5: { f5: -1, armory: 0, gauntlet: 1, eaves: 2, master: 'boss' },
  6: { f6: -1, alley: 0, ambush: 1, gate: 2, fang: 'boss' },
  7: { f7: -1, pillars: 0, pond: 1, moongate: 2, wei: 'boss' },
  8: { f8: -1, stacks: 0, scrolls: 1, gallery: 2, shen: 'boss' },
  9: { f9: -1, furnace: 0, casting: 1, bellstair: 2, general: 'boss' },
  10: { f10: -1, cliff: 0, gale: 1, ropebridge: 2, galetwins: 'boss' },
  11: { f11: -1, vaultgate: 0, sealhall: 1, strongroom: 2, warden: 'boss' },
  12: { f12: -1, eaves12: 0, ridge: 1, bellroof: 2, scars: 'boss' },
  13: { f13: -1, summit: 0, inkpool: 1, throne: 2, blackink: 'boss' },
};

const ATTACKS = ['punch', 'kick', 'drop', 'airkick', 'airpunch', 'sweep'];
export class Game {
  constructor(opts = {}) {
    this.seed = opts.seed ?? 7;
    this.viewW = opts.viewW ?? 960;
    this.input = new InputBuffer();
    this.events = [];
    this.toggles = { shake: true, hitstop: true, freezecut: true, stamps: true, particles: true };
    this.cpScore = 0; this.cpClutch = 0;
    this.floor = FLOORS[opts.floor] ? opts.floor : 1;
    this.blessing = BLESSINGS[opts.blessing] ? opts.blessing : null; // armed Next-Run Blessing (medal name)
    this.runBless = null; // the blessing spent on the current main run
    this.carry = { score: 0, clutch: 0, mult: 1, combo: 0 }; // what the current floor started with
    this.perk = opts.perk && PERKS[opts.perk] ? opts.perk : null;
    this.cosmetics = { hat: 'none', tail: false, ...(opts.cosmetics || {}) };
    this.setLoot(opts.mods, opts.gear);
    this.reset('start'); this.startRunStats();
    this.mode = opts.autostart ? 'play' : 'title';
  }

  // Gear, resolved outside the sim (main.js reads the save): mods = { power, speed }, gear = what the hero visibly wears.
  // Speed stays clamped so the hero always out-walks the goon approach cap (4.1).
  setLoot(mods, gear) {
    this._lastMods = mods;
    const pw = Number(mods?.power), sp = Number(mods?.speed);
    this.mods = { power: Number.isFinite(pw) ? Math.max(1, Math.min(1.3, pw)) : 1,
      speed: Number.isFinite(sp) ? Math.max(4.15, Math.min(CFG.player.speed + 0.2, sp)) : CFG.player.speed }; // 4.15: trade-offs never drop under the goon approach cap (4.1)
    // Boss technique + charm effects (loot v2). Clamped here too: the sim never trusts a save.
    const f = mods?.fx || {}, n = (v, lo, hi) => (Number.isFinite(Number(v)) ? Math.max(lo, Math.min(hi, Number(v))) : 0);
    this.fx = { clutchEarly: n(f.clutchEarly, -1, 3), landExtra: n(f.landExtra, 0, 6), whiffBonus: n(f.whiffBonus, 0, 1), comboBonus: n(f.comboBonus, 0, 1), guard: n(f.guard, 0, 1),
      clutchDmg: n(f.clutchDmg, 0, 1), lowHpBonus: n(f.lowHpBonus, 0, 1) };
    this.moves = {};
    for (const [k, m] of Object.entries(MOVES)) {
      const d = f.moves?.[k] || {}, o = { ...m };
      for (const key of ['startup', 'recover', 'reach', 'dmg', 'kb']) if (d[key] != null && o[key] != null) o[key] = Math.max(key === 'startup' ? 1 : key === 'recover' ? 0 : 1, o[key] + n(d[key], -12, 12));
      if (d.flyVx != null && o.flyVx != null) o.flyVx = Math.max(5, o.flyVx + n(d.flyVx, -2, 2)); // Gale Kick: a slower flying kick
      this.moves[k] = o;
    }
    this.gear = gear || {};
    if (this.perk === 'wind_step') this.mods.speed = +(this.mods.speed * 1.12).toFixed(3);
    if (this.perk === 'iron_palm') { this.moves.drop = { ...this.moves.drop, dmg: this.moves.drop.dmg + 1 }; this.moves.sweep = { ...this.moves.sweep, dmg: this.moves.sweep.dmg + 1 }; }
    if (this.perk === 'jade_guard') this.fx.clutchEarly = Math.min(5, (this.fx.clutchEarly || 0) + 3);
    if (this.player) { this.player.gear = this.gear; this.player.cosmetics = this.cosmetics; }
  }
  setPerk(id) { this.perk = id && PERKS[id] ? id : null; this._lastMods && this.setLoot(this._lastMods, this.gear); }
  setWardrobe(w) {
    const found = cleanFound(w?.found);
    const equipped = cleanEquipped(w?.equipped);
    this.wardrobe = { found, equipped };
    this.cosmetics = equipped;
    if (this.player) this.player.cosmetics = equipped;
  }
  setCosmetics(c) {
    const eq = c && ('head' in c || 'outfit' in c || 'ponytail' in c || 'sash' in c || 'mask' in c)
      ? cleanEquipped(c)
      : cleanEquipped({ head: c?.hat === 'bamboo' ? 'bamboo_hat' : c?.hat === 'santa' ? 'santa_hat' : null, tail: !!c?.tail });
    this.wardrobe = { found: this.wardrobe?.found || [], equipped: eq };
    this.cosmetics = eq;
    if (this.player) this.player.cosmetics = eq;
  }
  tryWardrobeDrop(source, x = this.player?.x ?? 0, y = 120) {
    const item = rollWardrobeDrop(source, this.wardrobe?.found || [], this.rng);
    if (!item) return null;
    if (!this.wardrobe) this.wardrobe = { found: [], equipped: emptyWardrobeEquipped() };
    if (!this.wardrobe.found.includes(item.id)) this.wardrobe.found.push(item.id);
    this.emit('wardrobeDrop', { id: item.id, name: item.name, slot: item.slot, source, x, y });
    return item;
  }

  emit(type, data = {}) { this.events.push({ type, frame: this.frame, ...data }); }
  drain() { const e = this.events; this.events = []; return e; }

  reset(cp = 'start') {
    const F = this.F = FLOORS[this.floor];
    this.diff = difficulty(levelOf(this.floor)); this.GN = this.diff.goon; // +20% per climb level
    this.rng = rngFrom(this.seed + this.floor * 1000 + (cp === 'boss' ? 99 : 0));
    this.checkpoint = cp; this.guardUsed = null;
    this.frame = 0; this.playFrames = 0;
    this.hitstop = 0; this.freeze = null; this.trauma = 0; this.clutchChain = 0;
    this.goons = []; this.woks = []; this.oils = []; this.stamps = [];
    this.nextId = 1;
    this.ticket = { holder: null, cooldown: 30 };
    this.shoji = F.shojiXs.map(x => ({ x, hp: 3, broken: false, shake: 0 }));
    this.bell = F.bell ? { x: F.bell.x, swing: 0, swingV: 0, cool: 0, rung: 0 } : null;
    this.cauldrons = F.cauldrons.map(x => ({ x, cool: 0, boils: 0 }));
    this.shrineChecked = false;
    this.scaffolds = F.scaffolds.map((s, i) => ({ id: 'sc' + i, x: s.x, h: s.h, state: 'up', dir: 1, a: 0, t: 0, sway: 0 }));
    this.meilan = F.meilan ? { state: 'hidden', t: 0, x: F.meilan.balconyX } : null;
    this.gourds = []; this.twins = null; this.twinTicket = { holder: null, cooldown: 60 };
    this.pipa = null; this.notes = []; this.lanterns = this.makeLanterns(F);
    this.master = null; this.duel = null; this.blades = []; this.coins = [];
    this.curtain = F.curtain ? { torn: false, t: 0 } : null;
    this.waves = F.waves.map(w => ({ ...w, spawns: this.denserWave(w).map(s => ({ ...s, done: false })), volleys: (w.volleys || []).map(v => ({ ...v, done: false })),
      started: false, cleared: false, t: 0 }));
    this.lock = null; this.boss = null; this.bonus = null;
    this.mode = 'play'; this.deadT = 0; this.koT = 0; this.clearT = 0; this.rude = false;
    this.sig = null; this.sigWait = null;
    this.mult = 1; this.combo = 0; this.wokDeflects = 0; this.oilDodges = 0;
    this.input.clear();
    if (F.bonus) this.initBonus();
    const startX = cp === 'boss' ? F.player.bossStartX : F.player.startX;
    const hp = CFG.player.hp + (this.runBless?.hp || 0) + (this.perk === 'jade_guard' ? 1 : 0);
    this.player = { kind: 'player', id: 0, x: startX, y: 0, vx: 0, vy: 0, fly: 0, jumpArc: 0, dashCd: 0, dashDir: 0, facing: 1, hp,
      maxHp: hp, state: 'idle', t: 0, inv: 0, hitIds: new Set(), airKickUsed: false, followCancel: 0, gear: this.gear, cosmetics: this.cosmetics };
    if (cp === 'boss') {
      this.score = this.cpScore; this.clutchCount = this.cpClutch;
      for (const w of this.waves) { w.started = w.cleared = true; }
      for (const s of this.shoji) s.broken = true;
      for (const s of this.scaffolds) { s.state = 'down'; s.a = 1; }
      if (this.meilan) this.meilan.state = 'gone';
      this.enterBoss();
    } else {
      const c = this.carry;
      this.score = c.score; this.clutchCount = c.clutch; this.mult = c.mult; this.combo = c.combo;
    }
    this.camX = this.cameraTarget();
  }

  start() { if (this.mode === 'title') { this.mode = 'play'; this.spendBlessing(); this.emit('start', { floor: this.floor }); } }

  // A fresh climb run (any level) spends the armed blessing: extra HP, starting score, score multiplier, CLUTCH/drop damage.
  spendBlessing() {
    const b = BLESSINGS[this.blessing];
    if (!b || this.F.bonus) return;
    this.runBless = { medal: this.blessing, ...b }; this.blessing = null;
    const p = this.player; p.maxHp += b.hp || 0; p.hp = p.maxHp;
    if (b.score) { this.score += b.score; this.carry.score += b.score; }
    this.emit('blessingUsed', { medal: this.runBless.medal });
  }
  // Arm the better of the pending blessing and a fresh medal.
  armBlessing(medal) { if (BLESSINGS[medal] && blessingRank(medal) > blessingRank(this.blessing ?? '')) this.blessing = medal; }
  blessDmg() { return this.runBless?.dmg || 0; }
  clutchBonus() { return this.blessDmg() + (this.fx?.clutchDmg || 0); } // Red Counter adds to every CLUTCH hit

  // Title-card floor selector / ?floor=2: begin a fresh run on that floor.
  selectFloor(n) {
    if (!FLOORS[n]) return;
    const keepTitle = this.mode === 'title';
    this.floor = n; this.carry = { score: 0, clutch: 0, mult: 1, combo: 0 }; this.cpScore = this.cpClutch = 0; this.runBless = null;
    this.reset('start'); this.startRunStats();
    if (keepTitle) this.mode = 'title';
  }

  // Floor clear -> next floor: score / combo / multiplier / CLUTCH count carry over, health is topped up,
  // the ink scroll (stamps) starts clean.
  nextFloor() {
    const n = nextClimb(this.floor); // the bonus stage is a side trip, never the next floor
    if (!n || this.F.bonus) return false;
    this.carry = { score: this.score, clutch: this.clutchCount, mult: this.mult, combo: this.combo };
    this.floor = n;
    this.reset('start'); this.startRunStats();
    this.emit('restart', { checkpoint: 'start', ms: 0 });
    this.emit('floor', { floor: n, name: this.F.name, score: this.score, clutch: this.clutchCount });
    return true;
  }

  // "Play again" from a clear card: a fresh run from Floor 1.
  newRun(n = 1) { this.selectFloor(n); this.mode = 'play'; this.spendBlessing(); this.emit('restart', { checkpoint: 'start', ms: 0 }); this.emit('start', { floor: n }); }

  restart(cp = 'start') {
    const t0 = (globalThis.performance ?? Date).now();
    this.runStats.continues++; // a retry of this floor (death or R)
    this.reset(cp);
    const ms = (globalThis.performance ?? Date).now() - t0;
    this.emit('restart', { checkpoint: cp, ms });
    return ms;
  }

  // ---------------------------------------------------------------- main step
  step() {
    if (this.mode === 'title') { this.frame++; return; }
    if (this.freeze) { this.freeze.t--; if (this.freeze.t <= 0) this.freeze = null; return; }
    if (this.hitstop > 0) { this.hitstop--; return; }
    this.frame++;
    this.trauma = Math.max(0, this.trauma - 1.5 / 60);
    if (this.mode === 'dead') {
      this.deadT++;
      if (this.deadT > 36 && this.takeAnyPress()) this.restart(this.checkpoint);
      this.input.tick(); return;
    }
    if (this.mode === 'clear') {
      this.clearT++;
      if (this.clearT > 45 && this.takeAnyPress()) { if (!this.nextFloor()) this.newRun(this.F.bonus ? this.floor : 1); }
      this.input.tick(); return;
    }
    if (this.mode === 'play') { this.playFrames++; this.runStats.clearFrames++; }
    this.updatePlayer();
    this.updateGoons();
    this.director();
    this.updateBoss();
    this.updateTwins();
    this.updatePipa();
    this.updateNotes();
    this.updateMaster();
    this.updateDuel();
    this.updateTells();
    this.updateBlades();
    this.updateWoks();
    this.updateOils();
    this.updateBell();
    this.updateCauldrons();
    this.updateScaffolds();
    this.updateMeiLan();
    this.updateLanterns();
    this.updateBonus();
    this.updateGold();
    if (this.combo > this.runStats.maxCombo) this.runStats.maxCombo = this.combo;
    this.triggers();
    this.updateCamera();
    for (const s of this.shoji) if (s.shake > 0) s.shake--;
    if (this.mode === 'ko') {
      this.koT++;
      if (this.koT >= 110) {
        this.tryWardrobeDrop('boss', this.player.x, 120);
        this.mode = 'clear'; this.clearT = 0; this.collectAllGold();
        this.emit('clear', { score: this.score, clutch: this.clutchCount, time: this.playFrames / 60, rude: this.rude,
          floor: this.floor, last: !nextClimb(this.floor), run: { ...this.runStats } });
      }
    }
    this.input.tick();
  }

  takeAnyPress() {
    if (this.input.peek('punch') || this.input.peek('kick') || this.input.peek('jump') || this.input.peek('drop')) {
      this.input.clear(); return true;
    }
    return false;
  }

  addScore(n) { this.score += Math.round(n * this.mult * (this.runBless?.mult || 1)); }
  addTrauma(a) { if (this.toggles.shake) this.trauma = Math.min(1, this.trauma + a); }
  setHitstop(f) { if (this.toggles.hitstop) this.hitstop = Math.max(this.hitstop, f); }
  stamp(kind, x, y, extra = {}) { this.stamps.push({ kind, x, y, rot: (this.rng() - 0.5) * 1.2, v: Math.floor(this.rng() * 4), ...extra }); }

  // A boss arena narrower than the view (phone landscape is up to ~1500 units wide, the Floor 1 arena is 800)
  // widens to the whole visible screen, kept inside the world. Without this the camera parked mid-arena and
  // Shen hit invisible walls ~250 units short of either screen edge while the slider was still held.
  span() {
    const L = this.lock; if (!L) return null;
    const vw = this.viewW;
    if (!L.fit || L.max - L.min >= vw) return L;
    const a = clamp((L.min + L.max) / 2 - vw / 2, 0, Math.max(0, this.F.worldLen - vw));
    return { min: a, max: Math.min(this.F.worldLen, a + vw) };
  }

  bounds(launched = false) {
    const pad = launched ? -40 : 20, L = this.span();
    if (L) return [L.min + pad, L.max - pad];
    return [20, this.F.worldLen - 20];
  }
  clampEntity(e, launched = false) {
    const [lo, hi] = this.bounds(launched);
    e.x = clamp(e.x, lo, hi);
    if (launched) return;
    for (const s of this.shoji) {
      if (s.broken) continue;
      if (e.x <= s.x && e.x > s.x - 28) e.x = s.x - 28;
      else if (e.x > s.x && e.x < s.x + 28) e.x = s.x + 28;
    }
  }

  // ---------------------------------------------------------------- player
  setP(s) { const p = this.player; if (ATTACKS.includes(p.state) && !p.hitIds.size && p.t > 0) p.whiffed = true; p.state = s; p.t = 0; if (s !== 'airkick') p.fly = 0; if (s !== 'jump' && s !== 'airkick' && s !== 'airpunch') p.jumpArc = 0; if (['punch', 'kick', 'drop', 'airkick', 'airpunch', 'sweep'].includes(s)) p.hitIds.clear(); }

  updatePlayer() {
    const p = this.player, inp = this.input, h = inp.held;
    if (this.mode === 'dead') return;
    p.t++; if (p.inv > 0) p.inv--; if (p.dashCd > 0) p.dashCd--;
    if (p.gb > 0) { // tell-mash guard-break: locked open, no attacks, no dodge, no i-frames
      p.gb--;
      inp.clear();
      if (p.state !== 'hurt' && p.state !== 'dead' && p.state !== 'drop') this.setP('hurt');
      p.vx *= 0.8;
      return;
    }
    const air = p.y > 0;

    if (p.state === 'punch' || p.state === 'kick') {
      const m = this.moves[p.state];
      const other = p.state === 'punch' ? 'kick' : 'punch';
      // Late chord cancels only before the move has connected (no free hit + cancel).
      const early = p.t <= CHORD_FRAMES && !p.hitIds.size;
      const dm = early && !air && this.peekDirMove();
      if (dm) this.startDirMove(dm.btn); // a slow sweep swipe / stick flick overrides the tap it began on
      else if (early && inp.peek(other)) { inp.take(other); this.startDrop(); }
      else if (early && !air && inp.peek('jump')) { inp.take('jump'); if (p.state === 'kick') this.startJumpKick(); else this.startJumpPunch(); }
      else {
        if (p.t >= m.startup && p.t < m.startup + m.active) this.playerHits(m, p.state);
        if (p.t >= m.startup + m.active) {
          if ((inp.peek('punch') || inp.peek('kick')) && this.tryClutch()) { /* clutch cancel */ }
          else if (p.followCancel > 0 && p.t >= m.startup + m.active + Math.max(0, m.recover - p.followCancel) && (inp.peek('punch') || inp.peek('kick'))) { p.followCancel = 0; this.setP('idle'); }
          else if (p.t >= m.startup + m.active + m.recover) { p.followCancel = 0; this.setP('idle'); }
        }
      }
    } else if (p.state === 'sweep') {
      const m = this.moves.sweep;
      if (p.t >= m.startup && p.t < m.startup + m.active) this.playerHits(this.blessDmg() ? { ...m, dmg: m.dmg + this.blessDmg() } : m, 'sweep');
      if (p.followCancel > 0 && p.t >= m.startup + m.active + Math.max(0, m.recover - p.followCancel) && (inp.peek('punch') || inp.peek('kick'))) { p.followCancel = 0; this.setP('idle'); }
      else if (p.t >= m.startup + m.active + m.recover) { p.followCancel = 0; this.setP('idle'); }
    } else if (p.state === 'hurt') { if (p.t >= 16 && !air) this.setP('idle'); }
    else if (p.state === 'clutch') { if (p.t >= 14) this.setP(air ? 'jump' : 'idle'); }
    else if (p.state === 'land') { if (p.t >= 8 + this.fx.landExtra) this.setP('idle'); }
    else if (p.state === 'dash') {
      if (p.t >= 2) this.chooseAction(false); // dash cancels cleanly into attack, jump, or CLUTCH
      if (p.state === 'dash' && p.t >= DASH.frames) this.setP('idle');
    }

    // duck = a free state: any attack, jump or CLUTCH press cancels it on the same frame
    const free = p.state === 'idle' || p.state === 'walk' || p.state === 'duck';
    if (free || p.state === 'jump') this.chooseAction(air);

    let want = 0; if (h.left) want -= 1; if (h.right) want += 1;
    if ((p.state === 'idle' || p.state === 'walk') && h.down && !air) this.setP('duck');
    if (p.state === 'duck') {
      p.vx = 0; if (want) p.facing = want;
      if (!h.down || air) this.setP('idle'); // release = straight back up
    } else if (p.state === 'idle' || p.state === 'walk') {
      p.vx = want * this.mods.speed;
      if (want) { p.facing = want; if (p.state !== 'walk') this.setP('walk'); }
      else if (p.state === 'walk') this.setP('idle');
    } else if (p.state === 'dash') {
      p.vx = p.dashDir * DASH.speed * (p.t <= 7 ? 1 : 0.55);
    } else if (p.state === 'jump' || p.state === 'airkick' || p.state === 'airpunch') {
      const tgt = want ? want * this.mods.speed : p.fly ? p.fly * this.moves.airkick.flyVx : p.jumpArc ? p.jumpArc * this.mods.speed * 0.9 : 0; // flying kick / angled jump keeps its line
      p.vx += (tgt - p.vx) * 0.15;
      if (want && p.state === 'jump') p.facing = want;
    } else if (p.state !== 'drop') p.vx *= 0.8;

    p.x += p.vx;
    if (p.y > 0 || p.vy > 0) {
      p.y += p.vy; p.vy -= G;
      if (p.y <= 0) { p.y = 0; p.vy = 0; this.onLand(); }
    }
    const mv = this.moves;
    if (p.state === 'drop' && p.t >= 3) this.playerHits(this.blessDmg() ? { ...mv.drop, dmg: mv.drop.dmg + this.blessDmg() } : mv.drop, 'drop');
    if (p.state === 'airkick' && p.t >= 3 && p.t < 20) this.playerHits(mv.airkick, 'airkick');
    if (p.state === 'airpunch' && p.t >= 2 && p.t < 16) this.playerHits(mv.airpunch, 'airpunch');
    this.clampEntity(p);
  }

  onLand() {
    const p = this.player;
    if (p.state === 'drop') this.setP('land');
    else if (p.state === 'jump' || p.state === 'airkick' || p.state === 'airpunch') this.setP('idle');
    this.emit('land', { x: p.x, who: 'player' });
  }

  startDrop() {
    const p = this.player;
    this.input.take('punch'); this.input.take('kick'); this.input.take('drop');
    this.setP('drop');
    p.vy = p.y > 0 ? Math.max(p.vy, 6) : 9.5;
    p.y = Math.max(p.y, 0.01);
    p.vx = p.facing * 8.6;
    this.emit('dropkick', { x: p.x, dir: p.facing });
  }

  // Jump + Kick chord from the ground: leap into the air kick. fly = +1 / -1 (stick up-right / up-left, Q / E,
  // Up+Right+Kick) launches a flying side kick that way: the Bruce Lee poster leap.
  startJumpKick(fly = 0) {
    const p = this.player;
    this.input.take('jump'); this.input.take('kick');
    p.vy = CFG.player.jumpV; p.y = 0.01; p.airKickUsed = true;
    this.setP('airkick');
    if (fly) { p.fly = fly; p.facing = fly; p.vx = fly * this.moves.airkick.flyVx; }
    this.emit('jump'); this.emit('jumpkick', { x: p.x, dir: p.facing }); this.emit('swing', { kind: 'kick' });
  }

  // Jump + Punch chord from the ground: leap straight into the rising high punch.
  startJumpPunch() {
    const p = this.player;
    this.input.take('jump'); this.input.take('punch');
    p.vy = CFG.player.jumpV; p.y = 0.01; p.airKickUsed = true;
    this.setP('airpunch');
    this.emit('jump'); this.emit('jumppunch', { x: p.x, dir: p.facing }); this.emit('swing', { kind: 'punch' });
  }

  // Low foot sweep, dir +1 right / -1 left (Shen turns to face it).
  startSweep(dir) {
    const p = this.player;
    this.input.take('kick');
    p.facing = dir; p.vx = dir * 2;
    this.setP('sweep');
    this.emit('sweep', { x: p.x, dir }); this.emit('swing', { kind: 'sweep' });
  }

  peekDirMove() {
    let best = null;
    for (const b of DIR_MOVES) { const q = this.input.peek(b); if (q && (!best || q.f < best.f)) best = q; }
    return best;
  }

  startDirMove(btn) {
    const p = this.player, air = p.y > 0, dir = btn.endsWith('R') ? 1 : -1;
    for (const b of DIR_MOVES) this.input.take(b);
    if (btn.startsWith('sweep')) { if (!air) this.startSweep(dir); return; }
    if (!air) { this.startJumpKick(dir); return; }
    if (p.airKickUsed) return;
    p.airKickUsed = true; this.setP('airkick'); p.fly = dir; p.facing = dir; // mid-jump flick: turn the jump into the flying kick
    this.emit('jumpkick', { x: p.x, dir }); this.emit('swing', { kind: 'kick' });
  }

  chooseAction(air) {
    const inp = this.input, p = this.player;
    if (inp.peek('drop') || inp.chord()) { if (!this.tryClutch()) this.startDrop(); return; } // a P+K press on a white flash is the CLUTCH
    const dm = this.peekDirMove();
    if (dm && !(air && dm.btn.startsWith('sweep'))) { this.startDirMove(dm.btn); return; }
    const pp = inp.peek('punch'), kp = inp.peek('kick');
    if (pp || kp) {
      if (this.tryClutch()) return;
      const want = (inp.held.right ? 1 : 0) - (inp.held.left ? 1 : 0);
      if (!air && kp && inp.jkChord()) { this.startJumpKick(want); return; }
      if (!air && kp && !pp && inp.held.down) { this.startSweep(want || p.facing); return; } // Down (+Left/Right) + Kick
      if (!air && pp && inp.jpChord()) { this.startJumpPunch(); return; }
      if (air) { // one air attack per jump: punch = high punch, kick = jump kick (whichever was pressed first)
        if (!p.airKickUsed) {
          const punch = pp && (!kp || pp.f <= kp.f);
          inp.take('punch'); inp.take('kick'); p.airKickUsed = true;
          this.setP(punch ? 'airpunch' : 'airkick'); this.emit('swing', { kind: punch ? 'punch' : 'kick' });
        }
        return;
      }
      const which = pp && (!kp || pp.f <= kp.f) ? 'punch' : 'kick';
      inp.take(which); this.setP(which); this.emit('swing', { kind: which });
      return;
    }
    if (!air) {
      const aj = ANGLE_JUMPS.map(b => inp.peek(b)).filter(Boolean).sort((a, b) => a.f - b.f)[0];
      if (aj) { this.startAngledJump(aj.btn === 'jumpR' ? 1 : -1); return; }
      const db = DASH_BTNS.map(b => inp.peek(b)).filter(Boolean).sort((a, b) => a.f - b.f)[0];
      if (db) {
        for (const b of DASH_BTNS) inp.take(b);
        if (p.state !== 'dash' && p.dashCd <= 0) { this.startDash(db.btn === 'dashR' ? 1 : -1); return; }
      }
      if (inp.peek('jump')) {
        inp.take('jump'); p.vy = CFG.player.jumpV; p.y = 0.01; p.airKickUsed = false; p.jumpArc = 0;
        this.setP('jump'); this.emit('jump');
      }
    }
  }

  // PC angled jump (U / O, Numpad 7 / 9): clean diagonal arc with mid-air attack still available.
  startAngledJump(dir) {
    const p = this.player;
    for (const b of ANGLE_JUMPS) this.input.take(b);
    p.vy = CFG.player.jumpV; p.y = 0.01; p.airKickUsed = false;
    p.facing = dir; p.jumpArc = dir; p.vx = dir * this.mods.speed * 1.15;
    this.setP('jump'); this.emit('jump', { dir });
  }

  // PC double-tap Left / Right quick-step dash: brief burst + 5f startup i-frames, cancelable after frame 2.
  startDash(dir) {
    const p = this.player;
    p.facing = dir; p.dashDir = dir; p.dashCd = Math.max(12, DASH.cooldown - (this.perk === 'wind_step' ? 6 : 0));
    p.inv = Math.max(p.inv, DASH.invFrames);
    this.setP('dash');
    this.emit('dash', { x: p.x, dir });
  }

  goonFlashing(e) { return e.state === 'windup' && e.t >= this.GN.windup - this.GN.flash; }
  bossFlashing(b) { return !!b && b.state === 'slamWind' && b.t >= BOSS.slamWind - BOSS.slamFlash; }
  wokInWindow(w) {
    if (w.deflected) return false;
    const p = this.player, dx = w.x - p.x;
    return Math.sign(dx) === -Math.sign(w.vx) && Math.abs(dx) <= CLUTCH.wokWindow && p.y < 90;
  }

  findClutchTarget() {
    const ex = this.fx?.clutchEarly || 0;
    if (!ex) return this.clutchScan(false);
    if (ex < 0) return this.clutchScan(true); // Red Counter: the first frame of each flash no longer counts
    return this.clutchScan(false) || this.clutchScan(true); // a real flash always wins over the early grace
  }
  // early = loot v2 CLUTCH grace (Pipa Step / Jade Charm): a wind-up within fx.clutchEarly frames of its white flash
  // already counts, as if it were that many frames further on. Visual flashes and every other rule are unchanged.
  clutchScan(early) {
    const p = this.player; let best = null, bd = Infinity;
    const ex = early ? this.fx.clutchEarly : 0, on = (fn, e) => !!e && (ex ? fn.call(this, { ...e, t: e.t + ex }) : fn.call(this, e));
    for (const e of this.goons) {
      if (!on(this.goonFlashing, e)) continue;
      const d = Math.abs(e.x - p.x);
      if (d <= CLUTCH.range && d < bd) { best = { kind: 'goon', e }; bd = d; }
    }
    const b = this.boss;
    if (on(this.bossFlashing, b)) {
      const d = Math.abs(b.x - p.x) - 40;
      if (d <= CLUTCH.range && d < bd) { best = { kind: 'boss', e: b }; bd = d; }
    }
    for (const w of this.woks) {
      if (!this.wokInWindow(w)) continue;
      const d = Math.abs(w.x - p.x);
      if (d < bd) { best = { kind: 'wok', e: w }; bd = d; }
    }
    for (const t of this.twins || []) {
      if (!on(this.twinFlashing, t)) continue;
      const d = Math.abs(t.x - p.x) - 10;
      if (d <= CLUTCH.range && d < bd) { best = { kind: 'twin', e: t }; bd = d; }
    }
    if (on(this.pipaFlashing, this.pipa)) {
      const d = Math.abs(this.pipa.x - p.x) - (PIPA.chordReach - CLUTCH.range); // anywhere the blast can reach you, you can CLUTCH it
      if (d <= CLUTCH.range && d < bd) { best = { kind: 'pipa', e: this.pipa }; bd = d; }
    }
    for (const n of this.notes) {
      if (!this.noteInWindow(n)) continue;
      const d = Math.abs(n.x - p.x);
      if (d < bd) { best = { kind: 'note', e: n }; bd = d; }
    }
    for (const b of this.blades) {
      if (!this.bladeInWindow(b)) continue;
      const d = Math.abs(b.x - p.x);
      if (d < bd) { best = { kind: 'blade', e: b }; bd = d; }
    }
    if (on(this.masterFlashing, this.master)) {
      const d = Math.abs(this.master.x - p.x) - 30;
      if (d <= CLUTCH.range && d < bd) { best = { kind: 'master', e: this.master }; bd = d; }
    }
    if (on(this.duelFlashing, this.duel)) {
      const d = Math.abs(this.duel.x - p.x) - 30;
      if (d <= CLUTCH.range && d < bd) { best = { kind: 'duel', e: this.duel }; bd = d; }
    }
    return best;
  }

  tryClutch() {
    const t = this.findClutchTarget();
    if (!t) return false;
    this.input.take('punch'); this.input.take('kick');
    this.doClutch(t);
    return true;
  }

  doClutch(t) {
    const p = this.player, e = t.e;
    p.facing = Math.sign(e.x - p.x) || p.facing;
    this.setP('clutch');
    this.clutchCount++;
    if (this.clutchCount > 0 && this.clutchCount % 3 === 0) this.tryWardrobeDrop('clutch3', this.player.x, 130);
    this.clutchChain++;
    const finisher = this.clutchChain >= 3 && this.clutchChain % 3 === 0;
    const chainBonus = finisher ? 300 : 0;
    this.mult = Math.min(9, this.mult + 1);
    this.addScore(100 + chainBonus);
    const ix = (p.x + e.x) / 2, iy = t.kind === 'wok' || t.kind === 'note' || t.kind === 'blade' ? e.y : 95;
    if (t.kind === 'goon') {
      this.releaseTicket(e); e.hp -= 3 + this.clutchBonus(); this.launch(e, p.facing, 11, 8.5); e.launchedBy = 'clutch';
    } else if (t.kind === 'boss') {
      this.damageBoss(6 + this.clutchBonus(), 'clutch');
      if (e.state !== 'ko') { this.setB('stagger'); e.stagT = 100; e.vx = p.facing * 3; }
    } else if (t.kind === 'twin') {
      this.clutchTwin(e);
    } else if (t.kind === 'pipa') {
      this.clutchPipa(e);
    } else if (t.kind === 'note') {
      this.clutchNote(e);
    } else if (t.kind === 'blade') {
      this.clutchBlade(e);
    } else if (t.kind === 'master') {
      this.clutchMaster(e);
    } else if (t.kind === 'duel') {
      this.clutchDuel(e);
    } else {
      e.deflected = true; e.vx = -e.vx * 1.8; this.wokDeflects++;
    }
    const angle = p.facing > 0 ? -0.42 : Math.PI + 0.42;
    // The freeze-cut spotlights exactly two actors: the hero and the attacker that was answered.
    const fz = CLUTCH.freezeFrames + (finisher ? 2 : 0);
    if (finisher) this.setHitstop(this.hitstop + 2);
    if (this.toggles.freezecut) this.freeze = { t: fz, max: fz, x: ix, y: iy, angle, kind: t.kind, targetId: e.id };
    this.stamp('seal', ix, iy + 10);
    this.addTrauma(finisher ? 0.72 : 0.55);
    this.emit('clutch', { x: ix, y: iy, kind: t.kind, angle, dir: p.facing, chain: this.clutchChain, finisher, chainBonus });
  }

  playerHits(m, kind) {
    const p = this.player;
    if (this.mods.power !== 1) m = { ...m, dmg: m.dmg * this.mods.power }; // gear power, applied at the damage read
    // loot v2 flat bonuses: Lantern Feint (first hit after a whiff), Ink Brush (every 5th combo hit). One condition each.
    const bonus = (this.fx.whiffBonus && p.whiffed ? this.fx.whiffBonus : 0) + (this.fx.comboBonus && (this.combo + 1) % 5 === 0 ? this.fx.comboBonus : 0)
      + (this.fx.lowHpBonus && p.hp <= 2 ? this.fx.lowHpBonus : 0); // Black Ink Palm
    if (bonus) m = { ...m, dmg: m.dmg + bonus };
    const before = p.hitIds.size;
    const y0 = p.y + m.yLo, y1 = p.y + m.yHi;
    for (const e of this.goons) {
      if (p.hitIds.has(e.id) || !this.hittable(e)) continue;
      const dx = (e.x - p.x) * p.facing;
      if (dx > -24 && dx < m.reach + 18 && y1 > e.y && y0 < e.y + 130) { p.hitIds.add(e.id); this.hitGoon(e, m, kind); }
    }
    const b = this.boss;
    if (b && b.state !== 'ko' && !p.hitIds.has('boss')) {
      const dx = (b.x - p.x) * p.facing;
      if (dx > -30 && dx < m.reach + 55 && y0 < b.y + 200) { p.hitIds.add('boss'); this.hitBoss(m, kind); }
    }
    for (const t of this.twins || []) {
      if (!this.twinHittable(t) || p.hitIds.has(t.id)) continue;
      const dx = (t.x - p.x) * p.facing;
      if (dx > -24 && dx < m.reach + 26 && y1 > t.y && y0 < t.y + 150) { p.hitIds.add(t.id); this.hitTwin(t, m, kind); }
    }
    const pi = this.pipa;
    if (this.pipaHittable(pi) && !p.hitIds.has('pipa')) {
      const dx = (pi.x - p.x) * p.facing;
      if (dx > -30 && dx < m.reach + 40 && y0 < pi.y + 190 && y1 > pi.y) { p.hitIds.add('pipa'); this.hitPipa(m, kind); }
    }
    const ms = this.master;
    if (this.masterHittable(ms) && !p.hitIds.has('master')) {
      const dx = (ms.x - p.x) * p.facing;
      if (dx > -30 && dx < m.reach + 40 && y0 < ms.y + 190 && y1 > ms.y) { p.hitIds.add('master'); this.hitMaster(m, kind); }
    }
    const du = this.duel;
    if (this.duelHittable(du) && !p.hitIds.has('duel')) {
      const dx = (du.x - p.x) * p.facing, tall = du.style === 'bell' ? 220 : 190;
      if (dx > -30 && dx < m.reach + 40 && y0 < du.y + tall && y1 > du.y) { p.hitIds.add('duel'); this.hitDuel(m, kind); }
    }
    if (this.lanterns.length) this.lanternAttack(m, y0, y1);
    if (!this.shrineChecked && !this.F.bonus) {
      const spots = { 1: 480, 2: 880, 3: 640, 5: 620, 6: 620, 7: 420, 8: 560, 9: 680, 10: 660, 11: 680, 12: 700, 13: 620 };
      const sx = spots[this.floor];
      if (sx != null && Math.abs(p.x - sx) < 90) { this.shrineChecked = true; this.tryWardrobeDrop('shrine', sx, 110); }
    }
    if (this.bonus) this.bonusHits(m, y0);
    if (kind !== 'punch' && kind !== 'airpunch') {
      for (const s of this.scaffolds) {
        if (s.state !== 'up') continue;
        const dx = (s.x - p.x) * p.facing;
        if (dx > -16 && dx < m.reach + 20 && y0 < 150) this.toppleScaffold(s, p.facing, 'player');
      }
    }
    for (const s of this.shoji) {
      if (s.broken || p.hitIds.has('s' + s.x)) continue;
      const dx = (s.x - p.x) * p.facing;
      if (dx > -10 && dx < m.reach + 10) {
        p.hitIds.add('s' + s.x);
        if (kind === 'drop') this.breakShoji(s, null);
        else { s.hp--; s.shake = 8; this.emit('shojiHit', { x: s.x }); if (s.hp <= 0) this.breakShoji(s, null); }
      }
    }
    if ((kind === 'drop' || kind === 'airkick' || kind === 'airpunch') && this.bell) {
      const bl = this.bell;
      if (Math.abs(bl.x - (p.x + p.facing * 40)) < 64 && y1 > CFG.bell.yLo) this.ringBell(null);
    }
    this.spendWhiff(before);
  }

  // (called at the end of playerHits) a landed hit spends the Lantern Feint charge
  spendWhiff(before) { if (this.player.hitIds.size > before) this.player.whiffed = false; }

  hittable(e) { return !['dead', 'launched', 'down', 'leap', 'boiled'].includes(e.state); }

  hitGoon(e, m, kind) {
    const p = this.player, dir = p.facing;
    e.hp -= m.dmg; this.releaseTicket(e);
    this.combo++; if (this.combo % 6 === 0) this.mult = Math.min(9, this.mult + 1);
    this.addScore(m.score);
    if (kind === 'drop' || e.hp <= 0) {
      this.launch(e, dir, kind === 'drop' ? 13 : 9, kind === 'drop' ? 7 : 6); e.launchedBy = kind;
      if (e.hp <= 0 && (kind === 'punch' || kind === 'kick' || kind === 'sweep')) {
        const next = this.goons.find(o => o !== e && this.hittable(o) && (o.x - p.x) * dir > 0 && (o.x - p.x) * dir <= 140);
        if (next) { p.x += dir * 14; this.clampEntity(p); p.followCancel = 3; this.emit('followThru', { x: p.x, dir }); }
      }
    }
    else if (kind === 'sweep') { this.launch(e, dir, m.kb, 4); e.launchedBy = kind; } // tripped: feet swept, hits the deck
    else { this.setG(e, 'hurt'); e.vx = dir * m.kb; }
    this.setHitstop(m.hitstop);
    this.addTrauma(m.trauma);
    this.emit('hit', { x: e.x - dir * 12, y: e.y + (kind === 'punch' ? 100 : kind === 'sweep' ? 18 : 75), kind, dir, target: 'goon' });
    if (kind === 'drop') { this.stamp('splat', e.x, 8, { small: true }); p.vx = -dir * 3; p.vy = Math.max(p.vy, 5); }
  }

  launch(e, dir, vx, vy) {
    e.state = 'launched'; e.t = 0; e.vx = dir * vx; e.vy = vy; e.y = Math.max(e.y, 1); e.spin = 0; e.bowled = new Set(); e.bounced = false;
  }

  // ---------------------------------------------------------------- goons
  setG(e, s) {
    e.state = s; e.t = 0; e.struck = false;
    if (s === 'windup') e.facing = Math.sign(this.player.x - e.x) || e.facing;
  }

  // Later levels: extra goons per wave, copies of the wave spawns arriving 45 frames apart after its last one.
  denserWave(w) {
    const extra = this.F.bonus ? 0 : this.diff?.extraGoons || 0, out = [...w.spawns];
    if (!extra || !w.spawns.length) return out;
    const last = Math.max(...w.spawns.map(s => s.delay ?? 0));
    for (let i = 0; i < extra; i++) { const src = w.spawns[i % w.spawns.length]; out.push({ from: src.from === 'leap' ? (i % 2 ? 'left' : 'right') : src.from, delay: last + 45 * (i + 1) }); }
    return out;
  }
  spawnGoon(s) {
    const p = this.player, L = this.span() || { min: 0, max: this.F.worldLen };
    let x, y = 0, state = 'circle';
    if (s.from === 'leap') { x = clamp(p.x + s.dx, L.min + 50, L.max - 50); y = 340; state = 'leap'; }
    else if (s.from === 'left') x = Math.max(L.min + 20, this.camX - 40);
    else x = Math.min(L.max - 20, this.camX + this.viewW + 40);
    if (s.x != null) x = s.x;
    const e = { id: this.nextId++, kind: 'goon', x, y, vx: 0, vy: 0, facing: x < p.x ? 1 : -1, hp: s.heavy ? Math.round(this.GN.hp * 1.8) : this.GN.hp, heavy: !!s.heavy,
      state, t: 0, rank: 0, spin: 0, struck: false, variant: this.rng() < 0.5 ? 0 : 1, stunT: 0 };
    this.goons.push(e);
    this.emit('spawn', { x, from: s.from });
    return e;
  }

  updateGoons() {
    const p = this.player;
    for (const e of this.goons) {
      e.t++;
      switch (e.state) {
        case 'leap':
          e.y += e.vy; e.vy -= G;
          if (e.y <= 0) { e.y = 0; e.vy = 0; this.setG(e, 'circle'); this.emit('land', { x: e.x, who: 'goon' }); }
          break;
        case 'circle': this.goonCircle(e); break;
        case 'approach': {
          const dx = p.x - e.x; e.facing = Math.sign(dx) || e.facing;
          if (Math.abs(dx) > 80) e.x += Math.sign(dx) * Math.min(GOON_APPROACH_CAP, this.GN.speed * 1.2); // never faster than the hero walks (4.3)
          else { this.setG(e, 'windup'); this.emit('windup', { x: e.x }); }
          if (e.t > 200) { this.releaseTicket(e); this.setG(e, 'circle'); }
          break;
        }
        case 'windup':
          if (e.t === this.GN.windup - this.GN.flash) this.emit('flash', { x: e.x });
          if (e.t >= this.GN.windup) { this.setG(e, 'strike'); this.emit('strike', { x: e.x }); }
          break;
        case 'strike':
          if (e.t <= this.GN.strikeActive && !e.struck) {
            const dx = (p.x - e.x) * e.facing;
            if (dx > -10 && dx < this.GN.strikeReach && p.y < 70) { e.struck = true; this.hurtPlayer(this.easeK(), e.facing); }
          }
          if (e.t >= 10) this.setG(e, 'recover');
          break;
        case 'recover': if (e.t >= this.GN.recover) { this.releaseTicket(e); this.setG(e, 'circle'); } break;
        case 'hurt': e.x += e.vx; e.vx *= 0.82; if (e.t >= this.GN.hurt) this.setG(e, 'circle'); break;
        case 'launched': this.updateLaunched(e); break;
        case 'boiled': this.updateBoiled(e); break;
        case 'down': if (e.t >= 46) this.setG(e, 'getup'); break;
        case 'getup': if (e.t >= 16) this.setG(e, 'circle'); break;
        case 'stunned': if (e.t >= e.stunT) this.setG(e, 'circle'); break;
        case 'dead': if (e.t >= GOON_DEAD_T) e.remove = true; break;
      }
      if (e.state !== 'launched' && e.state !== 'leap' && e.state !== 'dead' && e.state !== 'boiled') this.clampEntity(e);
    }
    // ~40 px body separation so grounded goons never stack onto one spot
    const sep = this.goons.filter(e => !e.remove && !['dead', 'launched', 'leap', 'boiled'].includes(e.state));
    for (let i = 0; i < sep.length; i++) for (let j = i + 1; j < sep.length; j++) {
      const a = sep[i], b = sep[j], dx = b.x - a.x;
      if (Math.abs(dx) < 40) { const push = (40 - Math.abs(dx)) * 0.5, s = dx === 0 ? (a.id < b.id ? 1 : -1) : Math.sign(dx); a.x -= s * push; b.x += s * push; this.clampEntity(a); this.clampEntity(b); }
    }
    // Enforce >=140 px spacing for settled waiting goons while another goon holds the attack ticket
    if (this.ticket.holder) {
      const lo = this.lock ? this.lock.min + 36 : 36, hi = (this.lock ? this.lock.max : this.F.worldLen) - 36;
      for (const e of sep) {
        if (e === this.ticket.holder || e.state !== 'circle') continue;
        const d = e.x - p.x;
        if (Math.abs(d) < 140) {
          let side = Math.sign(d) || (e.id % 2 ? 1 : -1);
          if (p.x + side * 140 < lo || p.x + side * 140 > hi) side = -side;
          e.x = p.x + side * 140;
          this.clampEntity(e);
        }
      }
    }
    this.goons = this.goons.filter(e => !e.remove);
  }

  goonCircle(e) {
    const p = this.player, side = Math.sign(e.x - p.x) || 1;
    const minDist = this.ticket.holder && this.ticket.holder !== e ? 140 : 0;
    const dist = Math.max(minDist, 175 + e.rank * 72 + Math.sin((this.frame + e.id * 37) * 0.035) * 24);
    const dx = p.x + side * dist - e.x;
    const step = minDist && Math.abs(e.x - p.x) < minDist ? this.GN.speed * 1.15 : this.GN.speed * 0.85;
    if (Math.abs(dx) > 6) e.x += Math.sign(dx) * Math.min(step, Math.abs(dx));
    e.facing = -side;
    e.taunting = Math.abs(dx) < 12 && ((this.frame + e.id * 53) % 240) < 60;
  }

  updateLaunched(e) {
    e.x += e.vx; e.y += e.vy; e.vy -= G * 0.9; e.spin += e.vx * 0.018;
    for (const o of this.goons) {
      if (o === e || e.bowled.has(o.id) || !this.hittable(o)) continue;
      if (Math.abs(o.x - e.x) < 44 && e.y < 120) {
        e.bowled.add(o.id); o.hp -= 1; this.releaseTicket(o);
        this.launch(o, Math.sign(e.vx) || 1, Math.max(5, Math.abs(e.vx) * 0.6), 5);
        this.addScore(e.bounced ? 100 : 50);
        this.emit('hit', { x: o.x, y: o.y + 80, kind: 'bowl', dir: Math.sign(e.vx), target: 'goon', wallBounce: !!e.bounced });
      }
    }
    for (const s of this.shoji) {
      if (!s.broken && Math.abs(s.x - e.x) < 36 && e.y < 210) { this.breakShoji(s, e); e.vx *= 0.7; }
    }
    if (this.lanterns.length) this.lanternTouch(e);
    if (this.bonus) this.bonusTouch(e.x, e.y, e.launchedBy === 'clutch' ? 'bowl' : 'goon');
    if (this.bell && Math.abs(this.bell.x - e.x) < 58 && e.y + 70 > CFG.bell.yLo && e.y < CFG.bell.yHi) this.ringBell(e);
    for (const c of this.cauldrons) {
      if (c.cool <= 0 && Math.abs(c.x - e.x) < CAULDRON.reach && e.y < 150) { this.boilGoon(e, c); return; }
    }
    for (const s of this.scaffolds) {
      if (s.state === 'up' && Math.abs(s.x - e.x) < 34 && e.y < 200) this.toppleScaffold(s, Math.sign(e.vx) || 1, 'goon');
    }
    const [lo, hi] = this.bounds(true);
    if (e.x < lo || e.x > hi) {
      e.x = clamp(e.x, lo, hi);
      if (!e.bounced) {
        e.bounced = true; e.bowled.clear();
        const s = -Math.sign(e.vx || 1);
        e.vx = s * Math.max(4.5, Math.abs(e.vx) * 0.65);
        e.vy = Math.max(e.vy, 4.5);
      } else { e.vx = -e.vx * 0.35; }
      if (this.toggles.stamps) this.stamp('splat', e.x, e.y + 60, { small: true });
      this.emit('wallHit', { x: e.x, juggle: e.bounced });
    }
    if (e.y <= 0 && e.vy < 0) {
      e.y = 0; e.vx = 0; e.vy = 0;
      this.emit('thud', { x: e.x });
      if (e.hp <= 0) this.killGoon(e); else this.setG(e, 'down');
      this.clampEntity(e);
    }
  }

  killGoon(e) {
    this.setG(e, 'dead'); this.releaseTicket(e);
    this.addScore(100);
    this.stamp('splat', e.x, 4);
    this.stamp('feather', e.x + (this.rng() - 0.5) * 60, 30 + this.rng() * 50);
    this.setHitstop(8); this.addTrauma(0.38);
    this.dropGold(e.x, 70, GOLD.goonCoins, 'coin');
    this.emit('ko', { x: e.x, last: this.lastFoe(e) });
  }

  // Is e the final foe of the active wave (every spawn out, nobody else standing)? Drives the KO slow-mo.
  lastFoe(e) {
    const w = this.waves.find(v => v.started && !v.cleared);
    if (!w || !w.spawns.every(s => s.done)) return false;
    return !this.goons.some(o => o !== e && o.state !== 'dead');
  }

  releaseTicket(e) {
    if (this.ticket.holder === e) { this.ticket.holder = null; this.ticket.cooldown = this.GN.ticketCooldown; }
  }

  director() {
    const t = this.ticket, p = this.player;
    if (t.cooldown > 0) t.cooldown--;
    if (t.holder && (t.holder.remove || !ATTACKING.includes(t.holder.state))) this.releaseTicket(t.holder);
    for (const side of [-1, 1]) {
      const list = this.goons.filter(e => e.state === 'circle' && (Math.sign(e.x - p.x) || 1) === side)
        .sort((a, b) => Math.abs(a.x - p.x) - Math.abs(b.x - p.x));
      list.forEach((e, i) => { e.rank = i; });
    }
    if (!t.holder && t.cooldown <= 0 && this.mode === 'play' && p.hp > 0) {
      let best = null, bd = 340;
      for (const e of this.goons) {
        if (e.state !== 'circle') continue;
        const d = Math.abs(e.x - p.x);
        if (d < bd) { best = e; bd = d; }
      }
      if (best) { t.holder = best; this.setG(best, 'approach'); }
    }
  }

  activeSwingers() { return this.goons.filter(e => e.state === 'windup' || e.state === 'strike').length; }

  // ---------------------------------------------------------------- set pieces
  breakShoji(s, byGoon) {
    if (s.broken) return;
    s.broken = true; s.t = 0;
    this.addScore(150);
    if (this.toggles.stamps) this.stamp(byGoon ? 'silhouette' : 'splat', s.x, 95);
    if (byGoon) { byGoon.hp -= 1; }
    this.addTrauma(0.4); this.setHitstop(4);
    this.emit('shoji', { x: s.x, byGoon: !!byGoon });
  }

  ringBell(by) {
    const b = this.bell;
    if (b.cool > 0) return false;
    b.cool = 150; b.swingV = 0.055 * (by ? Math.sign(by.vx) || 1 : this.player.facing); b.rung++;
    this.addScore(200);
    this.addTrauma(0.7); this.setHitstop(6);
    const lo = this.camX - 60, hi = this.camX + this.viewW + 60;
    let stunned = 0;
    for (const e of this.goons) {
      if (e === by || e.state === 'dead' || e.x < lo || e.x > hi) continue;
      if (e.state === 'launched' || e.state === 'leap') { e.stunAfter = true; continue; }
      this.releaseTicket(e); this.setG(e, 'stunned'); e.stunT = 150; stunned++;
    }
    this.emit('gong', { x: b.x, stunned });
    if (this.bonus && by) this.bonusShock(b.x);
    return true;
  }

  updateBell() {
    const b = this.bell; if (!b) return;
    if (b.cool > 0) b.cool--;
    b.swing += b.swingV; b.swingV -= b.swing * 0.02; b.swingV *= 0.985;
  }

  // ---------------------------------------------------------------- waves / camera
  triggers() {
    const p = this.player;
    for (const w of this.waves) {
      if (w.cleared) continue;
      if (!w.started) {
        if (p.x >= w.trigger && !this.lock) {
          w.started = true; w.t = 0; this.lock = { min: w.lock[0], max: w.lock[1] };
          this.emit('wave', { name: w.name, caption: w.caption });
        } else break;
      }
      w.t++;
      const pace = w.volleys.length ? 1 : this.diff.spawnPace; // blade-volley waves keep their hand-timed choreography
      for (const s of w.spawns) if (!s.done && w.t >= Math.round(s.delay * pace)) { s.done = true; this.spawnGoon(s); }
      for (const v of w.volleys) if (!v.done && w.t >= v.at) { v.done = true; this.launchBlade(v.lane, v.side, { white: v.white }).look = v.look; }
      if (w.spawns.every(s => s.done) && w.volleys.every(v => v.done) && !this.blades.length && !this.goons.some(e => e.state !== 'dead')) {
        w.cleared = true; this.lock = null;
        const blocked = this.shoji.some(s => !s.broken && s.x > p.x && s.x - p.x < 400);
        this.emit('waveClear', { name: w.name, blocked });
      }
      break;
    }
    const allClear = this.waves.every(w => w.cleared);
    if (allClear && this.meilan && this.meilan.state === 'hidden' && p.x >= this.F.meilan.trigger) this.startMeiLan();
    // Mei-Lan's beat must finish ('gone') before the boss arena / intro card can start, so the two dub cards never stack.
    const meiDone = !this.meilan || this.meilan.state === 'gone';
    if (!this.inBoss() && allClear && meiDone && p.x >= this.F.bossTrigger) this.enterBoss();
  }

  cameraTarget() {
    const vw = this.viewW, p = this.player;
    let target = p.x - vw * 0.45 + p.facing * vw * 0.05;
    const b = this.boss;
    if (b && b.state !== 'ko') { // frame both fighters (matters on narrow portrait views)
      target = (p.x + b.x) / 2 - vw / 2;
      target = clamp(target, p.x - vw * 0.85, p.x - vw * 0.15);
    }
    const pi = this.pipa;
    if (pi && pi.state !== 'ko') {
      target = clamp((p.x + pi.x) / 2 - vw / 2, p.x - vw * 0.9, p.x - vw * 0.1); // her keep-away gap is wide: frame both even in portrait
    }
    const ms = this.master;
    if (ms && ms.state !== 'ko') target = clamp((p.x + ms.x) / 2 - vw / 2, p.x - vw * 0.9, p.x - vw * 0.1);
    const du = this.duel;
    if (du && du.state !== 'ko') target = clamp((p.x + du.x) / 2 - vw / 2, p.x - vw * 0.9, p.x - vw * 0.1);
    const tw = (this.twins || []).filter(t => t.state !== 'dead');
    if (tw.length && this.mode !== 'ko') {
      const mx = tw.reduce((a, t) => a + t.x, 0) / tw.length;
      target = clamp((p.x + mx) / 2 - vw / 2, p.x - vw * 0.85, p.x - vw * 0.15);
    }
    let lo = 0, hi = this.F.worldLen - vw;
    const L = this.span();
    if (L) {
      lo = L.min; hi = L.max - vw;
      if (hi < lo) lo = hi = (L.min + L.max) / 2 - vw / 2;
    }
    return clamp(target, lo, hi);
  }
  updateCamera() { this.camX += (this.cameraTarget() - this.camX) * 0.12; }

  // ---------------------------------------------------------------- player damage
  // Gentle ease (Dec 28): enemy hits land a little lighter, more so on L1-L6; the ramp still climbs.
  easeK() { return (this.diff?.level ?? 1) <= 6 ? 0.72 : 0.82; }
  bossHurt(dmg, dir, light = false) { return this.hurtPlayer(dmg * (this.diff?.bossDmg ?? 1) * this.easeK(), dir, light); }
  hurtPlayer(dmg, dir, light = false) {
    const p = this.player;
    if (p.inv > 0 || p.state === 'drop' || p.state === 'clutch' || p.state === 'dead') return false;
    if (this.mode !== 'play') return false;
    if (this.bonus) return this.bonusHurt(dir); // bonus stage: knockback + multiplier reset, never a death
    if (this.fx.guard) { // Bell Guard: the first hit taken in each wave (or the boss fight) is 1 lighter, never under 1
      const w = this.inBoss() ? 'boss' : this.waves.findIndex(v => v.started && !v.cleared);
      if (this.guardUsed !== w) { this.guardUsed = w; dmg = Math.max(Math.min(1, dmg), dmg - this.fx.guard); }
    }
    p.hp -= dmg; this.runStats.damageTaken += dmg; if (this.inBoss()) this.runStats.bossDamageTaken += dmg;
    if (light) { p.inv = 28; p.vx = dir * 2.5; } // needle jab: a sting, not a knockdown
    else { p.inv = 70; this.setP('hurt'); p.vx = dir * 5; } // i-frames 60 -> 70: a little more room to recover
    this.mult = 1; this.combo = 0; this.clutchChain = 0;
    this.setHitstop(3); this.addTrauma(0.45);
    this.emit('hurt', { x: p.x, y: p.y + 100, dir });
    if (p.hp <= 0) { p.hp = 0; this.mode = 'dead'; this.deadT = 0; this.setP('dead'); this.emit('dead', { checkpoint: this.checkpoint }); }
    return true;
  }

  // ---------------------------------------------------------------- boss: Iron Wok Zhu
  enterBoss() {
    if (this.F.boss === 'twins') { this.enterTwins(); return; }
    if (this.F.boss === 'pipa') { this.enterPipa(); return; }
    if (this.F.boss === 'master') { this.enterMaster(); return; }
    if (DUELISTS[this.F.boss]) { this.enterDuel(); return; }
    this.lock = { min: CFG.arena[0], max: CFG.arena[1], fit: true };
    this.boss = { kind: 'boss', id: 'boss', x: 3330, y: 0, vx: 0, vy: 0, facing: -1, hp: scaleHp(BOSS.hp, this.diff), maxHp: scaleHp(BOSS.hp, this.diff),
      state: 'taunt', t: 0, stagT: 0, recT: 0, attacks: 0, frenzy: false, struck: false };
    this.checkpoint = 'boss'; this.cpScore = this.score; this.cpClutch = this.clutchCount;
    this.emit('bossIntro', { line: "Your master's tea is cold! And so is your kung fu!" });
  }

  setB(s) { return this.trans(this.boss, s); }

  updateBoss() {
    const b = this.boss; if (!b) return;
    const p = this.player; b.t++;
    const dist = Math.abs(p.x - b.x);
    const face = () => { b.facing = Math.sign(p.x - b.x) || b.facing; };
    const k = this.bossK('zhu', b);
    switch (b.state) {
      case 'taunt':
        face();
        if (dist > Math.min(this.viewW * 0.7, 440)) b.x += b.facing * 2.4; // swagger in until he's on camera
        if (b.t >= BOSS.tauntFrames) { this.setB('idle'); this.emit('tauntEnd', { rude: false }); } break;
      case 'idle': face(); if (this.rushTick('zhu', b, true)) { this.setB('counterWind'); break; } if (b.t >= (b.attacks === 0 ? 20 : Math.round(44 * k))) this.bossChoose(false); break;
      case 'walk': face(); b.x += b.facing * 1.7; if (dist < 180) this.setB('slamWind'); else if (b.t > 70) this.bossChoose(true); break;
      case 'wokWind':
        if (b.t === 1) face();
        if (b.t >= BOSS.wokWind * k) {
          this.woks.push({ id: this.nextId++, x: b.x + b.facing * 70, y: 100, vx: b.facing * (b.frenzy ? 7.2 : 6.4), spin: 0, deflected: false });
          this.emit('wokThrow', { x: b.x }); this.setB('rec'); b.recT = 28;
        }
        break;
      case 'oilWind':
        if (b.t === 1) face();
        if (b.t >= BOSS.oilWind * k) {
          this.oils.push({ x: b.x + b.facing * 80, dir: b.facing, speed: 6.2, w: 90, h: 38, t: 0, hit: false, dodged: false });
          this.emit('oil', { x: b.x }); this.setB('rec'); b.recT = 34;
        }
        break;
      case 'slamWind':
        if (b.t === 1) { face(); this.strikeRoll('zhu', b); }
        if (this.feintDue(b, BOSS.slamWind, BOSS.slamFlash)) { this.setB('rec'); b.recT = FEINT.rec; this.emit('feint', { x: b.x }); break; }
        if (b.t === BOSS.slamWind - BOSS.slamFlash) this.emit('flash', { x: b.x });
        if (b.t >= BOSS.slamWind) { this.setB('slam'); this.addTrauma(0.35); this.emit('slam', { x: b.x + b.facing * 100 }); }
        break;
      case 'slam':
        if (b.t <= 6 && !b.struck) {
          const dx = (p.x - b.x) * b.facing;
          if (dx > -20 && dx < this.gbReach(b, BOSS.slamReach) && p.y < this.gbY(b, 80)) { b.struck = true; this.bossHurt(2, b.facing); }
        }
        if (b.t >= 8) { const gb = b.gb; b.gb = false; this.setB('rec'); b.recT = 40 + (gb ? GUARD_BREAK.rec : 0); }
        break;
      case 'counterWind':
        if (b.t === 1) { face(); this.emit('counterWind', { x: b.x, boss: 'zhu', radius: COUNTER_STANCE.radius, hitY: COUNTER_BOSSES.zhu.hitY }); }
        if (b.t >= COUNTER_STANCE.wind) { this.setB('counter'); this.addTrauma(0.4); this.emit('counterStrike', { x: b.x, boss: 'zhu', radius: COUNTER_STANCE.radius }); }
        break;
      case 'counter':
        if (b.t <= COUNTER_STANCE.active && !b.struck && Math.abs(p.x - b.x) <= COUNTER_STANCE.radius && p.y < COUNTER_BOSSES.zhu.hitY) { b.struck = true; this.bossHurt(COUNTER_BOSSES.zhu.dmg, Math.sign(p.x - b.x) || b.facing); }
        if (b.t >= COUNTER_STANCE.active + 2) { this.setB('rec'); b.recT = COUNTER_STANCE.rec; }
        break;
      case 'rec': if (this.rushTick('zhu', b, true)) { this.setB('counterWind'); break; } if (b.t >= b.recT) this.setB('idle'); break;
      case 'stagger': b.x += b.vx; b.vx *= 0.85; if (b.t >= b.stagT) this.setB('idle'); break;
      case 'ko': b.x += b.vx; b.vx *= 0.95; if (b.y > 0 || b.vy > 0) { b.y += b.vy; b.vy -= G * 0.5; if (b.y < 0) { b.y = 0; b.vy = 0; } } break;
    }
    if (b.state !== 'ko') { const L = this.span(); b.x = clamp(b.x, L.min + 80, L.max - 80); }
  }

  bossChoose(fromWalk) {
    const b = this.boss, d = Math.abs(this.player.x - b.x), r = this.rng();
    b.attacks++;
    if (d < 190) this.setB(r < 0.65 ? 'slamWind' : 'oilWind');
    else if (!fromWalk && r < 0.22) this.setB('walk');
    else this.setB(this.woks.length === 0 && r < 0.62 ? 'wokWind' : 'oilWind');
  }

  hitBoss(m, kind) {
    const b = this.boss, p = this.player;
    if (b.state === 'taunt') {
      if (kind === 'drop') {
        this.rude = true; this.score += 500;
        this.setB('stagger'); b.stagT = 110; b.vx = p.facing * 4;
        this.damageBoss(4, kind);
        this.setHitstop(8); this.addTrauma(0.6);
        this.stamp('seal', b.x, 150);
        this.emit('rude', { x: b.x, y: 220, bonus: 500 });
        this.emit('tauntEnd', { rude: true });
        p.vx = -p.facing * 3; p.vy = Math.max(p.vy, 5);
        return;
      }
      this.setB('idle'); this.emit('tauntEnd', { rude: false });
    }
    if (this.tellHit(b, m, kind)) return;
    const dmg = m.dmg * (b.state === 'stagger' ? 1.5 : 1);
    this.combo++; if (this.combo % 6 === 0) this.mult = Math.min(9, this.mult + 1);
    this.addScore(m.score);
    this.damageBoss(dmg, kind);
    this.setHitstop(m.hitstop); this.addTrauma(m.trauma);
    this.emit('hit', { x: b.x - p.facing * 40, y: b.y + 120, kind, dir: p.facing, target: 'boss' });
    if (kind === 'drop') { p.vx = -p.facing * 3; p.vy = Math.max(p.vy, 5); }
  }

  damageBoss(d, kind) {
    const b = this.boss; if (!b || b.state === 'ko') return;
    if ((b.sigArmor || 0) > 0 && kind !== 'tell') return; // mash armor: no damage
    b.hp -= d;
    if (b.hp <= 0) { b.hp = 0; this.bossKO(); return; }
    for (const ph of this.phaseCheck('zhu', b, b.hp / b.maxHp, b.x)) if (ph.frenzy) { b.frenzy = true; this.emit('frenzy'); }
  }

  bossKO() {
    const b = this.boss, p = this.player;
    this.setB('ko'); b.vx = (Math.sign(b.x - p.x) || 1) * 7; b.vy = 7;
    this.woks = []; this.oils = [];
    this.bossDown(b.x);
  }

  updateWoks() {
    const p = this.player, b = this.boss;
    for (const w of this.woks) {
      w.x += w.vx; w.spin += 0.45; w.flash = this.wokInWindow(w);
      if (!w.deflected) {
        if (Math.abs(w.x - p.x) < 36 && p.y < w.y + 14) { if (this.bossHurt(1, Math.sign(w.vx))) w.dead = true; }
      } else if (this.bonus) { // a returned wok bowls goons and porcelain on its way out
        for (const e of this.goons) {
          if (!this.hittable(e) || Math.abs(e.x - w.x) > 40) continue;
          e.hp -= 2; this.releaseTicket(e); this.launch(e, Math.sign(w.vx) || 1, 10, 7); e.launchedBy = 'clutch';
          this.addScore(150); this.emit('hit', { x: e.x, y: 100, kind: 'bowl', dir: Math.sign(w.vx), target: 'goon' });
        }
        this.bonusTouch(w.x, w.y, 'wok');
      } else if (b && b.state !== 'ko' && Math.abs(w.x - b.x) < 70) {
        w.dead = true; this.damageBoss(8, 'wok');
        if (b.state !== 'ko') { this.setB('stagger'); b.stagT = 120; b.vx = Math.sign(w.vx) * 3; }
        this.addScore(300); this.setHitstop(8); this.addTrauma(0.7);
        this.stamp('splat', b.x, 150, { small: true });
        this.emit('wokHit', { x: b.x, y: 170 });
      }
      const L = this.span(); if (L && (w.x < L.min - 100 || w.x > L.max + 100)) w.dead = true;
    }
    this.woks = this.woks.filter(w => !w.dead);
  }

  updateOils() {
    const p = this.player;
    for (const o of this.oils) {
      o.x += o.dir * o.speed; o.t++;
      if (Math.abs(o.x - p.x) < o.w / 2 + 16 && !o.hit && !o.dodged) {
        if (p.y < o.h - 6) { if (this.bossHurt(1, o.dir)) o.hit = true; }
        else { o.dodged = true; this.oilDodges++; this.addScore(100); this.emit('oilDodge', { x: p.x }); }
      }
      const L = this.span(); if (L && (o.x < L.min - 120 || o.x > L.max + 120)) o.dead = true;
    }
    this.oils = this.oils.filter(o => !o.dead);
  }

  // ---------------------------------------------------------------- QA warps (used by tests + ?qa=1)
  warp(where) {
    const n = Object.keys(WARPS).find(k => where in WARPS[k]);
    const want = n ? +n : 1, w = WARPS[want][where];
    if (this.floor !== want) { this.floor = want; this.carry = { score: 0, clutch: 0, mult: 1, combo: 0 }; }
    if (w === 'boss') { this.restart('boss'); this.startRunStats(); return; } // a warp is a fresh visit, not a continue
    this.restart('start'); this.startRunStats();
    if (w == null || w < 0) return;
    for (let i = 0; i < Math.min(w, this.waves.length); i++) { this.waves[i].started = this.waves[i].cleared = true; }
    if (want === 1 && w >= 2) this.shoji[0].broken = true;
    this.player.x = w < this.waves.length ? this.waves[w].trigger + 10 : this.F.meilan.trigger - 60;
    this.camX = this.cameraTarget();
  }

  // ---------------------------------------------------------------- Floor 2 set pieces
  boilGoon(e, c) {
    c.cool = CAULDRON.cool; c.boils++;
    e.state = 'boiled'; e.phase = 'up'; e.t = 0; e.x = c.x; e.vx = 0; e.vy = CAULDRON.launchVy; e.y = Math.max(e.y, 40);
    this.releaseTicket(e);
    this.addScore(200); this.addTrauma(0.35); this.setHitstop(4);
    this.emit('boil', { x: c.x, y: 70 });
  }

  updateBoiled(e) {
    if (e.phase === 'up') {
      e.y += e.vy; e.spin += 0.3;
      if (e.y >= CAULDRON.hangY) { e.y = CAULDRON.hangY; e.phase = 'hang'; e.t = 0; e.spin = 0; this.emit('rafter', { x: e.x }); }
    } else if (e.phase === 'hang') {
      // dangle from the rafters and drift over the nearest enemy still standing
      let tgt = null, bd = Infinity;
      for (const o of this.goons) {
        if (o === e || !this.hittable(o)) continue;
        const d = Math.abs(o.x - e.x); if (d < bd) { bd = d; tgt = o; }
      }
      e.target = tgt ? tgt.id : null;
      if (tgt) e.x += clamp(tgt.x - e.x, -4.5, 4.5);
      if (e.t >= CAULDRON.hang) { e.phase = 'fall'; e.t = 0; e.vy = -3; this.emit('rafterFall', { x: e.x }); }
    } else {
      e.y += e.vy; e.vy -= G * 1.5;
      if (e.y <= 0) {
        e.y = 0; let hit = 0;
        for (const o of this.goons) {
          if (o === e || !this.hittable(o) || Math.abs(o.x - e.x) > CAULDRON.crashR) continue;
          o.hp -= 2; hit++; this.releaseTicket(o);
          this.launch(o, Math.sign(o.x - e.x) || 1, 5, 6); o.launchedBy = 'rafter';
        }
        e.hp = 0; this.killGoon(e);
        this.addScore(250 + hit * 100); this.addTrauma(0.6); this.setHitstop(7);
        this.stamp('splat', e.x, 10);
        this.emit('rafterCrash', { x: e.x, hit });
      }
    }
  }

  updateCauldrons() { for (const c of this.cauldrons) if (c.cool > 0) c.cool--; }

  toppleScaffold(s, dir, by) {
    if (s.state !== 'up') return false;
    s.state = 'falling'; s.dir = dir; s.t = 0; s.a = 0; s.by = by;
    this.addScore(100); this.addTrauma(0.25);
    this.emit('scaffoldTip', { x: s.x, dir });
    return true;
  }

  updateScaffolds() {
    for (const s of this.scaffolds) {
      if (s.sway > 0) s.sway--;
      if (s.state !== 'falling') continue;
      s.t++; const k = s.t / SCAFFOLD.fallFrames; s.a = Math.min(1, k * k);
      if (s.t < SCAFFOLD.fallFrames) continue;
      s.state = 'down'; s.a = 1;
      const lo = Math.min(s.x, s.x + s.dir * s.h), hi = Math.max(s.x, s.x + s.dir * s.h);
      let crushed = 0;
      for (const e of this.goons) {
        if (!this.hittable(e) || e.x < lo - 20 || e.x > hi + 20) continue;
        e.hp -= SCAFFOLD.crushDmg; crushed++; this.releaseTicket(e);
        if (e.hp <= 0) this.killGoon(e);
        else { this.setG(e, 'stunned'); e.stunT = SCAFFOLD.stun; }
      }
      this.addScore(150 + crushed * 100); this.addTrauma(0.55); this.setHitstop(5);
      if (this.toggles.stamps) for (let x = lo + 30; x < hi; x += 70) this.stamp('splat', x, 6, { small: true });
      this.emit('scaffold', { x: s.x, dir: s.dir, crushed, lo, hi });
      for (const o of this.scaffolds) { // domino: the next tower in reach goes too
        if (o.state === 'up' && o.x >= lo - 30 && o.x <= hi + 30) this.toppleScaffold(o, s.dir, 'domino');
      }
    }
  }

  // ---------------------------------------------------------------- Floor 2 story beat: Mei-Lan on the balcony
  startMeiLan() {
    const m = this.meilan; m.state = 'show'; m.t = 0;
    this.emit('meilan', { x: m.x, line: "Do not die on Floor Two \u2014 my father will never let me hear the end of it!" });
  }

  updateMeiLan() {
    const m = this.meilan, p = this.player;
    if (m && m.state === 'show') {
      m.t++;
      if (m.t === 50) { // toss the healing tea gourd to where Shen is standing
        const T = 52, g = G * 0.5, y0 = 200;
        this.gourds.push({ x: m.x - 40, y: y0, vx: (p.x - (m.x - 40)) / T, vy: (g * T * T / 2 - y0) / T, g, landed: false, taken: false, t: 0 });
        this.emit('gourdToss', { x: m.x });
      }
      if (m.t >= 260) m.state = 'gone';
    }
    for (const o of this.gourds) {
      o.t++;
      if (!o.landed) { o.x += o.vx; o.y += o.vy; o.vy -= o.g; if (o.y <= 0) { o.y = 0; o.landed = true; this.emit('land', { x: o.x, who: 'gourd' }); } }
      if (!o.taken && Math.abs(o.x - p.x) < 46 && o.y < p.y + 150 && o.y > p.y - 30) {
        o.taken = true;
        const before = p.hp; p.hp = Math.min(p.maxHp, p.hp + 4);
        this.emit('heal', { x: p.x, y: p.y + 150, amount: p.hp - before });
      }
    }
    this.gourds = this.gourds.filter(o => !o.taken);
  }

  // Entities the CLUTCH freeze-cut keeps on screen: the hero and the countered attacker only.
  freezeCast() {
    const f = this.freeze; if (!f) return [];
    const pool = [...this.goons, ...(this.boss ? [this.boss] : []), ...(this.twins || []), ...(this.pipa ? [this.pipa] : []), ...(this.master ? [this.master] : []), ...(this.duel ? [this.duel] : []), ...this.woks, ...this.notes, ...this.blades];
    const tgt = pool.find(e => e.id === f.targetId);
    return tgt ? [this.player, tgt] : [this.player];
  }

  bossInfo() {
    if (this.bonus) return { name: (this.bonus.frenzy ? 'WOK FRENZY ' : (this.bonus.stage?.hud || bonusById(this.floor).hud) + ' ') + this.bonusTime(), hp: this.bonus.t, max: this.bonus.max, timer: true };
    if (this.boss) return { name: 'IRON WOK ZHU', hp: this.boss.hp, max: this.boss.maxHp };
    if (this.pipa) return { name: 'LADY JADE PIPA', hp: this.pipa.hp, max: this.pipa.maxHp };
    if (this.master) return { name: this.F.bossName, hp: this.master.hp, max: this.master.maxHp };
    if (this.duel) return { name: this.F.bossName, hp: this.duel.hp, max: this.duel.maxHp };
    if (this.twins) return { name: 'THE BAMBOO TWINS', hp: this.twins.reduce((a, t) => a + t.hp, 0), max: this.twins.reduce((a, t) => a + t.maxHp, 0) };
    return null;
  }
}

Object.assign(Game.prototype, TwinsMixin, PipaMixin, BonusMixin, BladesMixin, GoldMixin, PhaseMixin, DuelMixin, TellMixin);
