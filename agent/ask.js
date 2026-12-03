/**
 * agent/ask.js — deterministic layout for page 200 "ASK ANYTHING" answers.
 *
 * Pure: no network, no DOM. The server builds the title bar, the question
 * and the footer; the model only supplies body lines ({ text, colour }).
 * Body lines are word-wrapped (never cut mid-word) and whole lines are
 * dropped from the end when they do not fit.
 */

import { cleanText } from './sanitize.js';

export const PAGE_ROWS = 23;        // content rows (screen row 1 is the header)
export const BODY_WIDTH = 39;       // 1-column left margin + 39 characters
export const MAX_QUESTION_ROWS = 3;
export const BODY_COLOURS = Object.freeze(['white', 'yellow', 'cyan', 'green', 'magenta', 'red', 'blue']);
export const ALLOWED_PAGE_REFS = Object.freeze([100, 300]);

// Fixed rows: title, blank, <question>, blank, <body>, blank, footer.
const FIXED_ROWS = 5;

/**
 * Greedy word wrap. Words never break across rows, except a single word
 * longer than the whole width, which is the only thing that cannot fit any
 * other way (split into width-sized pieces).
 */
export function wrapWords(text, width = BODY_WIDTH) {
  const words = String(text).split(' ').filter(Boolean);
  const rows = [];
  let row = '';
  for (let word of words) {
    while (word.length > width) {              // only for monster tokens
      if (row) { rows.push(row); row = ''; }
      rows.push(word.slice(0, width));
      word = word.slice(width);
    }
    if (!word) continue;
    if (!row) row = word;
    else if (row.length + 1 + word.length <= width) row += ' ' + word;
    else { rows.push(row); row = word; }
  }
  if (row) rows.push(row);
  return rows;
}

/** The question, wrapped to at most MAX_QUESTION_ROWS rows of 40 columns. */
export function questionRows(question) {
  const q = cleanText(question).replace(/\s+/g, ' ').trim();
  const wrapped = wrapWords(q, 37).map((r, i) => (i === 0 ? ' ? ' : '   ') + r);
  if (wrapped.length <= MAX_QUESTION_ROWS) return wrapped;
  const kept = wrapped.slice(0, MAX_QUESTION_ROWS);
  // Mark the cut without breaking a word: drop words until '...' fits.
  let last = kept[MAX_QUESTION_ROWS - 1];
  while (last.length + 3 > 40 && last.includes(' ', 3)) last = last.slice(0, last.lastIndexOf(' '));
  kept[MAX_QUESTION_ROWS - 1] = last + '...';
  return kept;
}

/** How many body rows are left once the fixed parts and the question are placed. */
export function bodyRowBudget(question) {
  return PAGE_ROWS - FIXED_ROWS - questionRows(question).length;
}

// "PAGE 199", "P199", "SEE 199", "PRESS 150", "GO TO 400", or a bare "BACK 199".
// Deliberately narrow so ordinary numbers ("ON 365 DAYS") are not mistaken for pages.
const PAGE_REF = /\b(?:PAGES?|PRESS|SEE|GO\s+TO|TURN\s+TO)\s+P?(\d{3})\b|\bP(\d{3})\b|^\s*(?:BACK|NEXT|MORE|INDEX|MENU)\s*[:\-]?\s*P?(\d{3})\s*$/g;

/** Page numbers a line refers to (e.g. "BACK 199" -> [199]). */
export function pageRefs(text) {
  const refs = [];
  for (const m of String(text).matchAll(PAGE_REF)) refs.push(Number(m[1] ?? m[2] ?? m[3]));
  return refs;
}

/** Normalise whatever the model returned into [{ text, colour }]. */
export function normaliseLines(raw) {
  let data = raw;
  if (data && typeof data === 'object' && !Array.isArray(data)) data = data.lines ?? data.body ?? [];
  if (!Array.isArray(data)) return [];
  return data.slice(0, 200).map((item) => {
    const obj = typeof item === 'string' ? { text: item } : (item && typeof item === 'object' ? item : {});
    const text = cleanText(obj.text).replace(/\s+/g, ' ').trim();
    const c = typeof obj.colour === 'string' ? obj.colour : obj.color ?? obj.fg;
    const colour = typeof c === 'string' && BODY_COLOURS.includes(c.trim().toLowerCase())
      ? c.trim().toLowerCase()
      : 'white';
    return { text, colour };
  });
}

/**
 * Turn body lines into at most `budget` rows. Lines that reference pages
 * other than 100/300 are dropped; blank lines are kept as single spacers;
 * the first line that does not fit (and everything after it) is dropped.
 */
export function layoutBody(lines, budget) {
  const rows = [];
  let dropped = 0;
  const clean = lines.filter((l) => pageRefs(l.text).every((n) => ALLOWED_PAGE_REFS.includes(n)));
  for (let i = 0; i < clean.length; i++) {
    const { text, colour } = clean[i];
    if (!text) {                                   // spacer: never two in a row, never first
      if (rows.length && rows.at(-1).length) rows.push([]);
      continue;
    }
    const wrapped = wrapWords(text);
    if (rows.length + wrapped.length > budget) { dropped = clean.length - i; break; }
    for (const r of wrapped) rows.push([{ text: ' ' + r, fg: colour, bg: 'black' }]);
  }
  while (rows.length && !rows.at(-1).length) rows.pop(); // no trailing spacer
  while (rows.length > budget) rows.pop();               // a spacer could overflow by one
  return { rows, dropped };
}

/**
 * The whole page 200 answer.
 * @param {string} question - what the viewer asked
 * @param {unknown} raw - the model's JSON (any shape; normalised here)
 */
export function buildAnswerPage(question, raw) {
  const qRows = questionRows(question);
  const budget = PAGE_ROWS - FIXED_ROWS - qRows.length;
  let { rows: body } = layoutBody(normaliseLines(raw), budget);
  if (body.length === 0) body = [[{ text: ' THE AGENT HAD NO ANSWER FOR THIS', fg: 'red', bg: 'black' }]];

  const rows = [
    [{ text: ' ASK ANYTHING'.padEnd(40), fg: 'black', bg: 'cyan' }],
    [],
    ...qRows.map((t) => [{ text: t, fg: 'yellow', bg: 'black' }]),
    [],
    ...body,
  ];
  while (rows.length < PAGE_ROWS - 2) rows.push([]);   // footer sits on the last rows
  rows.push([]);
  rows.push([
    { text: ' 100 INDEX  ', fg: 'green', bg: 'black' },
    { text: '300 LIVE', fg: 'yellow', bg: 'black' },
  ]);
  return { pageNumber: 'P200', rows };
}
