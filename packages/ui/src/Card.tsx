import { boxShadow, radii } from '@paisaroll/design-tokens';
import { StyleSheet, View, type ViewProps } from 'react-native';

import { useTheme } from './theme';

export type CardVariant = 'default' | 'outlined' | 'hero';

export interface CardProps extends ViewProps {
  /**
   * default: `surface.cool` with level1 shadow (light). outlined: `bg` + hairline.
   * hero: `surface.inverse`; put `text.onInverse` / `onDark.muted` text on it.
   */
  variant?: CardVariant;
}

export function Card({ variant = 'default', style, ...rest }: CardProps) {
  const { colors, scheme } = useTheme();
  const look =
    variant === 'hero'
      ? { backgroundColor: colors['surface.inverse'], padding: 20 }
      : variant === 'outlined'
        ? { backgroundColor: colors.bg, borderWidth: 1, borderColor: colors['border.subtle'] }
        : {
            backgroundColor: colors['surface.cool'],
            // Dark mode shows elevation with lighter surfaces, never shadows.
            boxShadow: scheme === 'light' ? boxShadow('level1') : undefined,
          };
  return <View {...rest} style={[styles.base, look, style]} />;
}

const styles = StyleSheet.create({
  base: { borderRadius: radii.xl, padding: 16 },
});
