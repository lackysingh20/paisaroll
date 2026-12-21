/**
 * Every `id:` a Maestro flow selects (ADR 0900) must be a testID the app can render, so a renamed
 * ID fails here, on the PR, rather than in the nightly run.
 *
 * Known IDs come from `testID="…"` literals and `testID={`…`}` templates in the app. A template
 * part such as `${field}` matches one word without hyphens; a part that writes hyphens with
 * `.replace(…, '-')` (`${type.replace(/_/g, '-')}`) matches words joined by single hyphens, so
 * `privacy-consent-parser-improvement-switch` passes. Components add suffixes to the ID they
 * are given (`ChipGroup`: `-<value>`; the quiz's `AmountInput`: `-box`, `-slider`, `-chips-<value>`),
 * so an ID also passes when it is a known ID plus one such suffix (`-<value>` on exact IDs only).
 * A subflow's `${NAME}` in an ID is checked with every value any flow passes for NAME (`env:`),
 * and fails when no flow sets it. A template that is the component's own ID plus a suffix
 * (`${props.testID}-send-code`, `${testID}-back`) passes for any exact ID plus that suffix. A
 * pattern ID (Maestro reads `id` as a regular expression) picks a row keyed by a record id, such
 * as `goal-[0-9a-f]{8}-[0-9a-f-]+`: it passes when it matches a template filled with a sample
 * record id (a uuid or a date) and matches no exact ID, so it can't pick a fixed control by
 * mistake. Static only: it can't tell whether a screen shows the ID at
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

/** A template part that turns characters into hyphens, such as `${type.replace(/_/g, '-')}`. */
const HYPHENATING = /\.replace\([^)]*,\s*['"]-['"]\s*\)/;

/** A template that is the component's own testID prop plus a suffix: `${props.testID}-code`. */
const OWN_ID = /^\$\{(?:props\.)?testID\}([^$]*)$/;

/**
 * The app's test IDs: exact strings; templates as their static `parts` with, per gap, whether it
 * can hold hyphens (`hyphens`); and the `suffixes` components add to the ID they are given.
 */
export function appIds(files) {
  const exact = new Set();
  const templates = [];
  const suffixes = new Set();
  for (const src of files) {
    for (const m of src.matchAll(/testID=(?:"([^"]+)"|\{`([^`]+)`\})/g)) {
      const own = m[2] && OWN_ID.exec(m[2]);
      if (m[1]) exact.add(m[1]);
      else if (own) suffixes.add(own[1]);
      else
        templates.push({
          parts: m[2].split(/\$\{[^}]+\}/),
          hyphens: [...m[2].matchAll(/\$\{([^}]+)\}/g)].map((g) => HYPHENATING.test(g[1])),
        });
    }
  }
  return { exact, templates, suffixes };
}

const isWordChar = (c) => /[A-Za-z0-9]/.test(c);

/**
 * Whether `id` is the template's static parts with one or more word characters (no hyphens) in
 * each gap; a gap marked in `hyphens` may also hold single hyphens between words. Plain string
 * matching: no RegExp is built from source text.
 */
export function fitsTemplate(parts, id, hyphens = []) {
  const from = (k, pos) => {
    if (!id.startsWith(parts[k], pos)) return false;
    const at = pos + parts[k].length;
    if (k === parts.length - 1) return at === id.length;
    // A hyphen only after a word character of this gap: none first, none doubled.
    const fits = (i) =>
      isWordChar(id[i]) || (hyphens[k] === true && id[i] === '-' && i > at && id[i - 1] !== '-');
    for (let end = at + 1; end <= id.length && fits(end - 1); end++) {
      if (id[end - 1] !== '-' && from(k + 1, end)) return true;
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
    // Maestro IDs are regexes by design; the input is the repo's own flow files, not user input.
    re = new RegExp(`^(?:${id})$`); // nosemgrep: javascript.lang.security.audit.detect-non-literal-regexp.detect-non-literal-regexp
  } catch {
    return false;
  }
  if ([...exact].some((x) => re.test(x))) return false;
  return templates.some(({ parts }) => RECORD_IDS.some((r) => re.test(parts.join(r))));
}

export function known(id, { exact, templates, suffixes = new Set() }) {
  if (PATTERN.test(id)) return knownPattern(id, { exact, templates });
  for (const suffix of suffixes) {
    if (suffix && id.endsWith(suffix) && exact.has(id.slice(0, -suffix.length))) return true;
  }
  const direct = (x) => exact.has(x) || templates.some((t) => fitsTemplate(t.parts, x, t.hyphens));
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
