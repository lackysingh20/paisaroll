import { colors, type ColorScheme, type FontWeight } from '@paisaroll/design-tokens';
import { fontFor } from '@paisaroll/ui';
import { DarkTheme, DefaultTheme, type Theme } from 'expo-router';

function font(weight: FontWeight) {
  return {
    fontFamily: fontFor(weight).fontFamily ?? '',
    fontWeight: String(weight) as Theme['fonts']['regular']['fontWeight'],
  };
}

/** React Navigation theme built from tokens, so system chrome matches the app. */
export function navigationTheme(scheme: ColorScheme): Theme {
  const c = colors[scheme];
  const base = scheme === 'dark' ? DarkTheme : DefaultTheme;
  return {
    ...base,
    dark: scheme === 'dark',
    colors: {
      primary: c.primary,
      background: c.bg,
      card: c.bg,
      text: c.ink,
      border: c['border.subtle'],
      notification: c.error,
    },
    fonts: { regular: font(400), medium: font(500), bold: font(700), heavy: font(800) },
  };
}
