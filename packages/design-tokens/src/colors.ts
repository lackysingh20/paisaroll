/**
 * Colour tokens v0 (WS-3 brief "Design tokens v0"; docs/design/brand-and-tokens.md §3).
 * These are the only colour literals in the app. Components read resolved names from the theme.
 */

/** Light theme: the paisaroll.com palette extended from color.jpeg (Plan C7, §5.3). */
export const lightPalette = {
  bg: '#FBFBFB',
  'surface.cool': '#E8F9FF',
  'surface.blue': '#C4D9FF',
  'surface.lavender': '#C5BAFF',
  /** Neutral grey for locked badge tiles (owner, 2026-12-23). `text.3` on it is 5.67:1. */
  'surface.neutral': '#ECECEE',
  tint: '#EEEAFF',
  primary: '#5B45E0',
  'primary.pressed': '#4B36C8',
  /** Decoration and large text only. White on it is 4.05:1. */
  'primary.light': '#7B66FF',
  onPrimary: '#FFFFFF',
  ink: '#1B1640',
  'text.2': '#45416B',
  'text.3': '#5A5785',
  /** Large text and non-text only (3.9:1 on bg). */
  muted: '#7D79AD',
  'onDark.muted': '#C9C6E8',
  'border.subtle': '#E4E1F2',
  success: '#0B7559',
  warning: '#8A5601',
  error: '#C93A30',
  'error.strong': '#A3291F',
} as const;

/** Dark theme: research candidates (Plan §5.3, D8). Pastels become accents; no pure white text. */
export const darkPalette = {
  bg: '#141218',
  surface: '#1D1B22',
  'surface.raised': '#2B2930',
  /** Locked badge tiles (owner, 2026-12-23). `text.3` on it is 5.14:1. */
  'surface.neutral': '#36343A',
  ink: '#E6E0E9',
  'text.2': '#CAC4D0',
  'text.3': '#ABA5B5',
  primary: '#C5BAFF',
  onPrimary: '#381E72',
  'primary.pressed': '#B3A6FF',
  'border.subtle': '#49454F',
  success: '#7CD591',
  warning: '#EEB154',
  error: '#F2B8B5',
} as const;

export type LightPaletteName = keyof typeof lightPalette;
export type DarkPaletteName = keyof typeof darkPalette;

/**
 * Aliases for roles that flip between themes.
 * PROPOSED — needs sign-off (brand-and-tokens.md §3.4). No new hex values: each points at a token.
 */
export type AliasName =
  | 'surface.inverse'
  | 'text.onInverse'
  | 'accent.onInverse'
  | 'border.control'
  | 'onError'
  | 'tint.pressed';

/** Every colour name a component may use. One name per role; the theme resolves its value. */
export type ColorName = LightPaletteName | AliasName;

export type ThemeColors = Readonly<Record<ColorName, string>>;

export const lightColors: ThemeColors = {
  ...lightPalette,
  'surface.inverse': lightPalette.ink,
  'text.onInverse': lightPalette.bg,
  'accent.onInverse': lightPalette['surface.lavender'],
  'border.control': lightPalette.muted,
  /** Label on destructive fills (`error`, pressed `error.strong`). */
  onError: lightPalette.onPrimary,
  /** Pressed fill of the tonal IconButton. */
  'tint.pressed': lightPalette['surface.lavender'],
};

/**
 * Dark values for every name. Light-only names resolve to an existing dark token.
 * PROPOSED — needs sign-off (brand-and-tokens.md §3.4).
 */
export const darkColors: ThemeColors = {
  bg: darkPalette.bg,
  'surface.cool': darkPalette.surface,
  'surface.blue': darkPalette['surface.raised'],
  'surface.lavender': darkPalette['surface.raised'],
  'surface.neutral': darkPalette['surface.neutral'],
  tint: darkPalette['surface.raised'],
  primary: darkPalette.primary,
  'primary.pressed': darkPalette['primary.pressed'],
  'primary.light': darkPalette.primary,
  onPrimary: darkPalette.onPrimary,
  ink: darkPalette.ink,
  'text.2': darkPalette['text.2'],
  'text.3': darkPalette['text.3'],
  muted: darkPalette['text.3'],
  'onDark.muted': darkPalette['text.2'],
  'border.subtle': darkPalette['border.subtle'],
  success: darkPalette.success,
  warning: darkPalette.warning,
  error: darkPalette.error,
  'error.strong': darkPalette.error,
  'surface.inverse': darkPalette['surface.raised'],
  'text.onInverse': darkPalette.ink,
  'accent.onInverse': darkPalette.primary,
  'border.control': darkPalette['text.3'],
  onError: darkPalette.bg,
  /** `surface.lavender` resolves to the rest fill in dark, so pressed needs its own value. */
  'tint.pressed': darkPalette['border.subtle'],
};

export type ColorScheme = 'light' | 'dark';

export const colors: Readonly<Record<ColorScheme, ThemeColors>> = {
  light: lightColors,
  dark: darkColors,
};
