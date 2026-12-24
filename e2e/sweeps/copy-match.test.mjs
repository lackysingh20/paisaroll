/** Proves the copy sweep. `node --test 'e2e/sweeps/*.test.mjs'`. */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { inApp, mismatches, normalise, quotes, same, sort } from './copy-match.mjs';

const strings = (...texts) => texts.map((text, i) => ({ text, rel: 'en.ts', line: i + 1 }));

test('the same words pass, whatever the quote marks, bold and last full stop', () => {
  assert.ok(same("What's inside", 'What’s inside'));
  assert.ok(same('**Save** my plan', 'Save my plan'));
  assert.ok(same('That month is closed.', 'That month is closed'));
});

test('amounts, dates, counts and names may differ', () => {
  assert.ok(same('₹28,500 of ₹50,000 spent', '{{spent}} of {{salary}} spent'));
  assert.ok(same('60 coins expire on 31 Dec', '{{count}} coins expire on {{date}}'));
  assert.ok(same('Good evening, {first name}', 'Good evening, {{name}}'));
  assert.equal(normalise('+20 coins'), normalise('+{{n}} coins'));
});

test('one word changed, added or left out is a mismatch, shown with the nearest string', () => {
  const app = strings('Set up from a bank statement', 'Upload bank statement');
  const doc = [
    { rel: 'screens.md', line: 1, screens: ['P-Setup'], text: 'Set up from a statement' },
  ];
  const [m] = mismatches(doc, app);
  assert.equal(m.nearest.text, 'Set up from a bank statement');
  assert.ok(m.closeness > 0.8);
  assert.equal(mismatches([{ ...doc[0], text: 'Upload bank statement' }], app).length, 0);
  assert.equal(mismatches([{ ...doc[0], text: 'Upload bank statment' }], app).length, 1);
});

test('a string that is all slots matches nothing by itself', () => {
  assert.ok(!same('Tap any category to move it', '{{usual}} · {{spends}}'));
  assert.ok(!same('Tap any category to move it', '{{text}}'));
});

test('a quote in pieces needs every piece', () => {
  const app = strings('PDF only', 'We delete the file');
  assert.ok(inApp('PDF only · We delete the file', app));
  assert.ok(!inApp('PDF only · We keep the file', app));
});

test('a quote cut short with … needs only its start', () => {
  assert.ok(inApp('No one depends…', strings('No one depends on my income')));
  assert.ok(!inApp('Someone depends…', strings('No one depends on my income')));
});

test('quotes come from a screen’s own row or section', () => {
  const doc = [
    '## 6. Tracker',
    'Before "any screen here" nothing counts',
    '### 6.10 P-Balance',
    '| Field | "Money in your bank" and "Save" |',
    '### 6.11 Rules',
    '"Not a screen either"',
  ].join('\n');
  assert.deepEqual(
    quotes('docs/product/prd-v1.md', doc).map((q) => [q.line, q.screens, q.text]),
    [[4, ['P-Balance'], 'Money in your bank']],
  );
  const row = '| P-Setup | Set up | `/setup` | P-Home ("Set up your money") |';
  assert.deepEqual(quotes('docs/product/screens.md', row)[0].screens, ['P-Setup']);
});

test('a new difference and a listed one that is gone are findings; the owner’s are not', () => {
  const list = [{ text: 'new words' }, { text: 'asked about' }, { text: 'a rule' }];
  const known = { 'asked about': ['ask', ''], 'a rule': ['note', ''], 'was fixed': ['ask', ''] };
  const { fresh, asked, gone } = sort(list, known);
  assert.deepEqual(fresh, [{ text: 'new words' }]);
  assert.deepEqual(asked, [{ text: 'asked about' }]);
  assert.deepEqual(gone, ['was fixed']);
});
