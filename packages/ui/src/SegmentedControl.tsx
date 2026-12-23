/**
 * SegmentedControl (components.md §5): a pill track with 2–4 word segments. `tab` switches views
 * (tab list, selected); `radio` picks a value (radio group, checked). 40 high in a 48 target. The
 * selected pill slides over `short` with one `selection` haptic; Reduce Motion crossfades it.
 * Promoted from WS8's EMI and Insights folders.
 */
import { radii } from '@paisaroll/design-tokens';
import { useState } from 'react';
import { Animated, Pressable, StyleSheet, View } from 'react-native';

import { haptic } from './haptics';
import { Text } from './Text';
import { useTheme } from './theme';
import { useFocusRing } from './useFocusRing';
import { useMotionValue } from './useMotionValue';
import { useReduceMotion } from './useReduceMotion';

export interface SegmentedControlProps<T extends string> {
  label: string;
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  role?: 'tab' | 'radio';
  /** Each segment gets `<testID>-<value>`. */
  testID?: string;
}

const PADDING = 4;
const GAP = 4;

export function SegmentedControl<T extends string>({
  label,
  options,
  value,
  onChange,
  role = 'radio',
  testID,
}: SegmentedControlProps<T>) {
  const { colors } = useTheme();
  const reduceMotion = useReduceMotion();
  const [trackWidth, setTrackWidth] = useState<number | null>(null);
  const index = options.findIndex((o) => o.value === value);
  const at = useMotionValue(index, { duration: 'short', easing: 'standard' });
  const slides = !reduceMotion && trackWidth !== null && index >= 0;
  const width =
    ((trackWidth ?? 0) - 2 * PADDING - (options.length - 1) * GAP) / Math.max(options.length, 1);
  return (
    <View
      accessibilityRole={role === 'tab' ? 'tablist' : 'radiogroup'}
      accessibilityLabel={label}
      onLayout={(e) => setTrackWidth(e.nativeEvent.layout.width)}
      // `tint` is `surface.raised` in dark (components.md §5).
      style={[styles.track, { backgroundColor: colors.tint }]}
    >
      {slides ? (
        <Animated.View
          pointerEvents="none"
          testID={testID ? `${testID}-pill` : undefined}
          style={[
            styles.pill,
            {
              width,
              backgroundColor: colors.primary,
              transform: [
                {
                  translateX: at.interpolate({ inputRange: [0, 1], outputRange: [0, width + GAP] }),
                },
              ],
            },
          ]}
        />
      ) : null}
      {options.map((o) => (
        <Segment
          key={o.value}
          label={o.label}
          role={role}
          selected={o.value === value}
          // Until the track is measured, and under Reduce Motion.
          fades={!slides}
          onPress={() => {
            if (o.value === value) return;
            haptic('selection');
            onChange(o.value);
          }}
          testID={testID ? `${testID}-${o.value}` : undefined}
        />
      ))}
    </View>
  );
}

function Segment({
  label,
  role,
  selected,
  fades,
  onPress,
  testID,
}: {
  label: string;
  role: 'tab' | 'radio';
  selected: boolean;
  fades: boolean;
  onPress: () => void;
  testID?: string | undefined;
}) {
  const { focus, ring } = useFocusRing();
  return (
    <Pressable
      accessibilityRole={role}
      accessibilityState={role === 'tab' ? { selected } : { checked: selected }}
      accessibilityLabel={label}
      hitSlop={4}
      onPress={onPress}
      {...focus}
      style={[styles.segment, ring]}
      testID={testID}
    >
      {fades ? <FadingFill on={selected} /> : null}
      <Text variant="callout" color={selected ? 'onPrimary' : 'text.2'} style={styles.label}>
        {label}
      </Text>
    </Pressable>
  );
}

function FadingFill({ on }: { on: boolean }) {
  const { colors } = useTheme();
  const opacity = useMotionValue(on ? 1 : 0, {
    duration: 'short',
    easing: 'standard',
    reduced: { duration: 'short', easing: 'standard' },
  });
  return (
    <Animated.View
      pointerEvents="none"
      style={[styles.fill, { backgroundColor: colors.primary, opacity }]}
    />
  );
}

const styles = StyleSheet.create({
  track: { flexDirection: 'row', borderRadius: radii.pill, padding: PADDING, gap: GAP },
  pill: {
    position: 'absolute',
    top: PADDING,
    bottom: PADDING,
    left: PADDING,
    borderRadius: radii.pill,
  },
  label: { textAlign: 'center' },
  fill: { ...StyleSheet.absoluteFill, borderRadius: radii.pill },
  segment: {
    flex: 1,
    minHeight: 40,
    borderRadius: radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
});
