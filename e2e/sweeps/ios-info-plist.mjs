#!/usr/bin/env node
/**
 * Release Info.plist check (WS9 brief M3 item 11; MASVS L1 in docs/qa/masvs-l1-checklist.md).
 *
 * Reads the built app's Info.plist as XML (`plutil -convert xml1 -o - App.app/Info.plist`) and
 * fails on:
 *   - any `…UsageDescription` not on the allowed list in store-policies.md §8, which keeps out
 *     photos, contacts, camera, location and tracking (CLAUDE.md product rule 8);
 *   - App Transport Security turned off (`NSAllowsArbitraryLoads…`) or any exception domain
 *     (MASVS-NETWORK-1). `NSAllowsLocalNetworking`, Expo's default, is reported, and fails only a
 *     store build (`--store`; plugins/with-store-ats.js).
 * No dependencies; run with `node e2e/sweeps/ios-info-plist.mjs <Info.plist as XML> [--store]`.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

/** store-policies.md §8: voice entry, asked at the first mic tap (Q15). */
export const ALLOWED = ['NSMicrophoneUsageDescription', 'NSSpeechRecognitionUsageDescription'];

const ARBITRARY = [
  'NSAllowsArbitraryLoads',
  'NSAllowsArbitraryLoadsInWebContent',
  'NSAllowsArbitraryLoadsForMedia',
];

/** Every `<key>name</key>` followed by `<true/>`. */
function trueKeys(xml) {
  return [...xml.matchAll(/<key>(\w+)<\/key>\s*<true\s*\/>/g)].map(([, key]) => key);
}

/** The facts the check and the report need. */
export function read(xml) {
  const on = trueKeys(xml);
  return {
    usage: [...xml.matchAll(/<key>(\w+UsageDescription)<\/key>/g)].map(([, key]) => key).sort(),
    arbitrary: ARBITRARY.filter((key) => on.includes(key)),
    exceptionDomains: /<key>NSExceptionDomains<\/key>/.test(xml),
    localNetworking: on.includes('NSAllowsLocalNetworking'),
  };
}

/** Problems, as short ids; empty when the Info.plist passes. */
export function check(facts, { store = false } = {}) {
  const problems = facts.usage.filter((key) => !ALLOWED.includes(key)).map((key) => `usage ${key}`);
  problems.push(...facts.arbitrary);
  if (facts.exceptionDomains) problems.push('NSExceptionDomains');
  if (store && facts.localNetworking) problems.push('NSAllowsLocalNetworking');
  return problems;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const file = process.argv[2];
  if (!file) {
    console.error('usage: ios-info-plist.mjs <Info.plist as XML> [--store]');
    process.exit(2);
  }
  const out = (line) => process.stdout.write(`${line}\n`);
  const facts = read(readFileSync(file, 'utf8'));
  const problems = check(facts, { store: process.argv.includes('--store') });
  out(`Usage strings (${facts.usage.length}):\n  ${facts.usage.join('\n  ')}`);
  out(`ATS: local networking ${facts.localNetworking ? 'allowed' : 'off'}`);
  for (const problem of problems) console.error(`✗ ${problem}`);
  out(problems.length ? `${problems.length} problem(s)` : 'Info.plist check passed');
  process.exit(problems.length ? 1 : 0);
}
