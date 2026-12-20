/**
 * The words of a corrected item, safe to share (consents.md §4.4; contract `ParserCorrection`):
 * lower-case, with any word holding a digit (amounts, phone numbers) or an `@` (UPI ids, emails)
 * dropped, and nothing but letters and spaces kept. Null when no word is left.
 */
export const PHRASE_MAX = 60;

export function correctionPhrase(label: string): string | null {
  const words = label
    .toLowerCase()
    .split(/\s+/)
    .filter((w) => w && !/[\d@]/.test(w))
    .map((w) => w.replace(/[^\p{L}\p{M}'-]/gu, ''))
    .filter(Boolean);
  const phrase = words.join(' ').slice(0, PHRASE_MAX).trim();
  return phrase ? phrase : null;
}
