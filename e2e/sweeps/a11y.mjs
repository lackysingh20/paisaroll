#!/usr/bin/env node
/**
 * Accessibility sweep (design/accessibility.md §2.5.8 and §5; components.md rule 3).
 *
 * Reads every screen and component in apps/mobile/src and the shared UI kit in packages/ui/src,
 * and reports:
 * - `no-role`, `no-label`: a touchable (`Pressable`, `Touchable*`) without `accessibilityRole`
 *   (or `role`) or `accessibilityLabel` (or `aria-label`, `accessibilityLabelledBy`). Visible
 *   child text is not counted: the sweep can't see what it says at run time.
 * - `no-label` on the shared `Button` and `IconButton`: they set their own role and size, and
 *   take the accessible name from `label`.
 * - `size-height`, `size-width`: a hard-coded `height` or `width` under 48 on a touchable's own
 *   style (inline, or a `styles.x` entry from the file's `StyleSheet.create`), after `hitSlop`,
 *   unless a `minHeight` or `minWidth` of 48 or more is set too.
 * A touchable with `accessible={false}` (a scrim, a tap-anywhere area) or spread props is skipped.
 *
 * And the classes of problem the G3 code audit found (docs/qa/accessibility-audit.md):
 * - `ios-silent`: a live region in a file that never announces. iOS has no live regions, so use
 *   `StatusText`, or `useAnnounce` beside the region (WCAG 4.1.3).
 * - `silent-error`: `t(… 'error')` in a plain `Text`; `StatusText` announces it.
 * - `colour-only`: error-coloured text in a file with no error icon (1.4.1).
 * - `text-scale`, `cut-text`: text that ignores the phone's text size, or is held to a fixed
 *   number of lines (1.4.4; accessibility.md §7).
 * - `hidden-one-platform`: hidden from TalkBack or from VoiceOver but not both, outside an element
 *   that is read as one.
 * - `silent-skeleton`: a `SkeletonBlock` outside `Loaded` or `Skeleton`, which say "Loading".
 * - `nested`: a control inside an element that is read as one, which VoiceOver never reaches. Put
 *   it beside the element instead (GoalProgress, LevelCard).
 * - `no-focus-ring`: the app pressing through React Native's `Pressable`, not the kit's (2.4.7).
 * Static only; the G3 device audit (docs/qa/accessibility-audit-plan.md) is the real check.
 *
 * Exits 1 on any finding, so CI keeps the count at 0 (it was 0 when the sweep was added).
 *
 * Run: node e2e/sweeps/a11y.mjs
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

import { ROOT, stripComments } from './user-text.mjs';

const MIN = 48;
/** The app, and `@paisaroll/ui`, whose components left the app's folder (WS3 request). */
const ROOTS = ['apps/mobile/src', 'packages/ui/src'];
const TOUCHABLE =
  /^(?:Pressable|TouchableOpacity|TouchableHighlight|TouchableWithoutFeedback|TouchableNativeFeedback)$/;
/** `@paisaroll/ui` components that set their own role and 48 target; they need `label`. */
const UI_BUTTON = /^(?:Button|IconButton)$/;
const ROLE = ['accessibilityRole', 'role'];
const LABEL = ['accessibilityLabel', 'aria-label', 'accessibilityLabelledBy', 'aria-labelledby'];

/** Index just past the bracket that closes the one at `i` ('{', '(' or '['), skipping strings. */
function balanced(src, i) {
  let depth = 0;
  for (let k = i; k < src.length; k++) {
    const c = src[k];
    if (c === '"' || c === "'" || c === '`') {
      for (k++; k < src.length && src[k] !== c; k++) if (src[k] === '\\') k++;
    } else if ('{(['.includes(c)) depth++;
    else if ('})]'.includes(c) && --depth === 0) return k + 1;
  }
  return src.length;
}

/** The attributes of the JSX opening tag whose name ends at `i`: `{ attrs, spread }`. */
function openingTag(src, i) {
  const attrs = new Map();
  let spread = false;
  while (i < src.length) {
    const c = src[i];
    if (c === '>' || (c === '/' && src[i + 1] === '>')) break;
    if (c === '{') {
      const end = balanced(src, i);
      if (/^\{\s*\.\.\./.test(src.slice(i, end))) spread = true;
      i = end;
      continue;
    }
    const m = /^[A-Za-z][\w-]*/.exec(src.slice(i));
    if (!m) {
      i++;
      continue;
    }
    i += m[0].length;
    let value = true;
    if (src[i] === '=') {
      i++;
      const q = src[i];
      const end = q === '{' ? balanced(src, i) : src.indexOf(q, i + 1) + 1;
      value = q === '{' ? src.slice(i + 1, end - 1).trim() : src.slice(i + 1, end - 1);
      i = end;
    }
    attrs.set(m[0], value);
  }
  return { attrs, spread, end: i, selfClosing: src[i] === '/' };
}

/** The attributes of the JSX opening tag of `m`, a match of `<Name`. */
const tagAt = (src, m) => openingTag(src, m.index + m[0].length);

/** Index of the closing tag of the element `tag` whose opening tag ends at `from`. */
function closing(src, tag, from) {
  let depth = 1;
  const re = new RegExp(`<(/?)${tag.replaceAll('.', '\\.')}(?![\\w.])`, 'g');
  re.lastIndex = from;
  for (let m = re.exec(src); m; m = re.exec(src)) {
    if (m[1]) depth -= 1;
    else if (!openingTag(src, re.lastIndex).selfClosing) depth += 1;
    if (depth === 0) return m.index;
  }
  return src.length;
}

/** `StyleSheet.create` entries: name → body text. */
function sheetStyles(src) {
  const out = new Map();
  for (const m of src.matchAll(/StyleSheet\.create\(\s*\{/g)) {
    const open = m.index + m[0].length - 1;
    const body = src.slice(open + 1, balanced(src, open) - 1);
    let k = 0;
    while (k < body.length) {
      const e = /([A-Za-z_$][\w$]*)\s*:\s*\{/y;
      e.lastIndex = k;
      const hit = e.exec(body);
      if (hit) {
        const start = k + hit[0].length - 1;
        const end = balanced(body, start);
        out.set(hit[1], body.slice(start, end));
        k = end;
      } else k++;
    }
  }
  return out;
}

/** Numeric `height`, `width`, `minHeight`, `minWidth` in style text. */
function sizes(text) {
  const out = { height: [], width: [], minHeight: [], minWidth: [] };
  for (const m of text.matchAll(
    /(?<![\w$])(minHeight|height|minWidth|width)\s*:\s*(\d+(?:\.\d+)?)\b/g,
  ))
    out[m[1]].push(Number(m[2]));
  return out;
}

/** Extra height and width `hitSlop` adds, or null if it isn't a literal. */
function slop(value) {
  if (value === undefined) return { v: 0, h: 0 };
  if (/^\d+$/.test(value)) return { v: 2 * Number(value), h: 2 * Number(value) };
  const obj = /^\{([^{}]*)\}$/.exec(value);
  if (!obj) return null;
  const KEYS = {
    top: /\btop\s*:\s*(\d+)/,
    bottom: /\bbottom\s*:\s*(\d+)/,
    left: /\bleft\s*:\s*(\d+)/,
    right: /\bright\s*:\s*(\d+)/,
    vertical: /\bvertical\s*:\s*(\d+)/,
    horizontal: /\bhorizontal\s*:\s*(\d+)/,
  };
  const n = (k) => Number(KEYS[k].exec(obj[1])?.[1] ?? 0);
  return {
    v: n('top') + n('bottom') + 2 * n('vertical'),
    h: n('left') + n('right') + 2 * n('horizontal'),
  };
}

function sizeFindings(attrs, sheet) {
  const style = typeof attrs.get('style') === 'string' ? attrs.get('style') : '';
  const extra = slop(attrs.get('hitSlop'));
  if (!style || !extra) return [];
  const refs = [...style.matchAll(/\bstyles\.([A-Za-z_$][\w$]*)/g)].map(
    (m) => sheet.get(m[1]) ?? '',
  );
  const all = sizes([style.replace(/\bstyles\.[\w$]+/g, ''), ...refs].join('\n'));
  const out = [];
  for (const [dim, minKey, add] of [
    ['height', 'minHeight', extra.v],
    ['width', 'minWidth', extra.h],
  ]) {
    if (all[minKey].some((n) => n >= MIN)) continue;
    const set = [...all[dim], ...all[minKey]];
    if (set.length && Math.min(...set) + add < MIN) out.push(`size-${dim}`);
  }
  return out;
}

const ANNOUNCES = /\b(?:useAnnounce|StatusText|announceForAccessibility\w*)\b/;
/** The only text with a size of its own: the icon font, and P-Share's picture (§7). */
const OWN_SIZE = /(?:packages\/ui\/src\/Icon|features\/insights\/ShareScreen)\.tsx$/;
const NATIVE_IMPORT = /import\s*\{([^}]*)\}\s*from\s*'react-native'/g;

/** The classes of problem the G3 code audit found: `{ line, rule, tag }`. */
function auditFindings(src, rel) {
  const found = [];
  const announces = ANNOUNCES.test(src);
  const errorIcon = /<StatusText\b|\bname="error"/.test(src);
  const saysLoading = /<(?:Loaded|LoadedContent|Skeleton)\b/.test(src);
  const nativePressable =
    !rel.startsWith('packages/ui/') &&
    [...src.matchAll(NATIVE_IMPORT)].some((m) => /\bPressable\b/.test(m[1]));
  /** Elements read as one, whose parts iOS skips by itself: [start, end]. */
  const whole = [];
  const add = (index, rule, tag) =>
    found.push({ line: src.slice(0, index).split('\n').length, rule, tag });

  if (nativePressable && !/<Pressable\b/.test(src))
    add(src.indexOf('Pressable'), 'no-focus-ring', 'Pressable');
  for (const m of src.matchAll(/<([A-Z][\w.]*)/g)) {
    const tag = m[1];
    const { attrs, end, selfClosing } = tagAt(src, m);
    const off = attrs.get('accessible') === 'false';
    const pressed = attrs.has('onPress');
    const one = attrs.has('accessible') || TOUCHABLE.test(tag) || (tag === 'Card' && pressed);
    const inOne = whole.some(([a, b]) => m.index > a && m.index < b);
    if (inOne && !off && (pressed || TOUCHABLE.test(tag) || UI_BUTTON.test(tag)))
      add(m.index, 'nested', tag);
    if (one && !off && !selfClosing) whole.push([end, closing(src, tag, end)]);

    if (tag === 'Pressable' && nativePressable && !off) add(m.index, 'no-focus-ring', tag);
    const live = attrs.get('accessibilityLiveRegion');
    if (live && live !== 'none' && !announces) add(m.index, 'ios-silent', tag);
    if (tag === 'SkeletonBlock' && !saysLoading) add(m.index, 'silent-skeleton', tag);
    if (/^\d+$/.test(attrs.get('numberOfLines') ?? '')) add(m.index, 'cut-text', tag);
    if (
      (attrs.get('allowFontScaling') === 'false' || attrs.has('maxFontSizeMultiplier')) &&
      !OWN_SIZE.test(rel)
    )
      add(m.index, 'text-scale', tag);
    if (tag === 'Text') {
      if (attrs.get('color') === 'error' && !errorIcon) add(m.index, 'colour-only', tag);
      const words = selfClosing ? '' : src.slice(end, closing(src, tag, end));
      if (!live && /'error'\s*,?\s*\)/.test(words)) add(m.index, 'silent-error', tag);
    }

    const android = attrs.get('importantForAccessibility');
    const ios = attrs.has('accessibilityElementsHidden');
    const hiddenOnce =
      (android === 'no-hide-descendants' && !ios) ||
      (tag === 'Text' && android === 'no') ||
      (ios && !android);
    if (hiddenOnce && !off && !inOne) add(m.index, 'hidden-one-platform', tag);
  }
  return found;
}

/** Findings in one file's source: `{ line, rule, tag }`. `rel` is its path from the repo root. */
export function check(raw, rel = '') {
  const src = stripComments(raw);
  const sheet = sheetStyles(src);
  const found = [];
  for (const m of src.matchAll(/<([A-Z][\w.]*)/g)) {
    const tag = m[1];
    const touchable = TOUCHABLE.test(tag);
    if (!touchable && !UI_BUTTON.test(tag)) continue;
    const { attrs, spread } = tagAt(src, m);
    if (spread || attrs.get('accessible') === 'false') continue;
    const line = src.slice(0, m.index).split('\n').length;
    const has = (names) => names.some((n) => attrs.has(n));
    const rules = touchable
      ? [
          ...(has(ROLE) ? [] : ['no-role']),
          ...(has(LABEL) ? [] : ['no-label']),
          ...sizeFindings(attrs, sheet),
        ]
      : has(['label', ...LABEL])
        ? []
        : ['no-label'];
    for (const rule of rules) found.push({ line, rule, tag });
  }
  found.push(...auditFindings(src, rel));
  return found;
}

/** The feature folder a file belongs to, or its top folder under src; `ui` for the UI kit. */
export function feature(rel) {
  if (rel.startsWith('packages/ui/')) return 'ui';
  const parts = rel.split('/');
  const at = parts.indexOf('src');
  return parts[at + 1] === 'features' ? parts[at + 2] : parts[at + 1];
}

function walk(dir) {
  const out = [];
  for (const name of readdirSync(dir)) {
    if (name === 'node_modules') continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) out.push(...walk(p));
    else out.push(p);
  }
  return out;
}

/** Every swept file, relative to the repo root: `.tsx`, not tests or test helpers. */
export function sweptFiles() {
  return ROOTS.flatMap((root) => walk(join(ROOT, root)))
    .map((file) => relative(ROOT, file))
    .filter((rel) => /\.tsx$/.test(rel) && !/\.test\.tsx$|\/testing\//.test(rel));
}

function main() {
  const byFeature = new Map();
  let files = 0;
  let count = 0;
  for (const rel of sweptFiles()) {
    files += 1;
    for (const f of check(readFileSync(join(ROOT, rel), 'utf8'), rel)) {
      const key = feature(rel);
      if (!byFeature.has(key)) byFeature.set(key, []);
      byFeature.get(key).push(`${rel}:${f.line}  [${f.rule}]  <${f.tag}>`);
      count += 1;
    }
  }
  for (const [key, lines] of [...byFeature].sort(([a], [b]) => a.localeCompare(b)))
    process.stdout.write(`\n${key} (${lines.length})\n${lines.map((l) => `  ${l}\n`).join('')}`);
  process.stdout.write(`\na11y sweep: ${files} files, ${count} findings\n`);
  process.exit(count ? 1 : 0);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
