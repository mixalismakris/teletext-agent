/**
 * agent/client.js — browser side of the page agent.
 *
 * fetchAgentPage(200, 'why is the sky blue') / fetchAgentPage(300)
 * resolves to { pageNumber, rows } ready for renderer.js. Never rejects:
 * network failures resolve to the in-medium off-air page, so it can be
 * plugged straight into an async page registry.
 */

import { sanitizePage, offAirPage } from './sanitize.js';

const ENDPOINT = '/api/page';
// Room for data fetches + a Gemini retry + the fallback model on the server.
const CLIENT_TIMEOUT_MS = 30000;

/**
 * @param {200|300} page
 * @param {string} [query] - required for page 200, max 200 chars (server enforces)
 * @param {{ endpoint?: string, signal?: AbortSignal }} [opts]
 * @returns {Promise<{ pageNumber: string, rows: Array<Array<{text:string,fg:string,bg:string}>> }>}
 */
export async function fetchAgentPage(page, query, opts = {}) {
  const body = page === 200 ? { page, query: String(query ?? '').slice(0, 200) } : { page };
  const signal = opts.signal ?? AbortSignal.timeout(CLIENT_TIMEOUT_MS);
  try {
    const res = await fetch(opts.endpoint ?? ENDPOINT, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
      signal,
    });
    if (!res.ok) return offAirPage(page, `RECEIVER ERROR ${res.status}`);
    // Re-sanitise: the browser never trusts what comes over the wire.
    return sanitizePage(await res.json(), page);
  } catch (err) {
    const reason = err?.name === 'TimeoutError' || err?.name === 'AbortError'
      ? 'SIGNAL LOST - TIMED OUT'
      : 'NO SIGNAL';
    return offAirPage(page, reason);
  }
}
