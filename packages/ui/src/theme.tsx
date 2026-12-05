import { colors, type ColorScheme, type ThemeColors } from '@paisaroll/design-tokens';
import { createContext, useContext, useMemo, type ReactNode } from 'react';
import { useColorScheme } from 'react-native';

export interface Theme {
  scheme: ColorScheme;
  colors: ThemeColors;
}

const ThemeContext = createContext<Theme | null>(null);

export interface ThemeProviderProps {
  /** Forces a scheme (tests, Storybook). Leave unset in the app: the phone's setting decides (D8). */
  scheme?: ColorScheme;
  children: ReactNode;
}

/** Follows the phone's light/dark setting and updates live when it changes. */
export function ThemeProvider({ scheme, children }: ThemeProviderProps) {
  const system = useColorScheme();
  const resolved: ColorScheme = scheme ?? (system === 'dark' ? 'dark' : 'light');
  const value = useMemo(() => ({ scheme: resolved, colors: colors[resolved] }), [resolved]);
  return <ThemeContext value={value}>{children}</ThemeContext>;
}

export function useTheme(): Theme {
  const theme = useContext(ThemeContext);
  if (!theme) throw new Error('useTheme() must be used inside <ThemeProvider>');
  return theme;
}
