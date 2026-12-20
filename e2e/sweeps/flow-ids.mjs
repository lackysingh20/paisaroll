/**
 * Every `id:` a Maestro flow selects (ADR 0900) must be a testID the app can render, so a renamed
 * ID fails here, on the PR, rather than in the nightly run.
 *
 * Known IDs come from `testID="…"` literals and `testID={`…`}` templates in the app. A template
 * part such as `${field}` matches one word without hyphens; `${x.replace(/_/g, '-')}` matches
 * hyphenated words (a snake_case value written with hyphens); `${testID}` or `${props.testID}`
 * (a component building on the ID it was given) matches any exact ID. Components add suffixes to the ID they
 * are given (`ChipGroup`: `-<value>`; the quiz's `AmountInput`: `-box`, `-slider`, `-chips-<value>`),
 * so an ID also passes when it is a known ID plus one such suffix (`-<value>` on exact IDs only).
 * A subflow's `${NAME}` in an ID is checked with every value any flow passes for NAME (`env:`),
 * and fails when no flow sets it. A pattern ID (Maestro reads `id` as a regular expression) picks
 * a row keyed by a record id, such as `goal-[0-9a-f]{8}-[0-9a-f-]+`: it passes when it matches a
 * template filled with a sample record id (a uuid or a date) and matches no exact ID, so it can't
 * pick a fixed control by mistake. Static only: it can't tell whether a screen shows the ID at
 * that point in the flow.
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
const CHIP_SUFFIX = /^(.*)-[A-Za-z0-9_]+$/;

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

/** How a template's `${…}` gap is matched: one word, hyphenated words, or a known exact ID. */
export function gapKind(expr) {
  if (/^(?:props\.)?testID$/.test(expr.trim())) return 'id';
  if (expr.includes(".replace(/_/g, '-')")) return 'hyphen';
  return 'word';
}

/** The app's test IDs: exact strings, and templates as their static parts with each gap's kind. */
export function appIds(files) {
  const exact = new Set();
  const templates = [];
  for (const src of files) {
    for (const m of src.matchAll(/testID=(?:"([^"]+)"|\{`([^`]+)`\})/g)) {
      if (m[1]) exact.add(m[1]);
      else
        templates.push({
          parts: m[2].split(/\$\{[^}]+\}/),
          gaps: [...m[2].matchAll(/\$\{([^}]+)\}/g)].map((g) => gapKind(g[1])),
        });
    }
  }
  return { exact, templates };
}

const isWordChar = (c) => /[A-Za-z0-9]/.test(c);

/**
 * Whether `id` is the template's static parts with each gap filled as its kind allows (`gaps`,
 * default one word): `word` one or more word characters, no hyphens; `hyphen` words joined by
 * single hyphens; `id` one of the `exact` IDs. Plain string matching: no RegExp is built from
 * source text.
 */
export function fitsTemplate(parts, id, gaps = [], exact = new Set()) {
  const gapOk = (kind, gap) => {
    if (kind === 'id') return exact.has(gap);
    if (kind === 'hyphen') return gap.split('-').every((w) => w !== '' && [...w].every(isWordChar));
    return [...gap].every(isWordChar);
  };
  const from = (k, pos) => {
    if (!id.startsWith(parts[k], pos)) return false;
    const at = pos + parts[k].length;
    if (k === parts.length - 1) return at === id.length;
    for (let end = at + 1; end <= id.length; end++) {
      if (gapOk(gaps[k] ?? 'word', id.slice(at, end)) && from(k + 1, end)) return true;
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

/** Every value a flow assigns to an upper-case env name (`  NAME: value` lines). */
export function envValues(yamls) {
  const vars = new Map();
  for (const yaml of yamls) {
    for (const m of yaml.matchAll(/^\s+([A-Z][A-Z0-9_]*):\s*['"]?([^'"\s#]+)/gm)) {
      if (!vars.has(m[1])) vars.set(m[1], new Set());
      vars.get(m[1]).add(m[2]);
    }
  }
  return vars;
}

/** `id` with each `${NAME}` replaced by every value passed for NAME; names never set are `unset`. */
export function expandId(id, vars) {
  const names = [...id.matchAll(/\$\{([A-Za-z0-9_]+)\}/g)].map((m) => m[1]);
  const unset = names.filter((n) => !vars.has(n));
  if (unset.length > 0) return { ids: [], unset };
  let ids = [id];
  for (const n of new Set(names)) {
    ids = ids.flatMap((x) => [...vars.get(n)].map((v) => x.split(`\${${n}}`).join(v)));
  }
  return { ids, unset };
}

/** Sample record ids for a template's gaps: a uuid (server and outbox rows) and a date (cycles). */
const RECORD_IDS = ['0190a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a5b', '2026-12-01'];
const PATTERN = /[.*+?^${}()|[\]\\]/;

/** A pattern ID: valid, fits a template with a record id in its gaps, matches no exact ID. */
function knownPattern(id, { exact, templates }) {
  let re;
  try {
    re = new RegExp(`^(?:${id})$`);
  } catch {
    return false;
  }
  if ([...exact].some((x) => re.test(x))) return false;
  return templates.some(({ parts }) => RECORD_IDS.some((r) => re.test(parts.join(r))));
}

export function known(id, { exact, templates }) {
  if (PATTERN.test(id)) return knownPattern(id, { exact, templates });
  const direct = (x) =>
    exact.has(x) || templates.some((t) => fitsTemplate(t.parts, x, t.gaps, exact));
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
  const yamls = flows.map((f) => readFileSync(f, 'utf8'));
  const vars = envValues(yamls);
  flows.forEach((file, i) => {
    for (const { id, line } of flowIds(yamls[i])) {
      const { ids: expanded, unset } = expandId(id, vars);
      const bad = unset.length > 0 ? [id] : expanded.filter((x) => !known(x, ids));
      for (const b of bad) findings.push({ file: relative(ROOT, file), line, id: b });
    }
  });
  return { flows: flows.length, findings };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const { flows, findings } = check();
  for (const f of findings) process.stdout.write(`${f.file}:${f.line}  unknown testID "${f.id}"\n`);
  process.stdout.write(`\nflow-ids: ${flows} flow files, ${findings.length} unknown IDs\n`);
  process.exitCode = findings.length > 0 ? 1 : 0;
}
