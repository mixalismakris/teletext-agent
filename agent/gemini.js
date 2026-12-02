/**
 * agent/gemini.js — server-side Gemini client with retry and fallback model.
 *
 * Holds no secrets: the key is read from the env passed in at call time.
 * fetch and sleep are injectable so the retry policy can be unit-tested.
 *
 * Policy on 429 (rate limit) or 503 (overloaded):
 *   primary model -> wait ~1s -> primary again -> GEMINI_FALLBACK_MODEL (if set)
 * Any other failure fails immediately.
 */

const GEMINI_URL = 'https://generativelanguage.googleapis.com/v1beta/models';
export const GEMINI_TIMEOUT_MS = 9000;
export const RETRY_DELAY_MS = 1000;
const RETRYABLE = new Set([429, 503]);

/** Error whose screenText is safe to show on the off-air page. */
export class AgentError extends Error {
  constructor(screenText, status) {
    super(screenText);
    this.screenText = screenText;
    this.status = status;
  }
}

const defaultSleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** The ordered list of [model, attempts] to try. */
export function modelPlan(env) {
  const primary = env.GEMINI_MODEL?.trim();
  const fallback = env.GEMINI_FALLBACK_MODEL?.trim();
  if (!primary) return [];
  const plan = [[primary, 2]];
  if (fallback && fallback !== primary) plan.push([fallback, 1]);
  return plan;
}

/**
 * Ask Gemini for structured JSON. Resolves to the parsed JSON value.
 * @param {{ system: string, user: string, schema: object, temperature?: number }} req
 * @param {{ env?: object, fetch?: typeof fetch, sleep?: (ms:number)=>Promise<void>, log?: Function }} [deps]
 */
export async function generateJson(req, deps = {}) {
  const env = deps.env ?? process.env;
  const doFetch = deps.fetch ?? globalThis.fetch;
  const sleep = deps.sleep ?? defaultSleep;
  const log = deps.log ?? (() => {});

  const key = env.GEMINI_API_KEY;
  const plan = modelPlan(env);
  if (!key || plan.length === 0) throw new AgentError('AGENT NOT CONFIGURED');

  const body = JSON.stringify({
    systemInstruction: { parts: [{ text: req.system }] },
    contents: [{ role: 'user', parts: [{ text: req.user }] }],
    generationConfig: {
      responseMimeType: 'application/json',
      responseSchema: req.schema,
      temperature: req.temperature ?? 0.5,
      maxOutputTokens: 4096,
    },
  });

  let lastStatus = 0;
  for (const [model, attempts] of plan) {
    for (let attempt = 1; attempt <= attempts; attempt++) {
      const res = await doFetch(`${GEMINI_URL}/${encodeURIComponent(model)}:generateContent`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-goog-api-key': key },
        signal: AbortSignal.timeout(GEMINI_TIMEOUT_MS),
        body,
      });

      if (RETRYABLE.has(res.status)) {
        lastStatus = res.status;
        log(`gemini ${model} attempt ${attempt}: HTTP ${res.status}`);
        if (attempt < attempts) await sleep(RETRY_DELAY_MS);
        continue;
      }
      if (!res.ok) throw new AgentError(`AGENT ERROR ${res.status}`, res.status);

      const json = await res.json().catch(() => null);
      const text = json?.candidates?.[0]?.content?.parts?.map((p) => p?.text ?? '').join('');
      if (!text) throw new AgentError('NO PAGE RECEIVED');
      try {
        return JSON.parse(text);
      } catch {
        throw new AgentError('PAGE GARBLED IN TRANSMISSION');
      }
    }
  }
  throw new AgentError(
    lastStatus === 429 ? 'TOO MANY VIEWERS - TRY LATER' : 'AGENT OVERLOADED - TRY LATER',
    lastStatus,
  );
}
