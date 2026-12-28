import test from 'node:test';
import assert from 'node:assert/strict';
import { drawEntity } from '../src/render/fighters.js';
import { ITEM_DEFS } from '../src/loot.js';
import { newGame } from './helpers.js';

// A canvas stand-in: every method is a no-op, every property can be set. Drawing must never throw.
const ctx = () => new Proxy({}, { get: (t, k) => (k in t ? t[k] : () => ({ addColorStop() {} })), set: (t, k, v) => { t[k] = v; return true; } });

test('the hero draws with every boss trophy equipped, in normal and mono modes (L8 bronze bell crashed the renderer)', () => {
  const g = newGame({ floor: 1 }), p = g.player;
  const trophies = [...new Set(Object.values(ITEM_DEFS).filter(it => it.slot === 'trophy').map(it => it.look || it.trophy || it.id))];
  assert.ok(trophies.length >= 8);
  for (const it of Object.values(ITEM_DEFS).filter(d => d.slot === 'trophy')) {
    for (const look of [it.look, it.trophy, it.id.replace(/^trophy_/, '').replace(/_\d+$/, '')].filter(Boolean)) {
      p.gear = { sash: 3, headband: 3, wraps: 3, trophy: look };
      for (const mode of ['normal', 'mono']) assert.doesNotThrow(() => drawEntity(ctx(), 'hero', p, 100, mode), it.id + ' ' + look + ' ' + mode);
    }
  }
});
