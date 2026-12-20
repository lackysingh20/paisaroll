#!/usr/bin/env node
/**
 * Banned-words sweep for the dark-patterns pass (WS9 brief M3 item 13): copy-style.md §6 over
 * every source of user-facing text. `ban` words fail the run; `review` words are listed for a
 * person to judge in context (e.g. "just" is fine unless the task is hard). Scores have their own
 * sweep (no-score.mjs). Run with `node e2e/sweeps/copy-words.mjs`.
 */
import { fileURLToPath } from 'node:url';

import { isCodeLike, report, userText } from './user-text.mjs';

/** copy-style.md §6, by category. */
export const RULES = [
  // Advice: "adviser" appears only inside the disclaimer (checked below).
  { id: 'advice', level: 'ban', re: /\badvi[cs]e\b|\badvis(?:e|o)r\b|\byou should invest\b/i },
  {
    id: 'promise',
    level: 'ban',
    re: /\bguarantee[ds]?\b|\bassured\b|\bsure-shot\b|\brisk-free\b|\bsafe returns?\b/i,
  },
  {
    id: 'phase-2',
    level: 'ban',
    re: /\bloan offer\b|\bpre-approved\b|\binstant loan\b|\bcredit score\b|\bcard offer\b/i,
  },
  {
    id: 'fear-streak',
    level: 'ban',
    re: /don'?t lose your streak|streak in danger|last chance|only \d+ hours? left|you'?ll lose|streak lost/i,
  },
  {
    id: 'shame',
    level: 'ban',
    re: /\boverspent\b|\bwasted\b|\bfailed\b|\bcareless\b|\blazy\b|\birresponsible\b|\bguilty\b|\bbroke\b|\byou blew\b/i,
  },
  { id: 'shame-bad', level: 'review', re: /\bbad\b/i },
  {
    id: 'comparison',
    level: 'ban',
    re: /than others|than most people|top \d+%|average indian|\bbeat\b|leaderboard/i,
  },
  {
    id: 'gambling',
    level: 'ban',
    re: /\bbet\b|\bjackpot\b|\bstake\b|\blucky\b|\bwin coins\b|\bcash out\b|\bcashback\b/i,
  },
  {
    id: 'coins-as-money',
    level: 'ban',
    re: /worth ₹|₹ value|redeem for cash|free money|\bconvert(?:ed)? (?:coins|to cash)/i,
  },
  { id: 'urgency', level: 'ban', re: /\bact now\b|\bhurry\b|don'?t miss out|limited time/i },
  { id: 'condescension', level: 'review', re: /\bsimply\b|\bobviously\b|\bit'?s easy\b|\bjust\b/i },
  {
    id: 'old-model',
    level: 'ban',
    re: /\bneeds\s*\/\s*wants\b|50\s*[·/-]\s*30\s*[·/-]\s*20|\bbudget left\b/i,
  },
  { id: 'old-brand', level: 'ban', re: /\bshugyo\b/i },
];

/** Where a rule's word is allowed: the disclaimer may say "adviser" and "advice" (copy-style §6). */
// DIS-1 (copy-style §7), and DIS-12, the share card footer, only word for word.
const isDisclaimer = (text) =>
  /SEBI-registered|not a bank/i.test(text) || text === 'paisaroll.com · Not financial advice.';

export function check(text) {
  return RULES.filter((r) => r.re.test(text) && !(r.id === 'advice' && isDisclaimer(text)));
}

function main() {
  const { items, files } = userText();
  const bans = [];
  const reviews = [];
  let checked = 0;
  for (const { rel, line, text } of items) {
    if (isCodeLike(text)) continue;
    checked += 1;
    for (const r of check(text))
      (r.level === 'ban' ? bans : reviews).push({ rel, line, rule: r.id, text });
  }
  for (const f of reviews)
    process.stdout.write(`review  ${f.rel}:${f.line}  [${f.rule}]  ${JSON.stringify(f.text)}\n`);
  report('copy-words sweep', bans, files, checked);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
