/**
 * No real personal data in the end-to-end flows and fixtures (testing.md §6, CLAUDE.md §9). Fails on:
 * - a phone number outside the local stack's OTP_TEST_NUMBERS (infra/docker/compose.yml)
 * - a PAN that could be someone's: its fourth letter is a real holder type
 * - an account number (9 to 18 digits) that isn't masked or clearly made up
 * - an email outside the domains reserved for examples and tests (RFC 2606, RFC 6761)
 * - a person's name, typed into a name box or passed as USER_NAME, with no word such as "Test" in it
 *
 * Comments are read too, as the repo is public, except for account numbers: the comments cite CI
 * runs, whose numbers have as many digits.
 * Limits: it can't see a value built at run time, a name anywhere else, or data inside a binary
 * file. It reads e2e/flows and e2e/fixtures only.
 *
 * Run: node e2e/sweeps/test-data.mjs
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

import { ROOT } from './user-text.mjs';

const COMPOSE = 'infra/docker/compose.yml';
const DIRS = ['e2e/flows', 'e2e/fixtures'];
const SOURCE = /\.(?:ya?ml|[cm]?js|py|json|csv|sql|txt)$/;

const PHONE = /(?<![\w.])(?:\+?91[ -]?)?[6-9]\d{4}[ -]?\d{5}(?!\w)/g;
/** The fourth letter is the holder's type: P a person, C a company, and so on. */
const PAN = /\b[A-Z]{3}[ABCFGHJLPT][A-Z]\d{4}[A-Z]\b/g;
const ACCOUNT = /(?<![\w.-])(?:\d{9,18}|\d{4}(?:[ -]\d{4}){2,3})(?![\w-])/g;
const EMAIL = /[\w.%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+/g;
const RESERVED = /[@.](?:example\.(?:com|net|org)|example|test|invalid|localhost)$/i;
const FAKE_NAME = /\b(?:test|example|sample|fake|demo|synthetic)\b/i;
const NAME_BOX = /^(?:name-input|profile-name)$/;

/** The ten digits of each number in the Compose file's OTP_TEST_NUMBERS. */
export function testNumbers(compose) {
  const list = /^\s*OTP_TEST_NUMBERS:\s*'([^']+)'/m.exec(compose)?.[1];
  if (!list) throw new Error(`${COMPOSE} has no OTP_TEST_NUMBERS`);
  return list.split(',').map((n) => n.trim().replace(/^\+91/, ''));
}

/** Zeros, one digit repeated, or digits that count up. */
const madeUp = (digits) =>
  /0{5}/.test(digits) || /^(\d)\1+$/.test(digits) || '12345678901234567890'.includes(digits);

/** The line without its comment. A # or // inside quotes stays. */
function code(path, line) {
  const mark = /\.(?:ya?ml|py)$/.test(path) ? /(?:^|\s)#/ : /(?:^|\s)(?:\/\/|\/?\*)/;
  let quote = null;
  for (let i = 0; i < line.length; i += 1) {
    if (quote) {
      if (line[i] === quote) quote = null;
    } else if (/["'`]/.test(line[i])) quote = line[i];
    else {
      const rest = line.slice(i);
      const at = mark.exec(rest);
      if (at?.index === 0 && (i === 0 || /\s/.test(line[i]))) return line.slice(0, i);
    }
  }
  return line;
}

/** What `source` holds that could be a real person's: `{ line, kind, text }`. */
export function problems(path, source, numbers) {
  const out = [];
  /** The box the last tap was on. */
  let box = null;
  source.split('\n').forEach((text, i) => {
    const add = (kind, value) => out.push({ line: i + 1, kind, text: value });
    const phones = text.match(PHONE) ?? [];
    for (const p of phones) if (!numbers.includes(p.replace(/\D/g, '').slice(-10))) add('phone', p);
    for (const p of text.match(PAN) ?? []) add('PAN', p);
    for (const a of code(path, text).match(ACCOUNT) ?? []) {
      if (!phones.some((p) => p.includes(a)) && !madeUp(a.replace(/\D/g, '')))
        add('account number', a);
    }
    for (const e of text.match(EMAIL) ?? []) if (!RESERVED.test(e)) add('email', e);

    if (/^\s*- tapOn:/.test(text)) box = null;
    box = /^\s+id:\s*['"]?([\w-]+)/.exec(text)?.[1] ?? box;
    const typed = NAME_BOX.test(box ?? '') && /^\s*- inputText:\s*(.+)$/.exec(text)?.[1];
    const passed = /^\s*USER_NAME:\s*(.+)$/.exec(text)?.[1];
    const name = (typed || passed || '').trim().replace(/^(['"])(.*)\1$/, '$2');
    if (name && !name.includes('${') && !FAKE_NAME.test(name)) add('name', name);
  });
  return out;
}

const files = (dir) =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? files(join(dir, e.name)) : SOURCE.test(e.name) ? [join(dir, e.name)] : [],
  );

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const numbers = testNumbers(readFileSync(join(ROOT, COMPOSE), 'utf8'));
  const paths = DIRS.flatMap((dir) => files(join(ROOT, dir)));
  let count = 0;
  for (const file of paths) {
    const path = relative(ROOT, file);
    for (const p of problems(path, readFileSync(file, 'utf8'), numbers)) {
      count += 1;
      console.log(`${path}:${p.line}  [${p.kind}]  ${p.text}`);
    }
  }
  console.log(
    `test-data: ${paths.length} files, ${numbers.length} test numbers, ${count} problems`,
  );
  process.exitCode = count > 0 ? 1 : 0;
}
