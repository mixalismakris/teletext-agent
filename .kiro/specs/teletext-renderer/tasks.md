# Implementation Plan: Teletext Renderer

## Overview

Build four files — `renderer.js` (pure ES module), `main.js` (DOM ES module),
`index.html` (HTML entry point), and `style.css` (stylesheet) — that together
render a teletext page from a `PAGE_DATA` JavaScript object. The files must
work over `file://` with no external dependencies. Implementation proceeds in
four layers: CSS + HTML scaffold → pure JS logic → DOM wiring → testing.

## Tasks

- [ ] 1. Create the four project files with CSS scaffold and empty grid container
  - Create `index.html` with HTML boilerplate: `<div id="grid">`, a
    `<link rel="stylesheet" href="style.css">` tag, and a
    `<script type="module" src="main.js">` tag. No inline JS, no inline CSS.
  - Create `style.css` with grid geometry (`#grid`, `.row`, `.cell`) using
    `1ch` width, `1em` height, `overflow:hidden`, `white-space:pre`
  - Declare the Monospace Font Stack in `style.css`: Unscii first, then
    `'Courier New'`, `Courier`, `monospace`
  - Add all 16 colour CSS classes (`fg-black` … `fg-white`, `bg-black` …
    `bg-white`) with the hex values from the design to `style.css`
  - Create `renderer.js` as an empty ES module (export stubs for the four
    pure functions)
  - Create `main.js` as an empty ES module that imports from `renderer.js`
    and contains a `PAGE_DATA` stub
  - _Requirements: 4.1, 4.2, 4.3, 4.4, 7.1, 7.2, 7.3_

- [ ] 2. Implement pure logic functions in `renderer.js`
  - [ ] 2.1 Implement `validateColour(value, field, fallback)`
    - Define `VALID_COLOURS` Set with the 8 valid names
    - Return `value` if valid, else emit `console.warn` and return `fallback`
    - _Requirements: 3.1, 3.2, 3.3, 3.4_

  - [ ]* 2.2 Write property test for `validateColour` — Property 5
    - **Property 5: Colour fallback and warning**
    - **Validates: Requirements 3.1, 3.2, 3.3**
    - Generate random strings; assert valid inputs pass through unchanged,
      invalid inputs return the correct fallback, and `console.warn` is called
      with the invalid value and field name

  - [ ] 2.3 Implement `expandRow(segments)`
    - Iterate segments left-to-right, calling `validateColour` for each `fg`/`bg`
    - Push one cell per character until 40 cells are reached; break early on overflow
    - Pad to 40 with `{ ch:' ', fg:'white', bg:'black' }` when segments are short
    - Return an array of exactly 40 cell objects
    - _Requirements: 2.1, 2.2, 2.3, 2.6, 2.7_

  - [ ]* 2.4 Write property test for `expandRow` — Property 1
    - **Property 1: Row expansion produces exactly 40 cells**
    - **Validates: Requirements 2.1, 2.2, 2.3**
    - Generate random segment arrays; assert output length is always 40

  - [ ]* 2.5 Write property test for `expandRow` — Property 3
    - **Property 3: Default colours for omitted fields**
    - **Validates: Requirements 2.6, 2.7**
    - Generate segments with `fg`/`bg` omitted; assert every resulting cell
      has `fg='white'` and `bg='black'`

  - [ ] 2.6 Implement `expandPage(pageData)`
    - Slice `pageData.rows` (or `[]`) to 24 entries
    - Map each row through `expandRow`
    - Pad with blank rows (`expandRow([])`) until length is 24
    - Return an array of exactly 24 rows
    - _Requirements: 2.4, 2.5_

  - [ ] 2.7 Write property test for `expandPage` — Properties 2 and 4
    - **Property 2: Page expansion produces exactly 24 rows**
    - **Property 4: Valid colour invariant**
    - **Validates: Requirements 2.4, 2.5, 3.4, 3.5, 6.2**
    - Create `renderer.test.js`; import from `renderer.js` using ES module
      syntax (`import { expandPage } from './renderer.js'`)
    - Use **fast-check** for input generation and **Node.js built-in test
      runner** (`node:test`) as the test framework
    - Generate random Page Data with random numbers of rows, random segment
      arrays, and random colour name strings (including invalid ones)
    - Assert output is always exactly 24 rows × 40 cells
    - Assert every cell's `fg` and `bg` are members of the 8-colour valid set
    - _Requirements: 2.4, 2.5, 3.4, 3.5, 6.2_

  - [ ]* 2.8 Write property test for `expandPage` — Property 4 (standalone)
    - **Property 4: Valid colour invariant (standalone)**
    - **Validates: Requirements 3.4, 3.5, 6.2**
    - This sub-task is superseded by task 2.7 which covers Properties 2 and 4
      together; skip if 2.7 is complete

  - [ ] 2.9 Implement `buildHeader(pageNumber, now)`
    - Compute clock string with `toLocaleTimeString('en-GB', { hour12:false })`
    - Truncate `pageNumber` so combined length ≤ 40
    - Pad the gap with spaces; pass result as a single segment to `expandRow`
    - _Requirements: 1.3, 1.4, 5.2, 5.3, 5.5_

  - [ ]* 2.10 Write property test for `buildHeader` — Property 7
    - **Property 7: Header clock format and length**
    - **Validates: Requirements 5.3, 5.4**
    - Generate random `Date` values; assert the final 8 characters match
      `/^\d{2}:\d{2}:\d{2}$/` and the row string is exactly 40 characters

  - [ ]* 2.11 Write property test for `buildHeader` — Property 8
    - **Property 8: Header truncation keeps total at 40**
    - **Validates: Requirements 5.5**
    - Generate page-number strings whose combined length with the clock exceeds
      40; assert the resulting row is always exactly 40 characters

  - [ ]* 2.12 Write property test for `buildHeader` — Property 9
    - **Property 9: Page number appears left-aligned in header**
    - **Validates: Requirements 1.3, 5.2**
    - Generate page-number strings of length 1–32; assert the header row
      starts with those exact characters

- [ ] 3. Checkpoint — Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

- [ ] 4. Implement DOM layer and clock loop
  - [ ] 4.1 Implement `initGrid()`
    - On `DOMContentLoaded`, create 24 `<div class="row">` elements inside
      `#grid`, each containing 40 `<span>` cells with IDs `c{row}-{col}` and
      initial class `cell fg-white bg-black`
    - _Requirements: 4.1, 4.2_

  - [ ] 4.2 Implement `paint(cells, rowIndex)`
    - For each of the 40 cells, look up `#c{rowIndex}-{col}`, set
      `cell.className` and `cell.textContent` from the cell object
    - _Requirements: 4.1, 4.2, 6.1, 6.2_

  - [ ] 4.3 Implement `tick()` and `setInterval` wiring
    - Guard against undefined `PAGE_DATA` (render blank page)
    - Call `paint(buildHeader(PAGE_DATA.pageNumber, new Date()), 0)`
    - Loop `i = 1..23`: call `paint(expanded[i-1], i)` from `expandPage` result
    - Register `setInterval(tick, 1000)` after first tick on `DOMContentLoaded`
    - _Requirements: 1.1, 1.2, 5.1, 5.4_

  - [ ] 4.4 Add `PAGE_DATA` stub to `main.js`
    - Add a sample `PAGE_DATA` object with a few rows of mixed text and mosaic
      characters to `main.js` to demonstrate rendering in-browser
    - The `PAGE_DATA` object should include at least one mosaic character
      (U+1FB00–U+1FB3B) to verify cell-width alignment in-browser
    - Pure functions in `renderer.js` are testable via ES module import
      directly — no window exposure or module-pattern workaround required
    - _Requirements: 1.1, 7.1, 7.2_

  - [ ]* 4.5 Write unit test: grid initialisation creates 24 rows × 40 cells
    - Assert `#grid` contains exactly 24 `.row` elements, each with 40 `.cell`
      children
    - _Requirements: 4.1_

  - [ ]* 4.6 Write unit test: missing `PAGE_DATA` renders blank page without throwing
    - Temporarily unset `PAGE_DATA` and call `tick()`; assert no exception is
      thrown and all cells contain a space character
    - _Requirements: 3.5_

  - [ ]* 4.7 Write unit test: absent `pageNumber` leaves header left side empty
    - Supply a `PAGE_DATA` with no `pageNumber`; assert the first character of
      row 0 is a space
    - _Requirements: 1.4_

  - [ ]* 4.8 Write unit test: no third-party external URLs in `index.html`
    - Parse `index.html` as a string; assert it contains no `<script src`
      pointing to an external (non-relative) URL and no `<link href` pointing
      to an external URL — local `style.css` and `main.js` references are
      expected and acceptable
    - _Requirements: 7.3_

  - [ ]* 4.9 Write property test for DOM cells — Property 6
    - **Property 6: Uniform cell dimensions**
    - **Validates: Requirements 4.1, 4.2, 6.1**
    - After `initGrid()`, query all 960 cells and assert all report identical
      non-zero `offsetWidth` and `offsetHeight`

- [ ] 5. Final checkpoint — Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

## Notes

- Tasks marked with `*` are optional and can be skipped for a faster MVP
- The project has no build step; `renderer.js` is a plain ES module importable
  by Node.js (`node --experimental-vm-modules` or native ESM support)
- Pure functions (`validateColour`, `expandRow`, `expandPage`, `buildHeader`)
  are exported from `renderer.js` and imported directly in tests — no window
  exposure or module-pattern workaround is needed
- Task 2.7 (Properties 2 + 4 combined) is **required**; it uses **fast-check**
  for generation and **node:test** as the test runner, in `renderer.test.js`
- All other property tests (Properties 1, 3, 5, 7, 8, 9) are optional
- Property tests should run a minimum of 100 random iterations each
- The `PAGE_DATA` stub in task 4.4 should include at least one mosaic character
  (U+1FB00–U+1FB3B) to verify cell-width alignment in-browser

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1"] },
    { "id": 1, "tasks": ["2.1"] },
    { "id": 2, "tasks": ["2.2", "2.3"] },
    { "id": 3, "tasks": ["2.4", "2.5", "2.6"] },
    { "id": 4, "tasks": ["2.7", "2.9"] },
    { "id": 5, "tasks": ["2.8", "2.10", "2.11", "2.12"] },
    { "id": 6, "tasks": ["3"] },
    { "id": 7, "tasks": ["4.1"] },
    { "id": 8, "tasks": ["4.2"] },
    { "id": 9, "tasks": ["4.3", "4.4"] },
    { "id": 10, "tasks": ["4.5", "4.6", "4.7", "4.8", "4.9"] },
    { "id": 11, "tasks": ["5"] }
  ]
}
```
