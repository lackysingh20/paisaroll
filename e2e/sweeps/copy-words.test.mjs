/** Proves the banned-words sweep. `node --test 'e2e/sweeps/*.test.mjs'`. */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { check } from './copy-words.mjs';

const ids = (text) => check(text).map((r) => r.id);

test('catches each copy-style §6 category', () => {
  for (const [text, id] of [
    ['We recommend this; our advice is to wait', 'advice'],
    ['Guaranteed returns', 'promise'],
    ['See your credit score', 'phase-2'],
    ["Don't lose your streak!", 'fear-streak'],
    ['You overspent this month', 'shame'],
    ['You saved more than others', 'comparison'],
    ['Win coins in the jackpot', 'gambling'],
    ['Coins worth ₹50', 'coins-as-money'],
    ['Hurry, limited time', 'urgency'],
    ['Needs / Wants / Saved', 'old-model'],
    ['Welcome to Shugyo', 'old-brand'],
  ])
    assert.ok(ids(text).includes(id), `${text} → ${id}`);
});

test('the disclaimer may say adviser and advice', () => {
  assert.deepEqual(
    ids(
      'PaisaRoll is not a bank, NBFC or SEBI-registered investment adviser, and nothing in the app is investment advice.',
    ),
    [],
  );
});

test('the share card footer (DIS-12, copy-style §7) may say advice, word for word only', () => {
  assert.deepEqual(ids('paisaroll.com · Not financial advice.'), []);
  assert.ok(ids('Take our advice. Not financial advice.').includes('advice'));
  assert.ok(ids('paisaroll.com · Not financial advice. Invest now.').includes('advice'));
});

test('passes the approved wording from copy-style §6', () => {
  for (const text of [
    'Keep your 6-day streak going',
    'New day, fresh start',
    'went over plan',
    'Coins have no cash value',
    'Not now',
    'earn coins',
  ])
    assert.deepEqual(ids(text), [], text);
});
