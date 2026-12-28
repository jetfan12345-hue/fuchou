import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

// Don, Dec 12 2026: "I don't want Chinese characters on the screen. Just the sound effects."
const CJK = /[\u3400-\u9fff\uf900-\ufaff\u3000-\u303f\uff00-\uffef]/;
const root = fileURLToPath(new URL('../', import.meta.url));
const walk = (d) => readdirSync(d).flatMap(n => { const p = join(d, n); return statSync(p).isDirectory() ? walk(p) : p.endsWith('.js') ? [p] : []; });

test('no Chinese / CJK characters anywhere in index.html, style.css or src/ (comments included)', () => {
  const files = [join(root, 'index.html'), join(root, 'style.css'), ...walk(join(root, 'src'))];
  const hits = [];
  for (const f of files) readFileSync(f, 'utf8').split('\n').forEach((l, i) => { if (CJK.test(l)) hits.push(f.slice(root.length) + ':' + (i + 1) + ': ' + l.trim()); });
  assert.deepEqual(hits, []);
});
