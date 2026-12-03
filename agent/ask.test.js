/**
 * agent/ask.test.js — page 200 answer layout: wrapping, fitting, fixed parts.
 * Run with: node --test agent/ask.test.js
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import fc from 'fast-check';
import { checkPage, sanitizePage } from './sanitize.js';
import {
  wrapWords, questionRows, bodyRowBudget, layoutBody, normaliseLines, pageRefs,
  buildAnswerPage, BODY_WIDTH, PAGE_ROWS,
} from './ask.js';

const rowText = (r) => r.map((s) => s.text).join('');
const texts = (page) => page.rows.map(rowText);

test('wrapWords: long line goes onto the next row at a word boundary', () => {
  const line = 'LIGHT SCATTERS OFF AIR MOLECULES AND BLUE AND VIOLET SCATTER MOST';
  const rows = wrapWords(line, 39);
  assert.deepStrictEqual(rows, [
    'LIGHT SCATTERS OFF AIR MOLECULES AND',
    'BLUE AND VIOLET SCATTER MOST',
  ]);
  // every word survives intact: "VIOLET" is never cut to "VIOL"
  assert.equal(rows.join(' '), line);
});

test('wrapWords: exact fit, short line, extra spaces', () => {
  assert.deepStrictEqual(wrapWords('A'.repeat(39), 39), ['A'.repeat(39)]);
  assert.deepStrictEqual(wrapWords('  HELLO    WORLD  ', 39), ['HELLO WORLD']);
  assert.deepStrictEqual(wrapWords('', 39), []);
});

test('wrapWords: only a single word longer than the row is split', () => {
  const rows = wrapWords('SEE ' + 'X'.repeat(50) + ' END', 39);
  assert.deepStrictEqual(rows, ['SEE', 'X'.repeat(39), 'X'.repeat(11) + ' END']);
});

test('property: wrapping never exceeds the width and never cuts a word that fits', () => {
  const word = fc.string({ unit: fc.constantFrom('A', 'B', 'Z', '1', '.'), minLength: 1, maxLength: 12 });
  fc.assert(fc.property(fc.array(word, { maxLength: 40 }), fc.integer({ min: 12, max: 40 }), (words, width) => {
    const rows = wrapWords(words.join(' '), width);
    for (const r of rows) assert.ok(r.length <= width);
    // words are whole and in order (all words are <= 12 <= width)
    assert.deepStrictEqual(rows.join(' ').split(' ').filter(Boolean), words);
  }), { numRuns: 500 });
});

test('layoutBody drops whole lines from the end when the budget runs out', () => {
  const lines = [
    { text: 'LINE ONE', colour: 'white' },
    { text: 'THIS SECOND LINE IS LONG ENOUGH THAT IT HAS TO WRAP ONTO TWO ROWS', colour: 'cyan' },
    { text: 'LINE THREE', colour: 'white' },
  ];
  const { rows, dropped } = layoutBody(lines, 2);
  assert.deepStrictEqual(rows.map(rowText), [' LINE ONE']);   // line 2 needs 2 rows: dropped whole
  assert.equal(dropped, 2);
  assert.equal(layoutBody(lines, 4).rows.length, 4);
  assert.equal(layoutBody(lines, 4).rows[1][0].fg, 'cyan');     // wrapped rows keep the colour
  assert.equal(layoutBody(lines, 4).rows[2][0].fg, 'cyan');
});

test('layoutBody: spacers are collapsed and never lead or trail', () => {
  const { rows } = layoutBody(normaliseLines({ lines: [
    { text: '' }, { text: 'A' }, { text: '' }, { text: '' }, { text: 'B' }, { text: '' },
  ] }), 10);
  assert.deepStrictEqual(rows.map(rowText), [' A', '', ' B']);
});

test('page references other than 100 and 300 are removed', () => {
  assert.deepStrictEqual(pageRefs('BACK 199'), [199]);
  assert.deepStrictEqual(pageRefs('SEE PAGE 300 FOR LIVE NEWS'), [300]);
  assert.deepStrictEqual(pageRefs('PRESS 100 FOR THE INDEX'), [100]);
  assert.deepStrictEqual(pageRefs('MORE ON P201'), [201]);
  assert.deepStrictEqual(pageRefs('EARTH TAKES 365 DAYS TO ORBIT'), []);
  const { rows } = layoutBody(normaliseLines([
    'RAYLEIGH SCATTERING', 'BACK 199', 'SEE PAGE 201 FOR MORE', 'SEE PAGE 300 FOR LIVE NEWS',
  ]), 10);
  assert.deepStrictEqual(rows.map(rowText), [' RAYLEIGH SCATTERING', ' SEE PAGE 300 FOR LIVE NEWS']);
});

test('normaliseLines: uppercase, colour fallback, junk tolerated', () => {
  assert.deepStrictEqual(normaliseLines({ lines: [
    { text: 'blue sky 🔥', colour: 'Cyan' }, { text: 'x', colour: 'black' }, { text: 'y', colour: 'orange' }, 7, null,
  ] }), [
    { text: 'BLUE SKY', colour: 'cyan' }, { text: 'X', colour: 'white' }, { text: 'Y', colour: 'white' },
    { text: '', colour: 'white' }, { text: '', colour: 'white' },
  ]);
  for (const junk of [null, 'text', 42, {}, { lines: 'no' }]) assert.deepStrictEqual(normaliseLines(junk), []);
});

test('question is wrapped to at most 3 rows; budget shrinks accordingly', () => {
  assert.deepStrictEqual(questionRows('why is the sky blue?'), [' ? WHY IS THE SKY BLUE?']);
  assert.equal(bodyRowBudget('why is the sky blue?'), PAGE_ROWS - 5 - 1);
  const long = questionRows('word '.repeat(60));
  assert.equal(long.length, 3);
  assert.ok(long[2].endsWith('...'));
  assert.ok(long.every((r) => r.length <= 40));
  assert.equal(bodyRowBudget('word '.repeat(60)), PAGE_ROWS - 5 - 3);
});

test('the live failure case: server title, no invented names, no cut words, no BACK 199', () => {
  const gemini = { lines: [
    { text: 'TELETEXT 1980', colour: 'yellow' },
    { text: 'SUNLIGHT HITS AIR MOLECULES. SHORT WAVELENGTHS LIKE BLUE AND VIOLET SCATTER MOST.', colour: 'white' },
    { text: 'BACK 199', colour: 'cyan' },
  ] };
  const page = buildAnswerPage('why is the sky blue', gemini);
  const t = texts(page);
  assert.equal(t[0], ' ASK ANYTHING'.padEnd(40));
  assert.equal(page.rows[0][0].fg, 'black');
  assert.equal(page.rows[0][0].bg, 'cyan');
  assert.equal(t[2], ' ? WHY IS THE SKY BLUE');
  assert.equal(page.rows[2][0].fg, 'yellow');
  assert.equal(t.at(-1), ' 100 INDEX  300 LIVE');
  assert.equal(page.rows.length, PAGE_ROWS);
  const all = t.join('\n');
  assert.match(all, /\bVIOLET\b/);
  assert.doesNotMatch(all, /BACK 199/);
  assert.deepStrictEqual(checkPage(page), []);
  assert.deepStrictEqual(sanitizePage(page, 200), page);
  // "TELETEXT 1980" is body text the model wrote; it can no longer replace the title bar
});

test('empty answer shows a fixed message, not a blank page', () => {
  assert.match(texts(buildAnswerPage('q', { lines: [] })).join('\n'), /THE AGENT HAD NO ANSWER/);
});

test('property: any model output and any question give a valid 23-row page', () => {
  const line = fc.oneof(
    fc.record({ text: fc.string({ unit: 'grapheme', maxLength: 200 }), colour: fc.string({ maxLength: 8 }) }),
    fc.string({ maxLength: 120 }),
    fc.anything(),
  );
  const raw = fc.oneof(fc.record({ lines: fc.array(line, { maxLength: 60 }) }), fc.array(line, { maxLength: 60 }), fc.anything());
  fc.assert(fc.property(fc.string({ unit: 'grapheme', maxLength: 200 }), raw, (q, r) => {
    const page = buildAnswerPage(q, r);
    assert.equal(page.rows.length, PAGE_ROWS);
    for (const row of page.rows) assert.ok([...rowText(row)].length <= 40, rowText(row));
    assert.deepStrictEqual(checkPage(page), []);
    assert.equal(texts(page)[0], ' ASK ANYTHING'.padEnd(40));
    assert.equal(texts(page).at(-1), ' 100 INDEX  300 LIVE');
  }), { numRuns: 500 });
});

test('body rows respect BODY_WIDTH plus the 1-column margin', () => {
  const page = buildAnswerPage('q', { lines: [{ text: 'WORD '.repeat(100), colour: 'white' }] });
  for (const t of texts(page).slice(4, -2)) assert.ok(t.length <= BODY_WIDTH + 1);
});
