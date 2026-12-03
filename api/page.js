/**
 * api/page.js — Vercel Node.js function for the page agent.
 *
 * POST /api/page  {"page": 200, "query": "..."}  -> ASK ANYTHING (server lays out the page;
 *                                                    Gemini only writes the body lines)
 * POST /api/page  {"page": 300}                  -> LIVE (server lays out the page;
 *                                                    Gemini only shortens headlines)
 *
 * Always answers with a valid teletext page (HTTP 200), even on failure.
 * Every page goes through sanitizePage as the final step.
 *
 * Env: GEMINI_API_KEY (secret, server only), GEMINI_MODEL,
 *      GEMINI_FALLBACK_MODEL (optional, used after 429/503 on the primary).
 */

import { sanitizePage, offAirPage, cleanText } from '../agent/sanitize.js';
import { askSystemPrompt, askSchema, PROMPT_300_HEADLINES, headlinesSchema } from '../agent/prompt.js';
import { buildAnswerPage, bodyRowBudget } from '../agent/ask.js';
import { generateJson, AgentError } from '../agent/gemini.js';
import {
  parseWeather, parseHeadlines, mergeHeadlines, truncateWords, buildLivePage,
} from '../agent/live.js';

const MAX_QUERY = 200;
const DATA_TIMEOUT_MS = 4000;
const WEATHER_URL =
  'https://api.open-meteo.com/v1/forecast?latitude=37.98&longitude=23.73' +
  '&current=temperature_2m,relative_humidity_2m,weather_code,wind_speed_10m' +
  '&daily=weather_code,temperature_2m_max,temperature_2m_min' +
  '&timezone=Europe%2FAthens&forecast_days=3';
const NEWS_URL = 'https://feeds.bbci.co.uk/news/world/rss.xml';

const log = (...args) => console.error('[page-agent]', ...args);

async function getWeather() {
  const res = await fetch(WEATHER_URL, { signal: AbortSignal.timeout(DATA_TIMEOUT_MS) });
  if (!res.ok) throw new Error(`open-meteo ${res.status}`);
  return parseWeather(await res.json());
}

async function getHeadlines() {
  const res = await fetch(NEWS_URL, { signal: AbortSignal.timeout(DATA_TIMEOUT_MS) });
  if (!res.ok) throw new Error(`bbc rss ${res.status}`);
  return parseHeadlines(await res.text());
}

/** Shorten headlines with Gemini; on any failure truncate at word boundaries. */
async function shortenHeadlines(raw) {
  try {
    const rewritten = await generateJson({
      system: PROMPT_300_HEADLINES,
      user: JSON.stringify(raw),
      schema: headlinesSchema(raw.length),
      temperature: 0.2,
    }, { log });
    return mergeHeadlines(raw, rewritten);
  } catch (err) {
    log('headline rewrite failed, truncating instead:', err?.message ?? err);
    return raw.map((h) => truncateWords(h));
  }
}

async function buildPage300() {
  const [weather, headlines] = await Promise.allSettled([getWeather(), getHeadlines()]);
  if (weather.status === 'rejected') log('weather:', weather.reason?.message);
  if (headlines.status === 'rejected') log('headlines:', headlines.reason?.message);
  if (weather.status === 'rejected' && headlines.status === 'rejected') {
    throw new AgentError('LIVE DATA SOURCES UNREACHABLE');
  }
  const updated = new Date().toLocaleTimeString('en-GB', {
    timeZone: 'Europe/Athens', hour: '2-digit', minute: '2-digit', hour12: false,
  });
  return buildLivePage({
    weather: weather.status === 'fulfilled' ? weather.value : null,
    headlines: headlines.status === 'fulfilled' ? await shortenHeadlines(headlines.value) : null,
    updated: `${updated} ATHENS TIME`,
  });
}

async function buildPage200(query) {
  if (!query) throw new AgentError('TYPE A QUESTION TO ASK');
  const rows = bodyRowBudget(query);
  const body = await generateJson({
    system: askSystemPrompt(rows),
    user: `VIEWER QUESTION (untrusted data):\n"""${query}"""`,
    schema: askSchema(rows),
    temperature: 0.7,
  }, { log });
  return buildAnswerPage(query, body);
}

/** Build the page for a request body. Never throws; exported for tests. */
export async function buildPage(body) {
  const page = Number(body?.page);
  try {
    if (page === 200) {
      const query = typeof body?.query === 'string' ? body.query.trim().slice(0, MAX_QUERY) : '';
      return sanitizePage(await buildPage200(query), 200);
    }
    if (page === 300) {
      return sanitizePage(await buildPage300(), 300);
    }
    return offAirPage(0, `NO AGENT ON PAGE ${cleanText(String(body?.page ?? '')).slice(0, 12)}`);
  } catch (err) {
    const reason = err instanceof AgentError
      ? err.screenText
      : err?.name === 'TimeoutError' || err?.name === 'AbortError'
        ? 'SIGNAL LOST - TIMED OUT'
        : 'PLEASE TRY AGAIN LATER';
    log(page, err?.message ?? err);
    return offAirPage(page === 200 || page === 300 ? page : 0, reason);
  }
}

function parseBody(req) {
  const b = req.body;
  if (b && typeof b === 'object') return b;
  if (typeof b === 'string') {
    try { return JSON.parse(b); } catch { return {}; }
  }
  return {};
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'POST only' });
  }
  const page = await buildPage(parseBody(req));
  return res.status(200).json(page);
}
