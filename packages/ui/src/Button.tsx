import {
  disabledOpacity,
  durations,
  easings,
  radii,
  touchTarget,
  type ColorName,
  type ThemeColors,
} from '@paisaroll/design-tokens';
import { useEffect, useState } from 'react';
import {
  Animated,
  Easing,
  Pressable,
  StyleSheet,
  type GestureResponderEvent,
  type PressableProps,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

import { Text } from './Text';
import { useTheme } from './theme';
import { useReduceMotion } from './useReduceMotion';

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
const PRESSED_SCALE = 0.97;
const pressEasing = Easing.bezier(...easings.standard);

/**
 * Pill button, at least 48 tall. Pressed: darker fill and a scale to 0.97 over `micro` with
 * `standard` easing (components.md §1); under Reduce Motion, the fill only.
 */
export function Button({
  label,
  variant = 'primary',
  disabled,
  style,
  onPressIn,
  onPressOut,
  testOnly_pressed,
  ...rest
}: ButtonProps) {
  const { colors } = useTheme();
  const reduceMotion = useReduceMotion();
  const isDisabled = disabled === true;
  const [pressedNow, setPressedNow] = useState(false);
  const pressed = testOnly_pressed ?? pressedNow;
  const [scale] = useState(() => new Animated.Value(1));

  useEffect(() => {
    if (reduceMotion) {
      scale.setValue(1);
      return;
    }
    const to = Animated.timing(scale, {
      toValue: pressed ? PRESSED_SCALE : 1,
      duration: durations.micro,
      easing: pressEasing,
      useNativeDriver: true,
    });
    to.start();
    return () => to.stop();
  }, [pressed, reduceMotion, scale]);

  return (
    <AnimatedPressable
      accessibilityRole="button"
      accessibilityState={{ disabled: isDisabled }}
      disabled={isDisabled}
      {...rest}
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
        !reduceMotion && { transform: [{ scale }] },
        isDisabled && styles.disabled,
        style,
      ]}
    >
      <Text variant="headline" color={labelColor[variant]} style={styles.label}>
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
