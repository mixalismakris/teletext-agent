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

    // Row 20 — navigation footer
    [{ text: ' 101 HEADLINES ', fg: 'cyan', bg: 'black' },
     { text: '200 SPORT ', fg: 'green', bg: 'black' },
     { text: '300 FINANCE ', fg: 'yellow', bg: 'black' },
     { text: '       ', fg: 'white', bg: 'black' }],

    // Row 21 — blank
    [{ text: ' ', fg: 'white', bg: 'black' }],

    // Row 22 — copyright line
    [{ text: ' (C) 2025 TELETEXT WORLD. PAGE P100  ', fg: 'white', bg: 'black' },
     { text: '   ', fg: 'white', bg: 'black' }],
  ]
};

export const PAGE_NOT_FOUND = {
  pageNumber: '',
  rows: [
    [{ text: 'PAGE NOT FOUND' + ' '.repeat(26), fg: 'white', bg: 'black' }]
  ]
};

export const registry = new Map();
registry.set(100, async () => PAGE_100_DATA);

export async function lookupPage(n) {
  const loader = registry.get(n);
  if (loader) return loader();
  return { ...PAGE_NOT_FOUND, pageNumber: String(n) };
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
