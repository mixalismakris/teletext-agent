/**
 * renderer.test.js
 *
 * Property-based tests for expandPage (Properties 2 and 4).
 *
 * Validates: Requirements 2.4, 2.5, 3.4, 3.5, 6.2
 *
 * Run with: node --test renderer.test.js
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import fc from 'fast-check';
import { expandPage } from './renderer.js';

const VALID = new Set([
  'black', 'red', 'green', 'yellow', 'blue', 'magenta', 'cyan', 'white',
]);

// A colour-like string (mix of valid and invalid)
const arbColourStr = fc.oneof(
  fc.constantFrom('black', 'red', 'green', 'yellow', 'blue', 'magenta', 'cyan', 'white'),
  fc.string({ minLength: 0, maxLength: 10 }),
);

// A segment
const arbSegment = fc.record({
  text: fc.string({ minLength: 0, maxLength: 20 }),
  fg: fc.option(arbColourStr, { nil: undefined }),
  bg: fc.option(arbColourStr, { nil: undefined }),
});

// A row (array of segments)
const arbRow = fc.array(arbSegment, { minLength: 0, maxLength: 10 });

// A page data object
const arbPageData = fc.record({
  rows: fc.array(arbRow, { minLength: 0, maxLength: 30 }),
  pageNumber: fc.option(fc.string(), { nil: undefined }),
});

test('expandPage: dimensions and colour invariant', () => {
  fc.assert(
    fc.property(arbPageData, (pageData) => {
      const result = expandPage(pageData);

      // Property 2: always exactly 24 rows
      assert.strictEqual(result.length, 24, 'must have 24 rows');

      for (const row of result) {
        // Property 4: each row is exactly 40 cells
        assert.strictEqual(row.length, 40, 'each row must have 40 cells');

        for (const cell of row) {
          // Every fg and bg must be a valid teletext colour
          assert.ok(VALID.has(cell.fg), `invalid fg: ${cell.fg}`);
          assert.ok(VALID.has(cell.bg), `invalid bg: ${cell.bg}`);
        }
      }
    }),
    { numRuns: 200 },
  );
});
