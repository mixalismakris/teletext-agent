/**
 * agent/live.test.js — page 300 layout is deterministic and always fits.
 * Run with: node --test agent/live.test.js
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import fc from 'fast-check';
import { checkPage, sanitizePage } from './sanitize.js';
import {
  buildLivePage, formatDailyRow, formatTemp, formatDay, parseWeather, parseHeadlines,
  truncateWords, mergeHeadlines, HEADLINE_WIDTH,
} from './live.js';

const OPEN_METEO = {
  current: { time: '2026-12-02T16:00', temperature_2m: 14.6, relative_humidity_2m: 71,
             weather_code: 3, wind_speed_10m: 10.3 },
  daily: { time: ['2026-12-02', '2026-12-03', '2026-12-04'], weather_code: [3, 61, 96],
           temperature_2m_max: [16.2, 10.4, -12.6], temperature_2m_min: [9.1, 2.2, -21] },
};

const rowText = (r) => r.map((s) => s.text).join('');
const pageText = (p) => p.rows.map(rowText);

test('daily rows have a fixed 36-char format', () => {
  assert.equal(formatDailyRow({ date: '2026-12-03', code: 3, max: 10.4, min: 2.2 }),
    ' 03 DEC OVERCAST            10C/  2C');
  assert.equal(formatDailyRow({ date: '2026-12-04', code: 96, max: -12.6, min: -21 }),
    ' 04 DEC THUNDERSTORM, HAIL -13C/-21C');
  assert.equal(formatTemp(undefined), ' --C');
  assert.equal(formatDay('garbage'), '?? ???');
});

test('wind and temperatures are rounded (no "10.3" overflow)', () => {
  const page = buildLivePage({ weather: parseWeather(OPEN_METEO), headlines: ['A'], updated: '16:00' });
  const text = pageText(page);
  assert.ok(text.includes(' NOW  15C OVERCAST'));
  assert.ok(text.some((t) => t.startsWith(' WIND 10 KM/H')));
  assert.ok(!text.join('\n').includes('10.3'));
});

test('fixed title, sections and footer; no invented names', () => {
  const page = buildLivePage({ weather: parseWeather(OPEN_METEO), headlines: ['STORM HITS COAST'], updated: '16:00 ATHENS TIME' });
  const text = pageText(page);
  assert.equal(text[0], ' P300  LIVE'.padEnd(40));
  assert.equal(page.rows[0][0].fg, 'black');
  assert.equal(page.rows[0][0].bg, 'cyan');
  assert.ok(text.includes(' ATHENS WEATHER'.padEnd(40)));
  assert.ok(text.includes(' STORM HITS COAST'));
  assert.equal(text.at(-1), ' 100 INDEX  200 ASK ANYTHING');
  assert.deepStrictEqual(sanitizePage(page, 300), page);
});

test('missing sources say UNAVAILABLE instead of making things up', () => {
  const text = pageText(buildLivePage({ weather: null, headlines: null, updated: '16:00' }));
  assert.ok(text.includes(' WEATHER DATA UNAVAILABLE'));
  assert.ok(text.includes(' HEADLINES UNAVAILABLE'));
});

test('property: any weather numbers and headlines give a valid page', () => {
  const num = fc.oneof(fc.double({ min: -99, max: 60, noNaN: true }), fc.constant(undefined), fc.constant(NaN));
  const weather = fc.record({
    now: fc.record({ temp: num, code: fc.integer({ min: -1, max: 100 }), wind: fc.oneof(num, fc.double({ min: 0, max: 999, noNaN: true })), humidity: num }),
    days: fc.array(fc.record({ date: fc.string(), code: fc.integer({ min: -1, max: 100 }), max: num, min: num }), { maxLength: 3 }),
  });
  const headlines = fc.array(fc.string({ unit: 'grapheme', maxLength: 300 }), { maxLength: 20 });
  fc.assert(fc.property(fc.option(weather), fc.option(headlines), fc.string({ maxLength: 60 }), (w, h, updated) => {
    const page = buildLivePage({ weather: w, headlines: h, updated: updated.toUpperCase() });
    const final = sanitizePage(page, 300);
    assert.deepStrictEqual(checkPage(final), []);
    for (const r of page.rows) assert.ok([...rowText(r)].length <= 40, rowText(r));
    // only the free-text "updated" row may need sanitising; the layout itself never overflows
  }), { numRuns: 500 });
});

test('truncateWords cuts at a word boundary within 38 chars', () => {
  const t = truncateWords('PRESIDENT ANNOUNCES SWEEPING NEW MEASURES TO TACKLE INFLATION');
  assert.ok(t.length <= HEADLINE_WIDTH);
  assert.equal(t, 'PRESIDENT ANNOUNCES SWEEPING NEW');
  assert.equal(truncateWords('X'.repeat(50)), 'X'.repeat(38));
  assert.equal(truncateWords('SHORT ONE'), 'SHORT ONE');
});

test('mergeHeadlines uses good rewrites and rejects invented or broken ones', () => {
  const raw = ['Leaders meet in Geneva and agree a new climate finance deal for 2030',
               'Storm hits coast'];
  // good rewrite
  assert.deepStrictEqual(mergeHeadlines(raw, ['LEADERS AGREE 2030 CLIMATE CASH DEAL', 'storm hits coast']),
    ['LEADERS AGREE 2030 CLIMATE CASH DEAL', 'STORM HITS COAST']);
  // invented text sharing no words with the original -> truncated original
  assert.deepStrictEqual(mergeHeadlines(raw, ['CEEMTEXT', 'STORM HITS COAST']),
    ['LEADERS MEET IN GENEVA AND AGREE A NEW', 'STORM HITS COAST']);
  // wrong count / junk -> all truncated originals
  for (const junk of [['ONE'], null, 'text', [1, 2]]) {
    const out = mergeHeadlines(raw, junk);
    assert.equal(out[1], 'STORM HITS COAST');
    assert.ok(out.every((h) => h.length <= HEADLINE_WIDTH));
  }
  // rewrite that is still too long is cut to fit
  const long = mergeHeadlines(['Leaders meet'], ['LEADERS MEET ' + 'AND TALK '.repeat(10)]);
  assert.ok(long[0].length <= HEADLINE_WIDTH);
});

test('parseHeadlines reads RSS titles, decodes entities, uppercases', () => {
  const xml = '<rss><channel><title>BBC</title>'
    + '<item><title><![CDATA[Leaders meet & agree “deal”]]></title></item>'
    + '<item><title>Storm hits coast &amp; town</title></item></channel></rss>';
  assert.deepStrictEqual(parseHeadlines(xml), ['LEADERS MEET & AGREE "DEAL"', 'STORM HITS COAST & TOWN']);
  assert.throws(() => parseHeadlines('<rss></rss>'));
});
