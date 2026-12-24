import assert from 'node:assert/strict';
import { test } from 'node:test';
import { check, problems } from './masvs-tests.mjs';

const files = ['a/one.test.ts', 'b/two.test.ts', 'c/two.test.ts', 'e2e/sweeps/x.mjs'];
const row = (control, status, evidence) =>
  `| **MASVS-${control}** Title | ${status} | ${evidence} | — |`;
const entry = (file, controls) => `| \`${file}\` | ${controls} |`;
const found = (...lines) => problems(lines.join('\n'), files).problems;

test('passes when the rows, the files and the table agree', () => {
  assert.deepEqual(
    found(
      row('AUTH-1', 'Done', 'x (`one.test.ts`)'),
      row('CODE-4', 'Partly', '`a/one.test.ts`, `e2e/sweeps/x.mjs`'),
      entry('a/one.test.ts', 'AUTH-1, CODE-4'),
      entry('e2e/sweeps/x.mjs', 'CODE-4'),
    ),
    [],
  );
});

test('a Done row with no test fails; a Partly or N/A row may have none', () => {
  assert.deepEqual(
    found(
      row('AUTH-1', 'Done', '`app/x.ts`'),
      row('AUTH-2', 'N/A', 'later'),
      row('AUTH-3', 'Partly', '—'),
    ),
    ['AUTH-1 is Done and names no test'],
  );
});

test('a name that is no file, or more than one, fails', () => {
  assert.deepEqual(found(row('AUTH-1', 'Done', '`gone.test.ts` `two.test.ts`')), [
    'AUTH-1 names gone.test.ts, which is 0 files',
    'AUTH-1 names two.test.ts, which is 2 files',
  ]);
});

test('a test missing from the table, left in it, or under the wrong control fails', () => {
  assert.equal(found(row('AUTH-1', 'Done', '`one.test.ts`')).length, 1);
  assert.equal(found(entry('a/one.test.ts', 'AUTH-1')).length, 1);
  assert.equal(
    found(row('AUTH-1', 'Done', '`one.test.ts`'), entry('a/one.test.ts', 'CODE-4')).length,
    1,
  );
});

test('the checklist in the repo is in step with its tests', () => {
  const { problems: real, byTest } = check();
  assert.deepEqual(real, []);
  assert.ok(byTest.size > 50, `only ${byTest.size} tests read`);
});
