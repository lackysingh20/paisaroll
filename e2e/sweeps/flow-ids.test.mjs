import assert from 'node:assert/strict';
import { test } from 'node:test';

import { appIds, check, fitsTemplate, flowIds, known } from './flow-ids.mjs';

const ids = appIds([
  '<Card testID="home-first-spend">',
  '<ChipGroup testID="quiz-city" />',
  '<AmountInput testID={`quiz-${field}`} />',
  '<Card testID={`goal-${goal.id}`} />',
]);

test('exact IDs and component suffixes pass', () => {
  assert.equal(known('home-first-spend', ids), true);
  assert.equal(known('quiz-city-Pune', ids), true);
  assert.equal(known('quiz-salary-box', ids), true);
  assert.equal(known('quiz-emis-chips-zero', ids), true);
});

test('unknown IDs fail', () => {
  // A template plus a chip-style suffix: `goal-${goal.id}` must not admit "goal-suggested-start".
  assert.equal(known('goal-suggested-start', ids), false);
  assert.equal(known('home-frist-spend', ids), false);
  assert.equal(known('reveal-save', ids), false);
  assert.equal(known('quiz-salary-box-extra', ids), false);
});

test('templates match one word per gap, with no hyphens', () => {
  assert.equal(fitsTemplate(['quiz-', ''], 'quiz-salary'), true);
  assert.equal(fitsTemplate(['quiz-', ''], 'quiz-'), false);
  assert.equal(fitsTemplate(['quiz-', ''], 'quiz-salary-box'), false);
  assert.equal(fitsTemplate(['plan-', '-', ''], 'plan-step-3'), true);
  assert.equal(fitsTemplate(['level-step-', ''], 'level-step-12'), true);
  assert.equal(fitsTemplate(['level-step-', ''], 'level-stop-1'), false);
});

test('reads id lines from a flow', () => {
  assert.deepEqual(flowIds("- tapOn:\n    id: reveal-save\n- assertVisible:\n    id: 'plan'\n"), [
    { id: 'reveal-save', line: 2 },
    { id: 'plan', line: 4 },
  ]);
});

test('every flow in the repo uses known IDs', () => {
  const { flows, findings } = check();
  assert.ok(flows > 0);
  assert.deepEqual(findings, []);
});
