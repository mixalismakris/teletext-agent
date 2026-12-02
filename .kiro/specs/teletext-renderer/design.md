# Design Document

## Overview

The teletext renderer is split across four files: an ES module with pure logic
(`renderer.js`), a DOM layer ES module (`main.js`), an HTML entry point
(`index.html`), and a stylesheet (`style.css`). It reads a JavaScript page-data
object, expands every segment into a fixed 40×24 cell grid, validates colours,
generates a live header row, and paints the result to the DOM. There is no
server, no build step, and no external dependency beyond the local files.

## Architecture

The renderer is split into four files:

1. **`renderer.js`** — ES module. Exports the four pure functions:
   `validateColour`, `expandRow`, `expandPage`, `buildHeader`. No DOM access.
   Importable by Node.js tests and by routing code.
2. **`main.js`** — ES module. Imports from `renderer.js`. Contains the DOM
   layer: `initGrid`, `paint`, `tick`, `setInterval` wiring, and the
   `PAGE_DATA` stub.
3. **`index.html`** — HTML boilerplate. Contains `<div id="grid">`, loads
   `style.css` via `<link rel="stylesheet">`, and loads `main.js` via
   `<script type="module">`. No inline JS, no inline CSS.
4. **`style.css`** — All CSS: grid geometry, cell sizing, font stack, and 16
   colour classes.

```
index.html
├── <link rel="stylesheet" href="style.css">   all styling
├── <div id="grid">                            40×24 cell DOM nodes (JS-built)
└── <script type="module" src="main.js">       DOM layer entry point

main.js (ES module)
├── import { validateColour, expandRow,
│           expandPage, buildHeader }
│          from './renderer.js'
├── PAGE_DATA stub
├── initGrid()   build 24×40 DOM nodes
├── paint()      update cell class + text
├── tick()       expand + paint each second
└── DOMContentLoaded → initGrid, tick, setInterval

renderer.js (ES module — no DOM)
├── export validateColour(value, field, fallback)
├── export expandRow(segments)
├── export expandPage(pageData)
└── export buildHeader(pageNumber, now)

style.css
├── #grid, .row, .cell  grid geometry and font stack
└── .fg-* / .bg-*       16 colour classes
```

`renderer.js` has no DOM access and no side effects on import. Tests import it
directly with `import { ... } from './renderer.js'` — no window exposure or
module-pattern workaround is required. `main.js` is the only file that touches
the DOM.

## Components and Interfaces

### 1. Colour Validator

```js
const VALID_COLOURS = new Set(
  ['black','red','green','yellow','blue','magenta','cyan','white']
);

function validateColour(value, field, fallback) {
  if (VALID_COLOURS.has(value)) return value;
  console.warn(
    `[teletext] invalid ${field} colour "${value}" — using "${fallback}"`
  );
  return fallback;
}
```

Accepts a raw colour string, the field name (`'fg'` or `'bg'`), and the
fallback. Returns a guaranteed valid colour name and emits `console.warn` only
when substitution occurs.

### 2. Segment Expander

```js
function expandRow(segments) {
  const cells = [];
  for (const seg of segments) {
    if (cells.length >= 40) break;
    const fg = validateColour(seg.fg ?? 'white', 'fg', 'white');
    const bg = validateColour(seg.bg ?? 'black', 'bg', 'black');
    for (const ch of seg.text) {
      if (cells.length >= 40) break;
      cells.push({ ch, fg, bg });
    }
  }
  while (cells.length < 40) cells.push({ ch: ' ', fg: 'white', bg: 'black' });
  return cells;  // always length 40
}
```

Iterates segments left-to-right. Each character is pushed until the row is full.
Remaining cells are padded with white-on-black spaces.

### 3. Page Expander

```js
function expandPage(pageData) {
  const rows = (pageData.rows ?? []).slice(0, 24);
  const expanded = rows.map(expandRow);
  while (expanded.length < 24) {
    expanded.push(expandRow([]));  // 40 white-on-black spaces
  }
  return expanded;  // always length 24
}
```

Slices to at most 24 rows, maps each through `expandRow`, then pads short
page data with blank rows.

### 4. Header Row Builder

```js
function buildHeader(pageNumber, now) {
  const clock = now.toLocaleTimeString('en-GB', { hour12: false });
  // clock is always "HH:MM:SS" (8 chars)
  let pn = pageNumber ?? '';
  const maxPn = 40 - clock.length;
  if (pn.length > maxPn) pn = pn.slice(0, maxPn);
  const pad = 40 - pn.length - clock.length;
  const text = pn + ' '.repeat(pad) + clock;
  return expandRow([{ text, fg: 'white', bg: 'blue' }]);
}
```

Truncates `pageNumber` so that the combined length never exceeds 40. Pads the
gap between the page number and the clock. Returns a standard 40-cell row.

### 5. DOM Painter

```js
function paint(cells, rowIndex) {
  for (let col = 0; col < 40; col++) {
    const cell = document.getElementById(`c${rowIndex}-${col}`);
    const { ch, fg, bg } = cells[col];
    cell.className = `cell fg-${fg} bg-${bg}`;
    cell.textContent = ch;
  }
}
```

Addresses cells by pre-assigned IDs. Only `className` and `textContent` change
per repaint; the DOM structure is fixed after initial construction.

### 6. Grid Initialiser

```js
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
```

Creates all 960 cell nodes once. Subsequent updates only mutate class and text.

### 7. Clock Loop

```js
function tick() {
  const expanded = expandPage(PAGE_DATA);
  // row 0 = header (index 0 in DOM)
  paint(buildHeader(PAGE_DATA.pageNumber, new Date()), 0);
  // rows 1–23 = content rows 0–22 from PAGE_DATA.rows
  for (let i = 1; i < 24; i++) paint(expanded[i - 1], i);
}

document.addEventListener('DOMContentLoaded', () => {
  initGrid();
  tick();
  setInterval(tick, 1000);
});
```

Row 0 in the DOM is always the header. Content rows from `PAGE_DATA.rows` fill
DOM rows 1–23. The clock fires every second; the full page is repainted each
tick (960 DOM text nodes is negligible).

## Data Models

### Page Data (input)

```js
{
  pageNumber: string | undefined,
  rows: Array<Array<Segment>>
}
```

### Segment (input)

```js
{
  text: string,         // required
  fg:   string | undefined,  // valid colour or omitted
  bg:   string | undefined   // valid colour or omitted
}
```

### Cell (internal)

```js
{
  ch:  string,  // exactly one character (or space)
  fg:  string,  // guaranteed valid colour
  bg:  string   // guaranteed valid colour
}
```

## CSS Layout

```css
/* Colour classes — one pair per valid colour */
.fg-black   { color: #000; }
.fg-red     { color: #f00; }
.fg-green   { color: #0c0; }
.fg-yellow  { color: #ff0; }
.fg-blue    { color: #00f; }
.fg-magenta { color: #f0f; }
.fg-cyan    { color: #0ff; }
.fg-white   { color: #fff; }

.bg-black   { background: #000; }
.bg-red     { background: #f00; }
/* ... same pattern for all 8 ... */

/* Grid */
#grid {
  display: inline-block;
  font-family: Unscii, 'Courier New', Courier, monospace;
  line-height: 1;
}

.row  { display: flex; }

.cell {
  display: inline-block;
  width:  1ch;    /* one character wide */
  height: 1em;    /* one line tall */
  overflow: hidden;
  white-space: pre;
  box-sizing: border-box;
}
```

Using `1ch` for width ties each cell to exactly one character of the loaded
font. The `overflow: hidden` ensures overlong glyphs (e.g. emoji smuggled in)
are clipped to the cell boundary. All 960 cells share the same computed
dimensions.

## Error Handling

| Situation | Behaviour |
|---|---|
| `fg` / `bg` not a valid colour | `console.warn`, substitute default, render continues |
| `rows` absent from Page Data | Treated as `[]`, page shows 24 blank rows |
| `rows` has > 24 entries | Silently sliced to 24 |
| Row has > 40 chars | Silently truncated at 40 |
| `pageNumber` too long for header | Truncated so total header width = 40 |
| `PAGE_DATA` undefined | Guard at top of `tick()` renders blank page |

No error ever prevents the page from rendering. All errors that have a
diagnostic value emit `console.warn` once per occurrence.

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all
valid executions of a system — essentially, a formal statement about what the
system should do. Properties serve as the bridge between human-readable
specifications and machine-verifiable correctness guarantees.*

### Property 1: Row expansion produces exactly 40 cells

For any array of segments, `expandRow` SHALL return an array of exactly 40
cells. Each cell's character shall match the left-to-right concatenation of all
segment texts up to position 40, with positions beyond the last segment
character filled by space (`' '`).

**Validates: Requirements 2.1, 2.2, 2.3**

### Property 2: Page expansion produces exactly 24 rows

For any Page Data object (including those with zero rows, exactly 24 rows, or
more than 24 rows), `expandPage` SHALL return an array of exactly 24 rows, each
of exactly 40 cells.

**Validates: Requirements 2.4, 2.5**

### Property 3: Default colours for omitted fields

For any segment where `fg` is absent or `undefined`, every cell produced from
that segment SHALL have `fg = 'white'`. For any segment where `bg` is absent or
`undefined`, every cell SHALL have `bg = 'black'`.

**Validates: Requirements 2.6, 2.7**

### Property 4: Valid colour invariant

For any Page Data object, every cell produced by the full render pipeline SHALL
have both `fg` and `bg` values that are members of the set
`{black, red, green, yellow, blue, magenta, cyan, white}`.

**Validates: Requirements 3.4, 3.5, 6.2**

### Property 5: Colour fallback and warning

For any segment whose `fg` is a string not in the valid colour set, the
resulting cells SHALL have `fg = 'white'` and `console.warn` SHALL have been
called with a message containing both the invalid value and the string `'fg'`.
The same applies symmetrically for an invalid `bg` value (fallback `'black'`,
message contains `'bg'`).

**Validates: Requirements 3.1, 3.2, 3.3**

### Property 6: Uniform cell dimensions

For any rendered page, all 960 cell DOM elements SHALL report the same
`offsetWidth` and the same `offsetHeight`, with both values greater than zero.

**Validates: Requirements 4.1, 4.2, 6.1**

### Property 7: Header clock format and length

For any `Date` value passed to `buildHeader`, the resulting 40-cell row's
character string SHALL end with a substring matching `/^\d{2}:\d{2}:\d{2}$/`
and the full row string SHALL be exactly 40 characters long.

**Validates: Requirements 5.3, 5.4**

### Property 8: Header truncation keeps total at 40

For any `pageNumber` string and any clock string whose combined length exceeds
40, `buildHeader` SHALL truncate the page number so that the concatenation of
the (possibly truncated) page number, the gap padding, and the clock is exactly
40 characters.

**Validates: Requirements 5.5**

### Property 9: Page number appears left-aligned in header

For any non-empty `pageNumber` string of length ≤ 32 (leaving room for the
8-character clock), the first `pageNumber.length` characters of the header row
SHALL equal the page number string.

**Validates: Requirements 1.3, 5.2**

## Testing Strategy

**Unit / example tests** cover fixed-shape assertions:

- Grid initialisation creates exactly 24 row elements each containing 40 cell
  elements (Requirement 4.1).
- `PAGE_DATA` absent causes `tick()` to render a blank 24-row page without
  throwing (Requirement 3.5).
- `pageNumber` absent leaves the left side of the header empty (Requirement 1.4).
- All cell elements share the same computed font-family beginning with `Unscii`
  (Requirement 4.3, 4.4).
- `index.html` contains no third-party external URLs in `<script>` or `<link>`
  tags (Requirement 7.3).

**Property-based tests** use **fast-check** as the generator library and the
**Node.js built-in test runner** (`node:test`). Tests import `renderer.js`
directly via ES module syntax (`import { ... } from './renderer.js'`). Each
property runs a minimum of 100 random iterations.

The combined Properties 2 + 4 test — asserting that `expandPage` returns
exactly 24 rows × 40 cells and every `fg`/`bg` is in the valid set, for any
random input — is **required** and lives in `renderer.test.js`. All other
property tests are optional.

- **Property 1** (optional) — `expandRow` output length is always 40.
- **Properties 2 + 4** (required) — `expandPage` output dimensions are always
  24 × 40 and every cell colour is in the valid set.
- **Property 3** (optional) — Default colours for omitted `fg`/`bg` fields.
- **Property 5** (optional) — Invalid colours trigger `console.warn` and
  correct fallback.
- **Property 7** (optional) — `buildHeader` clock substring matches
  `HH:MM:SS`, total 40 chars.
- **Property 8** (optional) — `buildHeader` truncates long page numbers to keep
  total at 40.
- **Property 9** (optional) — Short page numbers appear verbatim at the start
  of the header.

**Smoke test**: open `index.html` via `file://` in a browser and verify the
page renders without console errors (Requirement 7.2).
