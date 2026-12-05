/** Type tokens v0 (brand-and-tokens.md §4). Plus Jakarta Sans; no Light or Thin weights. */

export const fontFamily = 'PlusJakartaSans' as const;

/** The only weights the app ships (400–800). */
export const fontWeights = [400, 500, 600, 700, 800] as const;
export type FontWeight = (typeof fontWeights)[number];

export interface TypeStyle {
  fontSize: number;
  lineHeight: number;
  fontWeight: FontWeight;
  /** Amount styles use tabular figures so digits line up (Plan §5.4). */
  tabularNums: boolean;
  /** Counts as WCAG "large text" (≥18pt, or ≥14pt bold). */
  large: boolean;
}

const t = (
  fontSize: number,
  lineHeight: number,
  fontWeight: FontWeight,
  large = false,
): TypeStyle => ({
  fontSize,
  lineHeight,
  fontWeight,
  tabularNums: false,
  large,
});
const amount = (fontSize: number, lineHeight: number, fontWeight: FontWeight): TypeStyle => ({
  fontSize,
  lineHeight,
  fontWeight,
  tabularNums: true,
  large: true,
});

export const typeScale = {
  display: t(34, 41, 800, true),
  title1: t(28, 34, 700, true),
  title2: t(22, 28, 700, true),
  title3: t(20, 25, 600),
  headline: t(17, 22, 600),
  body: t(16, 24, 400),
  callout: t(15, 20, 500),
  subhead: t(14, 20, 500),
  footnote: t(13, 18, 400),
  caption: t(12, 16, 500),
  amountXL: amount(40, 48, 800),
  amountL: amount(28, 34, 700),
  amountM: amount(20, 26, 700),
} as const satisfies Record<string, TypeStyle>;

export type TypeStyleName = keyof typeof typeScale;
export type AmountStyleName = 'amountXL' | 'amountL' | 'amountM';
