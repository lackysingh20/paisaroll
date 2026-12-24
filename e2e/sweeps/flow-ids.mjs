/**
 * Every `id:` a Maestro flow selects (ADR 0900) must be a testID the app can render, so a renamed
 * ID fails here, on the PR, rather than in the nightly run.
 *
 * Known IDs come from `testID="…"` literals and `testID={`…`}` templates in the app, and from an
 * object prop's `testID: '…'` (`addMoney={{ …, testID: 'spends-goal-add' }}`), the values a
 * condition picks (`earned ? 'badge-icon' : 'badge-lock'`) and a table read by key. A template
 * part such as `${field}` matches one word without hyphens; a part that writes hyphens with
 * `.replace(…, '-')` (`${type.replace(/_/g, '-')}`) matches words joined by single hyphens, so
 * `privacy-consent-parser-improvement-switch` passes. A component defined in the app or in
 * packages/ui renders the ID it is given only in the forms its own `testID=` uses give it,
 * followed through the components it hands the ID to: `ChipGroup` and `ViewSwitcher` as
 * `<id>-<value>`, `ConfirmSheet` as `<id>-sheet`/`-cancel`/`-confirm`, `EmiAmountInput` as
 * `<id>-box` and so on. An ID given to such a component passes only in those forms: a bare
 * `spends-segment` fails. An ID on an element with no definition in the sources keeps the old,
 * looser rule: it also passes with one `-<value>` or an `AmountInput`-style suffix. Limits: a
 * generic template (`goal-${goal.id}`) can still admit a word it never renders (`goal-tile`), and
 * a component that builds its ID through anything but a `const id = (s) => `${testID}-${s}``
 * helper is taken to render it bare.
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

/**
 * The callback of a replace that puts a hyphen before each match: `.replace(/[A-Z]/g, (c) =>
 * `-${c.toLowerCase()}`)`. Its own template would cut the ID's in two, so it is read as `'-'`.
 */
const CAMEL_TO_HYPHENS = /,\s*\((\w+)\) => `-\$\{\1\.toLowerCase\(\)\}`\)/g;

/** A template that is the component's own testID prop plus a suffix: `${props.testID}-code`. */
const OWN_ID = /^\$\{(?:props\.)?testID\}([^$]*)$/;
/** The same, with any suffix (gaps included), for a component's own uses. */
const OWN_TEMPLATE = /^\$\{(?:props\.)?testID\}(.*)$/s;
/** A component's own testID given on as it is: `testID={testID}`, `testID={props.testID}`. */
const OWN_BARE = /^\s*(?:props\.)?testID\s*(?:\?\?.*)?$/s;
/** React Native's own elements: an ID on one is on screen as it is, with no suffix. */
const HOST = new Set([
  'View',
  'Text',
  'Pressable',
  'ScrollView',
  'TextInput',
  'Image',
  'Switch',
  'FlatList',
  'SectionList',
  'TouchableOpacity',
  'KeyboardAvoidingView',
  'Modal',
  'ActivityIndicator',
  'SafeAreaView',
  'Animated.View',
  'Animated.Text',
]);
/** Where a component definition starts: `function Name(`, `const Name = (` at the line start. */
const DEFINITION = /^(?:export\s+)?(?:default\s+)?(?:function\s+([A-Z]\w*)|const\s+([A-Z]\w*)\s*=)/;
/** A JSX opener, with its type arguments (`<ChipGroup<GoalTile>`) read as part of it. */
const OPENER = /<([A-Za-z][\w.]*)(?:<[^<>]*>)?/g;

/** Each `testID=` in `src`: its value (a literal, or the expression in braces) and the element. */
function testIdAttributes(src) {
  const openers = [...src.matchAll(OPENER)].map((m) => ({ at: m.index, name: m[1] }));
  const out = [];
  for (const m of src.matchAll(/testID=(?:"([^"]+)"|\{)/g)) {
    let expr = null;
    if (m[1] === undefined) {
      let depth = 1;
      let i = m.index + m[0].length;
      for (; i < src.length && depth > 0; i++) {
        if (src[i] === '{') depth++;
        else if (src[i] === '}') depth--;
      }
      expr = src.slice(m.index + m[0].length, i - 1);
    }
    const element = openers.filter((o) => o.at < m.index).at(-1)?.name ?? null;
    out.push({ at: m.index, literal: m[1] ?? null, expr, element });
  }
  return out;
}

/** The template literals in an expression: `a ? `${testID}-${v}` : undefined` → ['${testID}-${v}']. */
const templatesIn = (expr) =>
  [...expr.replace(CAMEL_TO_HYPHENS, ", '-')").matchAll(/`([^`]*)`/g)].map((t) => t[1]);

/** The IDs a condition picks from: `earned ? 'badge-icon' : 'badge-lock'`. Compared words aren't. */
const choicesIn = (expr) => [...expr.matchAll(/[?:]\s*\(?\s*'([^']+)'/g)].map((c) => c[1]);

/** The IDs in a table the same file reads by key: `testID={BANNER_IDS[kind]}`. */
function tableIds(src) {
  return [...src.matchAll(/testID=\{(\w+)\[/g)].flatMap(([, name]) => {
    const start = src.indexOf(`const ${name}`);
    const table = start < 0 ? '' : src.slice(src.indexOf('= {', start), src.indexOf('};', start));
    return [...table.matchAll(/:\s*'([^']+)'/g)].map((v) => v[1]);
  });
}

/** A source split into its top-level component definitions; text outside any is `null`. */
function definitions(src) {
  const out = [];
  let current = { name: null, lines: [] };
  for (const line of src.split('\n')) {
    const d = DEFINITION.exec(line);
    if (d) {
      out.push(current);
      current = { name: d[1] ?? d[2], lines: [] };
    }
    current.lines.push(line);
  }
  out.push(current);
  return out.map((d) => ({ name: d.name, body: d.lines.join('\n') }));
}

/**
 * A component's helper that builds IDs from its own: `const id = (suffix: string) => (testID ?
 * `${testID}-${suffix}` : undefined)`, used as `testID={id('sheet')}` (ConfirmSheet).
 */
function ownHelpers(body) {
  const out = new Map();
  const re = /const\s+(\w+)\s*=\s*\(\s*(\w+)[^)]*\)\s*=>[^`;]*`\$\{(?:props\.)?testID\}([^`]*)`/g;
  for (const m of body.matchAll(re)) out.set(m[1], { param: m[2], rest: m[3] });
  return out;
}

function toTemplate(raw) {
  return {
    parts: raw.split(/\$\{[^}]+\}/),
    hyphens: [...raw.matchAll(/\$\{([^}]+)\}/g)].map((g) => HYPHENATING.test(g[1])),
  };
}

/**
 * The app's test IDs. A component defined in the sources renders the ID it is given in the forms
 * its own `testID=` uses give it, followed through the components it hands the ID to: bare
 * (`testID={testID}`, or a `{...props}` spread), or with suffixes only (`${testID}-${o.value}`,
 * `${props.testID}-box`). An ID given to it passes only in those forms, so a bare `spends-segment`
 * fails while `spends-segment-activity` passes. An ID on an element with no definition in the
 * sources (a library's, or a test's snippet) also takes the loose suffixes below (`loose`).
 *
 * Returns exact strings; templates as their static `parts` with, per gap, whether it can hold
 * hyphens (`hyphens`); the exact IDs and templates (by index) the loose suffixes apply to; and
 * `suffixes`, own-ID templates found outside any component definition.
 */
export function appIds(files) {
  const defs = new Map();
  const outside = [];
  for (const src of files) {
    for (const d of definitions(src)) {
      if (d.name === null) outside.push(d.body);
      else defs.set(d.name, [...(defs.get(d.name) ?? []), d.body]);
    }
  }

  // forms(name): the suffixes (raw template text, '' for bare) the component's ID is shown with.
  const memo = new Map();
  const forms = (name, seen = new Set()) => {
    if (!defs.has(name) || seen.has(name)) return [''];
    if (memo.has(name)) return memo.get(name);
    seen.add(name);
    const out = new Set();
    let own = false;
    for (const body of defs.get(name)) {
      if (/<[A-Za-z][\w.]*[^>]*\{\.\.\.(?:props|rest|others)\}/.test(body)) {
        own = true;
        out.add('');
      }
      const helpers = ownHelpers(body);
      for (const a of testIdAttributes(body)) {
        if (a.expr === null) continue;
        const inner = a.element ? forms(a.element, seen) : [''];
        const call = /^\s*(\w+)\(\s*['"]([^'"]*)['"]\s*\)\s*$/.exec(a.expr);
        if (call && helpers.has(call[1])) {
          own = true;
          const { param, rest } = helpers.get(call[1]);
          for (const f of inner) out.add(rest.split(`\${${param}}`).join(call[2]) + f);
          continue;
        }
        if (OWN_BARE.test(a.expr)) {
          own = true;
          for (const f of inner) out.add(f);
          continue;
        }
        for (const t of templatesIn(a.expr)) {
          const m = OWN_TEMPLATE.exec(t);
          if (!m) continue;
          own = true;
          for (const f of inner) out.add(m[1] + f);
        }
      }
    }
    seen.delete(name);
    const result = own ? [...out] : [''];
    memo.set(name, result);
    return result;
  };

  const exact = new Set();
  const loose = new Set();
  const templates = [];
  const looseTemplates = new Set();
  const suffixes = new Set();
  const add = (raw, isLoose) => {
    if (raw.includes('${')) {
      if (isLoose) looseTemplates.add(templates.length);
      templates.push(toTemplate(raw));
    } else {
      exact.add(raw);
      if (isLoose) loose.add(raw);
    }
  };
  const read = (body, insideDefinition) => {
    // A component's own default: `function CoinGlyph({ size, testID = 'coin-glyph' })`.
    for (const m of body.matchAll(/[{,]\s*testID = '([^']+)'/g)) add(m[1], false);
    // An ID in an object prop: `addMoney={{ onPress, testID: 'spends-goal-add' }}`.
    for (const m of body.matchAll(/\btestID:\s*(?:'([^']+)'|"([^"]+)"|`([^`]+)`)/g)) {
      const raw = m[1] ?? m[2] ?? m[3];
      if (!OWN_TEMPLATE.test(raw)) add(raw, false);
    }
    for (const a of testIdAttributes(body)) {
      let raws;
      if (a.literal !== null) raws = [a.literal];
      else {
        raws = [];
        for (const t of templatesIn(a.expr)) {
          const own = OWN_ID.exec(t);
          if (OWN_TEMPLATE.test(t)) {
            // A component's own uses are read by forms(); outside one, the old rule stands.
            if (!insideDefinition && own) suffixes.add(own[1]);
            continue;
          }
          raws.push(t);
        }
        raws.push(...choicesIn(a.expr.replace(/`[^`]*`/g, '')));
      }
      const defined = a.element !== null && defs.has(a.element);
      const isLoose = !defined && !HOST.has(a.element ?? '');
      for (const raw of raws) {
        for (const f of defined ? forms(a.element) : ['']) add(raw + f, isLoose);
      }
    }
  };
  for (const bodies of defs.values()) for (const body of bodies) read(body, true);
  for (const body of outside) read(body, false);
  for (const src of files) for (const id of tableIds(src)) add(id, false);
  return { exact, templates, suffixes, loose, looseTemplates };
}

/** The IDs the repo's app sources render. */
export function repoIds() {
  const sources = APP_SOURCES.flatMap((d) =>
    walk(join(ROOT, d), /\.tsx$/).filter((p) => !/\.test\.tsx$|\/testing\//.test(p)),
  ).map((p) => readFileSync(p, 'utf8'));
  return appIds(sources);
}

/** Values can be snake_case ids (category eating_out, goal tile new_phone). */
const isWordChar = (c) => /\w/.test(c);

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

export function known(
  id,
  { exact, templates, suffixes = new Set(), loose = exact, looseTemplates = null },
) {
  if (PATTERN.test(id)) return knownPattern(id, { exact, templates });
  for (const suffix of suffixes) {
    if (suffix && id.endsWith(suffix) && loose.has(id.slice(0, -suffix.length))) return true;
  }
  const direct = (x) => exact.has(x) || templates.some((t) => fitsTemplate(t.parts, x, t.hyphens));
  if (direct(id)) return true;
  // The loose suffixes, only on IDs whose element has no definition in the sources.
  const looseDirect = (x) =>
    loose.has(x) ||
    templates.some(
      (t, i) =>
        (looseTemplates === null || looseTemplates.has(i)) && fitsTemplate(t.parts, x, t.hyphens),
    );
  const amount = AMOUNT_SUFFIX.exec(id)?.[1];
  if (amount !== undefined && looseDirect(amount)) return true;
  const chip = CHIP_SUFFIX.exec(id)?.[1];
  return chip !== undefined && loose.has(chip);
}

export function check() {
  const ids = repoIds();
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
