/**
 * Every Maestro selector that finds an element by its words instead of a testID (ADR 0900), with the
 * reason it has none. Words change with the copy, so a new one fails here until it has a reason in
 * REASONS below, or an ID in the app. A text beside an `id` in the same selector only checks what
 * the ID's element says, so it isn't one of these.
 *
 * Prints each reason, its texts and how many places use them, then any reason no flow uses now
 * (safe to delete; not a failure, as a branch still open may use it). Static: reads the flows as
 * lines, in the simple YAML they use.
 *
 * Run: node e2e/sweeps/flow-text-selectors.mjs
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

import { ROOT } from './user-text.mjs';

const FLOWS = join(ROOT, 'e2e/flows');

/** Commands and conditions whose value, when it is a plain string, is the text to find. */
const TAKES_TEXT =
  /^\s*(?:- )?(?:tapOn|doubleTapOn|longPressOn|assertVisible|assertNotVisible|copyTextFrom|visible|notVisible|element|text): +(\S.*?)\s*$/;

const REASONS = [
  {
    why: "The phone's own screens (file picker, link and permission questions) have no testID",
    texts: [
      'Show roots',
      'Downloads',
      'Open',
      'Allow',
      // The same name in the picker and, once picked, on P-StmtUpload.
      'paisaroll-statement\\.pdf',
      'paisaroll-unreadable\\.pdf',
      'paisaroll-second-statement\\.pdf',
    ],
  },
  {
    why: 'The words are what the flow checks',
    texts: [
      '.*(freeze|coins|[Rr]epair|[Bb]uy).*',
      '.*1 change hasn.t synced yet\\. Logging out now removes it from this phone\\..*',
      '.*2 changes haven.t synced yet\\. Logging out now removes them from this phone\\..*',
      'Achieved \\(1\\)',
      'Added from your statement',
      'All entries',
      'App',
      'Bills & EMIs',
      'Check what we found',
      'Did you add these card spends one by one\\?',
      'Enter a valid 10-digit mobile number',
      'Enter your mobile number',
      'Goal Achiever',
      'Habits',
      'Investments aren.t counted as spends\\. They.re in your entries\\.',
      'Making smarter moves with your money\\.',
      'Needs internet to send your code\\.',
      'Needs internet',
      'New day, fresh start. Log one spend to begin a new streak.',
      'No spends here this cycle\\.',
      'Pick the category it came back to',
      'So far this month',
      'Start your emergency fund',
      'Target: one month.s salary',
      'The Strategist',
      'This cycle has closed\\. You can look, but not change it\\.',
      'Updated with late entries',
      'Welcome back',
      'Which category was this for\\?',
      'You.re offline\\. Connect to the internet to finish your check-in\\.',
      'You.ve finished this week.s check-in\\.',
      'Your money',
      'Your saved salary is .*',
      'Your spending pattern',
      // The offline, empty and form-error words of each screen (screen-states/).
      'You.re offline\\. Showing what we had saved\\.',
      'You.re offline\\. Showing what we had saved\\. Needs internet',
      'You.re offline\\. Connect to the internet to see past cycles\\.',
      'You.re offline\\. Connect to the internet to save your goal\\.',
      'You.re offline\\. Connect to the internet to save this bill\\.',
      'No spends yet',
      'Add what you spent today\\. Log for 7 days in a row to earn 20 coins\\.',
      'Your first cycle is still going\\.',
      'No bills yet',
      'Your money type unlocks after 10 spends',
      'Add a few more spends to unlock your insights',
      'Building your baseline',
      'Your days will fill in as you log spends\\.',
      'Enter a target',
      'Pick a due day',
      'Enter an amount',
      'Enter a name',
      // The OTP messages (J1), and what the J16, J18 and start-card flows check.
      "That code didn't match\\. 2 tries left\\.",
      "That code didn't match\\. 1 try left\\.",
      'That code has expired\\. Get a new one\\.',
      "Didn't get it\\? Resend in .*",
      "You've asked for a few codes already\\. Try again in [0-9]+ minutes?\\.",
      'Too many tries\\. Try again in 15 minutes\\.',
      '1 streak freeze ready',
      '\\+250 coins',
      '.*Coins from this goal that you haven.t spent will be taken back\\.',
      'Reach sixty thousand rupees to become The Strategist',
    ],
  },
  {
    why: "A row, card or badge found by what a screen reader says for it: its ID, if any, is the server's",
    texts: [
      '.*, two hundred fifty rupees spent.*',
      '.*[Ll]ocked.*',
      '.*forty-five rupees spent.*',
      '.*one hundred rupees spent.*',
      '.*one hundred twenty rupees spent.*',
      '.*one thousand rupees invested.*',
      '7-Day Streak',
      'Fix one thing: Shopping',
      'Overall grade: B',
      'Spent, three thousand four hundred rupees',
      'A Grade',
      'Add money, Emergency fund',
      'Add money, Trip',
      'Date, Yesterday',
      'Earned .*',
      'Food',
      'Foodie',
      'Spent, seven hundred rupees',
      'Spent, eight hundred rupees',
      'Today, .*: Logged',
      'Trip',
      'Trip: 25 percent.*',
      'Trip: 75 percent.*',
      'chai, Food, twenty rupees, Today',
      '.* ${MISSED_DAY}.*',
      'Date, .* ${MISSED_DAY}.*',
    ],
  },
  {
    why: 'A control with no testID in the app yet: switch to the ID when it has one',
    texts: ['Back', 'Close', 'Delete', 'Investments', 'No', 'Resend code', 'Yes', 'Yesterday'],
  },
];

function unquote(value) {
  if (value.startsWith("'")) return value.slice(1, -1).replaceAll("''", "'");
  if (value.startsWith('"')) return JSON.parse(value);
  return value;
}

/** Where a line's key starts: after the `- ` of a list item. */
const keyColumn = (line) => /^\s*(?:- )?/.exec(line)[0].length;

/** Whether `text:` on line `i` shares its selector with an `id:` (same column, no outer line between). */
function hasId(lines, i) {
  const column = keyColumn(lines[i]);
  for (const step of [-1, 1]) {
    for (let j = i + step; j >= 0 && j < lines.length; j += step) {
      if (!lines[j].trim() || /^\s*#/.test(lines[j])) continue;
      const at = keyColumn(lines[j]);
      if (at < column) break;
      if (at === column && lines[j].slice(at).startsWith('id:')) return true;
    }
  }
  return false;
}

/** Parents whose `text:` isn't a selector's. */
const NOT_A_SELECTOR = /^\s*(?:- )?(?:env|inputText|swipe|launchApp):\s*$/;

function parentOf(lines, i) {
  const column = keyColumn(lines[i]);
  for (let j = i - 1; j >= 0; j--)
    if (lines[j].trim() && !/^\s*#/.test(lines[j]) && keyColumn(lines[j]) < column) return lines[j];
  return '';
}

/** A flow's text selectors as `{ line, text }`. */
export function textSelectors(yaml) {
  const lines = yaml.split('\n');
  const out = [];
  for (let i = lines.indexOf('---') + 1; i < lines.length; i++) {
    const m = TAKES_TEXT.exec(lines[i]);
    if (!m || /^\s*#/.test(lines[i])) continue;
    const own = /^\s*(?:- )?text:/.test(lines[i]);
    if (own && (hasId(lines, i) || NOT_A_SELECTOR.test(parentOf(lines, i)))) continue;
    out.push({ line: i + 1, text: unquote(m[1]) });
  }
  return out;
}

export const unexplained = (found, reasons) => {
  const known = new Set(reasons.flatMap((r) => r.texts));
  return found.filter((s) => !known.has(s.text));
};

export const unused = (found, reasons) => {
  const used = new Set(found.map((s) => s.text));
  return reasons.flatMap((r) => r.texts).filter((t) => !used.has(t));
};

function flowFiles(dir = FLOWS) {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return flowFiles(path);
    return name.endsWith('.yaml') && !name.startsWith('config') ? [path] : [];
  });
}

function main() {
  const files = flowFiles();
  const found = files.flatMap((path) =>
    textSelectors(readFileSync(path, 'utf8')).map((s) => ({ file: relative(FLOWS, path), ...s })),
  );
  for (const { why, texts } of REASONS) {
    console.log(`${why}`);
    for (const text of texts) {
      const places = found.filter((s) => s.text === text).length;
      if (places) console.log(`  ${text} (${places})`);
    }
  }
  const stale = unused(found, REASONS);
  if (stale.length) console.log(`No flow uses these now: ${stale.join(' | ')}`);
  const missing = unexplained(found, REASONS);
  for (const { file, line, text } of missing)
    console.log(`${file}:${line}: "${text}" has no testID and no reason in REASONS`);
  console.log(
    `flow-text-selectors: ${files.length} flow files, ${found.length} text selectors, ` +
      `${missing.length} with no reason`,
  );
  if (missing.length) process.exitCode = 1;
}

if (import.meta.url === `file://${process.argv[1]}`) main();
