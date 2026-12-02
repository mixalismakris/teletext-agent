/**
 * main.js — DOM entry point for the teletext renderer.
 * Imports pure logic from renderer.js and router.js; all DOM work lives here.
 */

import { validateColour, expandRow, expandPage, buildHeader } from './renderer.js';
import { InputStateMachine, lookupPage, PAGE_100_DATA } from './router.js';

let currentPageData = PAGE_100_DATA;
let headerOverride = null;
let revealTimer = null;
let searchInterval = null;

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
  // Header row (row 0): live clock — skip when searching/typing overlay is active
  if (headerOverride === null) {
    paint(buildHeader(currentPageData.pageNumber, new Date()), 0);
  }

  // Content rows 1–23 — skip while reveal animation is in progress
  if (revealTimer === null) {
    const expanded = expandPage(currentPageData);
    for (let i = 0; i < 23; i++) {
      paint(expanded[i], i + 1);
    }
  }
}

function paintHeader(leftText) {
  const clock = new Date().toLocaleTimeString('en-GB', { hour12: false });
  const maxLeft = 40 - clock.length;
  const left = leftText.length > maxLeft
    ? leftText.slice(0, maxLeft)
    : leftText + ' '.repeat(maxLeft - leftText.length);
  const text = left + clock;
  paint(expandRow([{ text, fg: 'white', bg: 'blue' }]), 0);
}

function searchingLabel(n, dots) {
  return 'ΑΝΑΖΗΤΗΣΗ ΣΕΛΙΔΑΣ ' + n + '.'.repeat(dots);
}

function startSearching(n) {
  let dotCount = 1;
  headerOverride = searchingLabel(n, dotCount);
  paintHeader(headerOverride);
  searchInterval = setInterval(() => {
    dotCount = (dotCount % 3) + 1;
    headerOverride = searchingLabel(n, dotCount);
    paintHeader(headerOverride);
  }, 1000);
}

function stopSearching() {
  clearInterval(searchInterval);
  searchInterval = null;
}

function cancelReveal() {
  clearTimeout(revealTimer);
  revealTimer = null;
}

function reveal(pageData) {
  stopSearching();
  headerOverride = null;
  currentPageData = pageData;

  // Row 0: immediate header update
  paint(buildHeader(pageData.pageNumber, new Date()), 0);

  // Rows 1–23: staggered, 40 ms apart
  const expanded = expandPage(pageData);
  let row = 0;
  function step() {
    if (row >= 23) { revealTimer = null; return; }
    paint(expanded[row], row + 1);
    row++;
    revealTimer = setTimeout(step, 40);
  }
  revealTimer = setTimeout(step, 40);
}

const machine = new InputStateMachine(
  (partial) => {
    headerOverride = partial;
    paintHeader(partial);
  },
  (n) => {
    cancelReveal();
    startSearching(n);
    lookupPage(n).then(reveal);
  }
);

document.addEventListener('DOMContentLoaded', () => {
  initGrid();
  currentPageData = PAGE_100_DATA;
  headerOverride = null;
  // Paint immediately — no reveal, no searching
  paint(buildHeader(currentPageData.pageNumber, new Date()), 0);
  const expanded = expandPage(currentPageData);
  for (let i = 0; i < 23; i++) paint(expanded[i], i + 1);
  // Start clock
  setInterval(tick, 1000);
  // Wire keyboard
  document.addEventListener('keydown', e => {
    if (e.key >= '0' && e.key <= '9') machine.feed(e.key);
  });
});
