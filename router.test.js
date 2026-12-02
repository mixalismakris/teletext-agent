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
  QuestionMode,
  buildAskPage,
  questionInputText,
  isQuestionChar,
  formatPageNumber,
  ASK_MAX_LENGTH,
} from './router.js';
import { checkPage } from './agent/sanitize.js';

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

  it('unregistered page resolves with pageNumber in P100 format', async () => {
    const result = await lookupPage(555);
    assert.equal(result.pageNumber, 'P555');
  });

  it('page 200 resolves to the ASK ANYTHING intro page', async () => {
    const result = await lookupPage(200);
    assert.equal(result.pageNumber, 'P200');
    assert.deepStrictEqual(result, buildAskPage('', true));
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

  it('PAGE NOT FOUND is a full in-medium page with a way back', async () => {
    const result = await lookupPage(555);
    assert.deepStrictEqual(checkPage(result), []);
    const text = result.rows.flat().map((s) => s.text).join('\n');
    assert.match(text, /PAGE NOT FOUND/);
    assert.match(text, /PRESS 100 FOR THE INDEX/);
    assert.ok(result.rows.length > 3, 'more than a single line');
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

// ---------------------------------------------------------------------------
// Pages fit the medium
// ---------------------------------------------------------------------------

describe('static pages fit the medium', () => {
  it('formatPageNumber uses the P100 format', () => {
    assert.equal(formatPageNumber(555), 'P555');
    assert.equal(formatPageNumber(100), 'P100');
  });

  it('page 100 is the real index: tagline, 200 and 300, no fake news', () => {
    assert.deepStrictEqual(checkPage(PAGE_100_DATA), []);
    const text = PAGE_100_DATA.rows.map((r) => r.map((s) => s.text).join('')).join('\n');
    assert.match(text, /^ TELETEXT AGENT/);
    assert.match(text, /EVERY PAGE IS WRITTEN BY AN AI AGENT/);
    assert.match(text, / 200 {2}ASK ANYTHING/);
    assert.match(text, / 300 {2}LIVE: ATHENS WEATHER \+ WORLD NEWS/);
    assert.match(text, /TYPE A PAGE NUMBER/);
    assert.match(text, /KIROWEEN 2026/);
    assert.doesNotMatch(text, /\(C\) 2025|FTSE|ARSENAL/);
  });

  it('ask page passes checkPage for any question', () => {
    fc.assert(
      fc.property(fc.string({ maxLength: ASK_MAX_LENGTH }), fc.boolean(), (raw, typing) => {
        const m = new QuestionMode();
        m.enterPage();
        for (const ch of raw) m.key(ch);
        assert.deepStrictEqual(checkPage(buildAskPage(m.question, typing)), []);
      }),
      { numRuns: 300 },
    );
  });
});

// ---------------------------------------------------------------------------
// QuestionMode — page 200 question buffer
// ---------------------------------------------------------------------------

function typed(text) {
  const m = new QuestionMode();
  m.enterPage();
  for (const ch of text) m.key(ch);
  return m;
}

describe('QuestionMode', () => {
  it('starts off; digits navigate', () => {
    const m = new QuestionMode();
    assert.equal(m.state, 'off');
    assert.deepEqual(m.key('2'), { type: 'digit' });
    assert.deepEqual(m.key('a'), { type: 'ignore' });
    assert.deepEqual(m.key('Enter'), { type: 'ignore' });
  });

  it('typing: printable keys append uppercase, digits are part of the question', () => {
    const m = typed('why 1984?');
    assert.equal(m.state, 'typing');
    assert.equal(m.question, 'WHY 1984?');
  });

  it('typing: ignores non-printable keys and markup characters', () => {
    const m = typed('A');
    for (const k of ['Shift', 'ArrowLeft', 'Tab', 'F5', '*', '#', '`', '<', '>', 'é', '🔥']) {
      assert.deepEqual(m.key(k), { type: 'ignore' }, k);
    }
    assert.equal(m.question, 'A');
    assert.equal(isQuestionChar('?'), true);
  });

  it('typing: Backspace deletes; on empty it is ignored', () => {
    const m = typed('AB');
    assert.deepEqual(m.key('Backspace'), { type: 'edit' });
    assert.equal(m.question, 'A');
    m.key('Backspace');
    assert.deepEqual(m.key('Backspace'), { type: 'ignore' });
    assert.equal(m.question, '');
  });

  it('typing: question is capped at 200 characters', () => {
    const m = typed('X'.repeat(250));
    assert.equal(m.question.length, ASK_MAX_LENGTH);
  });

  it('typing: Enter submits the trimmed question; empty question is ignored', () => {
    assert.deepEqual(typed('   ').key('Enter'), { type: 'ignore' });
    const m = typed('  hello  ');
    assert.deepEqual(m.key('Enter'), { type: 'submit', question: 'HELLO' });
    assert.equal(m.state, 'loading');
  });

  it('typing: Escape leaves question mode, then digits navigate', () => {
    const m = typed('abc');
    assert.deepEqual(m.key('Escape'), { type: 'exit' });
    assert.equal(m.state, 'idle');
    assert.equal(m.question, '');
    assert.deepEqual(m.key('3'), { type: 'digit' });
  });

  it('loading: digits navigate, Enter is ignored', () => {
    const m = typed('q');
    m.key('Enter');
    assert.deepEqual(m.key('1'), { type: 'digit' });
    assert.deepEqual(m.key('Enter'), { type: 'ignore' });
  });

  it('after the answer: digits navigate, Enter starts a new question', () => {
    const m = typed('q');
    m.key('Enter');
    m.answerShown();
    assert.equal(m.state, 'idle');
    assert.deepEqual(m.key('5'), { type: 'digit' });
    assert.deepEqual(m.key('Enter'), { type: 'new-question' });
    assert.equal(m.state, 'typing');
    assert.equal(m.question, '');
  });

  it('leavePage returns to off from any state', () => {
    const m = typed('abc');
    m.leavePage();
    assert.equal(m.state, 'off');
    assert.equal(m.question, '');
  });

  it('answerShown does nothing unless a question was loading', () => {
    const m = typed('abc');
    m.answerShown();
    assert.equal(m.state, 'typing');
  });
});

describe('questionInputText', () => {
  it('empty question shows "? _"', () => {
    assert.equal(questionInputText(''), '? _');
  });

  it('shows only the last 38 characters and never exceeds 40', () => {
    const q = 'ABCDEFGHIJ'.repeat(5); // 50 chars
    const text = questionInputText(q);
    assert.equal(text, '? ' + q.slice(-38));
    assert.equal(text.length, 40);
    assert.equal(questionInputText('A'.repeat(37)), '? ' + 'A'.repeat(37) + '_');
  });
});
