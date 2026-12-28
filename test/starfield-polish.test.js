import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  BANNER_MS, BANNER_LOCK_MS, createJudgeFx, startBanner, isBannerActive, canSkipBanner, skipBanner, hitBanner
} from '../src/render/judgeFx.js';
import { sealGrade, fmtTime, shareBlurb, shareSealCard } from '../src/sealCard.js';

test('boss banner: locked for BANNER_LOCK_MS, skippable after lock, expires after BANNER_MS', () => {
  const J = createJudgeFx(false);
  startBanner(J, 1, 1000);
  assert.equal(isBannerActive(J, 1000), true);
  assert.equal(canSkipBanner(J, 1500), false);
  assert.equal(skipBanner(J, 1500), false, 'cannot skip before lock expires');
  assert.equal(isBannerActive(J, 1500), true);
  assert.equal(canSkipBanner(J, 1000 + BANNER_LOCK_MS), true);
  assert.equal(skipBanner(J, 1000 + BANNER_LOCK_MS), true, 'skips once lock expires');
  assert.equal(isBannerActive(J, 1000 + BANNER_LOCK_MS), false);

  startBanner(J, 1, 5000);
  assert.equal(isBannerActive(J, 5000 + BANNER_MS - 1), true);
  assert.equal(isBannerActive(J, 5000 + BANNER_MS), false);
});

test('boss banner: hitBanner only matches the banner band', () => {
  const J = createJudgeFx(false);
  startBanner(J, 1, 0);
  const r = { cssH: 390 }; // cy = 156, band = [88..224]
  assert.equal(hitBanner(J, r, 156), true);
  assert.equal(hitBanner(J, r, 10), false);
  assert.equal(hitBanner(J, r, 340), false);
});

test('touch UI and captions contain zero emoji-capable arrow/triangle codepoints', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const touchBlock = html.slice(html.indexOf('<div id="touch"'), html.indexOf('<div id="sab"'));
  const touchHelp = html.match(/<p class="keys touch-only">[^<]*.*<\/p>/)?.[0] || '';
  const jfx = readFileSync(new URL('../src/render/judgeFx.js', import.meta.url), 'utf8');
  const emojiCapable = /[\u2190-\u21ff\u25b6\u25c0\u25b2\u25bc\u2600-\u27bf\u2b00-\u2bff]/u;
  assert.equal(emojiCapable.test(touchBlock), false, 'touch controls block has emoji-capable glyph: ' + touchBlock);
  assert.equal(emojiCapable.test(touchHelp), false, 'touch help text has emoji-capable glyph: ' + touchHelp);
  assert.equal(emojiCapable.test(jfx), false, 'judgeFx.js has emoji-capable glyph');
});

test('shareSealCard calls navigator.clipboard.writeText synchronously before canvas.toBlob resolves', async () => {
  const order = [];
  const prevDoc = globalThis.document;
  const prevNav = globalThis.navigator;
  const prevURL = globalThis.URL;
  try {
    const fakeCtx = new Proxy({}, { get: () => () => {} });
    globalThis.document = {
      createElement(tag) {
        if (tag === 'canvas') {
          return {
            width: 0, height: 0,
            getContext: () => fakeCtx,
            toBlob(cb) {
              order.push('toBlob:start');
              setTimeout(() => { order.push('toBlob:done'); cb(new Blob(['png'])); }, 5);
            },
          };
        }
        return { style: {}, setAttribute() {}, click() { order.push('download:click'); }, remove() {} };
      },
      body: { appendChild() {} },
    };
    Object.defineProperty(globalThis, 'navigator', {
      configurable: true,
      value: { clipboard: { writeText(txt) { order.push('clipboard:writeText'); return Promise.resolve(txt); } } },
    });
    const res = await shareSealCard({ title: 'LEVEL 1 CLEAR', level: 'level-1', score: 12345, combo: 15, time: '0:42', grade: sealGrade('vermilion'), cleared: true });
    assert.equal(res.saved, true);
    assert.equal(res.copied, true);
    assert.equal(order[0], 'clipboard:writeText', 'writeText must run synchronously before toBlob: ' + order.join(','));
    assert.ok(shareBlurb({ title: 'LEVEL 1 CLEAR', score: 1000, combo: 5, time: fmtTime(42), grade: 'S' }).includes('0:42'));
  } finally {
    globalThis.document = prevDoc;
    Object.defineProperty(globalThis, 'navigator', { configurable: true, value: prevNav });
    globalThis.URL = prevURL;
  }
});
