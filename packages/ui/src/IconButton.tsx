import { disabledOpacity, touchTarget, type ThemeColors } from '@paisaroll/design-tokens';
import { SymbolView, type SymbolViewProps } from 'expo-symbols';
import { useState } from 'react';
import {
  Animated,
  Pressable,
  StyleSheet,
  View,
  type GestureResponderEvent,
  type PressableProps,
} from 'react-native';

import { useTheme } from './theme';
import { usePressScale } from './usePressScale';

/** `tonal` is the round back button of the journeys; `filled` the add bar's "+". */
export type IconButtonVariant = 'standard' | 'tonal' | 'filled';

export interface IconButtonProps extends Omit<PressableProps, 'children' | 'style'> {
  /** SF Symbol on iOS, Material Symbol on Android. */
  icon: SymbolViewProps['name'];
  /** The accessible name, e.g. "Back", "Close", "Add a spend". Required: there is no visible text. */
  label: string;
  variant?: IconButtonVariant;
}

const ICON = 24;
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

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

/** An action shown as an icon, with a 48 × 48 target (components.md §2). */
export function IconButton({
  icon,
  label,
  variant = 'standard',
  disabled,
  onPressIn,
  onPressOut,
  testOnly_pressed,
  ...rest
}: IconButtonProps) {
  const { colors } = useTheme();
  const isDisabled = disabled === true;
  const [pressedNow, setPressedNow] = useState(false);
  const pressed = testOnly_pressed ?? pressedNow;
  const pressScale = usePressScale(pressed);
  return (
    <AnimatedPressable
      accessibilityRole="button"
      accessibilityLabel={label}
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
      style={[styles.target, pressScale, isDisabled && styles.disabled]}
    >
      <View
        testID="icon-button-circle"
        style={[styles.circle, { backgroundColor: circleFill(variant, pressed, colors) }]}
      >
        <SymbolView
          testID="icon-button-icon"
          name={icon}
          size={ICON}
          tintColor={variant === 'filled' ? colors.onPrimary : colors.ink}
          accessibilityElementsHidden
          importantForAccessibility="no"
        />
      </View>
    </AnimatedPressable>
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
  disabled: { opacity: disabledOpacity },
});
