/**
 * renderer.js — Pure logic for the teletext renderer.
 * No DOM access. Safe to import in Node.js tests.
 */

const VALID_COLOURS = new Set(
  ['black', 'red', 'green', 'yellow', 'blue', 'magenta', 'cyan', 'white']
);

export function validateColour(value, field, fallback) {
  if (VALID_COLOURS.has(value)) return value;
  console.warn(
    `[teletext] invalid ${field} colour "${value}" — using "${fallback}"`
  );
  return fallback;
}

export function expandRow(segments) {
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
  return cells;
}

export function expandPage(pageData) {
  const rows = (pageData.rows ?? []).slice(0, 24);
  const expanded = rows.map(expandRow);
  while (expanded.length < 24) {
    expanded.push(expandRow([]));
  }
  return expanded;
}

export function buildHeader(pageNumber, now) {
  const clock = now.toLocaleTimeString('en-GB', { hour12: false });
  let pn = pageNumber ?? '';
  const maxPn = 40 - clock.length;
  if (pn.length > maxPn) pn = pn.slice(0, maxPn);
  const padding = ' '.repeat(40 - pn.length - clock.length);
  const text = pn + padding + clock;
  return expandRow([{ text, fg: 'white', bg: 'blue' }]);
}
