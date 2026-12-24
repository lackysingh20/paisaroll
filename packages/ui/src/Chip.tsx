import { disabledOpacity, radii, touchTarget } from '@paisaroll/design-tokens';
import { useImperativeHandle, useRef, type ComponentRef, type Ref } from 'react';
import {
  AccessibilityInfo,
  Animated,
  findNodeHandle,
  Pressable,
  StyleSheet,
  View,
} from 'react-native';

import { haptic } from './haptics';
import { Icon, type IconName } from './Icon';
import { Text } from './Text';
import { useTheme } from './theme';
import { useFocusRing } from './useFocusRing';
import { useMotionValue } from './useMotionValue';

export interface ChipOption<T extends string> {
  value: T;
  label: string;
  /** What screen readers hear when it differs, e.g. a date in full. */
  a11yLabel?: string;
  /** Before the label; the check takes its place on the selected chip. */
  icon?: IconName;
}

/** What a form keeps to send the screen reader to an unanswered question. */
export interface ChipGroupRef {
  /** To the first chip: there is no box for the keyboard. */
  focus: () => void;
}

export interface ChipGroupProps<T extends string> {
  /** The question the chips answer; read as the group's label. */
  label: string;
  options: readonly ChipOption<T>[];
  /** null until the user answers: no pre-selected option (Plan §5.2). */
  value: T | null;
  onChange: (value: T) => void;
  disabled?: boolean;
  /** Each chip gets `<testID>-<value>`, for end-to-end tests. */
  testID?: string;
  /** To move focus here when a submit fails (accessibility.md §3.4). */
  ref?: Ref<ChipGroupRef>;
}

/** Single-select chips (radio semantics), e.g. Yes / No / Not sure. */
export function ChipGroup<T extends string>({
  label,
  options,
  value,
  onChange,
  disabled,
  testID,
  ref,
}: ChipGroupProps<T>) {
  const first = useRef<ComponentRef<typeof View>>(null);
  useImperativeHandle(ref, () => ({
    focus: () => {
      const node = first.current && findNodeHandle(first.current);
      if (node) AccessibilityInfo.setAccessibilityFocus(node);
    },
  }));
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={label} style={styles.group}>
      {options.map((option, i) => (
        <Chip
          key={option.value}
          ref={i === 0 ? first : undefined}
          label={option.label}
          a11yLabel={option.a11yLabel}
          icon={option.icon}
          selected={option.value === value}
          disabled={disabled}
          testID={testID ? `${testID}-${option.value}` : undefined}
          onPress={() => {
            if (option.value === value) return;
            haptic('selection');
            onChange(option.value);
          }}
        />
      ))}
    </View>
  );
}

const CHIP_HEIGHT = 40;
const HIT_SLOP = (touchTarget - CHIP_HEIGHT) / 2;
const CHIP_HIT_SLOP = { top: HIT_SLOP, bottom: HIT_SLOP };
/** A chip of one character (a due day) is about 43 wide; within the gap, so targets don't overlap. */
const NARROW_HIT_SLOP = { ...CHIP_HIT_SLOP, left: 3, right: 3 };

interface ChipProps {
  label: string;
  a11yLabel?: string | undefined;
  icon?: IconName | undefined;
  selected: boolean;
  onPress: () => void;
  disabled?: boolean;
  testID?: string | undefined;
  ref?: Ref<ComponentRef<typeof View>> | undefined;
}

function Chip({
  label,
  a11yLabel = label,
  icon,
  selected,
  onPress,
  disabled,
  testID,
  ref,
}: ChipProps) {
  const { colors, scheme } = useTheme();
  const isDisabled = disabled === true;
  const { focus, ring } = useFocusRing();
  // Fill crossfade, `micro`; instant under Reduce Motion (motion-haptics.md §5).
  const fill = useMotionValue(selected ? 1 : 0, { duration: 'micro', easing: 'standard' });
  const restFill = scheme === 'dark' ? colors['surface.cool'] : colors.bg;
  return (
    <Pressable
      {...focus}
      ref={ref}
      accessibilityRole="radio"
      accessibilityLabel={a11yLabel}
      testID={testID}
      accessibilityState={{ checked: selected, disabled: isDisabled }}
      disabled={isDisabled}
      hitSlop={[...label].length === 1 ? NARROW_HIT_SLOP : CHIP_HIT_SLOP}
      onPress={onPress}
      style={({ pressed }) => [
        styles.chip,
        selected
          ? { backgroundColor: colors.primary, borderColor: colors.primary }
          : {
              backgroundColor: pressed ? colors.tint : restFill,
              borderColor: colors['border.control'],
            },
        isDisabled && styles.disabled,
        ring,
      ]}
    >
      {/* The selected fill, over the style above, which holds the state's final colours. Gone at 0,
          so no edge of it shows around an unselected chip. */}
      <Animated.View
        pointerEvents="none"
        style={[
          styles.fill,
          {
            backgroundColor: colors.primary,
            opacity: fill.interpolate({ inputRange: [0, 0.01, 1], outputRange: [0, 1, 1] }),
          },
        ]}
      />
      <Animated.View
        pointerEvents="none"
        style={[
          styles.fill,
          {
            backgroundColor: restFill,
            // At rest an unselected chip's own (pressed) fill shows.
            opacity: fill.interpolate({ inputRange: [0, 0.01, 1], outputRange: [0, 1, 0] }),
          },
        ]}
      />
      {selected ? (
        // A check, so the selected state isn't shown by fill colour alone (WCAG 1.4.1).
        <Icon name="check" size={icon ? 20 : 16} color="onPrimary" />
      ) : icon ? (
        <Icon name={icon} size={20} />
      ) : null}
      <Text variant="callout" color={selected ? 'onPrimary' : 'ink'} style={styles.label}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  group: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    minHeight: CHIP_HEIGHT,
    paddingHorizontal: 16,
    borderRadius: radii.pill,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  fill: { ...StyleSheet.absoluteFill, borderRadius: radii.pill },
  // A long label wraps in its chip instead of running off the screen at large text.
  label: { flexShrink: 1 },
  disabled: { opacity: disabledOpacity },
});
