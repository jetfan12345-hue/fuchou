import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { BOSS_TELLS } from '../src/sim/tells.js';
import { BossBarks, tellCueSfx } from '../src/audio/bossBarks.js';
import { newGame, run } from './helpers.js';

const root = new URL('../', import.meta.url);
const manifest = JSON.parse(readFileSync(new URL('assets/audio/voice/manifest.json', root)));

function assertSfx(key, where) {
  assert.ok(Object.hasOwn(manifest.shared_sfx, key), where + ': missing shared SFX key ' + key);
  const c = manifest.shared_sfx[key];
  for (const f of [c.file, c.mp3]) assert.ok(f && existsSync(new URL(f, root)), where + ': missing audio file ' + f);
}

test('every boss SFX key used in code exists in the voice manifest', () => {
  let calls = 0;
  for (const f of readdirSync(new URL('src/', root), { recursive: true })) {
    if (!f.endsWith('.js')) continue;
    const src = readFileSync(new URL('src/' + f, root), 'utf8');
    for (const m of src.matchAll(/\.sfx\s*\(\s*([^,;]+?)\s*(?=,|\)\s*[;.]|\)\s*$)/gm)) {
      calls++;
      const arg = m[1].trim();
      const lit = arg.match(/^(['"])(.*)\1$/);
      if (lit) { assertSfx(lit[2], f); continue; }
      assert.equal(arg, 'tellCueSfx(ev.cue)', f + ': dynamic SFX call needs manifest coverage: ' + m[0]);
      for (const [boss, def] of Object.entries(BOSS_TELLS)) {
        assertSfx(tellCueSfx(def.cue), boss);
        if (def.fake) assertSfx(tellCueSfx(def.fake), boss + ' fake-out');
      }
    }
    for (const m of src.matchAll(/shared_sfx\s*(?:\?\.|\.)\s*([A-Za-z_]\w*)/g)) assertSfx(m[1], f);
    for (const m of src.matchAll(/shared_sfx\s*(?:\?\.)?\[\s*['"]([^'"]+)['"]\s*\]/g)) assertSfx(m[1], f);
  }
const all = readdirSync(new URL('src/', root), { recursive: true }).filter(f => f.endsWith('.js'))
    .reduce((n, f) => n + [...readFileSync(new URL('src/' + f, root), 'utf8').matchAll(/\.sfx\s*\(/g)].length, 0);
  assert.equal(calls, all, 'every SFX call was checked');
  assert.ok(calls > 0, 'found boss SFX calls');

  for (const [boss, b] of Object.entries(manifest.bosses)) {
    for (const event of ['tell', 'hit', 'dizzy']) for (const c of b[event] || []) {
      for (const a of c.accents || []) assertSfx(a, boss + ' ' + event);
    }
    if (b.suggested_tell_sfx) {
      assert.ok(Object.values(manifest.shared_sfx).some(c => c.file.endsWith('/' + b.suggested_tell_sfx)), boss + ': suggested tell SFX');
    }
  }
});

test('every boss tell cue, including fake-outs, resolves through the game event handler', () => {
  const main = readFileSync(new URL('src/main.js', root), 'utf8');
  const line = main.split('\n').find(l => l.includes("case 'tellCue':"));
  assert.ok(line, 'tellCue handler exists');
  const barks = new BossBarks({ ctx: null, canOgg: () => true }, null);
  barks.setManifest(manifest);
  const seen = [];
  barks.load = () => Promise.resolve(null);
  const spy = { sfx(key, boss, gain) {
    const result = barks.sfx(key, boss, gain);
    assert.notEqual(result, 'no-clip', boss + ': ' + key);
    seen.push({ key, boss });
  } };
  const handle = new Function('bossBarks', 'tellCueSfx', 'ev', "switch (ev.type) { " + line + " }");
  const floors = [1, 2, 3, 5, 6, 7, 8, 9, 10, 11, 12, 13];
  for (const floor of floors) {
    const g = newGame({ floor }); g.restart('boss'); run(g, 200);
    const key = g.tellBossKey(), def = BOSS_TELLS[key];
    g.drain();
    g.startSig(key, def, g.tellActors()[0]);
    while (g.sig.active && g.sig.actor.state === 'sigTell') g.updateTells();
    const cues = g.drain().filter(e => e.type === 'tellCue');
    assert.equal(cues.length, def.fake ? 2 : 1, key);
    for (const ev of cues) {
      const n = seen.length;
      handle(spy, tellCueSfx, ev);
      assert.equal(seen.length, n + 1);
      assertSfx(seen[n].key, key);
      assert.equal(seen[n].key, def.cue === 'wink' ? 'wink_glint' : def.cue);
    }
  }
});
