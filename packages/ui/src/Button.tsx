import {
  disabledOpacity,
  radii,
  touchTarget,
  type ColorName,
  type ThemeColors,
} from '@paisaroll/design-tokens';
import { useState } from 'react';
import {
  Animated,
  Pressable,
  StyleSheet,
  type GestureResponderEvent,
  type PressableProps,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

import { Text } from './Text';
import { useTheme } from './theme';
import { useOpener } from './returnFocus';
import { useFocusRing } from './useFocusRing';
import { usePressScale } from './usePressScale';

/**
 * `text` is the spec's "tertiary". `destructive` is the filled final confirm; `destructiveText`
 * the entry point, e.g. "Delete my account" (components.md §1).
 */
export type ButtonVariant = 'primary' | 'secondary' | 'text' | 'destructive' | 'destructiveText';

export interface ButtonProps extends Omit<PressableProps, 'children' | 'style'> {
  /** The visible label, which is also the accessible name. */
  label: string;
  variant?: ButtonVariant;
  style?: StyleProp<ViewStyle>;
}

const labelColor: Record<ButtonVariant, ColorName> = {
  primary: 'onPrimary',
  secondary: 'ink',
  text: 'primary',
  destructive: 'onError',
  destructiveText: 'error',
};

function container(variant: ButtonVariant, pressed: boolean, c: ThemeColors): ViewStyle {
  switch (variant) {
    case 'primary':
      return { backgroundColor: pressed ? c['primary.pressed'] : c.primary };
    case 'secondary':
      return {
        borderWidth: 1.5,
        borderColor: c['border.control'],
        backgroundColor: pressed ? c.tint : undefined,
      };
    case 'text':
    case 'destructiveText':
      return { backgroundColor: pressed ? c.tint : undefined };
    case 'destructive':
      return { backgroundColor: pressed ? c['error.strong'] : c.error };
  }
}

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

/**
 * Pill button, at least 48 tall. Pressed: darker fill and a scale to 0.97 over `micro` with
 * `standard` easing (components.md §1); under Reduce Motion, the fill only.
 */
export function Button({
  label,
  variant = 'primary',
  disabled,
  style,
  onPress,
  onPressIn,
  onPressOut,
  testOnly_pressed,
  ...rest
}: ButtonProps) {
  const { colors } = useTheme();
  const isDisabled = disabled === true;
  const [pressedNow, setPressedNow] = useState(false);
  const pressed = testOnly_pressed ?? pressedNow;
  const pressScale = usePressScale(pressed);
  const { focus, ring } = useFocusRing();
  const opener = useOpener(onPress);
  // `error` on `tint` is 4.3:1 (brand-and-tokens.md §3.5 rule 2).
  const color = variant === 'destructiveText' && pressed ? 'error.strong' : labelColor[variant];

  return (
    <AnimatedPressable
      accessibilityRole="button"
      accessibilityState={{ disabled: isDisabled }}
      disabled={isDisabled}
      {...focus}
      {...rest}
      {...opener.props}
      onPressIn={(e: GestureResponderEvent) => {
        setPressedNow(true);
        onPressIn?.(e);
      }}
      onPressOut={(e: GestureResponderEvent) => {
        setPressedNow(false);
        onPressOut?.(e);
      }}
      style={[
        styles.base,
        container(variant, pressed, colors),
        pressScale,
        isDisabled && styles.disabled,
        style,
        ring,
      ]}
    >
      <Text variant="headline" color={color} style={styles.label}>
        {label}
      </Text>
    </AnimatedPressable>
  );
}

const styles = StyleSheet.create({
  base: {
    minHeight: touchTarget,
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  disabled: { opacity: disabledOpacity },
  label: { textAlign: 'center' },
});
