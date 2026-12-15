import {
  disabledOpacity,
  radii,
  touchTarget,
  type ColorName,
  type ThemeColors,
} from '@paisaroll/design-tokens';
import {
  Pressable,
  StyleSheet,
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

/** Pill button, at least 48 tall. Pressed: darker fill and a slight scale (fill only under Reduce Motion). */
export function Button({ label, variant = 'primary', disabled, style, ...rest }: ButtonProps) {
  const { colors } = useTheme();
  const reduceMotion = useReduceMotion();
  const isDisabled = disabled === true;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: isDisabled }}
      disabled={isDisabled}
      {...rest}
      style={({ pressed }) => [
        styles.base,
        container(variant, pressed, colors),
        pressed && !reduceMotion && styles.pressedScale,
        isDisabled && styles.disabled,
        style,
      ]}
    >
      <Text variant="headline" color={labelColor[variant]} style={styles.label}>
        {label}
      </Text>
    </Pressable>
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
  pressedScale: { transform: [{ scale: 0.97 }] },
  disabled: { opacity: disabledOpacity },
  label: { textAlign: 'center' },
});
