/**
 * Field error motion (motion-haptics.md §5): the text fades in over `short` and the border over
 * `micro`. No shake. Reduce Motion: instant. The haptic belongs to the failed submit, not the field.
 */
import { radii } from '@paisaroll/design-tokens';
import type { ReactNode } from 'react';
import { Animated, StyleSheet, type ViewProps } from 'react-native';

import { useTheme } from './theme';
import { useMotionValue } from './useMotionValue';

/** The error's text (and icon). Mount it with the error. */
export function FieldErrorMessage({
  children,
  style,
  ...rest
}: ViewProps & { children: ReactNode }) {
  const opacity = useMotionValue(1, {
    from: 0,
    duration: 'short',
    easing: 'emphasizedDecelerate',
  });
  return (
    <Animated.View {...rest} style={[style, { opacity }]}>
      {children}
    </Animated.View>
  );
}

/** Inside a field whose 2-wide border is already `error`: the resting border, fading off it. */
export function FieldErrorBorder() {
  const { colors } = useTheme();
  const opacity = useMotionValue(0, { from: 1, duration: 'micro', easing: 'standard' });
  return (
    <Animated.View
      pointerEvents="none"
      style={[styles.border, { borderColor: colors['border.control'], opacity }]}
    />
  );
}

const styles = StyleSheet.create({
  // Children are placed inside the border, so -2 puts this one on top of it.
  border: {
    position: 'absolute',
    top: -2,
    right: -2,
    bottom: -2,
    left: -2,
    borderWidth: 2,
    borderRadius: radii.lg,
  },
});
