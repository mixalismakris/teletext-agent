/**
 * agent/sanitize.test.js
 *
 * Property: for ANY agent output, sanitizePage(...) passes checkPage(...).
 * Run with: node --test agent/sanitize.test.js
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import fc from 'fast-check';
import { sanitizePage, checkPage, offAirPage, COLOURS } from './sanitize.js';

const junkText = fc.oneof(
  fc.string({ unit: 'binary', maxLength: 120 }),          // any unicode, incl. lone surrogates
  fc.string({ unit: 'grapheme', maxLength: 60 }),         // emoji & combining sequences
  fc.constantFrom(
    '**BOLD** _x_ `code` # Heading', '- bullet item', '<b>html</b> <script>x</script>',
    'lowercase words here', 'café naïve ÉTÉ', '🔥🚀 EMOJI 👍🏽', '\u{1FB00}\u{1FB3B}\u{1FB3C}',
    '[link](http://x.y)', 'x'.repeat(500), '\n\t\r', '“SMART” — QUOTES…',
  ),
);

const junkColour = fc.oneof(
  fc.constantFrom(...COLOURS, 'RED', ' Blue ', 'orange', '#ff0000', 'grey', ''),
  fc.string({ maxLength: 8 }),
  fc.anything(),
);

const junkSegment = fc.oneof(
  fc.record({ text: junkText, fg: junkColour, bg: junkColour }, { requiredKeys: [] }),
  junkText,
  fc.anything(),
);

const junkRow = fc.oneof(
  fc.array(junkSegment, { maxLength: 12 }),
  fc.record({ segments: fc.array(junkSegment, { maxLength: 12 }) }),
  junkText,
  fc.anything(),
);

const junkOutput = fc.oneof(
  fc.record({ rows: fc.array(junkRow, { maxLength: 60 }) }),
  fc.array(junkRow, { maxLength: 60 }),
  fc.record({ page: fc.record({ rows: fc.array(junkRow, { maxLength: 60 }) }) }),
  fc.array(junkRow, { maxLength: 60 }).map((rows) => {
    try { return JSON.stringify({ rows }); } catch { return '{}'; }
  }),
  junkText,
  fc.anything(),
);

const junkPageNumber = fc.oneof(
  fc.constantFrom(200, 300, '200', 'P300', 'p200'),
  fc.anything(),
);

test('sanitizePage: any agent output becomes a valid page', () => {
  fc.assert(
    fc.property(junkOutput, junkPageNumber, (raw, pn) => {
      const page = sanitizePage(raw, pn);
      assert.deepStrictEqual(checkPage(page), []);
    }),
    { numRuns: 2000 },
  );
});

test('sanitizePage: hostile pageNumber objects do not throw (regression)', () => {
  const page = sanitizePage([], { toString: null });
  assert.equal(page.pageNumber, 'P000');
  assert.deepStrictEqual(checkPage(page), []);
});

test('sanitizePage: idempotent', () => {
  fc.assert(
    fc.property(junkOutput, (raw) => {
      const once = sanitizePage(raw, 200);
      assert.deepStrictEqual(sanitizePage(once, 200), once);
    }),
    { numRuns: 500 },
  );
});

test('sanitizePage: 60 lowercase emoji rows are cut to 23 clean rows', () => {
  const raw = {
    rows: Array.from({ length: 60 }, (_, i) => [
      { text: `row ${i} 🔥 with **markdown** and far too much text to fit`, fg: 'orange', bg: '#000' },
    ]),
  };
  const page = sanitizePage(raw, 200);
  assert.equal(page.rows.length, 23);
  assert.deepStrictEqual(page.rows[0], [
    { text: 'ROW 0  WITH MARKDOWN AND FAR TOO MUCH TE', fg: 'white', bg: 'black' },
  ]);
  assert.deepStrictEqual(checkPage(page), []);
});

test('sanitizePage: a valid page passes through unchanged', () => {
  const valid = {
    pageNumber: 'P200',
    rows: [
      [{ text: ' ASK ANYTHING'.padEnd(40), fg: 'black', bg: 'cyan' }],
      [],
      [{ text: ' WHY IS THE SKY BLUE?', fg: 'yellow', bg: 'black' }],
      [{ text: ' RAYLEIGH ', fg: 'cyan', bg: 'black' },
       { text: 'SCATTERING: BLUE LIGHT (450NM)', fg: 'white', bg: 'black' }],
      [{ text: '\u{1FB3B}'.repeat(40), fg: 'blue', bg: 'black' }],
      [{ text: ' 100 INDEX  300 LIVE', fg: 'green', bg: 'black' }],
    ],
  };
  assert.deepStrictEqual(checkPage(valid), []);
  assert.deepStrictEqual(sanitizePage(structuredClone(valid), 200), valid);
});

test('checkPage reports problems in human-readable form', () => {
  const problems = checkPage({
    pageNumber: 'P200',
    rows: [[{ text: 'hello 🔥', fg: 'orange', bg: 'black' }]],
  });
  assert.ok(problems.some((p) => p.includes('fg "orange"')));
  assert.ok(problems.some((p) => p.includes('U+0068')));      // lowercase h
  assert.ok(problems.some((p) => p.includes('U+1F525')));     // emoji
});

test('offAirPage is a valid page with the interruption message', () => {
  const page = offAirPage(300, 'TOO MANY VIEWERS - TRY LATER');
  assert.deepStrictEqual(checkPage(page), []);
  const text = page.rows.flat().map((s) => s.text).join('\n');
  assert.match(text, /SERVICE INTERRUPTION/);
  assert.match(text, /THE PAGE AGENT IS OFF AIR/);
});
