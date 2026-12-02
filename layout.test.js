/**
 * layout.test.js — grid fitting. Run with: node --test layout.test.js
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import fc from 'fast-check';
import { fitFontSize, MIN_FONT_PX } from './layout.js';

// Unscii 16 at 16px: cell 8x16 px, grid 40x24 cells = 320x384 px.
const at16 = { gridW: 320, gridH: 384, baseFont: 16 };

test('1366x768 and 1920x1080 are height-limited and fit with a margin', () => {
  for (const [w, h] of [[1366, 768], [1920, 1080]]) {
    const fs = fitFontSize({ viewportW: w, viewportH: h, ...at16 });
    const gridW = 20 * fs, gridH = 24 * fs;
    assert.ok(gridH < h && gridW < w, `${w}x${h} -> ${fs}px`);
    assert.ok(h - gridH >= 2 * Math.round(h * 0.03) - 1, 'keeps a margin');
    assert.ok(gridH > h * 0.85, 'fills most of the height');
  }
  assert.equal(fitFontSize({ viewportW: 1366, viewportH: 768, ...at16 }), 30);
  assert.equal(fitFontSize({ viewportW: 1920, viewportH: 1080, ...at16 }), 42);
});

test('property: always even, never overflows, never below the minimum', () => {
  fc.assert(fc.property(
    fc.integer({ min: 1, max: 8000 }), fc.integer({ min: 1, max: 8000 }),
    (w, h) => {
      const fs = fitFontSize({ viewportW: w, viewportH: h, ...at16 });
      assert.equal(fs % 2, 0);
      assert.ok(fs >= MIN_FONT_PX);
      if (fs > MIN_FONT_PX) {
        assert.ok(20 * fs <= w && 24 * fs <= h, `${w}x${h} -> ${fs}`);
      }
    },
  ), { numRuns: 1000 });
});

test('bad measurements fall back to the base size', () => {
  assert.equal(fitFontSize({ viewportW: 1000, viewportH: 800, gridW: 0, gridH: 384, baseFont: 16 }), 16);
  assert.equal(fitFontSize({ viewportW: NaN, viewportH: 800, ...at16 }), 16);
});

test('property: on any devicePixelRatio, cells are whole device pixels', () => {
  fc.assert(fc.property(
    fc.integer({ min: 200, max: 8000 }), fc.integer({ min: 200, max: 8000 }),
    fc.constantFrom(1, 1.25, 1.5, 1.6666666269302368, 2, 2.5, 3),
    (w, h, dpr) => {
      const fs = fitFontSize({ viewportW: w, viewportH: h, ...at16, dpr });
      const device = fs * dpr;
      assert.ok(Math.abs(device - Math.round(device)) < 1e-6, `${fs}px @${dpr}`);
      assert.equal(Math.round(device) % 2, 0, 'even -> half-width cells are whole too');
      if (fs > MIN_FONT_PX + 2) assert.ok(20 * fs <= w && 24 * fs <= h);
    },
  ), { numRuns: 1000 });
});
