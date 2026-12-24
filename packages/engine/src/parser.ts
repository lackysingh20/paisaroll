/**
 * Text and voice entry parser (D7: rules only; no AI provider sees entries). English and Hinglish.
 * "Lunch 250, auto 80" → two items. Voice uses on-device speech-to-text, then this parser (SH §11.3).
 */
import { categorize, CATEGORIES_V1, type CategoryData, type CategoryId } from './categories';
import { rupees, type Paise } from './money';

export interface ParsedItem {
  /** The words left after removing the amount, date and filler words. */
  label: string;
  amount: Paise;
  category: CategoryId;
  /** Days relative to today: 0 today, −1 yesterday, −2 the day before. */
  dayOffset: number;
  /** More than one number in the part: the first was taken as the amount. */
  ambiguous?: true;
}

export interface ParseResult {
  items: ParsedItem[];
  /** Parts with no usable amount, as typed, for the user to fix. */
  unparsed: string[];
}

/** Manual entry limits (SH §10.5): ₹1 to ₹10,00,000. */
const MIN_INR = 1;
const MAX_INR = 10_00_000;

/** A Map, so inherited object keys ("constructor", "toString") are never date words. */
const DAY_WORDS = new Map<string, number>([
  ['aaj', 0],
  ['today', 0],
  ['abhi', 0],
  ['kal', -1],
  ['yesterday', -1],
  ['parso', -2],
  ['parson', -2],
]);
const FILLER = new Set(
  'ka ki ke ko pe par me mein for on at spent paid the a an of rs inr rupees rupaye rupay'.split(
    ' ',
  ),
);
/** PROPOSED (engine-spec §15.1): each multiplies the number, or the dedh or dhai, just before it. */
const MULTIPLIERS = new Map<string, number>([
  ['sau', 100],
  ['hazaar', 1_000],
  ['hazar', 1_000], // seed: extend from data
]);
const HALVES = new Map<string, number>([
  ['dedh', 1.5],
  ['dhai', 2.5],
]);
/** Not read in V1 (engine-spec §19 G7): "2 lakh" is left for the user to fix, never taken as ₹2. */
const UNREAD_MULTIPLIERS = new Set('lakh lakhs lac lacs crore crores hundred thousand'.split(' '));
// A grouping comma (1,20,000 or 120,000) is masked so it doesn't split the text; any other comma
// splits, so "250,80" is two amounts (engine-spec §15.1 rule 2, D-16).
const GROUP = '\u0000';
const GROUPED = /(?<![\d.])(?:\d{1,3}(?:,\d{3})+|\d{1,2}(?:,\d{2})*,\d{3})(?!\d)/g;
// "&" inside a name (h&m) doesn't split.
const SPLIT = /[,;\n+]|(?<!\p{L})&|&(?!\p{L})|\b(?:and|aur)\b/iu;
const NUMBER = /^(\d+)(?:\.(\d+))?(k)?$/;

export function parseEntries(text: string, dict: CategoryData = CATEGORIES_V1): ParseResult {
  const items: ParsedItem[] = [];
  const unparsed: string[] = [];
  let dayOffset = 0;

  for (const raw of text.replace(GROUPED, (n) => n.replaceAll(',', GROUP)).split(SPLIT)) {
    const part = raw.split(GROUP).join(',').trim();
    if (!part) continue;
    const tokens = part
      .toLowerCase()
      .replace(/day before yesterday/g, 'parso')
      .replace(/₹|\/-/g, ' ')
      .replace(/(\d)rs\b/g, '$1 rs')
      .replace(/\brs\.?(?=\d)/g, 'rs ')
      .split(/\s+/)
      .map((t) => t.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, ''))
      .filter(Boolean);

    let inr: number | undefined;
    let ambiguous = false;
    const words: string[] = [];
    for (let i = 0; i < tokens.length; i++) {
      const t = tokens[i]!;
      const next = tokens[i + 1] ?? '';
      const multiplier = MULTIPLIERS.get(next);
      const n = NUMBER.exec(t.split(',').join(''));
      const value = n
        ? Number(`${n[1]}.${n[2] ?? 0}`) * (n[3] ? 1_000 : 1)
        : multiplier && HALVES.get(t);
      // The first number is the amount; any later number stays in the label and flags the item.
      if (value !== undefined && inr === undefined) {
        inr = UNREAD_MULTIPLIERS.has(next) ? NaN : value * (multiplier ?? 1);
        if (multiplier) i++;
      } else if (value !== undefined) {
        ambiguous = true;
        words.push(t);
      } else if (DAY_WORDS.has(t)) dayOffset = DAY_WORDS.get(t)!;
      else if (!FILLER.has(t)) words.push(t);
    }

    if (inr === undefined || !(inr >= MIN_INR && inr <= MAX_INR)) {
      unparsed.push(part);
      continue;
    }
    items.push({
      label: words.join(' '),
      amount: rupees(inr),
      category: categorize(words, dict),
      dayOffset,
      ...(ambiguous ? { ambiguous: true as const } : {}),
    });
  }
  return { items, unparsed };
}
