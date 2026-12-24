import assert from 'node:assert/strict';
import test from 'node:test';

import { textSelectors, unexplained, unused } from './flow-text-selectors.mjs';

const texts = (yaml) => textSelectors(yaml).map((s) => s.text);

test('reads a command that takes its text on the same line', () => {
  assert.deepEqual(
    textSelectors(`appId: x\n---\n- tapOn: 'Close'\n- assertNotVisible: "You've one"`),
    [
      { line: 3, text: 'Close' },
      { line: 4, text: "You've one" },
    ],
  );
});

test('reads text: under a selector, and visible: with the text itself', () => {
  const yaml = `---
- extendedWaitUntil:
    visible:
      text: 'All entries'
    timeout: 5000
- extendedWaitUntil:
    notVisible: Food
    timeout: 5000`;
  assert.deepEqual(texts(yaml), ['All entries', 'Food']);
});

test('leaves out a text that an id in the same selector already picks', () => {
  const after = `---\n- assertVisible:\n    id: share-card\n    text: '.*Rookie.*'`;
  const before = `---\n- assertVisible:\n    text: '.*Rookie.*'\n    id: share-card`;
  assert.deepEqual(texts(after), []);
  assert.deepEqual(texts(before), []);
});

test("an id on another element doesn't pick this one", () => {
  const relative = `---\n- tapOn:\n    text: 'Trip'\n    above:\n      id: goal-picker-back`;
  const next = `---\n- tapOn:\n    text: 'Trip'\n- tapOn:\n    id: goal-picker-back`;
  assert.deepEqual(texts(relative), ['Trip']);
  assert.deepEqual(texts(next), ['Trip']);
});

test('ignores typed text, env values, comments and the config above ---', () => {
  const yaml = `appId: x
name: Close
env:
  text: 'Close'
---
# - tapOn: 'Close'
- inputText: 'Trip'
- runFlow:
    file: a.yaml
    env:
      ID: spends-add`;
  assert.deepEqual(texts(yaml), []);
});

test('reads a selector inside a condition', () => {
  const yaml = `---\n- runFlow:\n    when:\n      visible: 'Open'\n    commands:\n      - tapOn: 'Downloads'`;
  assert.deepEqual(texts(yaml), ['Open', 'Downloads']);
});

test('undoes the escapes of a double-quoted text', () => {
  assert.deepEqual(texts(`---\n- tapOn: "didn't\\\\. \\"x\\""`), ['didn\'t\\. "x"']);
});

test('fails a text with no reason, and names where it is', () => {
  const found = [{ file: 'a/flow.yaml', line: 3, text: 'Close' }];
  assert.deepEqual(unexplained(found, [{ why: 'system', texts: ['Open'] }]), found);
  assert.deepEqual(unexplained(found, [{ why: 'no ID yet', texts: ['Close'] }]), []);
});

test('lists a reason whose text no flow uses any more', () => {
  const found = [{ file: 'a/flow.yaml', line: 3, text: 'Close' }];
  assert.deepEqual(unused(found, [{ why: 'no ID yet', texts: ['Close', 'Gone'] }]), ['Gone']);
});
