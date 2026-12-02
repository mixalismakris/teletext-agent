/**
 * router.js — pure routing module for the teletext renderer.
 * No DOM access. Safe to import in Node.js test environments.
 */

// Page 100 is a static file so the page linter (scripts/lint-pages.js and the
// Kiro on-save hook) checks it. A JSON module import keeps this file pure:
// no fetch, no DOM, and it works the same in Node tests and the browser.
import PAGE_100_DATA from './pages/100.json' with { type: 'json' };
export { PAGE_100_DATA };

const centre = (t) => (' '.repeat(Math.floor((40 - t.length) / 2)) + t).padEnd(40);
const MOSAIC_BAR = '\u{1FB3B}'.repeat(40);

/** In-medium "not found" page, styled like the off-air page. */
export const PAGE_NOT_FOUND = {
  pageNumber: '',
  rows: [
    [{ text: ' PAGE NOT FOUND'.padEnd(40), fg: 'black', bg: 'cyan' }],
    [],
    [{ text: MOSAIC_BAR, fg: 'blue', bg: 'black' }],
    [],
    [{ text: centre('PAGE NOT FOUND'), fg: 'yellow', bg: 'blue' }],
    [],
    [{ text: centre('THERE IS NO PAGE WITH THAT NUMBER'), fg: 'white', bg: 'black' }],
    [],
    [{ text: MOSAIC_BAR, fg: 'blue', bg: 'black' }],
    [],
    [{ text: centre('PRESS 100 FOR THE INDEX'), fg: 'green', bg: 'black' }],
  ]
};

/** 555 -> 'P555', same format as 'P100'. */
export function formatPageNumber(n) {
  return 'P' + String(n).padStart(3, '0');
}

export const registry = new Map();
registry.set(100, async () => PAGE_100_DATA);
registry.set(200, async () => buildAskPage('', true));

export async function lookupPage(n) {
  const loader = registry.get(n);
  if (loader) return loader();
  return { ...PAGE_NOT_FOUND, pageNumber: formatPageNumber(n) };
}

export class InputStateMachine {
  constructor(onDigit, onPageRequest) {
    this._onDigit = onDigit;
    this._onPageRequest = onPageRequest;
    this.state = 'idle';
    this.buffer = [];
  }

  feed(digit) {
    if (digit < '0' || digit > '9') return;

    if (this.state === 'idle') {
      if (digit === '0' || digit === '9') return; // reject
      this.buffer = [digit];
      this.state = 'one';
      this._onDigit(this.buffer.join(''));
    } else if (this.state === 'one') {
      this.buffer.push(digit);
      this.state = 'two';
      this._onDigit(this.buffer.join(''));
    } else if (this.state === 'two') {
      this.buffer.push(digit);
      const pageNum = Number(this.buffer.join(''));
      this.state = 'idle';
      this.buffer = [];
      this._onPageRequest(pageNum);
    }
  }

  reset() {
    this.state = 'idle';
    this.buffer = [];
  }
}

// ---------------------------------------------------------------------------
// Page 200 "ASK ANYTHING" — question mode (pure, no DOM, no fetch)
// ---------------------------------------------------------------------------

export const ASK_MAX_LENGTH = 200;   // server caps the query at 200 too
export const ASK_VISIBLE = 38;       // '? ' + 38 chars = 40 columns

// Printable ASCII the medium allows on screen (no markdown/HTML characters).
const ASK_FORBIDDEN = new Set(['*', '#', '`', '<', '>']);

/** True if a KeyboardEvent.key value is a character that can go in a question. */
export function isQuestionChar(key) {
  if (typeof key !== 'string' || key.length !== 1) return false;
  const cp = key.charCodeAt(0);
  return cp >= 0x20 && cp <= 0x7e && !ASK_FORBIDDEN.has(key);
}

/** The input row text: '? ' + the last 38 characters, with a '_' cursor if it fits. */
export function questionInputText(question) {
  const visible = question.slice(-ASK_VISIBLE);
  const text = '? ' + visible + '_';
  return text.slice(0, 40);
}

/**
 * The static page 200 screen.
 * @param {string} question - current question buffer
 * @param {boolean} typing - true while the viewer is typing a question
 */
export function buildAskPage(question, typing) {
  const blank = [{ text: ' ', fg: 'white', bg: 'black' }];
  const rows = [
    [{ text: ' ASK ANYTHING'.padEnd(40), fg: 'black', bg: 'cyan' }],
    blank,
    [{ text: typing ? ' TYPE A QUESTION, PRESS ENTER' : ' PRESS ENTER TO ASK A QUESTION',
       fg: 'white', bg: 'black' }],
    blank,
  ];
  if (typing) {
    rows.push([{ text: questionInputText(question), fg: 'yellow', bg: 'blue' }]);
    rows.push(blank);
    rows.push([{ text: ' BACKSPACE DELETES  ESC LEAVES', fg: 'cyan', bg: 'black' }]);
  }
  while (rows.length < 20) rows.push(blank);
  rows.push([{ text: ' 100 INDEX  ', fg: 'green', bg: 'black' },
             { text: '300 LIVE', fg: 'yellow', bg: 'black' }]);
  return { pageNumber: 'P200', rows };
}

/**
 * Keyboard mode for page 200.
 *
 * States:
 *   'off'     — not on page 200; digits navigate
 *   'typing'  — keys edit the question; digits are part of it
 *   'loading' — question submitted; digits navigate, Enter ignored
 *   'idle'    — on page 200 after an answer or Escape; digits navigate,
 *               Enter starts a new question
 *
 * key(k) updates the state and returns what the DOM layer should do:
 *   { type: 'edit' }               repaint the input row
 *   { type: 'submit', question }   start searching and ask the agent
 *   { type: 'exit' }               left question mode (Escape)
 *   { type: 'new-question' }       show the empty question page
 *   { type: 'digit' }              feed the key to InputStateMachine
 *   { type: 'ignore' }
 */
export class QuestionMode {
  constructor(maxLength = ASK_MAX_LENGTH) {
    this.maxLength = maxLength;
    this.state = 'off';
    this.question = '';
  }

  /** Navigated to page 200: start typing a fresh question. */
  enterPage() { this.state = 'typing'; this.question = ''; }

  /** Navigated anywhere else. */
  leavePage() { this.state = 'off'; this.question = ''; }

  /** The agent's answer for the submitted question is on screen. */
  answerShown() { if (this.state === 'loading') this.state = 'idle'; }

  get typing() { return this.state === 'typing'; }

  key(k) {
    if (this.state === 'typing') {
      if (k === 'Enter') {
        const question = this.question.trim();
        if (!question) return { type: 'ignore' };
        this.state = 'loading';
        return { type: 'submit', question };
      }
      if (k === 'Escape') { this.state = 'idle'; this.question = ''; return { type: 'exit' }; }
      if (k === 'Backspace') {
        if (!this.question) return { type: 'ignore' };
        this.question = this.question.slice(0, -1);
        return { type: 'edit' };
      }
      if (isQuestionChar(k)) {
        if (this.question.length >= this.maxLength) return { type: 'ignore' };
        this.question += k.toUpperCase();
        return { type: 'edit' };
      }
      return { type: 'ignore' };
    }
    if (k.length === 1 && k >= '0' && k <= '9') return { type: 'digit' };
    if (k === 'Enter' && this.state === 'idle') {
      this.enterPage();
      return { type: 'new-question' };
    }
    return { type: 'ignore' };
  }
}
