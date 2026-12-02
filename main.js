/**
 * main.js — DOM entry point for the teletext renderer.
 * Imports pure logic from renderer.js; all DOM work lives here.
 */

import { validateColour, expandRow, expandPage, buildHeader } from './renderer.js';

const PAGE_DATA = {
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

    // Row 15 — section header with invalid colour (shows console.warn fallback)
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

function initGrid() {
  const grid = document.getElementById('grid');
  for (let row = 0; row < 24; row++) {
    const rowEl = document.createElement('div');
    rowEl.className = 'row';
    for (let col = 0; col < 40; col++) {
      const cell = document.createElement('span');
      cell.id = `c${row}-${col}`;
      cell.className = 'cell fg-white bg-black';
      cell.textContent = ' ';
      rowEl.appendChild(cell);
    }
    grid.appendChild(rowEl);
  }
}

function paint(cells, rowIndex) {
  for (let col = 0; col < 40; col++) {
    const cellEl = document.getElementById(`c${rowIndex}-${col}`);
    cellEl.className = `cell fg-${cells[col].fg} bg-${cells[col].bg}`;
    cellEl.textContent = cells[col].ch;
  }
}

function tick() {
  // Header row (row 0): live clock
  paint(buildHeader(PAGE_DATA.pageNumber, new Date()), 0);

  // Content rows 1–23 map to PAGE_DATA.rows[0–22]
  const expanded = expandPage(PAGE_DATA);
  for (let i = 0; i < 23; i++) {
    paint(expanded[i], i + 1);
  }
}

document.addEventListener('DOMContentLoaded', () => {
  initGrid();
  tick();
  setInterval(tick, 1000);
});
