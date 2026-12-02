# Requirements Document

## Introduction

A static web application that renders teletext pages in a browser. The app accepts
a JSON page definition and displays it on a fixed 40-column × 24-row character grid
styled as a classic teletext broadcast page. No server, no build step, and no
external framework are required. The renderer is a single self-contained HTML/CSS/JS
file.

## Glossary

- **Renderer**: The static HTML/CSS/JS application that reads page data and paints
  the teletext grid in the browser.
- **Page**: A complete teletext display consisting of exactly 24 rows, each exactly
  40 columns wide.
- **Cell**: One character position in the 40×24 grid. Each cell has a foreground
  colour, a background colour, and exactly one character.
- **Segment**: An object in the JSON input with the fields `text` (string), `fg`
  (foreground colour name, optional), and `bg` (background colour name, optional).
- **Row**: An array of Segments that together populate one horizontal line of 40
  cells.
- **Header Row**: Row 1 (the first row of the grid), reserved for the page number
  and live clock.
- **Valid Colour**: One of exactly eight names: `black`, `red`, `green`, `yellow`,
  `blue`, `magenta`, `cyan`, `white`.
- **Page Data**: A JSON object whose `rows` property is an array of Row arrays, and
  whose optional `pageNumber` property is a string displayed in the Header Row.
- **Mosaic Character**: A Unicode sextant block character in the range U+1FB00–U+1FB3B
  used for block graphics.
- **Monospace Font Stack**: The ordered CSS font-family list used by the Renderer,
  starting with Unscii and falling back to other declared monospace fonts.

## Requirements

### Requirement 1: Page Data Ingestion

**User Story:** As a page author, I want to supply page content as a JSON object so
that the Renderer can display it without server-side processing.

#### Acceptance Criteria

1. THE Renderer SHALL accept Page Data as a JSON object exposed via a JavaScript
   variable or function call in the same HTML file.
2. THE Renderer SHALL read the `rows` array from the Page Data object to populate
   the grid.
3. WHERE a `pageNumber` property is present in the Page Data, THE Renderer SHALL
   display its string value in the Header Row.
4. IF the `pageNumber` property is absent from the Page Data, THEN THE Renderer
   SHALL display an empty string in the page-number position of the Header Row.

---

### Requirement 2: Segment Expansion into the Cell Grid

**User Story:** As a page author, I want each row's segments expanded into exactly
40 cells so that the visual layout is predictable and uniform.

#### Acceptance Criteria

1. THE Renderer SHALL expand each Row's Segments left-to-right, filling Cells one
   character at a time, until 40 Cells are populated or all Segment text is
   consumed.
2. WHEN a Row contains fewer than 40 characters across all its Segments, THE
   Renderer SHALL pad the remaining Cells with space characters using foreground
   `white` and background `black`.
3. WHEN cumulative characters in a Row exceed 40, THE Renderer SHALL silently
   truncate all characters beyond the 40th column.
4. WHEN the `rows` array contains more than 24 entries, THE Renderer SHALL silently
   ignore all entries beyond the 24th.
5. WHEN the `rows` array contains fewer than 24 entries, THE Renderer SHALL fill
   the remaining rows with 40 space characters using foreground `white` and
   background `black`.
6. WHERE a Segment omits the `fg` field, THE Renderer SHALL apply foreground
   `white` to every Cell produced from that Segment.
7. WHERE a Segment omits the `bg` field, THE Renderer SHALL apply background
   `black` to every Cell produced from that Segment.

---

### Requirement 3: Colour Validation and Fallback

**User Story:** As a page author, I want colour errors to degrade gracefully so that
a typo never breaks the page or displays an unauthorised colour.

#### Acceptance Criteria

1. WHEN a Segment's `fg` value is not a Valid Colour, THE Renderer SHALL substitute
   foreground `white` for that Segment.
2. WHEN a Segment's `bg` value is not a Valid Colour, THE Renderer SHALL substitute
   background `black` for that Segment.
3. WHEN a colour substitution occurs, THE Renderer SHALL emit a `console.warn`
   message identifying the invalid value and the field (`fg` or `bg`).
4. THE Renderer SHALL render every Cell using exactly one of the eight Valid Colours
   for foreground and exactly one of the eight Valid Colours for background.
5. THE Renderer SHALL complete rendering of the full page even when one or more
   Segments contain invalid colour values.

---

### Requirement 4: Fixed 40×24 Grid Layout

**User Story:** As a viewer, I want the teletext display to occupy a strict 40×24
character grid so that the visual proportions match the classic teletext medium.

#### Acceptance Criteria

1. THE Renderer SHALL render exactly 24 rows and exactly 40 columns in the browser
   viewport.
2. THE Renderer SHALL size each Cell identically so that all 960 Cells form a
   uniform rectangular grid with no gaps between Cells.
3. THE Renderer SHALL apply a Monospace Font Stack to every Cell so that each
   character, including Mosaic Characters, occupies exactly one Cell width.
4. THE Renderer SHALL declare Unscii as the first entry in the Monospace Font Stack,
   followed by at least one widely available monospace fallback font.

---

### Requirement 5: Header Row

**User Story:** As a viewer, I want the top row to show the page number and a live
clock so that I can identify the page and see the current time at a glance.

#### Acceptance Criteria

1. THE Renderer SHALL reserve Row 1 entirely for the Header Row and not use Row 1
   to display general page content from the `rows` array.
2. THE Renderer SHALL display the page number string left-aligned within Row 1.
3. THE Renderer SHALL display a live clock right-aligned within Row 1 in the format
   `HH:MM:SS` using 24-hour time.
4. THE Renderer SHALL update the clock display once per second.
5. WHEN the page number string and the clock string together would exceed 40
   characters, THE Renderer SHALL truncate the page number string so that the total
   is exactly 40 characters.

---

### Requirement 6: Mosaic Character Rendering

**User Story:** As a page author, I want Mosaic Characters to align to the cell grid
so that block graphics compose correctly with text.

#### Acceptance Criteria

1. WHEN a Cell contains a Mosaic Character (U+1FB00–U+1FB3B), THE Renderer SHALL
   render it within the same fixed-width Cell bounds as any other character.
2. THE Renderer SHALL apply the Cell's foreground and background colours to Mosaic
   Characters using the same rules as for text characters.

---

### Requirement 7: Static Delivery

**User Story:** As an operator, I want the Renderer to work as a single static file
with no build step so that it can be opened directly in a browser.

#### Acceptance Criteria

1. THE Renderer SHALL be a single HTML file containing all required CSS and
   JavaScript inline, requiring no external build tool or package manager.
2. THE Renderer SHALL function correctly when opened via the `file://` protocol in a
   modern browser without a local HTTP server.
3. THE Renderer SHALL not depend on any external JavaScript framework or library at
   runtime.
