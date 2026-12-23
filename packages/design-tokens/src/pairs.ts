import type { ColorName } from './colors';
import type { SizeClass } from './contrast';

/**
 * Every foreground/background pair a component may use, with its size class.
 * A pair that isn't declared here can't be used (brand-and-tokens.md §3.6). Each pair is tested
 * in both themes, against the resolved values.
 */
export interface ColorPair {
  fg: ColorName;
  bg: ColorName;
  size: SizeClass;
}

const textOn = (bg: ColorName, fgs: ColorName[]): ColorPair[] =>
  fgs.map((fg) => ({ fg, bg, size: 'normal' }));

export const declaredPairs: readonly ColorPair[] = [
  // Text on near-white backgrounds.
  ...textOn('bg', [
    'ink',
    'text.2',
    'text.3',
    'primary',
    'primary.pressed',
    'success',
    'warning',
    'error',
    'error.strong',
  ]),
  ...textOn('surface.cool', ['ink', 'text.2', 'text.3', 'primary', 'success', 'warning', 'error']),
  ...textOn('tint', ['ink', 'text.2', 'text.3', 'primary', 'error.strong']),
  // Locked badge tile: the lock icon and the word Locked (owner, 2026-12-23).
  ...textOn('surface.neutral', ['ink', 'text.2', 'text.3']),
  // Pastels: ink and text.2 only (rule 1, brand-and-tokens.md §3.5).
  ...textOn('surface.blue', ['ink', 'text.2']),
  ...textOn('surface.lavender', ['ink', 'text.2']),
  // Labels on primary fills.
  ...textOn('primary', ['onPrimary']),
  ...textOn('primary.pressed', ['onPrimary']),
  // Destructive filled Button: rest and pressed (components.md §1).
  ...textOn('error', ['onError']),
  ...textOn('error.strong', ['onError']),
  // Tonal IconButton, pressed (components.md §1).
  ...textOn('tint.pressed', ['ink']),
  // Hero ("ink") cards.
  ...textOn('surface.inverse', ['text.onInverse', 'onDark.muted', 'accent.onInverse']),
  // Large text only.
  { fg: 'muted', bg: 'bg', size: 'large' },
  { fg: 'onPrimary', bg: 'primary.light', size: 'large' },
  // Non-text: control boundaries, chips, tracks, focus ring.
  { fg: 'border.control', bg: 'bg', size: 'nonText' },
  { fg: 'border.control', bg: 'surface.cool', size: 'nonText' },
  { fg: 'primary', bg: 'bg', size: 'nonText' },
  { fg: 'primary', bg: 'tint', size: 'nonText' },
  { fg: 'primary', bg: 'surface.cool', size: 'nonText' },
];

/**
 * Pairs that must never carry small text. Documented by negative tests (WS-3 brief).
 * Light-theme hex values, because that's where the ban comes from (Plan §5.3).
 */
export const bannedPairs = [
  { name: 'Violet on lavender', fg: 'primary', bg: 'surface.lavender', ratio: 3.5 },
  { name: 'White on primary.light', fg: 'onPrimary', bg: 'primary.light', ratio: 4.05 },
] as const satisfies readonly { name: string; fg: ColorName; bg: ColorName; ratio: number }[];
