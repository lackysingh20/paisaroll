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
import { fileURLToPath } from 'node:url';

import { report, userText } from './user-text.mjs';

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
  // Literals that aren't copy: comments are already stripped.
  {
    file: /BridgeScene\.tsx$/,
    text: /^plank(-built|-next|-new)?$/,
    why: 'testID, not shown or read out',
  },
  { file: /catalogue\.ts$/, text: /^rank$/, why: 'the dispatcher priority field name, never sent' },
];

/** The rules a string breaks; `push` text also may not carry a rupee amount. */
export function check(text, kind = 'app') {
  const rules = FORBIDDEN.filter((f) => f.re.test(text)).map((f) => f.id);
  if (kind === 'push' && RUPEE.test(text)) rules.push('push-rupee');
  return rules;
}

function main() {
  const { items, files } = userText();
  const findings = [];
  let checked = 0;
  for (const { rel, line, text, kind } of items) {
    if (ALLOW.some((a) => a.file.test(rel) && a.text.test(text))) continue;
    checked += 1;
    for (const rule of check(text, kind)) findings.push({ rel, line, rule, text });
  }
  report('no-score sweep', findings, files, checked);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
