/**
 * docs/glossary.md must list every screen, journey, decision, notification and scheduled job once,
 * with a meaning and a link, and nothing its source doesn't define. The sources are the tables that
 * give each ID its meaning (SOURCES), so a new screen or a dropped job fails here until the
 * glossary follows. Whether a link works is `doc-links.mjs`'s check; whether a meaning is right is
 * a reader's. The self-test runs this on the real files, so CI needs no step of its own.
 *
 * Run: node e2e/sweeps/glossary.mjs
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { ROOT } from './user-text.mjs';

const GLOSSARY = 'docs/glossary.md';

/** Each glossary section, and the file that defines its IDs. */
export const SOURCES = {
  Screens: 'docs/product/screens.md',
  Journeys: 'docs/product/journeys.md',
  'Master-plan decisions': 'docs/plans/master-plan.md',
  'Conflict-log decisions': 'docs/business/conflict-log.md',
  'Owner decisions of 2026-12-24': 'docs/business/owner-decisions-2026-12-24.md',
  Notifications: 'docs/product/notifications.md',
  'Scheduled jobs': 'apps/api/src/jobs/registry.ts',
};

/** The IDs `re` finds at the start of a table row. */
const rowIds = (re) => (md) => new Set([...md.matchAll(re)].map((m) => m[1]));

/** Sections A to M: `- **B1.**` as written, and a plain `3.` or `23–26.` under its letter. */
function ownerDecisions(md) {
  const ids = new Set();
  let letter = '';
  for (const line of md.split('\n')) {
    letter = /^## ([A-Z])\. /.exec(line)?.[1] ?? letter;
    const named = /^- \*\*([A-Z]\d+)\b/.exec(line);
    const numbered = /^(\d+)(?:[–-](\d+))?\. /.exec(line);
    if (named) ids.add(named[1]);
    else if (numbered && letter) {
      const last = Number(numbered[2] ?? numbered[1]);
      for (let n = Number(numbered[1]); n <= last; n++) ids.add(`${letter}${n}`);
    }
  }
  return ids;
}

function jobNames(ts) {
  const list = /JOB_NAMES = \[([^\]]*)\]/.exec(ts)?.[1] ?? '';
  return new Set([...list.matchAll(/'([^']+)'/g)].map((m) => m[1]));
}

export const defined = {
  Screens: rowIds(/^\| (P-\w+|[AW]-\d+) \|/gm),
  Journeys: rowIds(/^\| (J\d+) \|/gm),
  'Master-plan decisions': rowIds(/^\| ([CD]\d+) \|/gm),
  'Conflict-log decisions': rowIds(/^\| (\d+) \|/gm),
  'Owner decisions of 2026-12-24': ownerDecisions,
  Notifications: rowIds(/^\| ([NID]\d\d)\b/gm),
  'Scheduled jobs': jobNames,
};

/** The glossary's rows by `## ` section: `{ id, line, meaning, source }`. */
function sections(md) {
  const out = new Map();
  let rows = null;
  md.split('\n').forEach((text, i) => {
    const heading = /^## (.+)$/.exec(text);
    if (heading) out.set(heading[1], (rows = []));
    if (!rows || !text.startsWith('| ') || text.startsWith('| ID |')) return;
    const [id, meaning = '', source = ''] = text
      .split(/(?<!\\)\|/)
      .slice(1, -1)
      .map((c) => c.trim());
    rows.push({ id: id.replace(/`/g, ''), line: i + 1, meaning, source });
  });
  return out;
}

/** `ids` maps each section to the IDs its source defines. */
export function problems(ids, md) {
  const found = [];
  const listed = sections(md);
  for (const [kind, wanted] of Object.entries(ids)) {
    const rows = listed.get(kind);
    if (!rows) {
      found.push(`${kind}: no such section`);
      continue;
    }
    const firstLine = new Map();
    const bad = [];
    for (const { id, line, meaning, source } of rows) {
      if (firstLine.has(id)) {
        bad.push(`${kind} ${id}: listed twice, on lines ${firstLine.get(id)} and ${line}`);
        continue;
      }
      firstLine.set(id, line);
      if (!wanted.has(id)) bad.push(`${kind} ${id}: on line ${line}, not defined in its source`);
      if (!meaning) bad.push(`${kind} ${id}: no meaning on line ${line}`);
      if (!/\]\(.+\)/.test(source)) bad.push(`${kind} ${id}: no link on line ${line}`);
    }
    for (const id of wanted) {
      if (!firstLine.has(id)) found.push(`${kind} ${id}: not in the glossary`);
    }
    found.push(...bad);
  }
  return found;
}

function main() {
  const read = (path) => readFileSync(join(ROOT, path), 'utf8');
  const ids = Object.fromEntries(
    Object.entries(SOURCES).map(([kind, path]) => [kind, defined[kind](read(path))]),
  );
  const found = problems(ids, read(GLOSSARY));
  for (const f of found) console.log(f);
  const total = Object.values(ids).reduce((n, set) => n + set.size, 0);
  console.log(`glossary: ${total} IDs, ${found.length} problems`);
  if (found.length > 0) process.exitCode = 1;
}

if (import.meta.url === `file://${process.argv[1]}`) main();
