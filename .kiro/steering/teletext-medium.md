---
inclusion: always
---
# The Teletext Medium — hard rules

Every page is a teletext page. These are physical limits of the medium, not style preferences.

## Grid
- Exactly 40 columns × 24 rows. Never more. Row 1 is the header (page number + clock), rows 2–24 are content.
- One character per cell. No line may exceed 40 characters. Truncate or rephrase; never wrap silently.

## Colour
- Only 8 colours: black, red, green, yellow, blue, magenta, cyan, white.
- No hex codes, gradients, opacity or any colour outside this list.

## Text
- UPPERCASE only.
- No emoji, no markdown (no **, #, -, backticks), no HTML.
- Plain characters plus Unicode sextant mosaic characters (U+1FB00–U+1FB3B) for graphics.

## Content generation (for the page agent)
- The page is the only output channel. If the answer doesn't fit, compress and prioritise: say less, never overflow.
- Prefer short headlines, key facts, numbers. Drop pleasantries and caveats first.
- Output must be a structured page (rows + colour per row/segment), never free-form prose.

## Code conventions
- Renderer: plain HTML/CSS/JS, no framework.
- The renderer is locked once the grid spec is done; page changes must not modify it.