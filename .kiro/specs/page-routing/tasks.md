# Implementation Plan: Page Routing

## Overview

Ten tasks build the feature in dependency order: pure module first, tests second, then DOM restructuring and wiring. No task modifies `renderer.js`.

## Task Dependency Graph

```json
{
  "waves": [
    {"id": 1, "tasks": ["1"]},
    {"id": 2, "tasks": ["2"]},
    {"id": 3, "tasks": ["3"]},
    {"id": 4, "tasks": ["4"]},
    {"id": 5, "tasks": ["5"]},
    {"id": 6, "tasks": ["6"]},
    {"id": 7, "tasks": ["7"]},
    {"id": 8, "tasks": ["8"]},
    {"id": 9, "tasks": ["9"]},
    {"id": 10, "tasks": ["10"]}
  ]
}
```

## Relevant Files

- `router.js` — new pure module: InputStateMachine, registry, lookupPage, PAGE_NOT_FOUND, PAGE_100_DATA
- `main.js` — restructured DOM layer: imports router.js, keyboard wiring, header override, reveal animation
- `router.test.js` — new test file for InputStateMachine and lookupPage
- `renderer.js` — read only, not modified
- `index.html` — not modified
- `style.css` — not modified

## Tasks

- [x] 1. Create router.js with PAGE_100_DATA and PAGE_NOT_FOUND
  - Move the `PAGE_DATA` constant from `main.js` into `router.js` as `PAGE_100_DATA`, keeping all rows and segment data identical
  - Define `PAGE_NOT_FOUND` as a pageData object with `pageNumber: ''` and a full in-medium page: title bar, mosaic bars, the message "PAGE NOT FOUND" and "PRESS 100 FOR THE INDEX" (styled like the off-air page)
  - Export both constants
  - Confirm the module contains no references to `document`, `window`, or any browser global
  - _Requires: requirements 2.2, 2.4, 7.1_

- [x] 2. Add registry and lookupPage to router.js
  - Create `registry` as a `Map<number, () => Promise<pageData>>`
  - Register page 100: `registry.set(100, async () => PAGE_100_DATA)`
  - Implement `lookupPage(n)`: if n is in the registry call its loader; otherwise return `{ ...PAGE_NOT_FOUND, pageNumber: formatPageNumber(n) }` (555 -> `'P555'`, same format as `'P100'`)
  - Export `registry` and `lookupPage`
  - _Requires: requirements 2.1, 2.2, 2.3, 7.1_

- [x] 3. Implement InputStateMachine in router.js
  - Add `class InputStateMachine` with constructor `(onDigit, onPageRequest)`
  - Internal state: `state` ('idle' | 'one' | 'two'), `buffer` (string[])
  - `feed(digit)` method: implement the transition table (idle+1–8→one, idle+0/9→idle, one+0–9→two, two+0–9→emit+reset)
  - On transition to `one` or `two`: call `onDigit(buffer.join(''))`
  - On transition idle from `two`: call `onPageRequest(Number(buffer.join('')))` then reset buffer and state
  - `reset()` method: set state to 'idle', clear buffer
  - Export `InputStateMachine`
  - _Requires: requirements 1.1, 1.2, 1.3, 1.4, 1.5, 1.6, 1.7, 7.1_

- [x] 4. Write unit tests for InputStateMachine and lookupPage
  - Create `router.test.js` using `node:test` and `assert`
  - Test InputStateMachine: idle ignores non-digit, idle rejects 0 and 9, idle accepts 1–8 → state one, state one accepts any digit → state two, state two accepts any digit → emits correct page number and resets, `reset()` returns to idle
  - Test lookupPage: page 100 resolves to PAGE_100_DATA, unregistered page resolves to object with correct `pageNumber` string and `rows` array, resolved value is never null or undefined
  - Add a property-based test using fast-check: feed arbitrary sequences of digit characters to InputStateMachine and assert every emitted page number is in [100, 899]
  - _Requires: requirements 1.3, 1.4, 1.6, 2.3, 2.4_

- [x] 5. Restructure main.js — remove PAGE_DATA, import router.js
  - Remove the `PAGE_DATA` constant from `main.js`
  - Add import: `import { InputStateMachine, lookupPage, PAGE_100_DATA } from './router.js';`
  - Replace all references to `PAGE_DATA` with `currentPageData` (a `let` variable initialised to `PAGE_100_DATA`)
  - Add module-level mutable state: `let headerOverride = null;`, `let revealTimer = null;`, `let searchInterval = null;`
  - _Requires: requirements 7.2, 9 (PAGE_DATA migration)_

- [x] 6. Update tick() to respect headerOverride
  - In `tick()`, wrap the `buildHeader` paint call in `if (headerOverride === null) { ... }`
  - Wrap the content-row paint loop in `if (revealTimer === null) { ... }` so the clock does not repaint rows mid-reveal
  - Replace `PAGE_DATA` reference with `currentPageData`
  - _Requires: requirements 4.2, 6.2_

- [x] 7. Add header-painting helper and searching state functions
  - Add `paintHeader(leftText)`: builds a 40-char string with `leftText` left-padded and the current clock right-aligned, then calls `paint(expandRow([{ text, fg: 'white', bg: 'blue' }]), 0)`
  - Add `searchingLabel(n, dots)`: returns `'SEARCHING ' + formatPageNumber(n) + '.'.repeat(dots)` (e.g. `SEARCHING P300...`)
  - Add `startSearching(n)`: first calls `stopSearching()` so no older interval keeps running, then sets `headerOverride` to the label with 1 dot, calls `paintHeader(headerOverride)`, starts a 1-second interval that cycles dots 1→2→3→1 and repaints the header
  - Add `stopSearching()`: clears the interval, sets `searchInterval = null`
  - _Requires: requirements 4.1, 4.2_

- [x] 8. Add reveal animation
  - Add `cancelReveal()`: calls `clearTimeout(revealTimer)` and sets `revealTimer = null`
  - Add `reveal(pageData)`: calls `stopSearching()`, sets `headerOverride = null`, sets `currentPageData = pageData`, immediately paints row 0 via `paint(buildHeader(pageData.pageNumber, new Date()), 0)`, then paints rows 1–23 sequentially with 40 ms between each step using a `setTimeout` chain; sets `revealTimer = null` when done
  - _Requires: requirements 5.1, 5.2, 5.3_

- [x] 9. Wire keyboard input
  - Instantiate `InputStateMachine` with:
    - `onDigit`: sets `headerOverride` to the partial string, calls `paintHeader(partial)`
    - `onPageRequest`: calls `cancelReveal()`, calls `startSearching(n)`, calls `lookupPage(n).then(reveal)`
  - In the `DOMContentLoaded` handler, add `document.addEventListener('keydown', e => { if (e.key >= '0' && e.key <= '9') machine.feed(e.key); });`
  - _Requires: requirements 1.1, 1.2, 3.1, 4.1_

- [x] 10. Update initial load in main.js
  - In the `DOMContentLoaded` handler, replace the `tick()` call with a direct paint sequence: paint row 0 with `buildHeader(currentPageData.pageNumber, new Date())`, then paint rows 1–23 from `expandPage(currentPageData)`
  - Ensure `headerOverride` and `revealTimer` are both `null` before the initial paint
  - Keep `setInterval(tick, 1000)` unchanged
  - _Requires: requirements 6.1, 6.2_

## Notes

- Tasks 1–3 produce `router.js` incrementally. Each task can be verified in isolation by running `node --test router.test.js` after task 4 is complete.
- Task 5 is the only task that makes `main.js` temporarily inconsistent; tasks 6–10 restore it to a working state. Run the browser manually after task 10 to confirm the full flow.
- `renderer.js` and `index.html` are never touched; only `main.js` and the new `router.js` / `router.test.js` files change.
- The searching text is specified exactly as "SEARCHING P<n>" plus cycling dots. It is ASCII only, per the teletext medium steering (no Greek or other non-ASCII text).
