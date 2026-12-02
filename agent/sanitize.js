/**
 * agent/sanitize.js — turn ANY page-agent output into a valid teletext page.
 *
 * Pure: no DOM, no network, safe in Node and the browser.
 * Output format matches renderer.js: { pageNumber, rows: [[{ text, fg, bg }]] }
 *
 * Rules enforced (see .kiro/steering/teletext-medium.md):
 *   - max 23 content rows (screen row 1 is the header)
 *   - max 40 characters per row, counted across all segments
 *   - only the 8 teletext colours (invalid -> fg white / bg black)
 *   - UPPERCASE, printable ASCII + sextants U+1FB00–U+1FB3B only
 *   - no markdown / HTML / emoji
 */

export const COLOURS = Object.freeze([
  'black', 'red', 'green', 'yellow', 'blue', 'magenta', 'cyan', 'white',
]);
const COLOUR_SET = new Set(COLOURS);

export const MAX_ROWS = 23;
export const MAX_COLS = 40;

// Printable ASCII that is still banned because it is markdown/HTML syntax.
const FORBIDDEN_ASCII = new Set(['*', '#', '`', '<', '>']);

// Common typographic characters an LLM likes to emit, mapped to ASCII.
const PUNCT_MAP = {
  '‘': "'", '’': "'", '‚': "'", '′': "'",
  '“': '"', '”': '"', '„': '"', '″': '"',
  '–': '-', '—': '-', '−': '-', '…': '...',
  '°': ' ', ' ': ' ', '×': 'X', '€': 'EUR',
  '£': 'GBP', '\t': ' ', '\n': ' ', '\r': ' ',
};

// Hard caps applied before any per-character work so hostile input stays cheap.
const MAX_RAW_TEXT = 400;
const MAX_RAW_ROWS = 200;
const MAX_RAW_SEGMENTS = 80;

/** True if a single code point is allowed on a teletext page. */
function isAllowedChar(ch) {
  const cp = ch.codePointAt(0);
  if (cp >= 0x20 && cp <= 0x7e) {
    return !FORBIDDEN_ASCII.has(ch) && !(cp >= 0x61 && cp <= 0x7a);
  }
  return cp >= 0x1fb00 && cp <= 0x1fb3b;
}

/** Strip markdown/HTML syntax that would otherwise survive as ASCII. */
function stripMarkup(text, isRowStart) {
  let t = text
    .replace(/<[^>]{0,80}>/g, '')                 // html tags
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')     // [link](url) / images
    .replace(/(\*\*|__|~~)/g, '');                 // bold / strike markers
  if (isRowStart) t = t.replace(/^\s*[-+]\s+/, ' '); // markdown list bullets
  return t;
}

/** Clean one piece of text: uppercase, ASCII-fold, filter to the charset. */
export function cleanText(value, isRowStart = false) {
  let text;
  if (typeof value === 'string') text = value;
  else if (typeof value === 'number' || typeof value === 'boolean') text = String(value);
  else return '';

  // Filtering can create new markup (e.g. "_<_" -> "__"), so repeat until
  // stable. Each pass only removes or shortens, so this converges quickly.
  text = text.slice(0, MAX_RAW_TEXT);
  for (let i = 0; i < 100; i++) {
    const next = cleanOnce(text, isRowStart);
    if (next === text) break;
    text = next;
  }
  return text;
}

function cleanOnce(input, isRowStart) {
  const text = stripMarkup(input, isRowStart).toUpperCase();
  let out = '';
  for (const raw of text) {
    if (isAllowedChar(raw)) { out += raw; continue; }
    if (PUNCT_MAP[raw] !== undefined) { out += PUNCT_MAP[raw]; continue; }
    // Fold accented Latin letters (É -> E); drop everything else (emoji etc).
    const folded = raw.normalize('NFKD').replace(/[̀-ͯ]/g, '').toUpperCase();
    for (const ch of folded) if (isAllowedChar(ch)) out += ch;
  }
  return out;
}

function colour(value, fallback) {
  if (typeof value !== 'string') return fallback;
  const v = value.trim().toLowerCase();
  return COLOUR_SET.has(v) ? v : fallback;
}

/** Accept a row as: array of segments, {segments:[...]}, a string, or a segment. */
function rowToSegments(row) {
  if (Array.isArray(row)) return row;
  if (typeof row === 'string' || typeof row === 'number') return [{ text: String(row) }];
  if (row && typeof row === 'object') {
    if (Array.isArray(row.segments)) return row.segments;
    if ('text' in row) return [row];
  }
  return [];
}

function sanitizeRow(row) {
  const segments = rowToSegments(row).slice(0, MAX_RAW_SEGMENTS);
  const out = [];
  let used = 0;
  for (const seg of segments) {
    if (used >= MAX_COLS) break;
    const obj = typeof seg === 'string' ? { text: seg } : seg;
    if (!obj || typeof obj !== 'object') continue;
    const chars = Array.from(cleanText(obj.text, out.length === 0)).slice(0, MAX_COLS - used);
    const text = chars.join('');
    used += chars.length;
    out.push({ text, fg: colour(obj.fg, 'white'), bg: colour(obj.bg, 'black') });
  }
  return out;
}

/** Normalise 200, '200', 'P200' -> 'P200'. Anything else -> 'P000'. */
export function normalisePageNumber(pageNumber) {
  // Only strings and numbers: String() on arbitrary objects can throw.
  if (typeof pageNumber !== 'string' && typeof pageNumber !== 'number') return 'P000';
  const m = /^P?(\d{3})$/i.exec(String(pageNumber).trim());
  return m ? `P${m[1]}` : 'P000';
}

function extractRows(raw) {
  let data = raw;
  if (typeof data === 'string') {
    // Tolerate ```json fences around otherwise valid JSON.
    const unfenced = data.replace(/^\s*```(?:json)?\s*|\s*```\s*$/gi, '');
    try { data = JSON.parse(unfenced); }
    catch { return data.split(/\r?\n/).slice(0, MAX_RAW_ROWS); } // free prose -> one row per line
  }
  if (Array.isArray(data)) return data.slice(0, MAX_RAW_ROWS);
  if (data && typeof data === 'object') {
    if (Array.isArray(data.rows)) return data.rows.slice(0, MAX_RAW_ROWS);
    if (data.page && typeof data.page === 'object' && Array.isArray(data.page.rows)) {
      return data.page.rows.slice(0, MAX_RAW_ROWS);
    }
  }
  return [];
}

/**
 * Turn any agent output into a valid page. Never throws.
 * @param {unknown} raw - parsed JSON, a JSON string, prose, or junk
 * @param {number|string} pageNumber - 200, '200' or 'P200'
 */
export function sanitizePage(raw, pageNumber) {
  const pn = normalisePageNumber(pageNumber);
  try {
    const rows = [];
    for (const row of extractRows(raw)) {
      if (rows.length >= MAX_ROWS) break;
      try { rows.push(sanitizeRow(row)); } catch { rows.push([]); }
    }
    return { pageNumber: pn, rows };
  } catch {
    return { pageNumber: pn, rows: [] };
  }
}

/**
 * List every way a page breaks the medium. Empty array = valid.
 * @param {unknown} page
 * @returns {string[]}
 */
export function checkPage(page) {
  const problems = [];
  if (!page || typeof page !== 'object') return ['page is not an object'];
  if (typeof page.pageNumber !== 'string' || !/^P\d{3}$/.test(page.pageNumber)) {
    problems.push(`pageNumber ${JSON.stringify(page.pageNumber)} is not of the form P123`);
  }
  if (!Array.isArray(page.rows)) return [...problems, 'rows is not an array'];
  if (page.rows.length > MAX_ROWS) {
    problems.push(`${page.rows.length} content rows (max ${MAX_ROWS})`);
  }
  page.rows.forEach((row, r) => {
    const where = `row ${r + 2}`; // screen row (row 1 is the header)
    if (!Array.isArray(row)) { problems.push(`${where} is not an array of segments`); return; }
    let width = 0;
    row.forEach((seg, s) => {
      const at = `${where} segment ${s + 1}`;
      if (!seg || typeof seg !== 'object') { problems.push(`${at} is not an object`); return; }
      if (typeof seg.text !== 'string') { problems.push(`${at} text is not a string`); return; }
      if (!COLOUR_SET.has(seg.fg)) problems.push(`${at} fg ${JSON.stringify(seg.fg)} is not a teletext colour`);
      if (!COLOUR_SET.has(seg.bg)) problems.push(`${at} bg ${JSON.stringify(seg.bg)} is not a teletext colour`);
      let badCount = 0;
      const bad = new Set();
      for (const ch of seg.text) {
        width++;
        if (!isAllowedChar(ch)) { badCount++; bad.add(ch); }
      }
      if (badCount > 0) {
        const shown = [...bad].slice(0, 8).map((ch) => {
          const cp = ch.codePointAt(0).toString(16).toUpperCase().padStart(4, '0');
          return `U+${cp} ${JSON.stringify(ch)}`;
        });
        if (bad.size > 8) shown.push(`+${bad.size - 8} more`);
        problems.push(`${at} has ${badCount} forbidden character${badCount > 1 ? 's' : ''}: ${shown.join(', ')}`);
      }
    });
    if (width > MAX_COLS) problems.push(`${where} is ${width} characters wide (max ${MAX_COLS})`);
  });
  return problems;
}

/** The in-medium page shown whenever the agent cannot produce a page. */
export function offAirPage(pageNumber, reason = 'PLEASE TRY AGAIN LATER') {
  const bar = '\u{1FB3B}'.repeat(40);
  const centre = (t) => {
    const pad = Math.max(0, Math.floor((40 - t.length) / 2));
    return (' '.repeat(pad) + t).padEnd(40, ' ');
  };
  return sanitizePage({
    rows: [
      [{ text: bar, fg: 'red', bg: 'black' }],
      [],
      [{ text: centre('SERVICE INTERRUPTION'), fg: 'yellow', bg: 'red' }],
      [],
      [{ text: centre('THE PAGE AGENT IS OFF AIR'), fg: 'white', bg: 'black' }],
      [],
      [{ text: centre(String(reason)), fg: 'cyan', bg: 'black' }],
      [],
      [{ text: bar, fg: 'red', bg: 'black' }],
      [],
      [{ text: centre('PRESS 100 FOR THE INDEX'), fg: 'green', bg: 'black' }],
    ],
  }, pageNumber);
}
