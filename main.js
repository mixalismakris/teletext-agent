/**
 * main.js — DOM entry point for the teletext renderer.
 * Imports pure logic from renderer.js and router.js; all DOM work lives here.
 */

import { validateColour, expandRow, expandPage, buildHeader } from './renderer.js';
import {
  InputStateMachine, QuestionMode, lookupPage, registry, buildAskPage,
  formatPageNumber, PAGE_100_DATA, PAGE_NOT_FOUND,
} from './router.js';
import { fetchAgentPage } from './agent/client.js';
import { fitFontSize } from './layout.js';

// Page 300 "LIVE" is written by the server-side page agent.
registry.set(300, () => fetchAgentPage(300));

let currentPageData = PAGE_100_DATA;
let headerOverride = null;
let revealTimer = null;
let searchInterval = null;
// Race guard: every page request gets an id; only the latest may be revealed.
let requestId = 0;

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

const BASE_FONT_PX = 16;

/** Scale the grid to fit the viewport via the --cell-font variable. */
function fitGrid() {
  const grid = document.getElementById('grid');
  grid.style.setProperty('--cell-font', BASE_FONT_PX + 'px');
  const size = fitFontSize({
    viewportW: window.innerWidth,
    viewportH: window.innerHeight,
    gridW: grid.offsetWidth,
    gridH: grid.offsetHeight,
    baseFont: BASE_FONT_PX,
    dpr: window.devicePixelRatio || 1,
  });
  grid.style.setProperty('--cell-font', size + 'px');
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
  return 'SEARCHING ' + formatPageNumber(n) + '.'.repeat(dots);
}

function startSearching(n) {
  stopSearching(); // never leave an older interval running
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

/** Paint a page immediately, without the row-by-row reveal. */
function showNow(pageData) {
  cancelReveal();
  currentPageData = pageData;
  const expanded = expandPage(pageData);
  for (let i = 0; i < 23; i++) paint(expanded[i], i + 1);
}

/**
 * Searching header -> load -> reveal, ignoring any result that is not from
 * the most recent request.
 */
function request(n, load, onShown) {
  const id = ++requestId;
  cancelReveal();
  startSearching(n);
  Promise.resolve()
    .then(load)
    .catch(() => ({ ...PAGE_NOT_FOUND, pageNumber: formatPageNumber(n) }))
    .then((pageData) => {
      if (id !== requestId) return; // a newer request superseded this one
      reveal(pageData);
      onShown?.();
    });
}

const ask = new QuestionMode();

function navigate(n) {
  ask.leavePage();
  request(n, () => lookupPage(n), () => { if (n === 200) ask.enterPage(); });
}

const machine = new InputStateMachine(
  (partial) => {
    headerOverride = partial;
    paintHeader(partial);
  },
  navigate,
);

function handleKey(e) {
  const action = ask.key(e.key);
  switch (action.type) {
    case 'new-question':
      // Drop any half-typed page number and its header overlay.
      machine.reset();
      headerOverride = null;
      paint(buildHeader(currentPageData.pageNumber, new Date()), 0);
      // falls through
    case 'edit':
      e.preventDefault();
      showNow(buildAskPage(ask.question, true));
      break;
    case 'exit':
      e.preventDefault();
      showNow(buildAskPage('', false));
      break;
    case 'submit':
      e.preventDefault();
      request(200, () => fetchAgentPage(200, action.question), () => ask.answerShown());
      break;
    case 'digit':
      machine.feed(e.key);
      break;
    default:
      if (ask.typing && e.key === ' ') e.preventDefault(); // no page scroll
  }
}

document.addEventListener('DOMContentLoaded', () => {
  initGrid();
  fitGrid();
  // Re-measure once Unscii has loaded (the fallback font has a different ch).
  document.fonts?.ready.then(fitGrid);
  window.addEventListener('resize', fitGrid); // also fires on browser zoom (dpr change)
  currentPageData = PAGE_100_DATA;
  headerOverride = null;
  // Paint immediately — no reveal, no searching
  paint(buildHeader(currentPageData.pageNumber, new Date()), 0);
  const expanded = expandPage(currentPageData);
  for (let i = 0; i < 23; i++) paint(expanded[i], i + 1);
  // Start clock
  setInterval(tick, 1000);
  // Wire keyboard
  document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return; // leave browser shortcuts alone
    handleKey(e);
  });
});
