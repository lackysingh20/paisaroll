#!/usr/bin/env node
/**
 * No-score sweep (WS9 brief M3 item 12; plan §3 rule 1; CLAUDE.md product rules 1 and push text).
 *
 * Reads every source of user-facing text and fails if any string literal shows a numeric score,
 * rank, level number, plank count or "of 20", or if push or SMS text carries a rupee amount.
 * Static only: it reads string literals, so text assembled at run time is covered by each
 * screen's own test (e.g. apps/mobile `bridge/testing/words.ts`) and by the dispatcher's
 * `hasRupeeAmount` guard. No dependencies; run with `node e2e/sweeps/no-score.mjs`.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(fileURLToPath(import.meta.url), '../../..');

/** Where user-facing text lives. `push` sources also get the rupee-amount check. */
const SOURCES = [
  { glob: 'apps/mobile/src', match: /\/strings\/[a-z-]+\.ts$/, kind: 'app' },
  { glob: 'apps/mobile/src/features/reveal/model', match: /copy\.ts$/, kind: 'app' },
  { glob: 'apps/mobile/src', match: /\.tsx$/, kind: 'app', exclude: /\.test\.tsx$|\/testing\// },
  { glob: 'packages/engine/src/assessment', match: /config\.ts$/, kind: 'app' },
  { glob: 'apps/api/src/modules/notifications', match: /catalogue\.ts$/, kind: 'push' },
  { glob: 'apps/api/src/modules/auth', match: /otp-sender\.ts$/, kind: 'push' },
];

/** Plan §3 rule 1: no score, rank, level number or plank count, in any form. */
const FORBIDDEN = [
  { id: 'score', re: /\bscores?\b/i },
  { id: 'rank', re: /\brank(?:ed|ing)?\b/i },
  { id: 'points', re: /\bpoints?\b/i },
  // "level 3", "Level-3", "lvl3"; not the shadow token "level1".
  { id: 'level-number', re: /\blevel[\s-]+\d|\blvl\s*\d/i },
  { id: 'of-20', re: /\b\d+\s*(?:of|\/)\s*20\b/i },
  { id: 'plank', re: /\bplanks?\b/i },
];
/** Push and SMS text carries no rupee amount (CLAUDE.md; notifications.md G2). */
const RUPEE = /₹\s*\d|\{\{?\s*amount|\bRs\.?\s*\d|\bINR\s*\d/i;

/**
 * Known non-violations, each with the reason. A literal is skipped when its file and text match.
 * Keep this short: a new entry needs the reason it isn't shown to users as a score.
 */
const ALLOW = [
  // Comments and code identifiers are stripped before checking; these are literals that aren't copy.
  {
    file: /BridgeScene\.tsx$/,
    text: /^plank(-built|-next|-new)?$/,
    why: 'testID, not shown or read out',
  },
  { file: /catalogue\.ts$/, text: /^rank$/, why: 'the dispatcher priority field name, never sent' },
];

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

/** Drops `//` and block comments, keeping line numbers. */
function stripComments(src) {
  return src
    .replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' '))
    .replace(/(^|[^:'"`\\])\/\/.*$/gm, (m, pre) => pre + ' '.repeat(m.length - pre.length));
}

/** String literals with their line: '…', "…" and the text parts of `…`, and JSX text. */
function literals(src) {
  const found = [];
  const re = /(['"`])((?:\\.|(?!\1)[^\\])*)\1|>([^<>{}]*[A-Za-z][^<>{}]*)</g;
  let m;
  while ((m = re.exec(src))) {
    const text = (m[2] ?? m[3] ?? '').trim();
    if (!text) continue;
    const line = src.slice(0, m.index).split('\n').length;
    found.push({ text, line });
  }
  return found;
}

/** The rules a string breaks; `push` text also may not carry a rupee amount. */
export function check(text, kind = 'app') {
  const rules = FORBIDDEN.filter((f) => f.re.test(text)).map((f) => f.id);
  if (kind === 'push' && RUPEE.test(text)) rules.push('push-rupee');
  return rules;
}

export { literals, stripComments };

function main() {
  const findings = [];
  let files = 0;
  let checked = 0;
  for (const s of SOURCES) {
    for (const file of walk(join(ROOT, s.glob))) {
      const rel = relative(ROOT, file);
      if (!s.match.test(rel) || (s.exclude && s.exclude.test(rel))) continue;
      files += 1;
      const src = stripComments(readFileSync(file, 'utf8'));
      for (const { text, line } of literals(src)) {
        // Import paths, test IDs and keys look like code, not copy.
        if (
          /^[@./]/.test(text) ||
          (/^[\w.-]+$/.test(text) && !/\s/.test(text) && !/^[A-Z]/.test(text))
        ) {
          if (!ALLOW.some((a) => a.file.test(rel) && a.text.test(text))) {
            // Still check bare words such as "score" used as a key: a key can end up on screen.
            if (!FORBIDDEN.some((f) => f.re.test(text))) continue;
          } else continue;
        }
        if (ALLOW.some((a) => a.file.test(rel) && a.text.test(text))) continue;
        checked += 1;
        for (const rule of check(text, s.kind)) findings.push({ rel, line, rule, text });
      }
    }
  }

  for (const f of findings)
    process.stdout.write(`${f.rel}:${f.line}  [${f.rule}]  ${JSON.stringify(f.text)}\n`);
  process.stdout.write(
    `\nno-score sweep: ${files} files, ${checked} strings checked, ${findings.length} findings\n`,
  );
  process.exit(findings.length ? 1 : 0);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
