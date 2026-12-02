/**
 * router.test.js — unit and property-based tests for router.js
 * Run with: node --test router.test.js
 */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fc from 'fast-check';

import {
  InputStateMachine,
  lookupPage,
  PAGE_100_DATA,
  PAGE_NOT_FOUND,
} from './router.js';

// ---------------------------------------------------------------------------
// InputStateMachine — unit tests
// ---------------------------------------------------------------------------

describe('InputStateMachine', () => {
  it('idle: ignores non-digit characters', () => {
    const digits = [];
    const pages = [];
    const m = new InputStateMachine(d => digits.push(d), p => pages.push(p));

    for (const ch of ['a', ' ', '!', '\n', 'Enter', '']) {
      m.feed(ch);
    }

    assert.equal(m.state, 'idle');
    assert.deepEqual(digits, []);
    assert.deepEqual(pages, []);
  });

  it('idle: rejects 0 — stays idle, no callback', () => {
    const digits = [];
    const m = new InputStateMachine(d => digits.push(d), () => {});
    m.feed('0');
    assert.equal(m.state, 'idle');
    assert.deepEqual(digits, []);
  });

  it('idle: rejects 9 — stays idle, no callback', () => {
    const digits = [];
    const m = new InputStateMachine(d => digits.push(d), () => {});
    m.feed('9');
    assert.equal(m.state, 'idle');
    assert.deepEqual(digits, []);
  });

  it('idle: accepts 1–8 → transitions to state one, calls onDigit', () => {
    for (const d of ['1', '2', '3', '4', '5', '6', '7', '8']) {
      const digits = [];
      const m = new InputStateMachine(x => digits.push(x), () => {});
      m.feed(d);
      assert.equal(m.state, 'one', `expected state one after feeding ${d}`);
      assert.deepEqual(digits, [d]);
    }
  });

  it('state one: accepts any digit → transitions to state two, calls onDigit', () => {
    for (const d2 of ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9']) {
      const digits = [];
      const m = new InputStateMachine(x => digits.push(x), () => {});
      m.feed('1'); // move to state one
      digits.length = 0; // clear first callback
      m.feed(d2);
      assert.equal(m.state, 'two', `expected state two after feeding 1,${d2}`);
      assert.deepEqual(digits, ['1' + d2]);
    }
  });

  it('state two: accepts any digit → emits correct page number, resets to idle', () => {
    const cases = [
      { seq: ['1', '0', '0'], page: 100 },
      { seq: ['8', '9', '9'], page: 899 },
      { seq: ['2', '5', '5'], page: 255 },
      { seq: ['5', '0', '0'], page: 500 },
      { seq: ['1', '0', '1'], page: 101 },
    ];

    for (const { seq, page } of cases) {
      const pages = [];
      const m = new InputStateMachine(() => {}, p => pages.push(p));
      for (const ch of seq) m.feed(ch);
      assert.equal(m.state, 'idle', `expected idle after ${seq.join('')}`);
      assert.deepEqual(m.buffer, []);
      assert.deepEqual(pages, [page], `expected page ${page} from sequence ${seq.join('')}`);
    }
  });

  it('reset() returns machine to idle from any state', () => {
    // Reset from state one
    const m1 = new InputStateMachine(() => {}, () => {});
    m1.feed('3');
    assert.equal(m1.state, 'one');
    m1.reset();
    assert.equal(m1.state, 'idle');
    assert.deepEqual(m1.buffer, []);

    // Reset from state two
    const m2 = new InputStateMachine(() => {}, () => {});
    m2.feed('3');
    m2.feed('7');
    assert.equal(m2.state, 'two');
    m2.reset();
    assert.equal(m2.state, 'idle');
    assert.deepEqual(m2.buffer, []);
  });

  it('after reset, the machine accepts new input correctly', () => {
    const pages = [];
    const m = new InputStateMachine(() => {}, p => pages.push(p));
    m.feed('2');
    m.reset();
    m.feed('3'); // start fresh
    m.feed('0');
    m.feed('0');
    assert.deepEqual(pages, [300]);
  });
});

// ---------------------------------------------------------------------------
// lookupPage — unit tests
// ---------------------------------------------------------------------------

describe('lookupPage', () => {
  it('page 100 resolves to PAGE_100_DATA', async () => {
    const result = await lookupPage(100);
    assert.deepStrictEqual(result, PAGE_100_DATA);
  });

  it('unregistered page resolves with correct pageNumber string', async () => {
    const result = await lookupPage(200);
    assert.equal(result.pageNumber, '200');
  });

  it('unregistered page resolves with a rows array', async () => {
    const result = await lookupPage(500);
    assert.ok(Array.isArray(result.rows), 'rows should be an array');
    assert.ok(result.rows.length > 0, 'rows should be non-empty');
  });

  it('resolved value is never null or undefined', async () => {
    for (const n of [100, 101, 200, 500, 899, 0, 999]) {
      const result = await lookupPage(n);
      assert.notEqual(result, null);
      assert.notEqual(result, undefined);
    }
  });

  it('PAGE_NOT_FOUND fallback does not mutate the shared constant', async () => {
    await lookupPage(300);
    await lookupPage(400);
    // The shared PAGE_NOT_FOUND should still have an empty pageNumber
    assert.equal(PAGE_NOT_FOUND.pageNumber, '');
  });
});

// ---------------------------------------------------------------------------
// Property-based test: every emitted page number is in [100, 899]
// Validates: Requirements 1.3, 1.4, 1.6
// ---------------------------------------------------------------------------

describe('InputStateMachine property: emitted page numbers are always in [100, 899]', () => {
  it('holds for arbitrary digit sequences', () => {
    // Arbitrary non-empty strings of digit characters
    const digitChar = fc.constantFrom('0', '1', '2', '3', '4', '5', '6', '7', '8', '9');
    const digitString = fc.array(digitChar, { minLength: 1, maxLength: 20 });

    fc.assert(
      fc.property(digitString, (digits) => {
        const emitted = [];
        const m = new InputStateMachine(() => {}, p => emitted.push(p));
        for (const d of digits) m.feed(d);

        for (const page of emitted) {
          assert.ok(
            page >= 100 && page <= 899,
            `emitted page ${page} is outside [100, 899]`
          );
        }
      }),
      { numRuns: 1000 }
    );
  });
});
