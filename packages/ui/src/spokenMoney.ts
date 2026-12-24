import { amountToWords, paise } from '@paisaroll/engine';

const AMOUNT = /([−-])?₹\s?(\d(?:[\d,]*\d)?(?:\.\d+)?)(K|L|Cr)?(?![A-Za-z\d])/g;
const UNIT = { K: 1_000, L: 1_00_000, Cr: 1_00_00_000 };

/**
 * `text` as screen readers should hear it: each "₹" amount in words (accessibility.md §4). "₹250" →
 * "two hundred fifty rupees", "₹10K" → "ten thousand rupees". Anything else stays as it is.
 */
export function spokenMoney(text: string): string {
  return text.replace(
    AMOUNT,
    (_, minus: string | undefined, digits: string, unit?: keyof typeof UNIT) => {
      const rupees = Number(digits.replaceAll(',', '')) * (unit ? UNIT[unit] : 1);
      return amountToWords(paise(Math.round(rupees * 100) * (minus ? -1 : 1)));
    },
  );
}
