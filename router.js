/**
 * router.js — pure routing module for the teletext renderer.
 * No DOM access. Safe to import in Node.js test environments.
 */

export const PAGE_100_DATA = {
  pageNumber: 'P100',
  rows: [
    // Row 0 — page title bar
    [{ text: ' TELETEXT WORLD NEWS ', fg: 'black', bg: 'cyan' },
     { text: '                   ', fg: 'black', bg: 'cyan' }],

    // Row 1 — blank spacer
    [{ text: ' ', fg: 'white', bg: 'black' }],

    // Row 2 — lead headline
    [{ text: ' BREAKING: MARKETS RALLY ON RATE CUT ', fg: 'yellow', bg: 'black' },
     { text: '   ', fg: 'white', bg: 'black' }],

    // Row 3 — subheadline
    [{ text: ' FTSE 100 UP 2.4%  DOW JONES +1.8%  ', fg: 'green', bg: 'black' },
     { text: '   ', fg: 'white', bg: 'black' }],

    // Row 4 — blank spacer
    [{ text: ' ', fg: 'white', bg: 'black' }],

    // Row 5 — section header
    [{ text: ' WEATHER ', fg: 'black', bg: 'yellow' },
     { text: '                               ', fg: 'white', bg: 'black' }],

    // Row 6 — weather detail
    [{ text: ' LONDON: ', fg: 'cyan', bg: 'black' },
     { text: 'CLOUDY  12C', fg: 'white', bg: 'black' },
     { text: '                    ', fg: 'white', bg: 'black' }],

    // Row 7 — weather detail
    [{ text: ' PARIS:  ', fg: 'cyan', bg: 'black' },
     { text: 'SUNNY   18C', fg: 'white', bg: 'black' },
     { text: '                    ', fg: 'white', bg: 'black' }],

    // Row 8 — weather detail
    [{ text: ' BERLIN: ', fg: 'cyan', bg: 'black' },
     { text: 'RAIN     9C', fg: 'white', bg: 'black' },
     { text: '                    ', fg: 'white', bg: 'black' }],

    // Row 9 — blank spacer
    [{ text: ' ', fg: 'white', bg: 'black' }],

    // Row 10 — mosaic graphics banner using sextant block characters
    [{ text: '\u{1FB00}\u{1FB1E}\u{1FB3B}\u{1FB00}\u{1FB1E}\u{1FB3B}\u{1FB00}\u{1FB1E}\u{1FB3B}\u{1FB00}\u{1FB1E}\u{1FB3B}\u{1FB00}\u{1FB1E}\u{1FB3B}\u{1FB00}\u{1FB1E}\u{1FB3B}\u{1FB00}\u{1FB1E}', fg: 'magenta', bg: 'black' },
     { text: '\u{1FB3B}\u{1FB00}\u{1FB1E}\u{1FB3B}\u{1FB00}\u{1FB1E}\u{1FB3B}\u{1FB00}\u{1FB1E}\u{1FB3B}\u{1FB00}\u{1FB1E}\u{1FB3B}\u{1FB00}\u{1FB1E}\u{1FB3B}\u{1FB00}\u{1FB1E}\u{1FB3B}\u{1FB00}\u{1FB1E}', fg: 'magenta', bg: 'black' }],

    // Row 11 — section header
    [{ text: ' SPORT ', fg: 'black', bg: 'green' },
     { text: '                                 ', fg: 'white', bg: 'black' }],

    // Row 12 — sport result
    [{ text: ' ARSENAL ', fg: 'red', bg: 'black' },
     { text: '3 - 1 ', fg: 'white', bg: 'black' },
     { text: 'CHELSEA    ', fg: 'blue', bg: 'black' },
     { text: '             ', fg: 'white', bg: 'black' }],

    // Row 13 — sport result
    [{ text: ' MAN UTD  ', fg: 'red', bg: 'black' },
     { text: '0 - 0 ', fg: 'white', bg: 'black' },
     { text: 'LIVERPOOL  ', fg: 'red', bg: 'black' },
     { text: '             ', fg: 'white', bg: 'black' }],

    // Row 14 — blank spacer
    [{ text: ' ', fg: 'white', bg: 'black' }],

    // Row 15 — section header
    [{ text: ' TECHNOLOGY ', fg: 'black', bg: 'cyan' },
     { text: '                            ', fg: 'white', bg: 'black' }],

    // Row 16 — tech item with intentionally invalid fg to demonstrate graceful fallback
    [{ text: ' AI CHIP SALES DOUBLE IN Q3 2025', fg: 'orange', bg: 'black' },
     { text: '        ', fg: 'white', bg: 'black' }],

    // Row 17 — tech item
    [{ text: ' NEW QUANTUM PROCESSOR ANNOUNCED ', fg: 'yellow', bg: 'black' },
     { text: '       ', fg: 'white', bg: 'black' }],

    // Row 18 — blank spacer
    [{ text: ' ', fg: 'white', bg: 'black' }],

    // Row 19 — mosaic graphics footer bar
    [{ text: '\u{1FB3B}\u{1FB3B}\u{1FB3B}\u{1FB3B}\u{1FB3B}\u{1FB3B}\u{1FB3B}\u{1FB3B}\u{1FB3B}\u{1FB3B}\u{1FB3B}\u{1FB3B}\u{1FB3B}\u{1FB3B}\u{1FB3B}\u{1FB3B}\u{1FB3B}\u{1FB3B}\u{1FB3B}\u{1FB3B}', fg: 'green', bg: 'black' },
     { text: '\u{1FB3B}\u{1FB3B}\u{1FB3B}\u{1FB3B}\u{1FB3B}\u{1FB3B}\u{1FB3B}\u{1FB3B}\u{1FB3B}\u{1FB3B}\u{1FB3B}\u{1FB3B}\u{1FB3B}\u{1FB3B}\u{1FB3B}\u{1FB3B}\u{1FB3B}\u{1FB3B}\u{1FB3B}\u{1FB3B}', fg: 'green', bg: 'black' }],

    // Row 20 — navigation footer (40 chars)
    [{ text: ' 200 ASK ANYTHING  ', fg: 'green', bg: 'black' },
     { text: '300 LIVE', fg: 'yellow', bg: 'black' },
     { text: ' '.repeat(13), fg: 'white', bg: 'black' }],

    // Row 21 — blank
    [{ text: ' ', fg: 'white', bg: 'black' }],

    // Row 22 — copyright line
    [{ text: ' (C) 2025 TELETEXT WORLD. PAGE P100  ', fg: 'white', bg: 'black' },
     { text: '   ', fg: 'white', bg: 'black' }],
  ]
};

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
