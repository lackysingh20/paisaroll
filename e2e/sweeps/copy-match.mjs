#!/usr/bin/env node
/**
 * Copy sweep: the words screens.md and the PRD quote for a screen against the words the app shows
 * (day five, lane A). A quote passes when a string has the same words: amounts, dates, names and
 * `{…}` parts may differ, and so may the full stop at the end. One that is close to a string, but
 * not the same, is a mismatch; one that is close to nothing isn't in the app at all.
 *
 * copy-match-known.mjs lists the differences already looked at, so the run fails only on a new one, or
 * on a listed one that no longer exists. Those waiting for the owner are printed each time.
 * Run with `node e2e/sweeps/copy-match.mjs`.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { KNOWN } from './copy-match-known.mjs';
import { isCodeLike, literals, ROOT, stripComments, userText } from './user-text.mjs';

/** Messages the api writes and the app shows as they are. */
const API_ERRORS = 'apps/api/src/core/errors.ts';
const DOCS = ['docs/product/screens.md', 'docs/product/prd-v1.md'];

/** Share of the words in common from which a string is worth showing beside the quote. */
const CLOSE = 0.5;

/** What a run-time part becomes: `{{x}}`, `{x}`, `${x}`, ₹1,000, 25, "+20". */
const SLOT = '§';
const MONTH =
  'jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?';

export function normalise(text) {
  return text
    .replace(/[’‘]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/\\(.)/g, '$1')
    .replace(/\*\*/g, '')
    .replace(/[+−-]?\$?\{+[^{}]*\}+/g, SLOT)
    .replace(new RegExp(`\\b\\d{1,2}(?:st|nd|rd|th)? (?:${MONTH})\\b`, 'gi'), SLOT)
    .replace(/[+−-]?₹?\d[\d,.]*\d%?|[+−-]?₹?\d%?|₹[XN]\b|\b[XN]\b/g, SLOT)
    .toLowerCase()
    .replace(/[.…:]+$/, '')
    .replace(/\s+/g, ' ')
    .trim();
}
const words = (text) =>
  normalise(text)
    .split(/[^\p{L}\p{N}'§]+/u)
    .filter(Boolean);

/** The quote fits the string, with any words in a slot of either. */
export function same(quote, string) {
  const fits = (template, text) =>
    // A string that is mostly slots would fit anything.
    words(template).filter((w) => w !== SLOT).length * 2 >= words(text).length &&
    new RegExp(
      `^${normalise(template)
        .replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
        .replaceAll(SLOT, '.{1,40}?')}$`,
    ).test(normalise(text));
  return fits(string, quote) || fits(quote, string);
}

/** 1: the same words in the same order; 0: none shared. */
export function closeness(a, b) {
  const [x, y] = [words(a), words(b)];
  let row = Array.from({ length: y.length + 1 }, (_, i) => i);
  for (let i = 1; i <= x.length; i++) {
    const next = [i];
    for (let j = 1; j <= y.length; j++)
      next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (x[i - 1] === y[j - 1] ? 0 : 1));
    row = next;
  }
  return 1 - row[y.length] / Math.max(x.length, y.length, 1);
}

/** Words the docs give the app: in quotes, and from the screens' own sections only. */
export function quotes(rel, src) {
  const out = [];
  let screens = [];
  src.split('\n').forEach((line, i) => {
    const heading = /^#{2,4} (.*)/.exec(line);
    if (heading) {
      screens = [...heading[1].matchAll(/P-\w+/g)].map((m) => m[0]);
      return;
    }
    const row = rel.endsWith('screens.md') && /^\| (P-\w+) \|/.exec(line);
    const on = row ? [row[1]] : screens;
    if (!on.length) return;
    for (const m of line.matchAll(/"([^"]+)"|“([^”]+)”/g)) {
      const text = (m[1] ?? m[2]).trim();
      if (words(text).filter((w) => w !== SLOT).length < 2) continue;
      out.push({ rel, line: i + 1, screens: on, text });
    }
  });
  return out;
}

/** The pieces of a quote the app shows as separate strings: "Updated 2 h ago · Edit". */
const pieces = (text) =>
  text
    .split(/ · |(?<=[.?!]) (?=\p{Lu})/u)
    .map((t) => t.trim())
    .filter(Boolean);

/** The app has the quote: whole, or each piece of it. "No one depends…" needs only the start. */
export function inApp(text, strings) {
  const has = (part) =>
    strings.some(
      (s) =>
        same(part, s.text) || (/…$/.test(part) && normalise(s.text).startsWith(normalise(part))),
    );
  return has(text) || (pieces(text).length > 1 && pieces(text).every(has));
}

/** `{ quote, nearest, closeness }` for each quote no string has. */
export function mismatches(found, strings) {
  return found
    .filter((q) => !inApp(q.text, strings))
    .map((q) => {
      const near = strings.reduce(
        (best, s) => {
          const c = closeness(q.text, s.text);
          return c > best.c ? { c, s } : best;
        },
        { c: 0, s: null },
      );
      return { ...q, nearest: near.s, closeness: near.c };
    });
}

/** Splits the differences into new and known, and finds the known ones that are gone. */
export function sort(list, known) {
  return {
    fresh: list.filter((m) => !Object.hasOwn(known, m.text)),
    asked: list.filter((m) => known[m.text]?.[0] === 'ask'),
    gone: Object.keys(known).filter((text) => !list.some((m) => m.text === text)),
  };
}

function main() {
  const strings = [
    ...userText().items,
    ...literals(stripComments(readFileSync(join(ROOT, API_ERRORS), 'utf8'))).map((l) => ({
      ...l,
      rel: API_ERRORS,
    })),
  ].filter((s) => !isCodeLike(s.text) || /^[A-Z]/.test(s.text));
  const found = DOCS.flatMap((rel) => quotes(rel, readFileSync(join(ROOT, rel), 'utf8')));
  const list = mismatches(found, strings);
  const { fresh, asked, gone } = sort(list, KNOWN);

  const show = (label, m) =>
    process.stdout.write(
      `${label} ${m.rel}:${m.line}  [${m.screens.join(' ')}]\n` +
        `  doc: ${JSON.stringify(m.text)}\n` +
        (m.closeness >= CLOSE
          ? `  app: ${JSON.stringify(m.nearest.text)}  ${m.nearest.rel}:${m.nearest.line}\n`
          : '  app: nothing like it\n'),
    );
  for (const m of asked) show('owner   ', m);
  for (const m of fresh) show('mismatch', m);
  for (const text of gone)
    process.stdout.write(
      `gone      ${JSON.stringify(text)} matches now, or left the docs: take it out of copy-match-known.mjs\n`,
    );
  process.stdout.write(
    `\ncopy-match: ${found.length} quotes against ${strings.length} strings, ` +
      `${asked.length} with the owner, ${fresh.length + gone.length} findings\n`,
  );
  process.exit(fresh.length + gone.length ? 1 : 0);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
