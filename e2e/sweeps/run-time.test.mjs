import assert from 'node:assert/strict';
import test from 'node:test';

import { budget, longest, times } from './run-time.mjs';

const flow = (...steps) => ['appId: a', 'name: A', '---', ...steps].join('\n');
const none = () => assert.fail('no subflow expected');

test('reads each flow’s time from a nightly’s log, adding a flow that ran twice', () => {
  const log = [
    'job\tstep\t2026-12-24T04:07:46Z [Passed] J1 first open (3m 3s)',
    'job\tstep\t2026-12-24T04:09:46Z [Failed] Rewards badges (58s) (Assertion is false: id: x is visible)',
    'job\tstep\t2026-12-24T04:10:46Z [Passed] Screens you (1m)',
    'job\tstep\t2026-12-24T04:20:46Z [Passed] Screens you (1m 5s)',
  ].join('\n');
  assert.deepEqual(times(log), { 'J1 first open': 183, 'Rewards badges': 58, 'Screens you': 125 });
});

test('adds up a flow’s own limits, with Maestro’s where a step gives none', () => {
  const yaml = flow(
    '- extendedWaitUntil:',
    '    visible:',
    '      id: a',
    '    timeout: 10000',
    '- scrollUntilVisible:',
    '    element:',
    '      id: b',
    '- waitForAnimationToEnd',
    '- tapOn:',
    '    id: c',
  );
  assert.equal(longest(yaml, none), 10 + 20 + 15);
});

test('goes into subflows, blocks and repeats', () => {
  const sub = flow('- waitForAnimationToEnd:', '    timeout: 3000');
  const yaml = flow(
    '- runFlow: ../common/a.yaml',
    '- runFlow:',
    '    file: ../common/a.yaml',
    '    env:',
    '      ID: x',
    '- repeat:',
    '    times: 6',
    '    commands:',
    '      - extendedWaitUntil:',
    '          visible:',
    '            id: a',
    '          timeout: 5000',
    '- runFlow:',
    '    when:',
    '      visible:',
    '        id: a',
    '    commands:',
    '      - waitForAnimationToEnd:',
    '          timeout: 2000',
  );
  const asked = [];
  const read = (path) => (asked.push(path), sub);
  assert.equal(longest(yaml, read), 3 + 3 + 30 + 2);
  assert.deepEqual(asked, ['../common/a.yaml', '../common/a.yaml']);
});

test('leaves out a block for Android', () => {
  const yaml = flow(
    '- runFlow:',
    '    when:',
    '      platform: Android',
    '    commands:',
    '      - waitForAnimationToEnd',
  );
  assert.equal(longest(yaml, none), 0);
});

test('a flow is over when its limits need more than the job has left', () => {
  const last = { otherSeconds: 600, flows: { A: 60, B: 240 } };
  const flows = [
    { name: 'A', longest: 400 },
    { name: 'B', longest: 300 },
  ];
  // 20 minutes, less 10 for the rest of the job and 5 for the flows, leaves 5.
  const res = budget({ limitSeconds: 1200, last, flows });
  assert.equal(res.spare, 300);
  assert.deepEqual(res.over, [{ name: 'A', longest: 400, time: 60, extra: 340 }]);
});

test('a flow with no time yet counts as the middle one, and a flow no longer run doesn’t', () => {
  const last = { otherSeconds: 0, flows: { A: 10, B: 30, C: 100, Gone: 500 } };
  const flows = ['A', 'B', 'C', 'New'].map((name) => ({ name, longest: 0 }));
  const res = budget({ limitSeconds: 1000, last, flows });
  assert.deepEqual(res.untimed, ['New']);
  assert.equal(res.spare, 1000 - 140 - 30);
});
