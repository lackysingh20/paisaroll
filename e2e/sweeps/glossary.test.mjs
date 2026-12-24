import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';

import { defined, problems, SOURCES } from './glossary.mjs';
import { ROOT } from './user-text.mjs';

const read = (path) => readFileSync(join(ROOT, path), 'utf8');

test('takes the IDs a table defines, not the ones its other cells mention', () => {
  const md = '| ID | Name | Exits |\n|---|---|---|\n| P-Home | Home | P-You |\n| W-01 | Web | — |';
  assert.deepEqual([...defined['Screens'](md)], ['P-Home', 'W-01']);
});

test('reads journeys from the index table only', () => {
  const md = '| J1 | First open | 0 | P-Intro |\n## J2. Skip path\nSee J3.';
  assert.deepEqual([...defined['Journeys'](md)], ['J1']);
});

test('reads a notification ID in front of its name', () => {
  const md = '| N01 OTP (SMS) | User taps Send |\n| I04 Freeze intro | Day 7 |\n| D02 | Off |';
  assert.deepEqual([...defined['Notifications'](md)], ['N01', 'I04', 'D02']);
});

test('numbers the owner decisions by their section letter', () => {
  const md = [
    '## B. Earlier items',
    '- **B1.** One.',
    '## C. Product gaps',
    '1. **Offline banner:** one line.',
    '   1. **nested:** no.',
    '- **H5.** Out of place.',
    '## E. Docs',
    '32-37. **Many:** one line.',
  ].join('\n');
  assert.deepEqual(
    [...defined['Owner decisions of 2026-12-24'](md)],
    ['B1', 'C1', 'H5', 'E32', 'E33', 'E34', 'E35', 'E36', 'E37'],
  );
});

test('reads the job names from the registry', () => {
  const ts =
    "export const JOB_NAMES = [\n  'coins',\n  'cycle-close',\n] as const;\nconst x = 'no';";
  assert.deepEqual([...defined['Scheduled jobs'](ts)], ['coins', 'cycle-close']);
});

const glossary = (...rows) =>
  ['## Journeys', '| ID | Meaning | Source |', '|---|---|---|', ...rows].join('\n');
const only = { Journeys: new Set(['J1', 'J2']) };

test('passes when each ID has one row with a meaning and a link', () => {
  const md = glossary('| J1 | First open | [a](b.md) |', '| J2 | Skip | [a](b.md) |');
  assert.deepEqual(problems(only, md), []);
});

test('reports an ID that is missing, unknown, repeated, empty or without a link', () => {
  const md = glossary(
    '| J1 |  | [a](b.md) |',
    '| J1 | Again | [a](b.md) |',
    '| J9 | Gone | none |',
  );
  assert.deepEqual(problems(only, md), [
    'Journeys J2: not in the glossary',
    'Journeys J1: no meaning on line 4',
    'Journeys J1: listed twice, on lines 4 and 5',
    'Journeys J9: on line 6, not defined in its source',
    'Journeys J9: no link on line 6',
  ]);
});

test('reports a section the glossary does not have', () => {
  assert.deepEqual(problems({ Screens: new Set(['P-Home']) }, glossary()), [
    'Screens: no such section',
  ]);
});

test('the glossary lists every ID its sources define', () => {
  const ids = Object.fromEntries(
    Object.entries(SOURCES).map(([kind, path]) => [kind, defined[kind](read(path))]),
  );
  for (const [kind, set] of Object.entries(ids)) assert.ok(set.size > 0, kind);
  assert.deepEqual(problems(ids, read('docs/glossary.md')), []);
});
