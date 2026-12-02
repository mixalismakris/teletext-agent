/**
 * layout.js — pure sizing logic for fitting the 40x24 grid to the viewport.
 * No DOM access. Safe to import in Node.js tests.
 *
 * The grid is scaled by its font-size only (cells are 1ch x 1em, and Unscii
 * 16 has 1ch = 0.5em). Rounding the font-size down to an EVEN whole number of
 * pixels keeps every cell a whole number of pixels wide and tall, so cells
 * stay perfectly aligned at any size. The rounding is done in DEVICE pixels
 * (via devicePixelRatio), so this also holds on 125% / 150% scaled displays.
 */

export const MIN_FONT_PX = 8;

/**
 * @param {object} m
 * @param {number} m.viewportW  - window.innerWidth
 * @param {number} m.viewportH  - window.innerHeight
 * @param {number} m.gridW      - grid width measured at m.baseFont
 * @param {number} m.gridH      - grid height measured at m.baseFont
 * @param {number} m.baseFont   - font-size (px) the grid was measured at
 * @param {number} [m.dpr=1]  - window.devicePixelRatio
 * @param {number} [m.marginRatio=0.03] - margin on each side, as a share of the smaller viewport side
 * @returns {number} font-size in CSS px; font-size * dpr is an even whole number
 */
export function fitFontSize({ viewportW, viewportH, gridW, gridH, baseFont, dpr = 1, marginRatio = 0.03 }) {
  const ratio = Number.isFinite(dpr) && dpr > 0 ? dpr : 1;
  const valid = [viewportW, viewportH, gridW, gridH, baseFont].every((v) => Number.isFinite(v) && v > 0);
  if (!valid) return Math.max(MIN_FONT_PX, Math.floor((baseFont || 16) / 2) * 2);
  const margin = Math.round(Math.min(viewportW, viewportH) * marginRatio);
  const scale = Math.min((viewportW - 2 * margin) / gridW, (viewportH - 2 * margin) / gridH);
  const devicePx = Math.floor((baseFont * scale * ratio) / 2) * 2;
  const minDevicePx = Math.ceil((MIN_FONT_PX * ratio) / 2) * 2;
  return Math.max(minDevicePx, devicePx) / ratio;
}
