/**
 * Every `id:` a Maestro flow selects (ADR 0900) must be a testID the app can render, so a renamed
 * ID fails here, on the PR, rather than in the nightly run.
 *
 * Known IDs come from `testID="…"` literals and `testID={`…`}` templates in the app. A template
 * part such as `${field}` matches one word without hyphens. Components add suffixes to the ID they
 * are given (`ChipGroup`: `-<value>`; the quiz's `AmountInput`: `-box`, `-slider`, `-chips-<value>`),
 * so an ID also passes when it is a known ID plus one such suffix (`-<value>` on exact IDs only). Static only: it can't tell
 * whether a screen shows the ID at that point in the flow.
 *
 * Run: node e2e/sweeps/flow-ids.mjs
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

import { ROOT } from './user-text.mjs';

const APP_SOURCES = ['apps/mobile/src', 'packages/ui/src'];
const FLOWS = 'e2e/flows';
/** `AmountInput`'s suffixes, on an exact or a template ID. */
const AMOUNT_SUFFIX = /^(.*)-(?:box|slider|chips-[A-Za-z]+)$/;
/** `ChipGroup`'s `-<value>`, on an exact ID only (a template could match too much). */
const CHIP_SUFFIX = /^(.*)-[A-Za-z0-9]+$/;

function walk(dir, match) {
  const out = [];
  for (const name of readdirSync(dir)) {
    if (name === 'node_modules') continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) out.push(...walk(p, match));
    else if (match.test(p)) out.push(p);
  }
  return out;
}

/** The app's test IDs: exact strings, and templates as their static parts. */
export function appIds(files) {
  const exact = new Set();
  const templates = [];
  for (const src of files) {
    for (const m of src.matchAll(/testID=(?:"([^"]+)"|\{`([^`]+)`\})/g)) {
      if (m[1]) exact.add(m[1]);
      else templates.push(m[2].split(/\$\{[^}]+\}/));
    }
  }
  return { exact, templates };
}

const isWordChar = (c) => /[A-Za-z0-9]/.test(c);

/**
 * Whether `id` is the template's static parts with one or more word characters (no hyphens) in
 * each gap. Plain string matching: no RegExp is built from source text.
 */
export function fitsTemplate(parts, id) {
  const from = (k, pos) => {
    if (!id.startsWith(parts[k], pos)) return false;
    const at = pos + parts[k].length;
    if (k === parts.length - 1) return at === id.length;
    for (let end = at + 1; end <= id.length && isWordChar(id[end - 1]); end++) {
      if (from(k + 1, end)) return true;
    }
    return false;
  };
  return from(0, 0);
}

/** The `id:` values a flow selects, with line numbers. */
export function flowIds(yaml) {
  const out = [];
  yaml.split('\n').forEach((line, i) => {
    const m = /^\s*id:\s*['"]?([^'"\s#]+)/.exec(line);
    if (m) out.push({ id: m[1], line: i + 1 });
  });
  return out;
}

export function known(id, { exact, templates }) {
  const direct = (x) => exact.has(x) || templates.some((t) => fitsTemplate(t, x));
  if (direct(id)) return true;
  const amount = AMOUNT_SUFFIX.exec(id)?.[1];
  if (amount !== undefined && direct(amount)) return true;
  const chip = CHIP_SUFFIX.exec(id)?.[1];
  return chip !== undefined && exact.has(chip);
}

export function check() {
  const sources = APP_SOURCES.flatMap((d) =>
    walk(join(ROOT, d), /\.tsx$/).filter((p) => !/\.test\.tsx$|\/testing\//.test(p)),
  ).map((p) => readFileSync(p, 'utf8'));
  const ids = appIds(sources);
  const findings = [];
  const flows = walk(join(ROOT, FLOWS), /\.ya?ml$/);
  for (const file of flows) {
    for (const { id, line } of flowIds(readFileSync(file, 'utf8'))) {
      if (!known(id, ids)) findings.push({ file: relative(ROOT, file), line, id });
    }
  }
  return { flows: flows.length, findings };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const { flows, findings } = check();
  for (const f of findings) process.stdout.write(`${f.file}:${f.line}  unknown testID "${f.id}"\n`);
  process.stdout.write(`\nflow-ids: ${flows} flow files, ${findings.length} unknown IDs\n`);
  process.exitCode = findings.length > 0 ? 1 : 0;
}
