/**
 * agent/live.js — deterministic layout for page 300 "LIVE".
 *
 * Pure: no network, no DOM. The server fetches Open-Meteo + BBC RSS and
 * passes the raw responses here. Every row is built to fit 40 columns; the
 * only model-written text is the shortened headlines, and those are checked
 * against the originals (see mergeHeadlines).
 */

import { cleanText } from './sanitize.js';

export const HEADLINE_WIDTH = 38;   // ' ' + 38 chars + spare column
export const MAX_HEADLINES = 9;

const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];

// WMO weather codes (Open-Meteo) -> short teletext wording (max 18 chars).
export const WMO = {
  0: 'CLEAR', 1: 'MAINLY CLEAR', 2: 'PARTLY CLOUDY', 3: 'OVERCAST',
  45: 'FOG', 48: 'FOG', 51: 'LIGHT DRIZZLE', 53: 'DRIZZLE', 55: 'HEAVY DRIZZLE',
  56: 'FREEZING DRIZZLE', 57: 'FREEZING DRIZZLE', 61: 'LIGHT RAIN', 63: 'RAIN',
  65: 'HEAVY RAIN', 66: 'FREEZING RAIN', 67: 'FREEZING RAIN', 71: 'LIGHT SNOW',
  73: 'SNOW', 75: 'HEAVY SNOW', 77: 'SNOW GRAINS', 80: 'SHOWERS', 81: 'SHOWERS',
  82: 'HEAVY SHOWERS', 85: 'SNOW SHOWERS', 86: 'SNOW SHOWERS', 95: 'THUNDERSTORM',
  96: 'THUNDERSTORM, HAIL', 99: 'THUNDERSTORM, HAIL',
};
const COND_WIDTH = 18;

const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
const conditions = (code) => WMO[code] ?? 'UNKNOWN';

/** 14.6 -> ' 15C', -3 -> ' -3C', missing -> ' --C'. Always 4 chars for -99..999. */
export function formatTemp(t) {
  return (isNum(t) ? String(Math.round(t)) : '--').padStart(3, ' ').slice(-3) + 'C';
}

/** '2026-12-03' -> '03 DEC'. */
export function formatDay(iso) {
  const m = /^\d{4}-(\d{2})-(\d{2})/.exec(String(iso ?? ''));
  const month = m ? MONTHS[Number(m[1]) - 1] : undefined;
  return m && month ? `${m[2]} ${month}` : '?? ???';
}

/** ' 03 DEC OVERCAST           10C/  2C' — 36 chars, always. */
export function formatDailyRow(day) {
  return ` ${formatDay(day.date)} ${conditions(day.code).padEnd(COND_WIDTH).slice(0, COND_WIDTH)}`
    + ` ${formatTemp(day.max)}/${formatTemp(day.min)}`;
}

/** Pick the fields we use out of an Open-Meteo forecast response. */
export function parseWeather(json) {
  const c = json?.current ?? {};
  const d = json?.daily ?? {};
  const days = (Array.isArray(d.time) ? d.time : []).slice(0, 3).map((date, i) => ({
    date,
    code: d.weather_code?.[i],
    max: d.temperature_2m_max?.[i],
    min: d.temperature_2m_min?.[i],
  }));
  if (!isNum(c.temperature_2m) && days.length === 0) throw new Error('open-meteo: no data');
  return {
    now: { temp: c.temperature_2m, code: c.weather_code, wind: c.wind_speed_10m, humidity: c.relative_humidity_2m },
    days,
  };
}

function decodeXml(s) {
  return s
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&quot;/g, '"').replace(/&apos;/g, "'")
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')
    .trim();
}

/** Item titles from an RSS document, cleaned to the teletext charset. */
export function parseHeadlines(xml, max = MAX_HEADLINES) {
  const titles = [];
  for (const item of String(xml).matchAll(/<item\b[\s\S]*?<\/item>/g)) {
    const m = /<title>([\s\S]*?)<\/title>/.exec(item[0]);
    const t = m ? cleanText(decodeXml(m[1])).replace(/\s+/g, ' ').trim() : '';
    if (t) titles.push(t);
    if (titles.length >= max) break;
  }
  if (titles.length === 0) throw new Error('rss: no items');
  return titles;
}

/** Cut at a word boundary so the text fits `width`; hard-cut a single huge word. */
export function truncateWords(text, width = HEADLINE_WIDTH) {
  const t = String(text).replace(/\s+/g, ' ').trim();
  if (t.length <= width) return t;
  const cut = t.slice(0, width + 1);
  const space = cut.lastIndexOf(' ');
  const head = space > width / 2 ? cut.slice(0, space) : t.slice(0, width);
  return head.replace(/[\s,;:\-]+$/, '');
}

const words = (s) => new Set(String(s).toUpperCase().match(/[A-Z0-9]{3,}/g) ?? []);

/**
 * Use the model's shortened headlines only where they are trustworthy:
 * right count, a string, and sharing at least one real word with the
 * original. Anything else falls back to truncating the original.
 */
export function mergeHeadlines(originals, rewritten) {
  const ok = Array.isArray(rewritten) && rewritten.length === originals.length;
  return originals.map((rawOrig, i) => {
    const orig = cleanText(rawOrig).replace(/\s+/g, ' ').trim();
    const candidate = ok && typeof rewritten[i] === 'string'
      ? cleanText(rewritten[i]).replace(/\s+/g, ' ').trim()
      : '';
    const origWords = words(orig);
    const overlaps = [...words(candidate)].some((w) => origWords.has(w));
    return truncateWords(candidate && overlaps ? candidate : orig);
  });
}

const blank = () => [];
const row = (text, fg = 'white', bg = 'black') => [{ text: text.slice(0, 40), fg, bg }];
const bar = (text, fg, bg) => row(text.padEnd(40), fg, bg);

/**
 * The whole page 300.
 * @param {{ weather: ReturnType<typeof parseWeather>|null,
 *           headlines: string[]|null, updated: string }} data
 */
export function buildLivePage({ weather, headlines, updated }) {
  const rows = [bar(' P300  LIVE', 'black', 'cyan'), blank()];

  rows.push(bar(' ATHENS WEATHER', 'black', 'yellow'));
  if (weather) {
    const n = weather.now;
    rows.push([
      { text: ' NOW ', fg: 'cyan', bg: 'black' },
      { text: `${formatTemp(n.temp)} ${conditions(n.code)}`.slice(0, 35), fg: 'white', bg: 'black' },
    ]);
    const wind = isNum(n.wind) ? `${Math.round(n.wind)} KM/H` : '--';
    const hum = isNum(n.humidity) ? `${Math.round(n.humidity)}%` : '--';
    rows.push([
      { text: ' WIND ', fg: 'cyan', bg: 'black' },
      { text: wind.padEnd(10), fg: 'white', bg: 'black' },
      { text: 'HUMIDITY ', fg: 'cyan', bg: 'black' },
      { text: hum, fg: 'white', bg: 'black' },
    ]);
    for (const day of weather.days) rows.push(row(formatDailyRow(day), 'white'));
  } else {
    rows.push(row(' WEATHER DATA UNAVAILABLE', 'red'));
  }

  rows.push(blank());
  rows.push(bar(' WORLD HEADLINES  BBC NEWS', 'black', 'green'));
  if (headlines?.length) {
    const room = 23 - rows.length - 3; // keep blank + updated + footer
    headlines.slice(0, Math.max(0, room)).forEach((h, i) => {
      rows.push(row(' ' + truncateWords(h), i % 2 ? 'cyan' : 'white'));
    });
  } else {
    rows.push(row(' HEADLINES UNAVAILABLE', 'red'));
  }

  rows.push(blank());
  rows.push(row(` UPDATED ${updated}`, 'yellow'));
  rows.push([
    { text: ' 100 INDEX  ', fg: 'green', bg: 'black' },
    { text: '200 ASK ANYTHING', fg: 'yellow', bg: 'black' },
  ]);
  return { pageNumber: 'P300', rows };
}
