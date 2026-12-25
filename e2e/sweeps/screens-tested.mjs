/**
 * Every screen in docs/product/screens.md is under test, so a row added to the doc fails here until
 * it has:
 * - a line in `EVERY_SCREEN` (apps/mobile/src/features/testing/every-screen.tsx), which opens it for
 *   the tests that go through all screens, or a reason in `NOT_A_SCREEN`;
 * - a states test in `STATES` (features/screen-states.test.tsx), if its row lists states;
 * - an exits test in `EXITS` (features/screen-exits.test.tsx), if its row lists exits.
 * A test of a screen that is no longer in the doc fails too. Whether each state and exit has its own
 * check is for those two test files: they compare their keys with the row.
 *
 * Run: node e2e/sweeps/screens-tested.mjs
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

import { ROOT } from './user-text.mjs';

const DOC = 'docs/product/screens.md';
const FEATURES = 'apps/mobile/src/features';
export const FILES = {
  screens: `${FEATURES}/testing/every-screen.tsx`,
  states: `${FEATURES}/screen-states.test.tsx`,
  exits: `${FEATURES}/screen-exits.test.tsx`,
};

/** The doc's rows: `{ id, states, exits }`, where `states` and `exits` say whether the row lists any ("— (Reduce Motion: fade)" is none). */
export function rows(doc) {
  const out = [];
  for (const section of doc.split(/^## /m)) {
    const cells = (line) => line.split(/(?<!\\)\|/).map((c) => c.trim());
    const table = section.split('\n').filter((l) => l.startsWith('|'));
    if (!table.length) continue;
    const head = cells(table[0]);
    const [states, exits] = [head.indexOf('States'), head.indexOf('Exits')];
    if (states < 0 && exits < 0) continue;
    const some = (row, at) => at >= 0 && !/^(—.*)?$/.test(row[at] ?? '');
    for (const row of table.slice(2).map(cells))
      if (row[1]?.startsWith('P-'))
        out.push({ id: row[1], states: some(row, states), exits: some(row, exits) });
  }
  return out;
}

/** The body of `const <name>… = {` or `[`, up to the line that closes it. */
function table(source, name) {
  const from = source.search(new RegExp(`^(?:export )?const ${name}\\b`, 'm'));
  if (from < 0) return null;
  const rest = source.slice(from);
  return rest.slice(0, rest.search(/^[}\]];/m));
}
const keys = (body) => new Set([...body.matchAll(/^ {2}'(P-[^']+)':/gm)].map((m) => m[1]));

/** What is missing, as lines to print. `sources` has the text of each file in `FILES`, or null. */
export function findings(doc, sources) {
  const out = [];
  const read = (file, name) => {
    const body = sources[file] === null ? null : table(sources[file], name);
    if (body === null) out.push(`${FILES[file]}: no ${name}`);
    return body;
  };
  const list = read('screens', 'EVERY_SCREEN');
  const not = read('screens', 'NOT_A_SCREEN');
  const states = read('states', 'STATES');
  const exits = read('exits', 'EXITS');
  const all = rows(doc);
  if (!all.length) out.push(`${DOC}: no screen tables`);
  if (out.length) return out;

  const opened = new Set([
    ...[...list.matchAll(/\bid: '(P-[^']+)'/g)].map((m) => m[1]),
    ...[...list.matchAll(/\bquiz\((\d)\)/g)].map((m) => `P-Quiz${m[1]}`),
  ]);
  const reasons = keys(not);
  const tested = { states: keys(states), exits: keys(exits) };
  // P-Splash has no screen of its own to open, but it has states and exits; the rest aren't built.
  const notBuilt = (id) => reasons.has(id) && !tested.states.has(id) && !tested.exits.has(id);

  for (const row of all) {
    if (!opened.has(row.id) && !reasons.has(row.id))
      out.push(`${row.id}: not in EVERY_SCREEN (${FILES.screens}), and no reason in NOT_A_SCREEN`);
    if (notBuilt(row.id)) continue;
    for (const what of ['states', 'exits'])
      if (row[what] && !tested[what].has(row.id))
        out.push(`${row.id}: its row lists ${what}, and ${FILES[what]} has no test of them`);
  }
  const known = new Set(all.map((r) => r.id));
  for (const [file, ids] of [
    ['screens', new Set([...opened, ...reasons])],
    ['states', tested.states],
    ['exits', tested.exits],
  ])
    for (const id of ids) if (!known.has(id)) out.push(`${id}: in ${FILES[file]}, not in ${DOC}`);
  return out;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const text = (path) =>
    existsSync(join(ROOT, path)) ? readFileSync(join(ROOT, path), 'utf8') : null;
  const doc = text(DOC);
  const found = findings(
    doc,
    Object.fromEntries(Object.entries(FILES).map(([k, path]) => [k, text(path)])),
  );
  for (const line of found) console.log(line);
  console.log(`screens-tested: ${rows(doc).length} screens, ${found.length} problems`);
  process.exitCode = found.length ? 1 : 0;
}
