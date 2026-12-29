import { Game } from './sim/game.js';
import { Renderer } from './render/renderer.js';
import { Audio } from './audio/audio.js';
import { CFG, LEVELS, BONUS_STAGE, BONUS_STAGES, isBonusStage, bonusById, bonusForLevel, PERKS, levelById, levelOf, floorFromQuery, blessingText, nextClimb } from './config.js';
import { WARDROBE_ITEMS, isEquipped } from './wardrobe.js';
import { TRACKS, jukeboxTracks, trackUnlocked, nextTrack, reachFloor, reachBoss } from './jukebox.js';
import { Save, clearLevel, continueLevel, isUnlocked, canPlayLevel, recordGrade } from './save.js';
import { computeRunScore, formatBreakdown, normalizeName, computeGrade, GRADE_LABEL } from './score.js';
import { fetchLeaderboard, submitLeaderboard, loadLocalBoard, isRemoteEnabled, LB_KEY } from './leaderboard.js';
import { createPlayerClient, hasHandle, loadProfile } from './player.js';
import { ITEM_DEFS, SLOTS, TIERS, CHEST_TIER_AT, BASE_STATS, applyLootModifiers, gearVisual, awardClear, toggleEquip } from './loot.js';
import { StickPointer } from './sim/stick.js';
import { PadFingers } from './sim/swipe.js';
import { installRemotePad, isTeslaMode, installSoundPill } from './tesla/remotePadBridge.js';
import { VoiceHooks } from './audio/voiceHooks.js';
import { BossBarks } from './audio/bossBarks.js';
import { BOSS_TELLS } from './sim/tells.js';
import { shareSealCard, sealGrade, fmtTime } from './sealCard.js';
import { isBannerActive, skipBanner, hitBanner } from './render/judgeFx.js';


const qs = new URLSearchParams(location.search);
const QA = qs.has('qa');
const $ = (id) => document.getElementById(id);

const save = QA ? new Save(undefined, 'fuchou.progress.v1.qa') : new Save(); // QA runs keep their own slot // fuchou.progress.v1: levels, bests, blessing, gold, loot
const lbKey = QA ? LB_KEY + '.qa' : LB_KEY;
let lastClearEntry = null, lastDead = null, lastClearSeal = null;
// A level can be started when it is built and unlocked; the bonus stage is always open. ?qa=1 may jump anywhere.
const canPlay = (id) => canPlayLevel(save.data, id);
const qsFloor = /[?&#](floor|level)=/.test(location.search + location.hash) ? floorFromQuery(location.search + location.hash) : null;
let lockedPick = null; // level chip the player tapped while it was locked (start stays blocked)
let selFloor = qsFloor != null && (QA || canPlay(qsFloor)) ? qsFloor : continueLevel(save.data);
const lootMods = () => applyLootModifiers(BASE_STATS, save.data.loot.equipped, ITEM_DEFS, save.data.loot.special);
const game = new Game({ seed: QA ? 7 : (Date.now() % 100000), floor: selFloor, mods: lootMods(), gear: gearVisual(save.data.loot.equipped) });
function syncLoot() { game.setLoot(lootMods(), gearVisual(save.data.loot.equipped)); }
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const renderer = new Renderer($('game'), game, { reducedMotion: reduced });
const audio = new Audio('assets/audio/');
const voiceHooks = new VoiceHooks(audio);
voiceHooks.loadManifest(); // tiny manifest; recorded lines load lazily only if listed
globalThis.__fuchouAudioHooks = voiceHooks;
const bossBarks = new BossBarks(audio, voiceHooks);
fetch('assets/audio/voice/manifest.json').then(r => r.ok ? r.json() : null).then(m => bossBarks.setManifest(m)).catch(() => {});
globalThis.__fuchouBarks = bossBarks;
// First-time tell hints: once per boss, ever (stored locally; QA runs keep their own key).
const TELL_HINT_KEY = QA ? 'fuchou.tellHints.v1.qa' : 'fuchou.tellHints.v1';
function tellHintOnce(boss, hint) {
  let seen = {};
  try { seen = JSON.parse(localStorage.getItem(TELL_HINT_KEY) || '{}') || {}; } catch { seen = {}; }
  if (seen[boss]) return false;
  seen[boss] = 1;
  try { localStorage.setItem(TELL_HINT_KEY, JSON.stringify(seen)); } catch { /* private mode */ }
  caption(hint, 3200);
  return true;
}
audio.arm(); // every gesture unlocks + resumes (iOS Safari), app switches re-resume
// title card: Mogul's menu loop (silent until it lands) as soon as the first tap unlocks audio
addEventListener('pointerup', () => { if (game.mode === 'title' && !audio.current) audio.music('bgm_menu'); }, { passive: true });
const isTouch = qs.has('touch') || matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 0;
document.body.classList.toggle('touch', isTouch);
renderer.touchHints = isTouch;
document.body.classList.add('on-title');
$('touch').hidden = !isTouch;

game.armBlessing(save.data.blessing);
// Next-Run Blessing badges: armed (title card) and active (HUD chip). Saved so it survives a reload until spent.
function syncBlessing() {
  const armed = game.blessing, run = game.runBless;
  if (save.data.blessing !== (armed || null)) { save.data.blessing = armed || null; save.write(); }
  $('t-bless').hidden = !armed; if (armed) $('t-bless').textContent = `${armed} BLESSING ARMED · next level run: ${blessingText(armed)}`;
  $('hud-bless').hidden = !run; if (run) $('hud-bless').textContent = run.mult ? `BLESSED ×${run.mult}` : 'BLESSED';
  if (run) $('hud-bless').title = blessingText(run.medal);
}
syncBlessing();
const stats = { fps: 0, frameMs: [], restartMs: 0, steps: 0, audio: audio.status, padLog: [] };

// ---------------------------------------------------------------- layout
// Option A: the transparent touch rings overlay the stage's bottom band and the renderer lifts the feet line above them.
// Band = the CSS probe #band (tallest ring top + gap + live bottom safe area), so the JS never hardcodes ring sizes.
// Portrait: the stage starts under the HUD. Landscape: it also starts under the base HUD bar, so heads and the
// lantern rail never sit behind the HUD; 400 logical units above the feet cover the tallest boss and the jump apex.
// Size comes from visualViewport (the live visible box on iOS Safari), re-measured after every rotation settles.
const vv = globalThis.visualViewport;
const LAND_ABOVE = 400, LAND_WMAX = 1700;
function chromeSync() { // body classes mirror the real DOM state, so a missed event can never leave the controls hidden
  const card = !$('dead').hidden || !$('clear').hidden || !$('bonus-end').hidden, title = !$('title').hidden;
  document.body.classList.toggle('on-card', card); document.body.classList.toggle('on-title', title);
  if (isTouch) $('touch').hidden = false;
}
function layout(force = false) {
  if (isTouch && (window.scrollX || window.scrollY)) { try { window.scrollTo(0, 0); } catch { /* ignore */ } }
  const W = Math.max(1, Math.round(vv?.width || innerWidth)), H = Math.max(1, Math.round(vv?.height || innerHeight));
  const ox = Math.round(vv?.offsetLeft || 0), oy = Math.round(vv?.offsetTop || 0);
  const portrait = isTouch && H > W;
  document.body.classList.toggle('port', portrait);
  document.body.classList.toggle('land', isTouch && !portrait);
  chromeSync();
  const app = $('app');
  app.style.left = ox + 'px'; app.style.top = oy + 'px';
  app.style.width = W + 'px'; app.style.height = H + 'px'; // exact live visualViewport box for canvas, HUD and #touch
  const appRect = app.getBoundingClientRect();
  const hud = $('hud').getBoundingClientRect();
  const hudBottom = Math.max(0, hud.bottom - appRect.top);
  const stage = $('stage');
  const baseHud = parseFloat(getComputedStyle(document.body).getPropertyValue('--hud-h')) || 44;
  const top = !isTouch ? 0 : portrait ? hudBottom : Math.min(hudBottom, baseHud + (parseFloat(getComputedStyle($('hud')).paddingTop) || 0));
  const h = Math.max(1, H - top);
  const band = isTouch ? $('band').offsetHeight : 0;
  stage.style.top = top + 'px'; stage.style.width = W + 'px'; stage.style.height = h + 'px';
  const dpr = Math.min(2, globalThis.devicePixelRatio || 1);
  const cvs = $('game');
  const staleBacking = cvs.width !== Math.round(W * dpr) || cvs.height !== Math.round(h * dpr);
  const key = [W, h, band, portrait, isTouch, dpr].join();
  if (force || staleBacking || key !== layout.key) { // re-bake only when box or backing store really changed
    layout.key = key;
    renderer.resize(W, h, isTouch ? (portrait ? { wMin: 540, groundCss: band } : { wMax: LAND_WMAX, groundCss: band, above: LAND_ABOVE }) : {});
  }
  renderer.safeTop = Math.max(0, hudBottom - top);
  const sc = getComputedStyle($('sab'));
  renderer.safeL = parseFloat(sc.paddingLeft) || 0; renderer.safeR = parseFloat(sc.paddingRight) || 0; // side notch / Dynamic Island insets for canvas-drawn cards
  stats.feetY = top + renderer.feetCss; // screen css y of the feet line (QA: rings must sit below it)
  $('caption').style.top = (hudBottom + 8) + 'px';
  if (!$('caption').hidden) renderer.capBottom = Math.max(0, $('caption').getBoundingClientRect().bottom - stage.getBoundingClientRect().top);
}
// iOS reports stale sizes mid-rotation and on URL-bar shifts: re-measure immediately and after layout settles.
let relayoutTimers = [];
function relayout() {
  for (const id of relayoutTimers) clearTimeout(id);
  relayoutTimers = [];
  layout();
  requestAnimationFrame(() => layout());
  relayoutTimers.push(setTimeout(() => layout(), 120), setTimeout(() => layout(), 300));
}
addEventListener('resize', relayout);
addEventListener('orientationchange', relayout);
vv?.addEventListener('resize', relayout);
vv?.addEventListener('scroll', relayout);
screen.orientation?.addEventListener?.('change', relayout);
// Block accidental iOS Safari pinch-zoom during frantic multi-touch combat.
for (const evName of ['gesturestart', 'gesturechange', 'gestureend']) {
  document.addEventListener(evName, (e) => e.preventDefault(), { passive: false });
}

// ---------------------------------------------------------------- input
const KEYMAP = {
  ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right',
  KeyJ: 'punch', KeyZ: 'punch', KeyK: 'kick', KeyX: 'kick',
  Space: 'jump', KeyW: 'jump', ArrowUp: 'jump', KeyL: 'drop', KeyC: 'drop', ArrowDown: 'down', KeyS: 'down',
  KeyE: 'jkR', KeyQ: 'jkL', Period: 'sweepR', Comma: 'sweepL', KeyN: 'sweepL', // flying kicks + foot sweeps (M stays mute)
  KeyU: 'jumpL', KeyO: 'jumpR', Numpad7: 'jumpL', Numpad9: 'jumpR', // PC angled jumps left / right
};
const DEBUG = { Digit1: 'shake', Digit2: 'hitstop', Digit3: 'freezecut', Digit4: 'stamps', Digit5: 'particles' };

const HOLDS = ['left', 'right', 'down']; // held inputs (move + duck); everything else is a buffered press
function startGame() {
  if (game.mode !== 'title' || lockedPick != null || !(QA || canPlay(selFloor))) return; // a locked chip is showing: nothing to start
  toggleGearPanel(false); toggleMusic(false);
  game.start(); $('title').hidden = true; document.body.classList.remove('on-title');
}
// ---- title: 12 level chips (built + unlocked = playable, else visibly locked), a bonus chip and one detail line
function buildSelector() {
  $('floorsel').innerHTML = LEVELS.map(L => {
    const open = canPlay(L.id), gr = save.data.bestGrade?.[L.id] || '';
    const gAttr = gr ? ` data-grade="${gr}"` : '', gLbl = gr ? `, grade ${GRADE_LABEL[gr]}` : '';
    return `<button class="fs${open ? '' : ' locked'}" data-floor="${L.id}"${gAttr} role="radio" aria-checked="false"${open ? '' : ' aria-disabled="true"'} aria-label="Level ${L.n}: ${L.name}${gLbl}${open ? '' : ' (locked)'}">${L.n}</button>`;
  }).join('');
  for (const b of document.querySelectorAll('#floorsel .fs')) b.onclick = () => { audio.unlock(); pickFloor(+b.dataset.floor, true); };
  const bp = $('bonus-picker'); bp.replaceChildren();
  for (const bs of BONUS_STAGES) {
    const btn = document.createElement('button');
    btn.type = 'button'; btn.className = 'fs bonus'; btn.dataset.floor = String(bs.id);
    btn.setAttribute('role', 'radio'); btn.setAttribute('aria-checked', 'false');
    const bScore = save.data.bonusBests?.[bs.id] || (bs.id === BONUS_STAGE ? save.data.bonusBest : 0);
    btn.textContent = bScore > 0 ? bs.short + ' · ' + bScore.toLocaleString() : bs.short;
    btn.onclick = () => { audio.unlock(); pickFloor(bs.id, true); };
    bp.appendChild(btn);
  }
  $('fs-bonus').onclick = () => {
    audio.unlock();
    const curBonus = isBonusStage(selFloor) ? selFloor : BONUS_STAGE;
    const willOpen = $('bonus-picker').hidden || !isBonusStage(selFloor);
    $('bonus-picker').hidden = !willOpen;
    pickFloor(curBonus, true);
  };
}
function detailFor(id) {
  if (isBonusStage(id)) { const bs = bonusById(id); return `BONUS · ${bs.name} · ${bs.sub}`; }
  const L = levelById(id); if (!L) return '';
  const lock = !L.playable ? ' · coming soon' : !isUnlocked(save.data, id) ? ` · locked: clear Level ${L.n - 1}` : '';
  const gr = save.data.bestGrade?.[id];
  return `LEVEL ${L.n} · ${L.name} · ${L.boss}${gr ? ' · ' + GRADE_LABEL[gr] : ''}${lock}`;
}
function pickFloor(n, user = false) {
  lockedPick = !QA && !canPlay(n) ? n : null; // a locked chip can be looked at, never started
  if (lockedPick == null) { selFloor = n; if (game.mode === 'title') game.selectFloor(n); }
  else if (!user) return;
  const shown = lockedPick ?? n;
  const bonusSelected = isBonusStage(shown);
  if (!bonusSelected) $('bonus-picker').hidden = true;
  for (const b of document.querySelectorAll('#floorsel .fs')) { const on = +b.dataset.floor === shown; b.classList.toggle('on', on); b.setAttribute('aria-checked', on); }
  $('fs-bonus').classList.toggle('on', bonusSelected); $('fs-bonus').setAttribute('aria-checked', String(bonusSelected));
  for (const b of document.querySelectorAll('#bonus-picker .fs')) { const on = +b.dataset.floor === shown; b.classList.toggle('on', on); b.setAttribute('aria-checked', on); }
  if (lockedPick != null) { $('fs-detail').textContent = detailFor(n); $('start-lbl').textContent = 'LOCKED · LEVEL ' + levelOf(n); return; }
  $('fs-detail').textContent = detailFor(n);
  const cont = !isBonusStage(n) && n === continueLevel(save.data) && save.data.highest > 1;
  $('start-lbl').textContent = isBonusStage(n) ? 'PLAY ' + bonusById(n).short : `${cont ? 'CONTINUE' : 'START'} · LEVEL ${levelOf(n)}`;
}
// ---- gear: owned items as chips, tap to wear / take off (one per slot), saved at once
const SLOT_NAME = { head: 'HEAD', robe: 'ROBE', sash: 'SASH', wraps: 'WRAPS', feet: 'FEET', trophy: 'TROPHY', power: 'POWER', charm: 'CHARM', special: 'TECHNIQUE' };
function buildGear() {
  const L = save.data.loot, own = L.inv.map(id => ITEM_DEFS[id]).filter(Boolean);
  $('btn-gear').textContent = own.length ? `GEAR · ${own.length}` : 'GEAR';
  const worn = (it) => (it.slot === 'special' ? L.special : L.equipped[it.slot]) === it.id; // one technique at a time, like a slot
  $('gear-list').innerHTML = own.length ? SLOTS.concat('special').flatMap(s => own.filter(it => it.slot === s)).map(it =>
    `<button class="gi t${it.tier}${worn(it) ? ' on' : ''}" data-id="${it.id}" aria-pressed="${worn(it)}">${it.name}<small>${SLOT_NAME[it.slot]}${it.tier && it.slot !== 'charm' ? ' · ' + TIERS[it.tier] : ''}${it.mods?.power ? ' · +' + Math.round(it.mods.power * 100) + '% POWER' : ''}${it.desc ? ' · ' + it.desc : ''}</small></button>`).join('')
    : '<p class="gear-empty">No gear yet. Clear a level to open its chest and keep the boss trophy.</p>';
  for (const b of document.querySelectorAll('.gi')) b.onclick = () => { toggleEquip(save.data.loot, b.dataset.id); save.write(); syncLoot(); buildGear(); };
}
function toggleGearPanel(open = $('gear').hidden) {
  if (open) { togglePlayer(false); toggleMusic(false); }
  $('gear').hidden = !open; document.body.classList.toggle('gear-open', open);
  $('btn-gear').classList.toggle('on', open); $('btn-gear').setAttribute('aria-expanded', String(open));
  if (open) buildGear();
}
$('btn-gear').addEventListener('click', () => { audio.unlock(); toggleGearPanel(); });
// ---- jukebox: MUSIC tab on the title card. All 31 tracks show real names and play from a fresh save. One music source at a time (audio module).
let jkSel = 'menu', jkPlaying = null;
function buildJukebox() {
  const d = save.data;
  $('jk-list').innerHTML = jukeboxTracks().map((t, i) => {
    const open = trackUnlocked(d, t);
    return `<li><button class="jk${jkPlaying === t.id ? ' on' : ''}" data-id="${t.id}" aria-label="${t.name}"><span class="n">${i + 1}</span>${t.name}</button></li>`;
  }).join('');
  for (const b of document.querySelectorAll('#jk-list .jk')) b.onclick = () => { audio.unlock(); const t = TRACKS.find(x => x.id === b.dataset.id); if (trackUnlocked(d, t)) jkPlay(t); };
  const cur = TRACKS.find(t => t.id === jkPlaying);
  $('jk-now').textContent = cur ? 'NOW PLAYING · ' + cur.name : 'Pick a track';
}
function jkPlay(t) { jkSel = t.id; jkPlaying = t.id; audio.playTrack(t.file); buildJukebox(); }
function jkStop() { audio.stopMusic(); jkPlaying = null; if (!$('jukebox').hidden) buildJukebox(); }
function toggleMusic(open = $('jukebox').hidden) {
  if (open === !$('jukebox').hidden) return;
  if (open) { toggleGearPanel(false); togglePlayer(false); jkStop(); }
  $('jukebox').hidden = !open; document.body.classList.toggle('music-open', open);
  $('btn-music').classList.toggle('on', open); $('btn-music').setAttribute('aria-expanded', String(open));
  if (open) { buildJukebox(); return; }
  if (jkPlaying || audio.juke) { jkPlaying = null; if (game.mode === 'title') audio.music('bgm_menu', true); } // back to the menu bed
}
$('btn-music').addEventListener('click', () => { audio.unlock(); toggleMusic(); });
// ---- player tab (title) + clear-card handle prompt / auto-save / Hall of Fame. Profile key sc.player.v1.
const player = createPlayerClient({ qa: QA });
game.setPerk(save.data.perk); game.setWardrobe(player.getWardrobe());
function renderCosmetics() {
  const w = player.getWardrobe();
  const count = w.found.length;
  $('pl-wardrobe-count').textContent = QA ? `${count}/10 FOUND · QA ALL` : `${count}/10 FOUND`;
  const box = $('pl-wardrobe'); box.replaceChildren();
  for (const item of WARDROBE_ITEMS) {
    const unlocked = QA || w.found.includes(item.id);
    const on = isEquipped(w.equipped, item.id);
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'fs' + (on ? ' on' : '') + (unlocked ? '' : ' locked');
    b.dataset.item = item.id;
    b.disabled = !unlocked;
    b.setAttribute('aria-pressed', String(on));
    b.textContent = unlocked ? item.name.toUpperCase() : '??? · ULTRA-RARE';
    b.onclick = () => {
      if (!unlocked) return;
      player.toggleWardrobe(item.id, QA);
      renderCosmetics();
    };
    box.appendChild(b);
  }
  game.setWardrobe(w);
}
function renderPerks() {
  const box = $('pl-perks'); box.replaceChildren();
  const cur = save.data.perk;
  const opts = [{ id: null, name: 'NONE', desc: 'No perk active. Pick one for your next run.' }, ...Object.values(PERKS)];
  for (const pk of opts) {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'fs' + (cur === pk.id ? ' on' : '');
    b.textContent = pk.name.toUpperCase(); b.setAttribute('aria-pressed', String(cur === pk.id));
    b.onclick = () => { save.data.perk = pk.id; save.write(); game.setPerk(pk.id); renderPerks(); };
    box.append(b);
  }
  const active = opts.find(o => o.id === cur) || opts[0];
  $('pl-perk-desc').textContent = active.desc;
}
renderCosmetics(); renderPerks();
const fmtN = (n) => Math.max(0, Math.round(Number(n) || 0)).toLocaleString();
function renderPlayerStats(st = {}) {
  $('pl-runs').textContent = fmtN(st.runs); $('pl-clears').textContent = fmtN(st.clears);
  $('pl-best').textContent = fmtN(st.bestScore); $('pl-total').textContent = fmtN(st.totalScore);
  $('pl-grade').textContent = st.bestGrade ? GRADE_LABEL[st.bestGrade] || '-' : '-';
}
function renderPlayerTab() {
  const p = player.get(), has = hasHandle(p);
  $('pl-handle').textContent = has ? p.handle : 'No handle yet';
  $('pl-set').hidden = has;
  renderPlayerStats(p?.localStats);
  $('pl-code').textContent = p?.code ? p.code : has ? 'No sync code on this device (local-only profile).' : 'No sync code on this device.';
  $('pl-copy').disabled = $('pl-rotate').disabled = !p?.code;
  renderCosmetics(); renderPerks();
  if (has && p.code && player.remote()) player.refresh().then(r => { if (!$('player').hidden) { $('pl-handle').textContent = r.profile.handle; renderPlayerStats(r.profile.localStats); } });
}
function togglePlayer(open = $('player').hidden) {
  if (open === !$('player').hidden) return;
  if (open) { $('bonus-picker').hidden = true; toggleGearPanel(false); toggleMusic(false); $('pl-msg').textContent = ''; $('pl-sync-msg').textContent = ''; }
  $('player').hidden = !open;
  document.body.classList.toggle('player-open', open);
  $('btn-player').classList.toggle('on', open); $('btn-player').setAttribute('aria-expanded', String(open));
  if (open) renderPlayerTab();
}
async function saveHandleFrom(inputId, msgId) {
  const r = await player.setHandle($(inputId).value);
  $(msgId).textContent = r.ok ? (r.mode === 'online' ? 'Saved. Your sync code is in the PLAYER tab.' : 'Saved on this device.') : r.error;
  return r;
}
$('btn-player').addEventListener('click', () => { audio.unlock(); togglePlayer(); });
$('pl-back').addEventListener('click', () => togglePlayer(false));
$('pl-save').addEventListener('click', async () => { const r = await saveHandleFrom('pl-handle-in', 'pl-msg'); if (r.ok) { $('pl-handle-in').value = ''; renderPlayerTab(); } });
$('pl-copy').addEventListener('click', async () => {
  const code = player.get()?.code; if (!code) return;
  try { await navigator.clipboard.writeText(code); $('pl-sync-msg').textContent = 'Code copied.'; } catch { $('pl-sync-msg').textContent = 'Copy failed. Write the code down instead.'; }
});
$('pl-rotate').addEventListener('click', async () => { const r = await player.rotate(); $('pl-sync-msg').textContent = r.ok ? 'New code issued. The old code no longer works.' : r.error; renderPlayerTab(); });
$('pl-restore').addEventListener('click', async () => {
  const r = await player.restore($('pl-code-in').value);
  $('pl-sync-msg').textContent = r.ok ? 'Restored ' + r.profile.handle + '.' : r.error;
  if (r.ok) { $('pl-code-in').value = ''; renderPlayerTab(); }
});
function renderHof(res) {
  $('pl-hof-mode').textContent = res.mode === 'global' ? 'GLOBAL' : 'LOCAL';
  const ol = $('pl-hof-list'); ol.replaceChildren();
  if (!res.rows.length) { const li = document.createElement('li'); li.className = 'lb-empty'; li.textContent = 'No scores yet.'; ol.append(li); return; }
  const me = player.get()?.handle;
  res.rows.forEach((e, i) => { // DOM nodes + textContent only: handles are never parsed as HTML
    const li = document.createElement('li'); if (me && e.handle === me) li.className = 'me';
    const who = document.createElement('span'), sc = document.createElement('span');
    who.textContent = '#' + (i + 1) + ' ' + String(e.handle ?? ''); sc.textContent = fmtN(e.score);
    li.append(who, sc); ol.append(li);
  });
}
async function showHof(board) {
  const res = await player.hallOfFame(board, { limit: 10, localFallback: () => loadLocalBoard(board, { key: lbKey, limit: 10 }) });
  if (lastClearEntry && lastClearEntry.board === board) { $('pl-hof').hidden = false; renderHof(res); }
}
function showPlayerClear() {
  const p = player.get();
  $('pl-clear').hidden = false; $('pl-clear-msg').textContent = ''; $('pl-hof').hidden = true;
  if (hasHandle(p)) {
    $('pl-prompt').hidden = true;
    $('pl-clear-msg').textContent = p.handle + ' · SAVING...';
    const run = { ...lastClearEntry, cleared: true };
    player.submitRun(run).then(r => {
      if (!lastClearEntry || lastClearEntry.score !== run.score) return;
      const where = r.mode === 'online' ? 'AUTO-SAVED' : 'SAVED ON THIS DEVICE';
      $('pl-clear-msg').textContent = r.profile.handle + ' · ' + where + (r.rank ? ' · RANK #' + r.rank : '');
      showHof(run.board);
    });
  } else if (p?.skipped) {
    $('pl-prompt').hidden = true;
    showHof(lastClearEntry.board);
  } else {
    $('pl-prompt').hidden = false; $('pl-clear-in').value = '';
  }
}
$('pl-clear-save').addEventListener('click', async () => {
  const r = await saveHandleFrom('pl-clear-in', 'pl-clear-msg');
  if (r.ok && lastClearEntry) showPlayerClear();
});
$('pl-clear-skip').addEventListener('click', () => { player.skip(); $('pl-prompt').hidden = true; $('pl-clear-msg').textContent = 'Local scores only. Add a handle in the PLAYER tab any time.'; if (lastClearEntry) showHof(lastClearEntry.board); });
$('jk-back').addEventListener('click', () => { audio.unlock(); toggleMusic(false); });
$('jk-play').addEventListener('click', () => { audio.unlock(); const t = TRACKS.find(x => x.id === jkSel); jkPlay(trackUnlocked(save.data, t) ? t : TRACKS[0]); });
$('jk-stop').addEventListener('click', () => { audio.unlock(); jkStop(); });
$('jk-next').addEventListener('click', () => { audio.unlock(); jkPlay(nextTrack(save.data, jkPlaying ?? jkSel)); });
function markReached(kind, id) { if ((kind === 'boss' ? reachBoss : reachFloor)(save.data, id)) save.write(); }
buildSelector(); buildGear();
pickFloor(selFloor);
function bannerFrozen() { return game.mode === 'play' && isBannerActive(renderer.judge); }
function press(btn, allowTap = true) {
  audio.unlock();
  if (bannerFrozen()) return; // fighters stay frozen during boss banner; attack/move keys never queue or skip
  if (game.mode === 'title') { if (!HOLDS.includes(btn)) startGame(); return; }
  if (HOLDS.includes(btn)) { game.input.setHeld(btn, true, allowTap); return; }
  game.input.press(btn);
}
function release(btn, allowTap = true) { if (HOLDS.includes(btn)) game.input.setHeld(btn, false, allowTap); }
function restart() {
  audio.unlock(); resetTouch();
  if (game.mode === 'title') { startGame(); return; }
  const t0 = performance.now();
  game.restart('start');
  hideCards();
  audio.music(game.F.bgm, true);
  requestAnimationFrame(() => { stats.restartMs = performance.now() - t0; });
}
const SPK = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M3 9h4l5-4v14l-5-4H3z" fill="currentColor"/>';
const ICON_ON = SPK + '<path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13" stroke="currentColor" stroke-width="2.2" fill="none" stroke-linecap="round"/></svg>';
const ICON_OFF = SPK + '<path d="M16 9l6 6M22 9l-6 6" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>';
function syncMuteBtn() {
  const b = $('btn-mute'), m = audio.muted;
  b.classList.toggle('off', m); b.innerHTML = m ? ICON_OFF : ICON_ON;
  b.setAttribute('aria-pressed', String(!m)); b.title = b.ariaLabel = m ? 'Sound OFF (M)' : 'Sound ON (M)';
}
function toggleMute() { audio.unlock(); audio.toggleMute(); syncMuteBtn(); }

addEventListener('keydown', (e) => {
  if (document.activeElement?.tagName === 'INPUT') {
    if (e.code === 'Enter') { const id = document.activeElement.id; if (id === 'lb-name') $('btn-lb-post')?.click(); else if (id === 'pl-clear-in') $('pl-clear-save')?.click(); else if (id === 'pl-handle-in') $('pl-save')?.click(); else if (id === 'pl-code-in') $('pl-restore')?.click(); }
    return;
  }
  if (e.code === 'KeyR') { restart(); e.preventDefault(); return; }
  if (e.code === 'KeyM') { toggleMute(); return; }
  if (e.code === 'Escape') { if (bannerFrozen()) { if (skipBanner(renderer.judge)) { game.input.clear(); layout(); } e.preventDefault(); } return; }
  if (e.code === 'Enter') { audio.unlock(); if (bannerFrozen()) { if (skipBanner(renderer.judge)) { game.input.clear(); layout(); } e.preventDefault(); return; } if (game.mode === 'clear') game.input.press('punch'); else startGame(); return; }
  const dg = /^Digit([1-9])$/.exec(e.code), fk = dg ? LEVELS[+dg[1] - 1]?.id : e.code === 'KeyB' ? BONUS_STAGE : null;
  if (game.mode === 'title' && fk) { pickFloor(fk, true); return; }
  if (game.mode === 'clear' && fk === BONUS_STAGE) { audio.unlock(); game.newRun(BONUS_STAGE); return; }
  if (QA && DEBUG[e.code]) { const k = DEBUG[e.code]; game.toggles[k] = !game.toggles[k]; caption(`${k}: ${game.toggles[k] ? 'on' : 'off'}`, 1200); return; }
  const b = KEYMAP[e.code];
  if (!b) return;
  e.preventDefault();
  if (e.repeat && !HOLDS.includes(b)) return;
  press(b);
});
addEventListener('keyup', (e) => { const b = KEYMAP[e.code]; if (b) release(b); });
addEventListener('blur', () => game.input.releaseAll());

// ---- left: tank-style circular thumbstick. One tracked pointer (StickPointer, src/sim/stick.js): 8 sectors,
// walk cones widened so walking never ducks or flies; Up / Up-Right / Up-Left fire once on entry (jump / flying kick).
// iOS Safari can drop pointerup / pointercancel / lostpointercapture in busy multi-touch, so the pointer is also
// followed on window, a fresh touch on the stick always takes over, and every hide / blur / all-fingers-off path
// ends in resetTouch(), which springs the knob home and releases exactly what the stick held.
const stickEl = $('move-stick'), knob = stickEl.querySelector('.stick-knob');
const stick = new StickPointer((t) => {
  for (const b of t.release) release(b, false);
  for (const b of t.press) press(b, false);
  if (t.fire) press(t.fire);
});
function paintStick() {
  const r = (stickEl.offsetWidth - knob.offsetWidth) / 2;
  knob.style.setProperty('--kx', (stick.nx * r).toFixed(1) + 'px'); knob.style.setProperty('--ky', (stick.ny * r).toFixed(1) + 'px');
  stickEl.dataset.sector = stick.sector; stickEl.setAttribute('aria-valuetext', stick.sector);
  stickEl.classList.toggle('on', stick.id !== null); stickEl.classList.toggle('fly', stick.sector === 'upright' || stick.sector === 'upleft');
}
function stickAt(e, down) {
  const r = stickEl.getBoundingClientRect(), travel = (r.width - knob.offsetWidth) / 2;
  const dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2);
  if (down) stick.down(e.pointerId, dx, dy, travel); else stick.move(e.pointerId, dx, dy, travel);
  paintStick();
}
function resetStick() { stick.reset(); paintStick(); }
stickEl.addEventListener('pointerdown', (e) => {
  e.preventDefault(); audio.unlock();
  if (stick.id !== null && stick.id !== e.pointerId) stickEl.releasePointerCapture?.(stick.id); // stale or second thumb: newest wins
  try { stickEl.setPointerCapture?.(e.pointerId); } catch { /* window listeners still track it */ }
  stickAt(e, true);
});
addEventListener('pointermove', (e) => { if (e.pointerId === stick.id) { e.preventDefault(); stickAt(e, false); } }, { passive: false });
const stickUp = (e) => { if (stick.up(e.pointerId)) paintStick(); };
for (const t of [stickEl, globalThis]) { t.addEventListener('pointerup', stickUp); t.addEventListener('pointercancel', stickUp); }
stickEl.addEventListener('lostpointercapture', stickUp);

// ---- right: P and K only. The whole pad is one touch surface (the buttons are drawn, not hit-tested by the DOM), so
// each finger is decided once by PadFingers (src/sim/swipe.js): a down-forward / down-back flick is a foot sweep and
// never a punch or kick first; a still finger commits its tap within ~50 ms or on lift. Two fingers = P+K chord.
const rpad = $('rpad'), padBtns = [...rpad.querySelectorAll('.tb')], swipeFx = $('swipe-fx');
const btnEl = (b) => padBtns.find(el => el.dataset.btn === b);
function flashSwipe(dir) { swipeFx.classList.remove('l', 'r'); void swipeFx.offsetWidth; swipeFx.classList.add(dir === 'sweepR' ? 'r' : 'l'); }
const pad = new PadFingers({
  fire: (a) => { press(a); if (a === 'sweepR' || a === 'sweepL') flashSwipe(a); if (QA && stats.padLog.push(a) > 60) stats.padLog.shift(); },
  light: (b, on) => btnEl(b)?.classList.toggle('on', on),
});
function padHit(x, y) {
  for (const el of padBtns) { const r = el.getBoundingClientRect(); if (Math.hypot(x - (r.left + r.width / 2), y - (r.top + r.height / 2)) <= r.width / 2 + 10) return el.dataset.btn; }
  return null;
}
rpad.addEventListener('pointerdown', (e) => {
  e.preventDefault(); audio.unlock();
  try { rpad.setPointerCapture?.(e.pointerId); } catch { /* window listeners still track it */ }
  pad.down(e.pointerId, e.clientX, e.clientY, padHit(e.clientX, e.clientY), performance.now());
});
addEventListener('pointermove', (e) => { if (pad.f.has(e.pointerId)) { e.preventDefault(); pad.move(e.pointerId, e.clientX, e.clientY, performance.now()); } }, { passive: false });
addEventListener('pointerup', (e) => pad.up(e.pointerId, e.clientX, e.clientY, performance.now()));
addEventListener('pointercancel', (e) => pad.cancel(e.pointerId));

function resetTouch() { resetStick(); pad.reset(); for (const el of padBtns) el.classList.remove('on'); }
addEventListener('blur', resetTouch);
// Last-resort guard: when every finger is off the glass, nothing can still be held (touch events are the reliable ones on iOS).
for (const t of ['touchend', 'touchcancel']) addEventListener(t, (e) => { if (e.touches.length === 0 && (stick.id !== null || pad.size)) resetTouch(); });
$('btn-start').addEventListener('click', () => { audio.unlock(); startGame(); });
$('btn-retry').addEventListener('click', () => { audio.unlock(); game.input.press('punch'); });
$('btn-next').addEventListener('click', () => { audio.unlock(); game.nextFloor(); });
$('btn-replay').addEventListener('click', () => { audio.unlock(); game.newRun(game.floor); });
$('btn-title').addEventListener('click', () => { audio.unlock(); toTitle(continueLevel(save.data)); });
$('btn-bonus').addEventListener('click', () => { audio.unlock(); const L = levelById(game.floor); game.newRun(bonusForLevel(L ? L.n : 3)); });
$('btn-bagain').addEventListener('click', () => { audio.unlock(); game.newRun(isBonusStage(game.floor) ? game.floor : BONUS_STAGE); });
$('btn-btitle').addEventListener('click', () => { audio.unlock(); toTitle(); });
function toTitle(pick = selFloor) { // back to the title card (selector rebuilt: a clear may have unlocked a level)
  hideCards(); audio.stopMusic(); buildSelector(); buildGear(); toggleGearPanel(false); toggleMusic(false); selFloor = canPlay(pick) ? pick : continueLevel(save.data);
  game.selectFloor(selFloor); game.mode = 'title';
  $('title').hidden = false; document.body.classList.add('on-title'); pickFloor(selFloor); syncBlessing();
}
$('btn-restart').addEventListener('click', (e) => { e.currentTarget.blur(); restart(); });
$('btn-mute').addEventListener('click', (e) => { e.currentTarget.blur(); toggleMute(); });
syncMuteBtn();
$('stage').addEventListener('pointerdown', (e) => { audio.unlock(); if (bannerFrozen()) { const sy = e.clientY - $('stage').getBoundingClientRect().top; if (hitBanner(renderer.judge, renderer, sy) && skipBanner(renderer.judge)) { game.input.clear(); layout(); } return; } if (game.mode === 'dead' || game.mode === 'clear') game.input.press('punch'); });

// ---------------------------------------------------------------- captions + cards
let capTimer = 0;
function caption(text, ms = 3500) {
  const c = $('caption'); c.textContent = text; c.hidden = false;
  renderer.capBottom = c.getBoundingClientRect().bottom - $('stage').getBoundingClientRect().top; // combo counter sits below it
  clearTimeout(capTimer); capTimer = setTimeout(() => { c.hidden = true; renderer.capBottom = 0; }, ms);
}
function hideCards() { $('dead').hidden = true; $('clear').hidden = true; $('bonus-end').hidden = true; $('feedback-modal').hidden = true; document.body.classList.remove('on-card'); resetTouch(); }
function enterCard() { document.body.classList.add('on-card'); resetTouch(); }

function showClear(ev) {
  const n = ev.floor, last = ev.last, nx = nextClimb(n), L = levelById(n);
  const finale = L.n === LEVELS.length; // L12: Lord Black Ink is down, the climb is over
  $('c-title').textContent = finale ? 'THE SEAL IS HOME' : `LEVEL ${L.n} CLEAR`;
  $('c-story').textContent = L.story || LEVELS[0].story;
  $('vig-cap').textContent = finale ? 'Mei-Lan · free · the Vermilion Seal is home' : last ? 'Mei-Lan · still chained above · the climb goes on' : `Mei-Lan · still chained above · Level ${levelOf(nx)} next`;
  $('btn-next').hidden = last;
  $('btn-bonus').hidden = !last && L.n < 3; // the bonus stage opens from Level 3 on
  const bonusPick = bonusById(bonusForLevel(L.n)); if (bonusPick) $('btn-bonus').textContent = 'PLAY BONUS STAGE · ' + bonusPick.short; // L7 -> SCROLL HALL CUT, L10 -> BELL TOWER ECHO
  $('btn-next').firstChild.textContent = `CLIMB TO LEVEL ${levelOf(nx)} `;
  $('btn-replay').textContent = `REPLAY LEVEL ${L.n}`;
  $('c-btns').classList.toggle('last', last);
  $('lb-panel').hidden = true; $('btn-lb-toggle').setAttribute('aria-expanded', 'false'); $('btn-lb-post').disabled = false; $('btn-lb-post').textContent = 'POST';
  $('clear').hidden = false; enterCard();
  showPlayerClear();
}

// Clear card chest: ink weight shows the tier (thin dry outline / heavy wet stroke + vermilion thread / vermilion trim).
function chestSVG(tier) {
  const sw = tier >= 2 ? 3.2 : 1.6, trim = tier === 3 ? '#C5261A' : tier === 2 ? '#C5261A' : 'none', tw = tier === 3 ? 3 : 1.4;
  return `<svg viewBox="0 0 54 40"><path d="M5 16 Q27 2 49 16 L49 36 L5 36 Z" fill="#E4D9C0" stroke="#161310" stroke-width="${sw}" stroke-linejoin="round"/>` +
    `<path d="M5 18 L49 18" stroke="${trim === 'none' ? '#161310' : trim}" stroke-width="${tw}"/><rect x="23" y="15" width="8" height="9" fill="#161310"/></svg>`;
}
function showChest(ev, award) {
  const gold = ev.run?.gold || 0, tier = award.tier || 1;
  $('c-chest-art').innerHTML = chestSVG(tier);
  const it = ITEM_DEFS[award.item];
  $('c-item').textContent = it ? `CHEST · ${TIERS[tier]} · ${it.name.toUpperCase()}${save.data.loot.equipped[it.slot] === it.id ? ' · WORN' : ''}`
    : award.prevTier ? `CHEST · ${TIERS[award.prevTier]} · already opened${award.prevTier < 3 ? ' · grab ' + Math.round(CHEST_TIER_AT[award.prevTier + 1] * 100) + '% of the gold to upgrade' : ''}` : 'CHEST';
  const tr = ITEM_DEFS[award.trophy];
  const tc = ITEM_DEFS[award.technique];
  $('c-trophy').textContent = (tr ? `BOSS TROPHY · ${tr.name}${save.data.loot.equipped.trophy === tr.id ? ' · WORN' : ''}` : '') +
    (tc ? `${tr ? ' · ' : ''}TECHNIQUE · ${tc.name}${save.data.loot.special === tc.id ? ' · IN USE' : ''}` : '') +
    (ITEM_DEFS[award.charm] ? ` · CHARM · ${ITEM_DEFS[award.charm].name} · wear it in GEAR` : '');
  $('c-gold').textContent = `GOLD +${gold.toLocaleString()} · TOTAL ${save.data.gold.toLocaleString()}`;
  $('c-seal').hidden = !(it && tier === 3);
}

function showBonusEnd(ev) {
  const sid = isBonusStage(ev.bonusStage) ? ev.bonusStage : BONUS_STAGE;
  const bs = bonusById(sid);
  $('b-title').textContent = bs.name;
  const prevBest = save.data.bonusBests?.[sid] ?? (sid === BONUS_STAGE ? save.data.bonusBest : 0);
  const fresh = ev.score > prevBest;
  const bonusBest = Math.max(prevBest, ev.score);
  if (bonusBest !== prevBest) {
    save.data.bonusBests = { ...(save.data.bonusBests || {}), [sid]: bonusBest };
    if (sid === BONUS_STAGE) save.data.bonusBest = bonusBest;
    save.write();
  }
  $('b-score').textContent = ev.score.toLocaleString(); $('b-broken').textContent = ev.broken; $('b-combo').textContent = ev.bestCombo;
  $('b-best').textContent = bonusBest.toLocaleString(); $('b-new').hidden = !fresh || ev.score === 0;
  const m = $('b-medal'); m.textContent = ev.medal; m.classList.toggle('top', ev.medal === 'SCREAMING CHICKEN');
  $('b-bless').hidden = !ev.blessing; // no medal, no blessing: no empty red bar
  $('b-bless').textContent = ev.blessing ? `NEXT-RUN BLESSING · ${ev.blessing}: ${blessingText(ev.blessing)}` : '';
  syncBlessing();
  $('bonus-end').hidden = false; enterCard(); audio.stopMusic(); audio.play('sfx_gong');
}

// Coin pickup cue: the shortest, lightest SFX in the pack, pitched up. One constant so Mogul can swap in a coin cue later.
const GOLD_CUE = { cue: 'block', gain: 0.4, rate: 1.9 };
let goldCueAt = -99;
let whooshed = null; // set by jumppunch / jumpkick, used up by the swing event right after it
function onEvent(ev) {
  renderer.onEvent(ev);
  switch (ev.type) {
    // one whoosh per move: sweep + jumpkick emit their own events, so their swing is skipped here
    case 'swing': {
      if (whooshed === ev.kind) { whooshed = null; break; } // jumppunch / jumpkick / flying kick already whooshed this move
      whooshed = null;
      if (ev.kind === 'punch') audio.cue('whoosh_light', { gain: 0.7 });
      else if (ev.kind === 'kick') audio.cue('whoosh_kick', { gain: 0.75 });
      break;
    }
    case 'hit': {
      const o = { combo: game.combo }, k = ev.kind;
      if (k === 'punch') audio.cue('punch', o);
      else if (k === 'airpunch') audio.cue('punch_heavy', o);
      else if (k === 'airkick') audio.cue(game.player.fly ? 'flying_impact' : 'kick_heavy', o); // flying side kick contact
      else if (k === 'sweep') audio.cue('sweep_hit', o);
      else if (k === 'drop') { audio.cue('flying_impact', o); audio.cue('wall_hit', { gain: 0.45, delay: 0.04 }); }
      else audio.cue('kick', o);
      if (ev.target && ev.target !== 'goon') audio.cue('tank_hit', { ...o, gain: 0.5 });
      break;
    }
    case 'dash': audio.cue('whoosh_light', { gain: 0.45, rate: 1.35 }); break;
    case 'dropkick': voiceHooks.trigger('signature_move', { gain: 0.8 }); audio.cue('whoosh_kick', { gain: 0.75 }); if (Math.random() < 0.5) audio.play(Math.random() < 0.5 ? 'sfx_kiai' : 'sfx_kiai_2'); break;
    case 'ko': if (game.combo > 0 && game.combo % 10 === 0) voiceHooks.trigger('combo_milestone'); audio.cue('ko', { combo: game.combo }); audio.cue('body_drop', { gain: 0.8, delay: 0.06 }); if (ev.last) slowMo(); break;
    case 'clutch': audio.cue('parry'); audio.cue('body_drop', { gain: 0.45, delay: 0.04 }); if (ev.kind === 'wok') audio.cue('parry', { gain: 0.7 }); if (ev.finisher) { slowMo(650); voiceHooks.trigger('signature_move'); } break;
    case 'flash': audio.play('sfx_flash'); break;
    case 'gong': audio.cue('gong_start', { gain: 0.8 }); audio.duck(-4, 1500); break;
    case 'shoji': audio.play('sfx_shoji'); break;
    case 'shojiHit': audio.cue('stick_hit', { rate: 0.9 }); break;
    case 'wokThrow': case 'oil': audio.cue('whoosh_heavy', { gain: 0.6, rate: 0.7 }); break;
    case 'wokHit': audio.cue('parry'); audio.cue('kick_heavy'); break;
    case 'rude': audio.play('sfx_rude'); break;
    case 'bossTell': bossBarks.bark(ev.boss, 'tell'); if (ev.first) tellHintOnce(ev.boss, ev.hint); break;
    case 'tellCue': { const cue = ev.cue === 'flex' ? 'flex' : ev.cue; bossBarks.sfx(cue, ev.boss, ev.fake ? 0.6 : 0.9); break; }
    case 'tellPunish': bossBarks.bark(ev.boss, 'dizzy'); bossBarks.sfx('dizzy_stars', ev.boss, 0.7); audio.cue('parry', { gain: 0.6 }); break;
    case 'tellMash': bossBarks.nope(ev.boss); break; // comedy boing, one voice at a time
    case 'hurt': audio.cue('hurt'); break;
    case 'gold': save.data.gold += ev.value; if (!ev.auto && game.frame - goldCueAt > 3) { goldCueAt = game.frame; audio.cue(GOLD_CUE.cue, { gain: GOLD_CUE.gain, rate: GOLD_CUE.rate }); } break;
    case 'wave': caption(ev.caption, 4200); break;
    case 'waveClear': audio.play('sfx_wave_clear'); caption(ev.blocked ? 'Break the shoji -- punch or drop-kick it' : 'GO!', 2200); break;
    case 'bossIntro': voiceHooks.trigger('boss_intro_' + (levelOf(game.floor) || 1)); game.input.releaseAll(); game.input.clear(); resetTouch(); $('caption').hidden = true; renderer.capBottom = 0; audio.music(game.F.bossBgm); markReached('boss', game.floor); layout(); bossBarks.preload(game.F.boss); break;
    case 'start': markReached('floor', game.floor); audio.cue('gong_start', { gain: 0.8 }); audio.music(game.F.bgm, true); if (game.F.bonus) caption(bonusById(game.floor).caption, 2600); break;
    case 'wardrobeDrop': player.unlockWardrobe(ev.id); renderCosmetics(); audio.play('sfx_gong'); break;
    case 'blessingUsed': syncBlessing(); caption(`${ev.medal} BLESSING · ${blessingText(ev.medal)}`, 3200); break;
    case 'jumppunch': whooshed = 'punch'; audio.cue('whoosh_light', { gain: 0.7, rate: 1.15 }); break;
    case 'strike': audio.cue('whoosh_heavy', { gain: 0.5, rate: 0.9 }); break;
    case 'thud': audio.cue('body_drop', { gain: 0.7 }); break;
    case 'wallHit': audio.cue('wall_hit'); break;
    case 'slam': audio.cue('boss_slam'); audio.duck(-4, 700); break;
    case 'shatter': audio.play('sfx_shoji', { rate: ev.kind === 'vase' ? 1.3 : 1 }); break;
    case 'shockwave': audio.play('sfx_gong', { rate: 0.7 }); audio.play('sfx_shoji', { rate: 0.8 }); break;
    case 'floor': markReached('floor', ev.floor); caption(`LEVEL ${levelOf(ev.floor)} · ${levelById(ev.floor)?.name || ev.name}`, 3000); break;
    case 'meilan': $('caption').hidden = true; audio.play('sfx_meilan'); break;
    case 'gourdToss': audio.cue('whoosh_heavy', { gain: 0.6, rate: 0.6 }); break;
    case 'heal': audio.play('sfx_wave_clear', { gain: 0.6 }); break;
    case 'boil': audio.play('sfx_gong', { gain: 0.5, rate: 1.6 }); break;
    case 'rafterCrash': audio.play('sfx_dropkick'); break;
    case 'scaffoldTip': audio.play('sfx_whoosh', { rate: 0.5 }); break;
    case 'scaffold': audio.play('sfx_shoji', { rate: 0.7 }); audio.play('sfx_kick', { rate: 0.6 }); break;
    case 'jab': audio.play('sfx_punch', { gain: 0.5, rate: 1.3 }); break;
    case 'twinStrike': audio.cue('parry'); audio.cue('kick_heavy'); break;
    case 'frenzy': audio.music(ev.bonus ? game.F.bgm : game.F.bossBgm); break;
    case 'phase2': audio.play('sfx_shoji', { rate: 0.6 }); audio.play('sfx_gong', { rate: 0.8 }); audio.music(game.F.phase2Bgm || 'bgm_frenzy'); break;
    case 'slashStart': audio.cue('whoosh_heavy', { gain: 0.6, rate: 0.5 }); break;
    // launch: the flying side kick gets sfx_kick_flying (225 ms whoosh lead-in); its impact is on the hit frame
    case 'jumpkick': whooshed = 'kick'; if (game.player.fly) audio.cue('flying'); else audio.cue('whoosh_kick', { gain: 0.75 }); break;
    case 'sweep': audio.cue('sweep_whoosh', { gain: 0.8 }); break;
    case 'note': audio.play('sfx_whoosh', { gain: 0.5, rate: ev.high ? 1.6 : 1.2 }); break;
    case 'bladeWarn': audio.play(ev.lane === 'high' ? 'sfx_blade_hi' : 'sfx_blade_lo'); break;
    case 'bladeLaunch': audio.cue('whoosh_heavy', { gain: 0.6, rate: ev.lane === 'high' ? 1.5 : 0.7 }); break;
    case 'bladeDodge': audio.play('sfx_whoosh', { gain: 0.4, rate: 1.8 }); break;
    case 'bladeHit': audio.cue('parry'); audio.play('sfx_dropkick'); break;
    case 'bossPhase': audio.play('sfx_gong', { gain: 0.6, rate: 1.1 }); slowMo(420); break;
    case 'counterWind': audio.play('sfx_boss_slam', { gain: 0.35, rate: 0.7 }); break;
    case 'counterStrike': audio.play('sfx_boss_slam', { gain: 0.75 }); break;
    case 'guardBreak': audio.play('sfx_gong', { gain: 0.7, rate: 1.4 }); break;
    case 'feint': audio.play('sfx_whoosh', { gain: 0.5, rate: 0.8 }); break;
    case 'duelPhase2': audio.play('sfx_gong', { rate: 0.8 }); break;
    case 'masterPhase2': audio.play('sfx_gong', { rate: 0.8 }); audio.music(game.F.phase2Bgm || 'bgm_frenzy'); break;
    case 'noteHit': audio.cue('parry'); audio.play('sfx_dropkick'); break;
    case 'chord': audio.play('sfx_gong', { gain: 0.8, rate: 0.6 }); break;
    case 'chordBreak': audio.play('sfx_shoji'); audio.play('sfx_gong', { rate: 1.2 }); break;
    case 'lanternHit': audio.cue('whoosh_heavy', { gain: 0.6, rate: 0.8 }); break;
    case 'lantern': audio.cue('stick_hit', { rate: 0.9 }); audio.play('sfx_kick', { rate: 0.7 }); break;
    case 'tooEarly': audio.cue('block', { gain: 0.6, rate: 0.75 }); break;
    case 'bossKO': audio.cue('ko_impact'); audio.cue('gong_ko', { delay: 0.05 }); audio.duck(-6, 2800); slowMo(900); break;
    case 'dead': lastDead = { score: game.score, combo: game.runStats?.maxCombo || 0 }; voiceHooks.trigger('player_ko', { gain: 0.6 }); {
      $('dead-msg').textContent = ev.checkpoint !== 'boss' ? 'Watch for the white flash, then strike.' : levelById(game.floor)?.tip || LEVELS[0].tip;
      const dBest = save.data.best?.[game.floor] || 0, dGr = save.data.bestGrade?.[game.floor];
      const dt = $('dead-target');
      if (dBest > 0 || dGr) { dt.textContent = `TARGET · BEST ${dBest.toLocaleString()}${dGr ? ' · ' + GRADE_LABEL[dGr] : ''}`; dt.hidden = false; }
      else dt.hidden = true;
      save.write(); // bank the gold picked up so far
      $('dead').hidden = false; enterCard(); audio.stopMusic(); audio.stinger(game.F.funk ? 'lose_funk' : 'lose'); break;
    }
    case 'clear': {
      if (ev.bonus) { showBonusEnd(ev); break; }
      clearLevel(save.data, ev.floor); save.data.lastRun = { ...ev.run }; delete save.data.lastRun.goldDropped;
      const award = awardClear(save.data.loot, ev.floor, ev.run.gold, ev.run.goldDropped); syncLoot(); showChest(ev, award);
      const L = levelById(ev.floor);
      const bd = computeRunScore({
        combatScore: ev.score, levelNum: L?.n || 1, timeSec: ev.time,
        gold: ev.run?.gold || 0, goldDropped: ev.run?.goldDropped || 0,
        damageTaken: ev.run?.damageTaken || 0, continues: ev.run?.continues || 0,
        maxCombo: ev.run?.maxCombo || 0,
      });
      const grade = computeGrade({ continues: ev.run?.continues || 0, damageTaken: ev.run?.damageTaken || 0 });
      recordGrade(save.data, ev.floor, grade);
      lastClearSeal = { title: 'LEVEL ' + (L?.n || 1) + ' CLEAR', level: 'level-' + (L?.n || 1), score: bd.total, combo: ev.run?.maxCombo || 0, time: fmtTime(ev.time), grade: sealGrade(grade, true), cleared: true, boss: L ? 'Boss down: ' + (LEVELS.find(q => q.id === ev.floor)?.boss || '') : '' };
      voiceHooks.trigger(grade === 'vermilion' ? 'rank_s' : 'level_clear', { gain: 0.7 });
      const best = Math.max(save.data.best[ev.floor] || 0, bd.total); save.data.best[ev.floor] = best; save.write();
      $('c-score').textContent = bd.total.toLocaleString(); $('c-clutch').textContent = ev.clutch;
      const s = Math.floor(ev.time); $('c-time').textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
      $('c-best').textContent = best.toLocaleString(); $('c-rude').hidden = !ev.rude;
      const gp = $('c-grade'); gp.textContent = GRADE_LABEL[grade]; gp.className = 'grade-pill ' + grade;
      $('c-combo').textContent = `BEST COMBO ${ev.run?.maxCombo || 0}`;
      $('c-breakdown').textContent = formatBreakdown(bd);
      lastClearEntry = { board: 'L' + (L?.n || 1), score: bd.total, timeSec: Math.max(3, Math.round(ev.time * 10) / 10), clutch: ev.clutch || 0, maxCombo: ev.run?.maxCombo || 0, grade };
      showClear(ev); audio.stopMusic(); if (!audio.stinger(game.F.funk ? 'win_funk' : 'win')) audio.play('sfx_wave_clear'); break;
    }
    case 'restart': markReached(ev.checkpoint === 'boss' ? 'boss' : 'floor', game.floor); hideCards(); syncBlessing(); audio.music(ev.checkpoint === 'boss' ? game.F.bossBgm : game.F.bgm, true); break;
  }
}

// ---------------------------------------------------------------- HUD (DOM; only touched on change)
const hudCache = {};
function setText(id, v) { if (hudCache[id] !== v) { hudCache[id] = v; $(id).textContent = v; } }
function updateHud() {
  const p = game.player;
  const pipKey = p.hp + '/' + p.maxHp;
  if (hudCache.pips !== pipKey) {
    hudCache.pips = pipKey;
    $('pips').innerHTML = Array.from({ length: p.maxHp }, (_, i) => `<i class="${i < p.hp ? '' : 'off'}"></i>`).join('');
  }
  chromeSync();
  setText('score', game.score.toLocaleString());
  setText('goldn', save.data.gold.toLocaleString());
  setText('mult', '×' + game.mult);
  setText('ccount', '· ' + game.clutchCount);
  $('clutch').classList.toggle('hot', game.mult > 1);
  const bi = game.bossInfo();
  const showBoss = !!bi && game.mode !== 'clear';
  if (hudCache.boss !== showBoss) { hudCache.boss = showBoss; $('bossbar').hidden = !showBoss; $('hud').classList.toggle('boss', showBoss); layout(); }
  if (showBoss) {
    setText('bname', bi.name);
    const w = Math.round(100 * bi.hp / bi.max) + '%'; if (hudCache.bw !== w) { hudCache.bw = w; $('bosshp').style.width = w; }
  }
}

// ---------------------------------------------------------------- loop
const STEP = 1000 / 60;
// Final-KO slow-mo: the sim runs at 0.35x for a beat of real time (the sim itself stays deterministic).
let slowMs = 0;
function slowMo(ms = 650) { slowMs = Math.max(slowMs, reduced ? ms * 0.5 : ms); }
let last = performance.now(), acc = 0, voiceI = 0, wasBanner = false, wasSlow = false;
function frame(t) {
  const dt = Math.min(100, t - last); last = t;
  const now = performance.now();
  const frozen = game.mode === 'play' && isBannerActive(renderer.judge, now);
  if (wasBanner && !frozen) { game.input.clear(); layout(); }
  wasBanner = frozen;
  if (!frozen) pad.tick(now); // still fingers on P / K commit their tap
  if (frozen) {
    acc = 0;
  } else if (!document.hidden && !stats.paused) {
    acc += slowMs > 0 ? dt * 0.35 : dt;
  }
  const prevSlow = slowMs > 0;
  stats.slow = prevSlow; slowMs = Math.max(0, slowMs - dt);
  if (wasSlow && slowMs === 0) layout();
  wasSlow = slowMs > 0;
  let n = 0;
  while (!frozen && acc >= STEP && n < 5) {
    game.step(); renderer.tickFx();
    for (const ev of game.drain()) onEvent(ev);
    if (game.mode === 'play' && isBannerActive(renderer.judge, performance.now())) { acc = 0; wasBanner = true; break; }
    const b = game.boss;
    if (b && b.state === 'taunt' && b.mouthFlap > 0.9 && game.frame % 5 === 0) audio.play('sfx_voice', { i: voiceI++ });
    const tw = game.twins && game.twins.find(t => t.state === 'taunt' && t.mouthFlap > 0.9);
    if (tw && game.frame % 5 === 0) audio.play('sfx_voice', { i: voiceI++ + 2 });
    const pi = game.pipa;
    if (pi && pi.state === 'taunt' && pi.mouthFlap > 0.9 && game.frame % 5 === 0) audio.play('sfx_voice', { i: voiceI++ + 4 });
    const ms = game.master;
    if (ms && ms.state === 'taunt' && ms.mouthFlap > 0.9 && game.frame % 5 === 0) audio.play('sfx_voice', { i: voiceI++ + 1 });
    acc -= STEP; n++; stats.steps++;
  }
  if (n === 5) acc = 0;
  const t0 = performance.now();
  renderer.draw(t / STEP);
  updateHud();
  const fm = stats.frameMs; fm.push(dt); if (fm.length > 120) fm.shift();
  stats.drawMs = performance.now() - t0;
  stats.fps = 1000 / (fm.reduce((a, b) => a + b, 0) / fm.length);
  requestAnimationFrame(frame);
}
addEventListener('pagehide', () => save.write());
document.addEventListener('visibilitychange', () => { if (document.hidden) save.write(); resetTouch(); if (document.hidden) game.input.releaseAll(); else relayout(); }); // audio: Audio.arm() handles suspend / resume

function renderLb(board, res, highlightTs = null) {
  $('lb-title').textContent = board === 'all' ? 'CAMPAIGN SCORES' : `LEVEL ${board.slice(1)} SCORES`;
  $('lb-mode').textContent = res.mode === 'global' ? 'GLOBAL' : 'LOCAL';
  const ol = $('lb-list'); ol.replaceChildren();
  if (!res.entries.length) { const li = document.createElement('li'); li.className = 'lb-empty'; li.textContent = 'No scores yet. Post yours above.'; ol.append(li); return; }
  res.entries.forEach((e, i) => { // DOM nodes + textContent only: a posted name is never parsed as HTML
    const li = document.createElement('li'); if (highlightTs && e.ts === highlightTs) li.className = 'me';
    const who = document.createElement('span'), sc = document.createElement('span');
    const sec = Math.floor(e.timeSec || 0);
    who.textContent = `#${i + 1} ${e.name}`; sc.textContent = `${Number(e.score).toLocaleString()} · ${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
    li.append(who, sc); ol.append(li);
  });
}
$('btn-lb-toggle').onclick = async () => {
  const open = $('lb-panel').hidden;
  $('lb-panel').hidden = !open; $('btn-lb-toggle').setAttribute('aria-expanded', String(open));
  if (open && lastClearEntry) {
    const res = await fetchLeaderboard(lastClearEntry.board, { key: lbKey, limit: 10 });
    renderLb(lastClearEntry.board, res);
  }
};
$('btn-lb-post').onclick = async () => {
  if (!lastClearEntry) return;
  const btn = $('btn-lb-post'); btn.disabled = true; btn.textContent = 'POSTING...';
  const name = normalizeName($('lb-name').value);
  $('lb-name').value = name;
  const res = await submitLeaderboard({ ...lastClearEntry, name }, { key: lbKey, limit: 10 });
  $('lb-panel').hidden = false; $('btn-lb-toggle').setAttribute('aria-expanded', 'true');
  renderLb(lastClearEntry.board, res, res.entry?.ts || null);
  btn.textContent = res.rank ? `#${res.rank} POSTED` : 'POSTED';
};

// ---- zero-friction feedback modal (title + clear screen; zero network on localhost/?qa=1)
let fbReturnFocus = null;
function openFeedback(triggerEl) {
  fbReturnFocus = triggerEl || null;
  const prof = loadProfile();
  if (prof?.handle && !$('fb-handle').value) $('fb-handle').value = prof.handle;
  $('fb-status').textContent = '';
  $('fb-status').classList.remove('err');
  $('fb-submit').disabled = false;
  $('feedback-modal').hidden = false;
  $('fb-liked').focus();
}
function closeFeedback() {
  $('feedback-modal').hidden = true;
  if (fbReturnFocus && typeof fbReturnFocus.focus === 'function') fbReturnFocus.focus();
}
$('btn-feedback').onclick = (e) => openFeedback(e.currentTarget);
$('btn-c-feedback').onclick = (e) => openFeedback(e.currentTarget);
$('fb-close').onclick = closeFeedback;
$('feedback-modal').addEventListener('click', (e) => { if (e.target === $('feedback-modal')) closeFeedback(); });
addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('feedback-modal').hidden) { e.preventDefault(); closeFeedback(); } });
$('fb-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const liked = $('fb-liked').value.trim();
  const improve = $('fb-improve').value.trim();
  const glitches = $('fb-glitches').value.trim();
  const handle = $('fb-handle').value.trim();
  const website = $('fb-website').value.trim();
  const st = $('fb-status');
  st.classList.remove('err');
  if (!liked && !improve && !glitches) {
    st.textContent = 'Please fill in at least one field before sending.';
    st.classList.add('err');
    return;
  }
  const btn = $('fb-submit');
  btn.disabled = true;
  if (QA || !isRemoteEnabled(location)) {
    st.textContent = 'Preview mode (local/QA): feedback validated locally — not sent to server.';
    $('fb-liked').value = ''; $('fb-improve').value = ''; $('fb-glitches').value = '';
    btn.disabled = false;
    return;
  }
  st.textContent = 'Sending...';
  try {
    const res = await fetch('/api/feedback', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ liked, improve, glitches, handle, website, game: 'fuchou', source: 'game', level: levelOf(game.floor) || 1 }),
    });
    const data = await res.json().catch(() => null);
    if (res.ok && data?.ok) {
      st.textContent = 'Thanks! Your feedback was sent.';
      $('fb-liked').value = ''; $('fb-improve').value = ''; $('fb-glitches').value = '';
    } else {
      st.textContent = data?.error || 'Could not send right now. Please try again shortly.';
      st.classList.add('err');
    }
  } catch {
    st.textContent = 'Offline — could not send feedback right now.';
    st.classList.add('err');
  } finally {
    btn.disabled = false;
  }
});


// ---- Vermilion Seal signature button (touch): fires the flying drop kick, same as P+K
$('btn-seal')?.addEventListener('pointerdown', (e) => {
  e.preventDefault(); e.stopPropagation(); audio.unlock();
  if (bannerFrozen()) return; // never skip or queue attacks during boss intro banner
  $('btn-seal').classList.add('on');
  if (game.mode === 'play') game.input.press('drop');
});
for (const t of ['pointerup', 'pointercancel', 'pointerleave']) $('btn-seal')?.addEventListener(t, () => $('btn-seal').classList.remove('on'));
// ---- shareable Vermilion Seal Run Card (clear + game over)
async function doShare(d, msgEl) {
  if (!d) return;
  audio.unlock();
  const r = await shareSealCard(d, renderer.chop);
  msgEl.textContent = r.saved && r.copied ? 'SAVED & COPIED!' : r.saved ? 'SAVED!' : r.copied ? 'COPIED!' : 'CARD READY';
  globalThis.__lastSealCard = r.canvas;
}
$('btn-seal-card')?.addEventListener('click', () => doShare(lastClearSeal, $('seal-msg')));
$('btn-dead-seal')?.addEventListener('click', () => {
  const L = levelById(game.floor), n = levelOf(game.floor);
  const d = { title: isBonusStage(game.floor) ? 'BONUS RUN' : 'LEVEL ' + n, level: 'level-' + n, score: lastDead?.score ?? game.score, combo: lastDead?.combo ?? 0, time: fmtTime((game.playFrames || 0) / 60), grade: 'C', cleared: false, boss: L && !isBonusStage(game.floor) ? (LEVELS.find(q => q.id === game.floor)?.boss || '') : '' };
  doShare(d, $('dead-seal-msg'));
});

layout();
requestAnimationFrame(frame);

if (QA) {
  globalThis.__rs = { game, renderer, audio, stats, slowMo, CFG, layout, relayout, caption, restart, press, release, resetTouch, stick, pad,
    warp(where) { if (game.mode === 'title') startGame(); game.warp(where); hideCards(); audio.music(game.inBoss() ? game.F.bossBgm : game.F.bgm, true); },
    pickFloor, showClear, toTitle, save, canPlay, buildSelector, buildGear, syncLoot, toggleGearPanel, toggleMusic,
    stepN(n) { for (let i = 0; i < n; i++) { game.step(); renderer.tickFx(); for (const ev of game.drain()) onEvent(ev); } renderer.draw(performance.now() / STEP); updateHud(); } };
}

// ---------------------------------------------------------------- Tesla phone controller (?tesla=1 hides the on-screen touch rings)
const TESLA = isTeslaMode(location.search);
if (TESLA) { document.body.classList.add('tesla'); $('touch').hidden = true; }
installRemotePad({
  press, release,
  isTitle: () => game.mode === 'title',
  startGame,
  togglePause: () => { if (game.mode === 'play') stats.paused = !stats.paused; },
  onActive: () => { if (TESLA) $('touch').hidden = true; },
  tesla: TESLA,
});
if (TESLA) installSoundPill(() => audio.state, () => audio.unlock());
