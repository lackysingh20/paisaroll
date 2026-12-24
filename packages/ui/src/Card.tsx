import { boxShadow, radii, type ThemeColors } from '@paisaroll/design-tokens';
import { useState } from 'react';
import {
  Animated,
  Pressable,
  StyleSheet,
  View,
  type StyleProp,
  type ViewProps,
  type ViewStyle,
} from 'react-native';

import { useTheme } from './theme';
import { useOpener } from './returnFocus';
import { OnInverse, useFocusRing } from './useFocusRing';
import { usePressScale } from './usePressScale';

export type CardVariant = 'default' | 'outlined' | 'hero';

export interface CardProps extends ViewProps {
  /**
   * default: `surface.cool` with level1 shadow (light). outlined: `bg` + hairline.
   * hero: `surface.inverse`; put `text.onInverse` / `onDark.muted` text on it.
   */
  variant?: CardVariant;
  /** Makes the whole card one button. Give it an `accessibilityLabel` (components.md §10). */
  onPress?: () => void;
  disabled?: boolean;
}

/** PROPOSED: how strongly `tint` covers a pressed hero card, whose text must stay readable. */
const HERO_PRESSED_TINT = 0.12;

function look(variant: CardVariant, c: ThemeColors, light: boolean): ViewStyle {
  if (variant === 'hero') return { backgroundColor: c['surface.inverse'], padding: 20 };
  if (variant === 'outlined')
    return { backgroundColor: c.bg, borderWidth: 1, borderColor: c['border.subtle'] };
  return {
    backgroundColor: c['surface.cool'],
    // Dark mode shows elevation with lighter surfaces, never shadows.
    boxShadow: light ? boxShadow('level1') : undefined,
  };
}

export function Card({
  variant = 'default',
  onPress,
  disabled,
  style,
  children,
  ...rest
}: CardProps) {
  const { colors, scheme } = useTheme();
  const base = [styles.base, look(variant, colors, scheme === 'light'), style];
  if (!onPress)
    return (
      <View {...rest} style={base}>
        <OnInverse.Provider value={variant === 'hero'}>{children}</OnInverse.Provider>
      </View>
    );
  return (
    <PressableCard
      {...rest}
      onPress={onPress}
      disabled={disabled}
      hero={variant === 'hero'}
      base={base}
    >
      {children}
    </PressableCard>
  );
}

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

/** Press feedback as Button (components.md §10): scale, and a `tint` overlay. */
function PressableCard({
  hero,
  base,
  disabled,
  onPress,
  children,
  ...rest
}: Omit<CardProps, 'variant' | 'style'> & { hero: boolean; base: StyleProp<ViewStyle> }) {
  const { colors } = useTheme();
  const [pressed, setPressed] = useState(false);
  const pressScale = usePressScale(pressed);
  const { focus, ring } = useFocusRing();
  const opener = useOpener(onPress);
  return (
    <AnimatedPressable
      accessibilityRole="button"
      accessibilityState={{ disabled: disabled === true }}
      {...focus}
      {...rest}
      {...opener.props}
      disabled={disabled}
      onPressIn={() => setPressed(true)}
      onPressOut={() => setPressed(false)}
      style={[base, pressed && !hero && { backgroundColor: colors.tint }, pressScale, ring]}
    >
      {pressed && hero ? (
        <View pointerEvents="none" style={[styles.heroPressed, { backgroundColor: colors.tint }]} />
      ) : null}
      {children}
    </AnimatedPressable>
  );
}

const styles = StyleSheet.create({
  base: { borderRadius: radii.xl, padding: 16 },
  heroPressed: {
    ...StyleSheet.absoluteFill,
    borderRadius: radii.xl,
    opacity: HERO_PRESSED_TINT,
  },
});
