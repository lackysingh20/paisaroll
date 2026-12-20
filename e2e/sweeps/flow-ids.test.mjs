import assert from 'node:assert/strict';
import { test } from 'node:test';

import { appIds, check, envValues, expandId, fitsTemplate, flowIds, known } from './flow-ids.mjs';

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
  // Chip values can be snake_case ids (category eating_out, goal tile new_phone).
  assert.equal(known('quiz-city-eating_out', ids), true);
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

test('a pattern ID passes when it fits a template with a record id and matches no exact ID', () => {
  // Rows keyed by a server or outbox id (uuid) or a cycle start (date) can only be picked by pattern.
  assert.equal(known('goal-[0-9a-f]{8}-[0-9a-f-]+', ids), true);
  // Matches no template: an unknown prefix.
  assert.equal(known('gaol-[0-9a-f]{8}-[0-9a-f-]+', ids), false);
  // Also matches an exact ID, so Maestro could tap the wrong element.
  assert.equal(known('home-.+', ids), false);
  // Not a valid pattern.
  assert.equal(known('goal-[0-9a-f', ids), false);
});

test("a gap written with replace(/_/g, '-') takes hyphenated words", () => {
  const hy = appIds([
    "<Row testID={`privacy-consent-${type.replace(/_/g, '-')}-switch`} />",
    '<Card testID={`goal-${goal.id}`} />',
  ]);
  assert.equal(known('privacy-consent-parser-improvement-switch', hy), true);
  assert.equal(known('privacy-consent-marketing-switch', hy), true);
  assert.equal(known('privacy-consent--switch', hy), false);
  assert.equal(known('privacy-consent-parser-improvement-', hy), false);
  // Other gaps still take one word without hyphens.
  assert.equal(known('goal-suggested-start', hy), false);
});

test("a gap that is the component's own testID prop takes a known exact ID", () => {
  const pre = appIds([
    '<OtpForm testID="export-otp" />',
    '<TextField testID={`${props.testID}-send-code`} />',
    '<View testID={`${testID}-back`} />',
    '<Card testID="faq-screen" />',
  ]);
  assert.equal(known('export-otp-send-code', pre), true);
  assert.equal(known('faq-screen-back', pre), true);
  assert.equal(known('export-oops-send-code', pre), false);
  assert.equal(known('-send-code', pre), false);
});

test('reads id lines from a flow', () => {
  assert.deepEqual(flowIds("- tapOn:\n    id: reveal-save\n- assertVisible:\n    id: 'plan'\n"), [
    { id: 'reveal-save', line: 2 },
    { id: 'plan', line: 4 },
  ]);
});

test('collects env values that flows pass', () => {
  const vars = envValues([
    "env:\n  TEST_PHONE: '9000000001'\n",
    '- runFlow:\n    file: q.yaml\n    env:\n      FAMILY_HEALTH: na\n',
    '    env:\n      FAMILY_HEALTH: unknown # J3\n',
  ]);
  assert.deepEqual([...vars.get('FAMILY_HEALTH')], ['na', 'unknown']);
  assert.deepEqual([...vars.get('TEST_PHONE')], ['9000000001']);
});

test('an id with ${NAME} expands to every value passed for NAME', () => {
  const vars = new Map([['F', new Set(['na', 'unknown'])]]);
  assert.deepEqual(expandId('quiz-familyHealth-${F}', vars), {
    ids: ['quiz-familyHealth-na', 'quiz-familyHealth-unknown'],
    unset: [],
  });
  assert.deepEqual(expandId('plain', vars), { ids: ['plain'], unset: [] });
  assert.deepEqual(expandId('x-${NOPE}', vars), { ids: [], unset: ['NOPE'] });
});

test('every flow in the repo uses known IDs', () => {
  const { flows, findings } = check();
  assert.ok(flows > 0);
  assert.deepEqual(findings, []);
});
