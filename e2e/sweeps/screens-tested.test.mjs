/** Proves the screens-tested sweep. `node --test 'e2e/sweeps/*.test.mjs'`. */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { FILES, findings, rows } from './screens-tested.mjs';

const doc = (...lines) => `# Screens

## 1. First run

| ID | Route | Exits | States |
|---|---|---|---|
| P-A | \`/a\` | P-B · back | L · E |
| P-B | \`/b\` | — | — (on the phone) |
${lines.join('\n')}

## 2. Notes

| ID | Why |
|---|---|
| P-Z | not a screen table |
`;
const sources = (changes = {}) => ({
  screens: `export const EVERY_SCREEN: EveryScreen[] = [
  { id: 'P-A', open: '/a' },
  {
    id: 'P-B',
  },
];

export const NOT_A_SCREEN: Record<string, string> = {
  'P-Later': 'not built',
};
`,
  states: `const STATES: Record<string, Case> = {\n  'P-A': {\n    L: loads('P-Q'),\n  },\n};\n`,
  exits: `const EXITS: Record<string, Case> = {\n  'P-A': { 'P-B': goes() },\n};\n`,
  ...changes,
});
const LATER = '| P-Later | `/later` | back | L |';

test('the doc’s screen tables are read, and a dash lists nothing, with or without a note', () => {
  assert.deepEqual(rows(doc()), [
    { id: 'P-A', states: true, exits: true },
    { id: 'P-B', states: false, exits: false },
  ]);
});

test('every screen tested, or not built with a reason: nothing found', () => {
  assert.deepEqual(findings(doc(LATER), sources()), []);
});

test('a new row fails three times: not opened, no states, no exits', () => {
  const found = findings(doc(LATER, '| P-New | `/new` | back | O |'), sources());
  assert.equal(found.length, 3);
  assert.ok(found.every((line) => line.startsWith('P-New: ')));
});

test('a table that only mentions the screen inside another’s row doesn’t count', () => {
  const exits = sources().exits.replace("'P-A': {", "'P-B': { 'P-A': x, ");
  const found = findings(doc(LATER), sources({ exits }));
  assert.deepEqual(found, [`P-A: its row lists exits, and ${FILES.exits} has no test of them`]);
});

test('a test of a screen the doc no longer has fails', () => {
  assert.deepEqual(findings(doc(), sources()), [
    `P-Later: in ${FILES.screens}, not in docs/product/screens.md`,
  ]);
});

test('a missing file or table, or a doc with no tables, fails instead of passing', () => {
  assert.deepEqual(findings(doc(LATER), sources({ states: null })), [`${FILES.states}: no STATES`]);
  assert.equal(findings('# Screens', sources()).length, 1);
});
