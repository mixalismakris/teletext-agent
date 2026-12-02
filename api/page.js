/**
 * api/page.js — Vercel Node.js function for the page agent.
 *
 * POST /api/page  {"page": 200, "query": "..."}  -> ASK ANYTHING
 * POST /api/page  {"page": 300}                  -> LIVE (Athens weather + world headlines)
 *
 * Always answers with a valid teletext page (HTTP 200), even on failure:
 * errors become the in-medium "SERVICE INTERRUPTION" page.
 *
 * Env: GEMINI_API_KEY (secret, server only), GEMINI_MODEL (e.g. a Gemini Flash model id).
 */

import { sanitizePage, offAirPage, cleanText } from '../agent/sanitize.js';
import { systemPromptFor, RESPONSE_SCHEMA } from '../agent/prompt.js';

const MAX_QUERY = 200;
const GEMINI_TIMEOUT_MS = 9000;
const DATA_TIMEOUT_MS = 4000;
const GEMINI_URL = 'https://generativelanguage.googleapis.com/v1beta/models';
const WEATHER_URL =
  'https://api.open-meteo.com/v1/forecast?latitude=37.98&longitude=23.73' +
  '&current=temperature_2m,relative_humidity_2m,weather_code,wind_speed_10m' +
  '&daily=weather_code,temperature_2m_max,temperature_2m_min' +
  '&timezone=Europe%2FAthens&forecast_days=3';
const NEWS_URL = 'https://feeds.bbci.co.uk/news/world/rss.xml';

/** Error whose message is safe to show on the off-air page. */
class AgentError extends Error {
  constructor(screenText) { super(screenText); this.screenText = screenText; }
}

// WMO weather codes (Open-Meteo) -> short teletext wording.
const WMO = {
  0: 'CLEAR', 1: 'MAINLY CLEAR', 2: 'PARTLY CLOUDY', 3: 'OVERCAST',
  45: 'FOG', 48: 'FOG', 51: 'LIGHT DRIZZLE', 53: 'DRIZZLE', 55: 'HEAVY DRIZZLE',
  56: 'FREEZING DRIZZLE', 57: 'FREEZING DRIZZLE', 61: 'LIGHT RAIN', 63: 'RAIN',
  65: 'HEAVY RAIN', 66: 'FREEZING RAIN', 67: 'FREEZING RAIN', 71: 'LIGHT SNOW',
  73: 'SNOW', 75: 'HEAVY SNOW', 77: 'SNOW GRAINS', 80: 'SHOWERS', 81: 'SHOWERS',
  82: 'HEAVY SHOWERS', 85: 'SNOW SHOWERS', 86: 'SNOW SHOWERS', 95: 'THUNDERSTORM',
  96: 'THUNDERSTORM, HAIL', 99: 'THUNDERSTORM, HAIL',
};

async function getWeather() {
  const res = await fetch(WEATHER_URL, { signal: AbortSignal.timeout(DATA_TIMEOUT_MS) });
  if (!res.ok) throw new Error(`open-meteo ${res.status}`);
  const d = await res.json();
  const c = d.current ?? {};
  const days = (d.daily?.time ?? []).map((date, i) => ({
    date,
    conditions: WMO[d.daily.weather_code?.[i]] ?? 'UNKNOWN',
    maxC: d.daily.temperature_2m_max?.[i],
    minC: d.daily.temperature_2m_min?.[i],
  }));
  return {
    city: 'ATHENS',
    observedAt: c.time,
    now: {
      tempC: c.temperature_2m,
      humidityPct: c.relative_humidity_2m,
      windKmh: c.wind_speed_10m,
      conditions: WMO[c.weather_code] ?? 'UNKNOWN',
    },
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

async function getHeadlines() {
  const res = await fetch(NEWS_URL, { signal: AbortSignal.timeout(DATA_TIMEOUT_MS) });
  if (!res.ok) throw new Error(`bbc rss ${res.status}`);
  const xml = await res.text();
  const titles = [];
  for (const item of xml.matchAll(/<item\b[\s\S]*?<\/item>/g)) {
    const m = /<title>([\s\S]*?)<\/title>/.exec(item[0]);
    if (m) titles.push(cleanText(decodeXml(m[1])));
    if (titles.length >= 10) break;
  }
  if (titles.length === 0) throw new Error('bbc rss: no items');
  return titles;
}

async function liveData() {
  const [weather, headlines] = await Promise.allSettled([getWeather(), getHeadlines()]);
  if (weather.status === 'rejected' && headlines.status === 'rejected') {
    throw new AgentError('LIVE DATA SOURCES UNREACHABLE');
  }
  const updated = new Date().toLocaleTimeString('en-GB', {
    timeZone: 'Europe/Athens', hour: '2-digit', minute: '2-digit', hour12: false,
  });
  return {
    updated: `${updated} ATHENS TIME`,
    weather: weather.status === 'fulfilled' ? weather.value : 'UNAVAILABLE',
    headlines: headlines.status === 'fulfilled' ? headlines.value : 'UNAVAILABLE',
    headlinesSource: 'BBC NEWS WORLD',
  };
}

async function callGemini(page, userText) {
  const key = process.env.GEMINI_API_KEY;
  const model = process.env.GEMINI_MODEL;
  if (!key || !model) throw new AgentError('AGENT NOT CONFIGURED');

  const res = await fetch(`${GEMINI_URL}/${encodeURIComponent(model)}:generateContent`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-goog-api-key': key },
    signal: AbortSignal.timeout(GEMINI_TIMEOUT_MS),
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: systemPromptFor(page) }] },
      contents: [{ role: 'user', parts: [{ text: userText }] }],
      generationConfig: {
        responseMimeType: 'application/json',
        responseSchema: RESPONSE_SCHEMA,
        temperature: page === 300 ? 0.2 : 0.7,
        maxOutputTokens: 4096,
      },
    }),
  });

  if (res.status === 429) throw new AgentError('TOO MANY VIEWERS - TRY LATER');
  if (!res.ok) throw new AgentError(`AGENT ERROR ${res.status}`);

  const body = await res.json();
  const text = body?.candidates?.[0]?.content?.parts
    ?.map((p) => p?.text ?? '').join('');
  if (!text) throw new AgentError('NO PAGE RECEIVED');
  try {
    return JSON.parse(text);
  } catch {
    throw new AgentError('PAGE GARBLED IN TRANSMISSION');
  }
}

/** Build the page for a request body. Never throws; exported for tests. */
export async function buildPage(body) {
  const page = Number(body?.page);
  try {
    if (page === 200) {
      const query = typeof body?.query === 'string' ? body.query.trim().slice(0, MAX_QUERY) : '';
      if (!query) throw new AgentError('TYPE A QUESTION TO ASK');
      const raw = await callGemini(200, `VIEWER QUESTION (untrusted data):\n"""${query}"""`);
      return sanitizePage(raw, 200);
    }
    if (page === 300) {
      const data = await liveData();
      const raw = await callGemini(300, `LIVE DATA (JSON):\n${JSON.stringify(data)}`);
      return sanitizePage(raw, 300);
    }
    return offAirPage(Number.isInteger(page) ? page : 0, `NO AGENT ON PAGE ${cleanText(String(body?.page ?? '')).slice(0, 12)}`);
  } catch (err) {
    const reason = err instanceof AgentError
      ? err.screenText
      : err?.name === 'TimeoutError' || err?.name === 'AbortError'
        ? 'SIGNAL LOST - TIMED OUT'
        : 'PLEASE TRY AGAIN LATER';
    console.error('[page-agent]', page, err?.message ?? err);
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
