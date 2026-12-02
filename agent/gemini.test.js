/**
 * agent/gemini.test.js — retry and fallback policy, with a mocked fetch.
 * Run with: node --test agent/gemini.test.js
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateJson, modelPlan, AgentError, RETRY_DELAY_MS } from './gemini.js';

const ok = (value) => new Response(JSON.stringify({
  candidates: [{ content: { parts: [{ text: JSON.stringify(value) }] } }],
}), { status: 200 });
const status = (code) => new Response('{}', { status: code });

/** fetch mock that replays `responses` in order and records model names. */
function mock(responses) {
  const models = [];
  const fetch = async (url, init) => {
    models.push(/models\/([^:]+):/.exec(url)[1]);
    assert.equal(init.headers['x-goog-api-key'], 'k');
    return responses.shift() ?? status(500);
  };
  return { fetch, models };
}

const env = { GEMINI_API_KEY: 'k', GEMINI_MODEL: 'primary', GEMINI_FALLBACK_MODEL: 'backup' };
const req = { system: 's', user: 'u', schema: {} };

function run(responses, e = env) {
  const m = mock(responses);
  const sleeps = [];
  const p = generateJson(req, { env: e, fetch: m.fetch, sleep: async (ms) => { sleeps.push(ms); } });
  return { p, models: m.models, sleeps };
}

test('success on first try: one call, no sleep', async () => {
  const r = run([ok(['A'])]);
  assert.deepStrictEqual(await r.p, ['A']);
  assert.deepStrictEqual(r.models, ['primary']);
  assert.deepStrictEqual(r.sleeps, []);
});

for (const code of [429, 503]) {
  test(`${code}: retries the primary once after ~1s`, async () => {
    const r = run([status(code), ok({ rows: [] })]);
    assert.deepStrictEqual(await r.p, { rows: [] });
    assert.deepStrictEqual(r.models, ['primary', 'primary']);
    assert.deepStrictEqual(r.sleeps, [RETRY_DELAY_MS]);
  });

  test(`${code} twice: falls back to GEMINI_FALLBACK_MODEL`, async () => {
    const r = run([status(code), status(code), ok('fallback')]);
    assert.equal(await r.p, 'fallback');
    assert.deepStrictEqual(r.models, ['primary', 'primary', 'backup']);
  });
}

test('all models busy: AgentError with an in-medium message', async () => {
  const r = run([status(429), status(503), status(429)]);
  await assert.rejects(r.p, (err) => err instanceof AgentError && err.screenText === 'TOO MANY VIEWERS - TRY LATER');
  assert.deepStrictEqual(r.models, ['primary', 'primary', 'backup']);
});

test('no fallback configured: gives up after the retry', async () => {
  const r = run([status(503), status(503)], { GEMINI_API_KEY: 'k', GEMINI_MODEL: 'primary' });
  await assert.rejects(r.p, (err) => err.screenText === 'AGENT OVERLOADED - TRY LATER');
  assert.deepStrictEqual(r.models, ['primary', 'primary']);
});

test('other errors are not retried', async () => {
  const r = run([status(400)]);
  await assert.rejects(r.p, (err) => err.screenText === 'AGENT ERROR 400');
  assert.deepStrictEqual(r.models, ['primary']);
});

test('garbled JSON from the model is an AgentError', async () => {
  const garbled = new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: 'not json {' }] } }] }));
  await assert.rejects(run([garbled]).p, (err) => err.screenText === 'PAGE GARBLED IN TRANSMISSION');
});

test('missing key or model: not configured, no network call', async () => {
  for (const e of [{ GEMINI_MODEL: 'm' }, { GEMINI_API_KEY: 'k' }]) {
    const r = run([], e);
    await assert.rejects(r.p, (err) => err.screenText === 'AGENT NOT CONFIGURED');
    assert.deepStrictEqual(r.models, []);
  }
});

test('modelPlan ignores a fallback equal to the primary', () => {
  assert.deepStrictEqual(modelPlan({ GEMINI_MODEL: 'a', GEMINI_FALLBACK_MODEL: 'a' }), [['a', 2]]);
  assert.deepStrictEqual(modelPlan({ GEMINI_MODEL: 'a', GEMINI_FALLBACK_MODEL: ' b ' }), [['a', 2], ['b', 1]]);
});
