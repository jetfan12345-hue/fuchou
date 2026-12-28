// Judge-facing presentation layer (Starfield push, Dec 2026): wuxia Vermilion-Seal boss intro banner, Vermilion Seal
// signature drop-kick sweep, pooled ember sparks, per-round floor ink marks, title ink embers, first-fight hints.
// Pure Canvas 2D drawing + tiny state. Never touches the sim, so replays, QA bots and saves are unchanged.
import { INK, LEVELS, levelById, levelOf } from '../config.js';

export const BANNER_MS = 1800;
export const BANNER_LOCK_MS = 1200;
const EMBER_CAP = 64, MARK_CAP = 28;

export function createJudgeFx(reduced = false) {
  return {
    reduced,
    banner: null,            // { t0, name, sub, level }
    arc: null,               // signature sweep { t, dir, x, y }
    embers: Array.from({ length: EMBER_CAP }, () => ({ on: false, x: 0, y: 0, vx: 0, vy: 0, life: 0, max: 1, r: 1, verm: false })),
    marks: [],               // floor ink marks { x, r, a, rot }
    hints: null,             // { t, moved, struck, dashed, sealed, done }
    titleT: 0,
    qa: false,
  };
}

export function bossBannerInfo(floor) {
  const L = levelById(floor), n = levelOf(floor);
  const row = LEVELS.find(l => l.id === floor) || {};
  const name = (row.boss || L?.bossName || 'BOSS').toUpperCase();
  return { name, sub: (row.sub || '') + (n ? '  ·  LEVEL ' + n + ' BOSS' : ''), level: n };
}

export function startBanner(J, floor, now = performance.now()) {
  const info = bossBannerInfo(floor);
  J.banner = { t0: now, ...info };
}

export function isBannerActive(J, now = performance.now()) {
  if (!J?.banner) return false;
  if (now - J.banner.t0 >= BANNER_MS) { J.banner = null; return false; }
  return true;
}

export function canSkipBanner(J, now = performance.now()) {
  return !!J?.banner && (now - J.banner.t0) >= BANNER_LOCK_MS;
}

export function skipBanner(J, now = performance.now(), force = false) {
  if (!J?.banner) return false;
  if (!force && !canSkipBanner(J, now)) return false;
  J.banner = null;
  return true;
}

// Hit-test a tap Y (in CSS px relative to #stage top) against the banner band.
export function hitBanner(J, r, stageCssY) {
  if (!J?.banner || !r || !r.cssH) return false;
  const cy = r.cssH * 0.40, half = 68;
  return stageCssY >= cy - half && stageCssY <= cy + half;
}

function ember(J, x, y, dir, n, spread = 1) {
  let made = 0;
  for (const e of J.embers) {
    if (made >= n) break;
    if (e.on) continue;
    const a = (dir >= 0 ? 0 : Math.PI) + (Math.random() - 0.5) * 2.2 * spread;
    const sp = 2.5 + Math.random() * 6;
    e.on = true; e.x = x; e.y = y; e.vx = Math.cos(a) * sp; e.vy = Math.sin(a) * sp * 0.7 + 1.5;
    e.max = e.life = 16 + Math.random() * 14; e.r = 1.6 + Math.random() * 2.6; e.verm = Math.random() < 0.7;
    made++;
  }
}

function mark(J, x, r) {
  J.marks.push({ x, r, a: 0.16 + Math.random() * 0.1, rot: Math.random() * Math.PI });
  if (J.marks.length > MARK_CAP) J.marks.shift();
}

// Called for every sim event (after the renderer's own handling).
export function judgeEvent(J, ev, g) {
  const p = g.player;
  switch (ev.type) {
    case 'bossIntro': if (!g.F?.bonus) startBanner(J, g.floor, performance.now()); break;
    case 'dropkick':
      J.arc = { t: 0, dir: p.facing || 1, x: p.x, y: p.y };
      if (J.hints) J.hints.sealed = true;
      break;
    case 'hit': {
      const big = ev.kind === 'drop' || ev.kind === 'airkick';
      ember(J, ev.x, ev.y, ev.dir || 1, ev.kind === 'drop' ? 14 : big ? 9 : 4);
      if (ev.kind === 'drop') { J.arc = { t: 0, dir: ev.dir || p.facing || 1, x: ev.x - (ev.dir || 1) * 40, y: ev.y - 60 }; mark(J, ev.x, 46); }
      if (J.hints) J.hints.struck = true;
      break;
    }
    case 'clutch':
      ember(J, ev.x, ev.y, ev.dir || 1, ev.finisher ? 18 : 8);
      if (ev.finisher) { J.arc = { t: 0, dir: ev.dir || p.facing || 1, x: ev.x - (ev.dir || 1) * 30, y: ev.y - 70 }; mark(J, ev.x, 60); }
      break;
    case 'ko': mark(J, ev.x, 38); break;
    case 'bossKO': mark(J, ev.x, 80); ember(J, ev.x, 120, 1, 20, 1.6); ember(J, ev.x, 120, -1, 20, 1.6); break;
    case 'dash': if (J.hints) J.hints.dashed = true; break;
    case 'start':
      J.marks.length = 0; J.banner = null; J.arc = null;
      J.hints = levelOf(g.floor) === 1 && !g.F?.bonus ? { t: 0, moved: false, struck: false, dashed: false, sealed: false, done: false } : null;
      break;
    case 'restart':
      J.marks.length = 0; J.arc = null;
      if (ev.checkpoint !== 'boss') J.banner = null; // a boss-checkpoint retry re-emits bossIntro just before restart
      for (const e of J.embers) e.on = false;
      break;
    case 'floor': J.marks.length = 0; break;
  }
}

export function judgeTick(J, g) {
  for (const e of J.embers) {
    if (!e.on) continue;
    e.x += e.vx; e.y += e.vy; e.vy -= 0.12; e.vx *= 0.94; e.life--;
    if (e.life <= 0) e.on = false;
  }
  if (J.arc && ++J.arc.t > 16) J.arc = null;
  if (J.hints) {
    const h = J.hints, p = g.player;
    h.t++;
    if (Math.abs(p.vx) > 0.5 || p.state === 'walk') h.moved = true;
    if (['punch', 'kick', 'drop', 'airkick', 'airpunch', 'sweep'].includes(p.state)) h.struck = true;
    if (h.t > 60 * 14 || (h.moved && h.struck && h.sealed) || g.mode !== 'play' || g.inBoss?.()) h.done = h.t > 60 * 14 || (h.moved && h.struck && h.sealed) || g.inBoss?.();
  }
  isBannerActive(J);
  J.titleT++;
}

// World-space: floor marks + embers + signature sweep. Transform is the world transform (logical units).
export function drawJudgeWorld(J, r) {
  const x = r.x, g = r.g, camX = g.camX, gy = r.gy;
  if (g.mode === 'title') return;
  for (const m of J.marks) {
    const sx = m.x - camX;
    if (sx < -120 || sx > r.viewW + 120) continue;
    x.save(); x.translate(sx, gy + 6); x.rotate(m.rot * 0.15); x.scale(1, 0.22);
    x.fillStyle = 'rgba(22,19,16,' + m.a.toFixed(3) + ')';
    x.beginPath(); x.ellipse(0, 0, m.r, m.r * 0.9, 0, 0, Math.PI * 2); x.fill();
    x.fillStyle = 'rgba(197,38,26,' + (m.a * 0.55).toFixed(3) + ')';
    x.beginPath(); x.ellipse(m.r * 0.2, 0, m.r * 0.45, m.r * 0.4, 0, 0, Math.PI * 2); x.fill();
    x.restore();
  }
  const a = J.arc;
  if (a && g.toggles.particles !== false) {
    const p = g.player, prog = a.t / 16;
    const cx = (a.t < 3 ? p.x : a.x) - camX, cy = gy - ((a.t < 3 ? p.y : a.y) + 62);
    x.save(); x.translate(cx, cy); x.scale(a.dir, 1);
    x.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 3; i++) {
      const rr = 70 + i * 16, start = -1.25 + prog * 1.6, end = start + 1.5 - prog * 0.6;
      x.strokeStyle = i === 1 ? 'rgba(197,38,26,' + (0.55 * (1 - prog)).toFixed(3) + ')' : 'rgba(243,235,216,' + (0.35 * (1 - prog)).toFixed(3) + ')';
      x.lineWidth = (16 - i * 4) * (1 - prog * 0.6); x.lineCap = 'round';
      x.beginPath(); x.arc(-10, 0, rr, start, end); x.stroke();
    }
    x.restore();
  }
  x.save(); x.globalCompositeOperation = 'lighter';
  for (const e of J.embers) {
    if (!e.on) continue;
    const k = e.life / e.max;
    x.fillStyle = e.verm ? 'rgba(224,64,40,' + (0.85 * k).toFixed(3) + ')' : 'rgba(243,235,216,' + (0.8 * k).toFixed(3) + ')';
    x.beginPath(); x.arc(e.x - camX, gy - e.y, e.r * (0.5 + k * 0.5), 0, Math.PI * 2); x.fill();
  }
  x.restore();
}

function this_sr(r) { return (r.safeR || 0) + 14; }
function brushBar(x, x0, y, w, h, color) { // tapered ink-brush stroke
  x.fillStyle = color; x.beginPath();
  x.moveTo(x0, y + h * 0.5); x.quadraticCurveTo(x0 + w * 0.15, y, x0 + w * 0.55, y + h * 0.08);
  x.lineTo(x0 + w, y + h * 0.3); x.quadraticCurveTo(x0 + w * 0.8, y + h, x0 + w * 0.4, y + h * 0.92);
  x.quadraticCurveTo(x0 + w * 0.12, y + h * 1.05, x0, y + h * 0.5); x.fill();
}

function drawCheck(x, cx, cy, sz, color) { // crisp drawn ink check (no emoji glyph)
  x.save(); x.strokeStyle = color; x.lineWidth = sz * 0.22; x.lineCap = 'round'; x.lineJoin = 'round';
  x.beginPath(); x.moveTo(cx, cy); x.lineTo(cx + sz * 0.35, cy + sz * 0.35); x.lineTo(cx + sz, cy - sz * 0.4); x.stroke();
  x.restore();
}

// Screen-space overlays: boss banner, first-fight hints, title embers.
export function drawJudgeOverlay(J, r, touch) {
  const x = r.x, g = r.g, vw = r.viewW, vh = r.viewH, px = (n) => r.px(n);
  if (g.mode === 'title') { drawTitleEmbers(J, r); return; }
  const now = performance.now();
  const b = isBannerActive(J, now) ? J.banner : null;
  if (b && g.mode !== 'clear') {
    const elapsed = now - b.t0;
    const t = Math.min(1, elapsed / BANNER_MS);
    const inK = Math.min(1, t / 0.14), outK = t > 0.86 ? 1 - (t - 0.86) / 0.14 : 1;
    const ease = 1 - Math.pow(1 - inK, 3);
    const barH = px(J.reduced ? 34 : 54) * ease * outK;
    x.save();
    x.fillStyle = 'rgba(14,11,9,' + (0.92 * outK).toFixed(3) + ')';
    x.fillRect(0, 0, vw, barH); x.fillRect(0, vh - barH, vw, barH);
    const cy = vh * 0.40, bandH = px(118);
    const wipe = ease; // ink slash wipe reveals the band left -> right
    x.globalAlpha = outK;
    x.save(); x.beginPath(); x.rect(0, cy - bandH / 2 - px(8), vw * wipe, bandH + px(16)); x.clip();
    x.fillStyle = 'rgba(243,235,216,0.93)'; x.fillRect(0, cy - bandH / 2, vw, bandH);
    brushBar(x, -px(20), cy - bandH / 2 - px(7), vw + px(40), px(9), INK.charred);
    brushBar(x, -px(20), cy + bandH / 2 - px(2), vw + px(40), px(9), INK.verm);
    // crimson seal stamp slams in
    const s = px(78), sk = 1 + Math.max(0, 1 - (t - 0.10) / 0.12) * (t > 0.10 ? 0.8 : 0);
    const sealX = vw - px(this_sr(r)) - s * 0.62;
    if (t > 0.10) {
      x.save(); x.translate(sealX, cy); x.rotate(-0.08); x.scale(sk, sk);
      x.drawImage(r.chop, -s / 2, -s / 2, s, s); x.restore();
    }
    x.textAlign = 'center'; x.textBaseline = 'middle';
    let size = px(46);
    x.font = '900 ' + size + 'px Georgia, serif';
    const tx = (vw - s * 1.3) / 2; // text centered in the space left of the stamp
    const maxW = vw - s * 1.3 - px(24);
    while (x.measureText(b.name).width > maxW && size > px(16)) { size -= px(2); x.font = '900 ' + size + 'px Georgia, serif'; }
    x.fillStyle = INK.charred; x.fillText(b.name, tx, cy - px(12), maxW);
    x.font = '700 ' + px(14) + 'px Georgia, serif'; x.fillStyle = INK.verm;
    x.fillText(b.sub, tx, cy + px(28), maxW);
    x.restore();
    if (elapsed >= BANNER_LOCK_MS && outK > 0.25) {
      const hs = px(11), msg = touch ? 'TAP BANNER TO SKIP' : 'ESC / ENTER TO SKIP';
      x.font = '700 ' + hs + 'px Georgia, serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
      const mw = x.measureText(msg).width + px(16), my = cy + bandH / 2 + px(20);
      x.fillStyle = 'rgba(22,19,16,0.78)'; x.fillRect(vw / 2 - mw / 2, my - hs * 0.85, mw, hs * 1.7);
      x.fillStyle = INK.paper; x.fillText(msg, vw / 2, my + 0.5);
    }
    x.restore();
  }
  const h = J.hints;
  if (h && !h.done && !b && g.mode === 'play') {
    const steps = touch
      ? [['moved', 'STICK  MOVE'], ['struck', 'P / K  STRIKE'], ['sealed', 'SEAL or P+K  DROP KICK']]
      : [['moved', 'A D  MOVE'], ['struck', 'J / K  STRIKE'], ['dashed', 'TAP A A  DASH'], ['sealed', 'L or J+K  VERMILION SEAL DROP KICK']];
    const fade = Math.min(1, h.t / 20) * (h.t > 60 * 12 ? Math.max(0, (60 * 14 - h.t) / 120) : 1);
    let fs = px(13);
    x.save(); x.font = '900 ' + fs + 'px Georgia, serif'; x.textBaseline = 'middle'; x.textAlign = 'left';
    const padX = px(18), chkW = px(14);
    const widths = steps.map(([k, s]) => x.measureText(s).width + padX + (h[k] ? chkW : 0));
    let total = widths.reduce((a, c) => a + c, 0) + px(6) * (steps.length - 1);
    let kScale = 1;
    if (total > vw - px(16)) {
      kScale = (vw - px(16)) / total; fs *= kScale;
      x.font = '900 ' + fs + 'px Georgia, serif';
      steps.forEach(([k, s], i) => { widths[i] = x.measureText(s).width + (padX + (h[k] ? chkW : 0)) * kScale; });
      total = widths.reduce((a, c) => a + c, 0) + px(6) * (steps.length - 1);
    }
    let cx = vw / 2 - total / 2;
    let y;
    if (touch) {
      // Stay cleanly below any live #caption band so the CLUTCH caption never covers the L1 hints.
      const capBottom = r.capBottom || 0;
      const topCss = capBottom > 0 ? capBottom + 24 : (r.safeTop || 0) + 26;
      const maxCss = Math.max(topCss, (r.feetCss || (r.cssH || 390) * 0.65) - 24);
      y = r.px(Math.min(topCss, maxCss));
    } else {
      y = r.gy + px(34);
    }
    x.globalAlpha = 0.92 * fade;
    steps.forEach(([k, s], i) => {
      const w = widths[i], done = !!h[k];
      x.fillStyle = done ? 'rgba(22,19,16,0.55)' : 'rgba(243,235,216,0.9)';
      x.fillRect(cx, y - fs, w, fs * 2);
      x.strokeStyle = done ? 'rgba(22,19,16,0.4)' : INK.verm; x.lineWidth = px(1.5); x.strokeRect(cx, y - fs, w, fs * 2);
      let tx = cx + px(9) * kScale;
      if (done) { drawCheck(x, tx, y + 1, fs * 0.72, INK.paper); tx += chkW * kScale; }
      x.fillStyle = done ? INK.paper : INK.charred; x.fillText(s, tx, y + 1);
      cx += w + px(6);
    });
    x.restore();
  }
}

function drawTitleEmbers(J, r) {
  if (J.reduced) return;
  const x = r.x, vw = r.viewW, vh = r.viewH, t = J.titleT;
  x.save(); x.globalCompositeOperation = 'multiply';
  for (let i = 0; i < 22; i++) {
    const seed = i * 97.13;
    const sp = 0.25 + (i % 5) * 0.08;
    const yy = vh - ((t * sp + seed * 7) % (vh + 80)) + 40;
    const xx = ((seed * 13) % vw) + Math.sin(t * 0.01 + i) * 18;
    const s = 2 + (i % 4) * 1.6;
    x.fillStyle = i % 3 ? 'rgba(22,19,16,0.16)' : 'rgba(197,38,26,0.20)';
    x.beginPath(); x.ellipse(xx, yy, s, s * 1.8, Math.sin(t * 0.02 + i) * 0.6, 0, Math.PI * 2); x.fill();
  }
  x.restore();
}
