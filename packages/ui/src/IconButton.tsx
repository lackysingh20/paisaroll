import { disabledOpacity, touchTarget, type ThemeColors } from '@paisaroll/design-tokens';
import { Pressable, StyleSheet, View, type PressableProps } from 'react-native';

import { Icon, type IconName } from './Icon';
import { useTheme } from './theme';
import { useReduceMotion } from './useReduceMotion';

/** `tonal` is the round back button of the journeys; `filled` the add bar's "+". */
export type IconButtonVariant = 'standard' | 'tonal' | 'filled';

export interface IconButtonProps extends Omit<PressableProps, 'children' | 'style'> {
  icon: IconName;
  /** The accessible name, e.g. "Back", "Close", "Add a spend". Required: there is no visible text. */
  label: string;
  variant?: IconButtonVariant;
}

const CIRCLE = 40;

function circleFill(variant: IconButtonVariant, pressed: boolean, c: ThemeColors) {
  switch (variant) {
    case 'standard':
      return pressed ? c.tint : undefined;
    case 'tonal':
      // Dark `surface.lavender` is the rest fill, so pressed has its own alias.
      return pressed ? c['tint.pressed'] : c.tint;
    case 'filled':
      return pressed ? c['primary.pressed'] : c.primary;
  }
}

/** An action shown as an icon, with a 48 × 48 target (components.md §2). */
export function IconButton({
  icon,
  label,
  variant = 'standard',
  disabled,
  ...rest
}: IconButtonProps) {
  const { colors } = useTheme();
  const reduceMotion = useReduceMotion();
  const isDisabled = disabled === true;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: isDisabled }}
      disabled={isDisabled}
      {...rest}
      style={({ pressed }) => [
        styles.target,
        pressed && !reduceMotion && styles.pressedScale,
        isDisabled && styles.disabled,
      ]}
    >
      {({ pressed }) => (
        <View
          testID="icon-button-circle"
          style={[styles.circle, { backgroundColor: circleFill(variant, pressed, colors) }]}
        >
          <Icon
            testID="icon-button-icon"
            name={icon}
            color={variant === 'filled' ? 'onPrimary' : 'ink'}
          />
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  target: {
    width: touchTarget,
    height: touchTarget,
    alignItems: 'center',
    justifyContent: 'center',
  },
  circle: {
    width: CIRCLE,
    height: CIRCLE,
    borderRadius: CIRCLE / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressedScale: { transform: [{ scale: 0.97 }] },
  disabled: { opacity: disabledOpacity },
});
