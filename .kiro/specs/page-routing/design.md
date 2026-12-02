# Design Document

## Overview

Page routing adds keyboard digit input, a pure state machine, an async page registry, a searching header with animated ellipsis, and a row-by-row reveal animation. The existing `renderer.js` is untouched. A new `router.js` module holds all pure logic; `main.js` is restructured to wire DOM events and drive animations.

---

## Architecture

### Module Map

```
index.html
  └── main.js (ES module, DOM layer)
        ├── renderer.js  (pure, unchanged)
        └── router.js    (pure, new)
```

**router.js** exports:
- `InputStateMachine` — class managing digit input state
- `registry` — `Map<number, () => Promise<pageData>>`
- `lookupPage(n)` — async function, returns pageData or PAGE_NOT_FOUND
- `PAGE_NOT_FOUND` — static pageData object
- `PAGE_100_DATA` — the page-100 content migrated from main.js

**main.js** responsibilities:
- Imports `InputStateMachine`, `lookupPage`, `PAGE_100_DATA` from `router.js`
- Imports `expandPage`, `buildHeader`, `expandRow` from `renderer.js`
- Initialises grid, paints page 100 on load
- Runs the 1-second clock `setInterval`
- Listens to `keydown`, feeds digits to the state machine
- Manages header-override state (typing label / searching label)
- Drives reveal animation (setTimeout chain, 40 ms per row)

---

## Components and Interfaces

### Module Exports

**router.js** exports:
- `InputStateMachine` — class managing digit input state
- `registry` — `Map<number, () => Promise<pageData>>`
- `lookupPage(n: number): Promise<pageData>` — async lookup with NOT FOUND fallback
- `PAGE_NOT_FOUND` — static pageData template
- `PAGE_100_DATA` — page-100 content migrated from main.js

**main.js** (restructured) uses:
- `InputStateMachine(onDigit, onPageRequest)` from router.js
- `lookupPage(n)` from router.js
- `PAGE_100_DATA` from router.js
- `expandPage`, `buildHeader`, `expandRow` from renderer.js (unchanged)

---

## Data Models

### pageData object

```js
{
  pageNumber: string,   // e.g. "P100", "100", "200"
  rows: Array<Array<Segment>>
}
```

### Segment object

```js
{
  text: string,
  fg: string,   // one of the 8 valid teletext colours
  bg: string
}
```

### InputStateMachine internal state

```js
{
  state: 'idle' | 'one' | 'two',
  buffer: string[]   // length 0, 1, or 2
}
```

---

## Component Design

### InputStateMachine

A simple three-state machine: `idle → one → two → idle`.

```
States:   idle | one | two
Alphabet: digit 0–9

idle  + digit 1–8  → one   (buffer = [d])
idle  + digit 0,9  → idle  (reject, no emit)
one   + digit 0–9  → two   (buffer = [d1, d])
two   + digit 0–9  → idle  (emit pageRequest(d1d2d), buffer cleared)
```

Public API:

```js
class InputStateMachine {
  constructor(onDigit, onPageRequest)
  // onDigit(partialString)   called after each accepted digit (states one and two)
  // onPageRequest(pageNum)   called when third digit completes a valid number

  feed(digit)  // accepts a single character '0'–'9'
  reset()      // returns machine to idle, clears buffer
}
```

Callbacks are injected at construction; the class never touches the DOM.

### Page Registry

```js
// router.js
export const registry = new Map();
registry.set(100, async () => PAGE_100_DATA);

export async function lookupPage(n) {
  const loader = registry.get(n);
  if (loader) return loader();
  return { ...PAGE_NOT_FOUND, pageNumber: formatPageNumber(n) }; // 555 -> 'P555'
}
```

### PAGE_NOT_FOUND

```js
export const PAGE_NOT_FOUND = {
  pageNumber: '',          // overwritten by lookupPage at call time
  rows: [
    // title bar ' PAGE NOT FOUND' (black on cyan), mosaic bars, the centred
    // message 'PAGE NOT FOUND' (yellow on blue), 'THERE IS NO PAGE WITH
    // THAT NUMBER', and 'PRESS 100 FOR THE INDEX' (green), like the off-air page
  ]
};
```

`lookupPage` spreads `PAGE_NOT_FOUND` and sets `pageNumber` to the requested number as a string so `buildHeader` renders it correctly.

---

## State Management in main.js

main.js tracks three mutable variables alongside the existing clock interval:

```js
let currentPageData = PAGE_100_DATA;  // painted page
let headerOverride = null;             // string | null — overrides buildHeader when set
let revealTimer = null;                // setTimeout handle — cancel on new request
```

### Header rendering

The existing `tick()` clock calls `paint(buildHeader(...), 0)` every second. With routing, `tick()` checks `headerOverride`:

```js
function tick() {
  if (headerOverride === null) {
    paint(buildHeader(currentPageData.pageNumber, new Date()), 0);
  }
  // content rows — only repaint if no reveal is in progress
  if (revealTimer === null) {
    const expanded = expandPage(currentPageData);
    for (let i = 0; i < 23; i++) paint(expanded[i], i + 1);
  }
}
```

The searching/typing code sets and clears `headerOverride`; the clock respects it without further changes to `tick()`.

### Typing flow

```
keydown → digit? → machine.feed(d)
  → onDigit(partial)   → headerOverride = partial string, paint header immediately
  → onPageRequest(n)   → cancel any pending reveal
                         headerOverride = searching label "SEARCHING P<n>."
                         start ellipsis interval (1 s, cycles 1→2→3 dots)
                         lookupPage(n).then(reveal)
```

### Searching state

```js
let dotCount = 0;
let searchInterval = null;

function startSearching(n) {
  dotCount = 1;
  headerOverride = searchingLabel(n, dotCount);
  paintHeaderOverride();
  searchInterval = setInterval(() => {
    dotCount = (dotCount % 3) + 1;
    headerOverride = searchingLabel(n, dotCount);
    paintHeaderOverride();
  }, 1000);
}

function stopSearching() {
  clearInterval(searchInterval);
  searchInterval = null;
}

function searchingLabel(n, dots) {
  const base = `SEARCHING P${n}`;
  return base + '.'.repeat(dots);
}
```

`paintHeaderOverride()` calls `paint(expandRow([{ text: headerOverride, fg: 'white', bg: 'blue' }]), 0)` after padding to 40 characters with the clock on the right (reusing `buildHeader` logic or a local helper that accepts an arbitrary left-side string).

### Reveal animation

```js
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
```

Cancelling an in-progress reveal before a new page request:

```js
function cancelReveal() {
  if (revealTimer !== null) {
    clearTimeout(revealTimer);
    revealTimer = null;
  }
}
```

---

## Initial Load

```js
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
```

---

## Correctness Properties

### Property 1: Input state machine page range

For any sequence of digit characters fed to `InputStateMachine`, the `onPageRequest` callback fires at most once per three-digit sequence, and only when the sequence forms an integer in [100, 899].

**Validates: Requirements 1.3, 1.4, 1.6**

**Verification:** Any first digit outside 1–8 resets immediately (requirements 1.3–1.4), so no three-digit sequence starting with 0 or 9 can reach `onPageRequest`. Second and third digits are unconstrained (0–9), giving range 100–899 exactly.

### Property 2: lookupPage always resolves

For any integer n, `lookupPage(n)` returns a Promise that always resolves (never rejects) to an object with a `rows` array and a `pageNumber` string.

**Validates: Requirements 2.3, 2.4**

**Verification:** The registry loader for page 100 returns a known-good object. The fallback branch spreads `PAGE_NOT_FOUND` (which has `rows`) and sets `pageNumber`. No code path throws or rejects.

### Property 3: Header override exclusion

At any moment, at most one of {clock tick, typing overlay, searching overlay} writes to row 0. The `headerOverride` variable acts as a mutex: `tick()` skips row 0 when `headerOverride !== null`; searching/typing code sets it before painting and clears it before the reveal writes the final header.

**Validates: Requirements 4.2, 3.1, 3.2**

### Property 4: Reveal row count

The reveal animation paints exactly rows 1–23 (23 rows), one per step, leaving row 0 untouched after its immediate update.

**Validates: Requirements 5.1, 5.2**

---

## Files Changed

| File | Action |
|------|--------|
| `router.js` | Create — pure module: InputStateMachine, registry, lookupPage, PAGE_NOT_FOUND, PAGE_100_DATA |
| `main.js` | Modify — restructure to import router.js, add keyboard wiring, searching state, reveal animation |
| `renderer.js` | No change |
| `index.html` | No change |
| `style.css` | No change |

## Error Handling

- A registry loader that throws or rejects is not expected (page 100 is a plain object; there are no network calls). If a future loader rejects, `lookupPage` should let the rejection propagate to the caller in `main.js`, which can catch it and show the PAGE_NOT_FOUND page as a fallback.
- A digit key arriving during an in-progress reveal cancels the reveal (`clearTimeout`) before starting a new lookup, preventing timer leaks.
- Non-digit keys are silently ignored; no error state is entered.

## Testing Strategy

- **Unit tests (Node.js, `node --test`):** `InputStateMachine` is pure and importable in Node.js. Tests cover: idle→reject on 0/9, idle→one on 1–8, one→two on any digit, two→idle with correct page number emitted, non-digit ignored in all states.
- **Unit tests:** `lookupPage` resolves for page 100, resolves with PAGE_NOT_FOUND for an unregistered page, sets `pageNumber` to the requested number on NOT FOUND.
- **Property-based tests (fast-check):** Feed arbitrary digit strings to `InputStateMachine`; assert that any emitted page number is always in [100, 899].
- **Manual browser tests:** Confirm clock continues during searching; confirm reveal animation; confirm cancelled reveal on rapid input.
