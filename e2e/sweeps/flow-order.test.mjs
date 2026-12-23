import assert from 'node:assert/strict';
import test from 'node:test';

import { problems, starvedWaits } from './flow-order.mjs';

const flows = [
  { path: 'j01-first-open/flow.yaml', name: 'J1 first open' },
  { path: 'j04-daily-habit/flow.yaml', name: 'J4 daily habit' },
  { path: 'rewards/flow.yaml', name: 'Rewards' },
];

test('passes when every ordered name is a flow the globs pick up', () => {
  assert.deepEqual(
    problems({ globs: ['j*/*', 'rewards/*'], order: ['J1 first open', 'Rewards'] }, flows),
    [],
  );
});

test('fails an ordered flow whose folder the globs leave out (run 50576280358)', () => {
  assert.deepEqual(
    problems({ globs: ['j*/*'], order: ['J1 first open', 'Rewards', 'J4 daily habit'] }, flows),
    ['"Rewards" is in flowsOrder, but rewards/flow.yaml is not picked up by flows: j*/*'],
  );
});

test('fails an ordered name that no flow has', () => {
  assert.deepEqual(problems({ globs: ['j*/*'], order: ['J4 daily habbit'] }, flows), [
    '"J4 daily habbit" is in flowsOrder, but no flow has that name',
  ]);
});

const flow = (...steps) => ['appId: com.paisaroll.app', '---', ...steps].join('\n');
const OPTIONAL_TAP = ['- tapOn:', '    id: home-analytics-not-now', '    optional: true'];
const WAIT = ['- extendedWaitUntil:', '    visible:', '      id: add-button', '    timeout: 10000'];
const RESTART = ['- waitForAnimationToEnd:', '    timeout: 3000'];

test('finds a wait that follows an optional step (J4, iOS run 51198346893)', () => {
  assert.deepEqual(starvedWaits(flow('- launchApp', ...OPTIONAL_TAP, ...WAIT)), [
    { line: 7, step: 4 },
  ]);
});

test('passes when waitForAnimationToEnd starts the count again, or the wait is not next', () => {
  assert.deepEqual(starvedWaits(flow(...OPTIONAL_TAP, ...RESTART, ...WAIT)), []);
  assert.deepEqual(starvedWaits(flow(...OPTIONAL_TAP, '- launchApp', ...WAIT)), []);
  assert.deepEqual(starvedWaits(flow('- tapOn:', '    id: add-button', ...WAIT)), []);
});

test('finds a wait after a `when: visible` block, whatever the block ends with', () => {
  const block = [
    '- runFlow:',
    '    when:',
    '      visible:',
    '        id: home-reminders-sheet',
    '    commands:',
    '      - tapOn:',
    '          id: home-reminders-not-now',
  ];
  assert.deepEqual(starvedWaits(flow(...block, '# a comment', ...WAIT)), [{ line: 11, step: 3 }]);
});

test('finds the pair inside a nested command list, but not across lists', () => {
  const nested = [...OPTIONAL_TAP, ...WAIT].map((l) => `      ${l}`);
  const loop = ['- repeat:', '    times: 3', '    commands:'];
  assert.deepEqual(starvedWaits(flow(...loop, ...nested)), [{ line: 9, step: 6 }]);
});

test('a common subflow must not end with an optional step: its caller pays', () => {
  const yaml = flow('- openLink: ${LINK}', '- tapOn:', '    text: Open', '    optional: true');
  assert.deepEqual(starvedWaits(yaml), []);
  assert.deepEqual(starvedWaits(yaml, { common: true }), [{ line: null, step: 4 }]);
});
