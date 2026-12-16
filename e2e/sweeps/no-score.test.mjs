/** Proves the sweep catches what it must and passes what it may. `node --test 'e2e/sweeps/*.test.mjs'`. */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { check } from './no-score.mjs';
import { literals, stripComments } from './user-text.mjs';

test('catches every forbidden form', () => {
  for (const [text, rule] of [
    ['Your money score is 72', 'score'],
    ['You rank in the top 10%', 'rank'],
    ['+20 points', 'points'],
    ['You reached Level 3', 'level-number'],
    ['level-2 unlocked', 'level-number'],
    ['12 of 20 built', 'of-20'],
    ['8/20', 'of-20'],
    ['3 planks to go', 'plank'],
  ])
    assert.ok(check(text).includes(rule), `${text} → ${rule}`);
});

test('push and SMS text may not carry a rupee amount; app text may', () => {
  assert.deepEqual(check('You saved ₹500 today', 'push'), ['push-rupee']);
  assert.deepEqual(check('Spent {{amount}}', 'push'), ['push-rupee']);
  assert.deepEqual(check('You saved ₹500 today', 'app'), []);
});

test('passes ordinary copy, identity names and the shadow token', () => {
  for (const text of [
    'You are The Grinder',
    'Next: emergency fund ₹50,000 → The Strategist',
    'Step 2 of 5',
    'level1',
    'Find your money level',
  ])
    assert.deepEqual(check(text), [], text);
});

test('reads literals and JSX text but not comments', () => {
  const src = stripComments(
    "// score in a comment\nconst a = 'Hello there';\n/* rank */ <Text>Your level</Text>",
  );
  assert.deepEqual(
    literals(src).map((l) => l.text),
    ['Hello there', 'Your level'],
  );
});
