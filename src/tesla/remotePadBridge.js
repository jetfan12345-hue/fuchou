// src/tesla/remotePadBridge.js — Tesla phone-controller input bridge for Fùchóu.
// Receives sc-pad packets (postMessage from the /tesla shell) ONLY from allowed parent origins and feeds them
// through the same press/release path as keyboard + touch. Does nothing until the first valid packet arrives,
// so keyboard and touch play is unchanged.

import { StickPointer } from '../sim/stick.js';

/** Exact origins, plus https://*.pages.dev and http://localhost / 127.0.0.1 on any port. */
export function isAllowedOrigin(origin) {
  if (typeof origin !== 'string' || !origin) return false;
  let u;
  try { u = new URL(origin); } catch { return false; }
  if (u.origin !== origin) return false;
  const h = u.hostname;
  if (u.protocol === 'https:' && (h === 'screamingchkn.com' || h === 'www.screamingchkn.com')) return true;
  if (u.protocol === 'https:' && h.endsWith('.pages.dev') && h.length > '.pages.dev'.length) return true;
  if (u.protocol === 'http:' && (h === 'localhost' || h === '127.0.0.1')) return true;
  return false;
}

export function isPadPacket(d) {
  return !!d && typeof d === 'object' && d.type === 'sc-pad';
}

export const DEADZONE = 0.3; // = STICK_DEAD of the native touch stick

const num = (v) => (Number.isFinite(Number(v)) ? Math.max(-1, Math.min(1, Number(v))) : 0);
const cnt = (v) => (Number.isFinite(Number(v)) && Number(v) > 0 ? Math.floor(Number(v)) : 0);

/**
 * Right-pad one-shots: the phone runs the native PadFingers logic (P / K tap, down-diagonal swipe = foot sweep)
 * and sends counters; each increase fires that action once (a lost packet never loses a tap for long, repeats never double).
 */
export const PAD_ACTIONS = [['pn', 'punch'], ['kn', 'kick'], ['srn', 'sweepR'], ['sln', 'sweepL']];

export function padActions(packet, prevCounts) {
  const out = [];
  const next = { ...prevCounts };
  for (const [k, a] of PAD_ACTIONS) {
    const n = cnt(packet && packet[k]);
    if (prevCounts[k] != null && n > prevCounts[k]) out.push(a);
    next[k] = n;
  }
  return { actions: out, counts: next };
}

/**
 * installRemotePad({ press, release, isTitle, startGame, togglePause, onActive, tesla })
 */
/**
 * installRemotePad({ press, release, isTitle, startGame, togglePause, onActive, tesla })
 * Left stick: the packet carries the native knob offset (normalised -1..1); it is fed to the same StickPointer
 * sector logic as the on-screen stick (walk / duck / jump / flying kicks, touch stick never double-tap dashes).
 */
export function installRemotePad(opts, win = window) {
  let active = false;
  const stick = new StickPointer((t) => {
    for (const b of t.release) opts.release(b, false);
    for (const b of t.press) opts.press(b, false);
    if (t.fire) opts.press(t.fire);
  });
  let counts = { pn: null, kn: null, srn: null, sln: null };
  let pausePrev = false;
  const apply = (packet) => {
    stick.move(0, num(packet.moveX), num(packet.moveY), 1);
    const r = padActions(packet, counts);
    counts = r.counts;
    for (const a of r.actions) opts.press(a);
    const b = packet.buttons && typeof packet.buttons === 'object' ? packet.buttons : {};
    if (b.pause && !pausePrev && opts.togglePause) opts.togglePause();
    pausePrev = !!b.pause;
  };
  stick.id = 0;
  const onMessage = (e) => {
    if (!isAllowedOrigin(e.origin)) return;
    if (win.parent === win || e.source !== win.parent) return; // only the embedding /tesla page; a top-level window is never controlled
    if (!isPadPacket(e.data)) return;
    if (!active) { active = true; if (opts.onActive) opts.onActive(); }
    apply(e.data);
  };
  win.addEventListener('message', onMessage);
  if (opts.tesla) { try { win.parent?.postMessage({ type: 'sc-tesla-ready', game: 'fuchou' }, '*'); } catch { /* ignore */ } }
  return { dispose: () => win.removeEventListener('message', onMessage), get active() { return active; } };
}

export function isTeslaMode(search = '') {
  try { return new URLSearchParams(search).get('tesla') === '1'; } catch { return false; }
}

/**
 * Tesla screen audio: Chromium keeps an iframe's AudioContext suspended until a gesture happens INSIDE the iframe,
 * and in Tesla mode the player only touches the phone. Show a small top-centre "TAP FOR SOUND" pill while the
 * context is not running; one tap on the Tesla screen unlocks it, then the pill goes away. Never blocks play.
 */
export function installSoundPill(getState, unlock, doc = document) {
  const pill = doc.createElement('button');
  pill.type = 'button'; pill.id = 'tesla-sound'; pill.textContent = 'TAP FOR SOUND 🔊';
  pill.style.cssText = 'position:fixed;top:6px;left:50%;transform:translateX(-50%);z-index:60;padding:6px 14px;border-radius:999px;'
    + 'border:2px solid #161310;background:#F3EBD8;color:#161310;font:900 14px/1 Georgia,serif;letter-spacing:.06em;cursor:pointer;';
  pill.hidden = true;
  const tap = (e) => { e.stopPropagation(); try { unlock(); } catch { /* ignore */ } setTimeout(sync, 60); };
  pill.addEventListener('pointerup', tap); pill.addEventListener('click', tap);
  doc.body.appendChild(pill);
  function sync() { let st = 'none'; try { st = getState(); } catch { /* ignore */ } pill.hidden = st === 'running'; }
  setInterval(sync, 500); sync();
  return pill;
}
