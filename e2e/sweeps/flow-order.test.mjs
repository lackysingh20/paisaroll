import assert from 'node:assert/strict';
import test from 'node:test';

import { problems } from './flow-order.mjs';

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
