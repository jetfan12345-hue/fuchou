import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { SLOTS } from '../src/audio/audio.js';

const root = new URL('..', import.meta.url).pathname;
const walk = (d) => readdirSync(d).flatMap(f => { const p = join(d, f); return statSync(p).isDirectory() ? walk(p) : [p]; });

test('no per-frame shadowBlur or ctx.filter anywhere in src/', () => {
  for (const f of walk(join(root, 'src'))) assert.doesNotMatch(readFileSync(f, 'utf8'), /shadowBlur|ctx\.filter/, f);
});

test('devicePixelRatio is capped at 2', () => {
  assert.match(readFileSync(join(root, 'src/render/renderer.js'), 'utf8'), /Math\.min\(2, globalThis\.devicePixelRatio/);
});

test('style card locks the 5-value ink ladder, warm paper and vermilion-only accent', () => {
  const c = JSON.parse(readFileSync(join(root, 'style-card.json'), 'utf8'));
  assert.equal(c.ink_ladder.paper_liubai, '#F3EBD8');
  for (const k of ['clear_wash', 'pale_wash', 'heavy_ink', 'thick_ink', 'charred_ink']) assert.match(c.ink_ladder[k], /^#[0-9A-F]{6}$/);
  assert.equal(c.accent.vermilion, '#C5261A');
  assert.match(c.accent.rule, /ONLY/);
});

test('audio: required slots exist and every listed file is present + documented', () => {
  const required = ['bgm_menu', 'bgm_l1', 'bgm_b1', 'bgm_bonus', 'sfx_punch', 'sfx_kick', 'sfx_dropkick', 'sfx_clutch', 'sfx_gong', 'sfx_shoji', 'sfx_wok_deflect', 'sfx_boss_ko', 'sfx_rude'];
  for (const s of required) assert.ok(SLOTS[s], s);
  assert.equal(SLOTS.sfx_clutch.duckDb, -9); assert.equal(SLOTS.sfx_clutch.duckMs, 1600);
  const manifest = JSON.parse(readFileSync(join(root, 'assets/audio/manifest.json'), 'utf8'));
  const readme = readFileSync(join(root, 'assets/audio/README.md'), 'utf8');
  for (const [slot, s] of Object.entries(SLOTS)) {
    assert.ok(readme.includes(slot), `README documents ${slot}`);
    if (!s.file) continue;
    assert.ok(readme.includes(s.file), `README names ${s.file}`);
    if (manifest.files.includes(s.file)) assert.ok(existsSync(join(root, 'assets/audio', s.file)), s.file);
  }
  for (const f of readdirSync(join(root, 'assets/audio'))) assert.doesNotMatch(f, /\.wav$/i, 'OGG only');
});
