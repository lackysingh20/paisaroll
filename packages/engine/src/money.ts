/**
 * Money: integer paise everywhere (CLAUDE.md product rule 4).
 * Displays rounded rupees with Indian grouping. No Intl: Hermes on iOS lacks compact notation.
 */

declare const PAISE: unique symbol;
/** An integer number of paise. Negative values are allowed (a tracker balance can go below zero). */
export type Paise = number & { readonly [PAISE]: true };

/** Basis points: 1 bp = 0.01%. 10,000 bp = 100%. Rates are integers so money maths stays exact. */
export type Bps = number;

export const ZERO = 0 as Paise;

/** Brand a safe integer as paise. Throws on fractions, NaN or values beyond 2^53. */
export function paise(n: number): Paise {
  if (!Number.isSafeInteger(n)) throw new RangeError(`paise must be a safe integer, got ${n}`);
  return n as Paise;
}

/** Rupees (from a user-typed amount) to paise, rounded to the nearest paisa. */
export function rupees(r: number): Paise {
  if (!Number.isFinite(r)) throw new RangeError(`rupees must be finite, got ${r}`);
  return paise(Math.round(r * 100));
}

/**
 * round(n / d) with exact halves rounded up (towards +∞), using integer maths only.
 * For non-negative money this equals Excel ROUND(x, 0) (half away from zero). PR-XLSX "Rounding".
 */
export function roundDivHalfUp(n: number, d: number): number {
  if (!(d > 0) || !Number.isSafeInteger(d))
    throw new RangeError(`divisor must be a positive integer, got ${d}`);
  let q = Math.trunc(n / d);
  let r = n - q * d;
  while (r < 0) {
    q -= 1;
    r += d;
  }
  while (r >= d) {
    q += 1;
    r -= d;
  }
  return 2 * r >= d ? q + 1 : q;
}

/** A basis-point share of an amount, rounded half-up to whole paise. */
export function percentOf(amount: Paise, bps: Bps): Paise {
  return paise(roundDivHalfUp(amount * bps, 10_000));
}

/** A 0–1 fraction from the workbook (e.g. 0.15) to basis points (1500). */
export function fractionToBps(fraction: number): Bps {
  return Math.round(fraction * 10_000);
}

/** Whole rupees for display, rounded half away from zero (PR-BRD §05: display rounded rupees). */
export function toRupeesRounded(p: Paise): number {
  const r = Math.floor((Math.abs(p) + 50) / 100);
  return p < 0 ? -r : r;
}

/** Indian digit grouping of a non-negative whole number: 1234567 → "12,34,567". */
function groupIndian(n: number): string {
  const s = String(n);
  if (s.length <= 3) return s;
  const head = s.slice(0, -3);
  return `${head.replace(/\B(?=(\d{2})+$)/g, ',')},${s.slice(-3)}`;
}

/** The minus sign for amounts: U+2212, not the ASCII hyphen (copy-style §8; engine-spec D-1). */
const MINUS = '\u2212';

/** "₹1,00,000". Negative amounts get a leading "−" (U+2212); an amount that rounds to ₹0 has none. */
export function formatInr(p: Paise): string {
  const r = toRupeesRounded(p);
  return `${r < 0 ? MINUS : ''}₹${groupIndian(Math.abs(r))}`;
}

const LAKH = 1_00_000;
const CRORE = 1_00_00_000;

function oneDecimal(tenths: number): string {
  const whole = Math.floor(tenths / 10);
  const frac = tenths % 10;
  return frac === 0 ? String(whole) : `${whole}.${frac}`;
}

/**
 * Compact form for tight spaces: below ₹1 lakh the full amount ("₹45,000"); then "₹1.2L" and
 * "₹2.5Cr", one decimal rounded half-up with ".0" dropped. A value that rounds up to 100L shows as Cr.
 */
export function formatInrCompact(p: Paise): string {
  const r = toRupeesRounded(p);
  const a = Math.abs(r);
  const sign = r < 0 ? MINUS : '';
  if (a < LAKH) return `${sign}₹${groupIndian(a)}`;
  const tenthsL = roundDivHalfUp(a * 10, LAKH);
  if (a < CRORE && tenthsL < 1_000) return `${sign}₹${oneDecimal(tenthsL)}L`;
  return `${sign}₹${oneDecimal(roundDivHalfUp(a * 10, CRORE))}Cr`;
}

const ONES = [
  'zero',
  'one',
  'two',
  'three',
  'four',
  'five',
  'six',
  'seven',
  'eight',
  'nine',
  'ten',
  'eleven',
  'twelve',
  'thirteen',
  'fourteen',
  'fifteen',
  'sixteen',
  'seventeen',
  'eighteen',
  'nineteen',
];
const TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];

function below100(n: number): string {
  if (n < 20) return ONES[n]!;
  const t = TENS[Math.floor(n / 10)]!;
  return n % 10 ? `${t}-${ONES[n % 10]!}` : t;
}

function below1000(n: number): string {
  const h = Math.floor(n / 100);
  const rest = n % 100;
  const parts: string[] = [];
  if (h) parts.push(`${ONES[h]!} hundred`);
  if (rest) parts.push(below100(rest));
  return parts.join(' ');
}

/** Words for a positive whole number in the Indian system (thousand, lakh, crore). */
function indianWords(n: number): string {
  const parts: string[] = [];
  const crore = Math.floor(n / CRORE);
  let rest = n % CRORE;
  if (crore) parts.push(`${indianWords(crore)} crore`);
  const lakh = Math.floor(rest / LAKH);
  rest %= LAKH;
  if (lakh) parts.push(`${below100(lakh)} lakh`);
  const thousand = Math.floor(rest / 1000);
  rest %= 1000;
  if (thousand) parts.push(`${below100(thousand)} thousand`);
  if (rest) parts.push(below1000(rest));
  return parts.join(' ');
}

/** "one lakh twenty thousand five hundred rupees", for screen readers. Uses the rounded rupee value. */
export function amountToWords(p: Paise): string {
  const r = toRupeesRounded(p);
  const a = Math.abs(r);
  if (a === 0) return 'zero rupees';
  const words = `${indianWords(a)} ${a === 1 ? 'rupee' : 'rupees'}`;
  return r < 0 ? `minus ${words}` : words;
}
