/**
 * SegmentedControl, value-picker variant (components.md §5): a pill track with 2–4 word segments;
 * radio semantics inside a radio group; 40 high in a 48 target; selection haptic on change.
 * The selected pill changes in place rather than sliding (status file, concerns). Candidate for
 * packages/ui (request to WS3).
 */
import { radii } from '@paisaroll/design-tokens';
import { Text, haptic, useTheme } from '@paisaroll/ui';
import { Pressable, StyleSheet, View } from 'react-native';

export interface SegmentedControlProps<T extends string> {
  label: string;
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
}

export function SegmentedControl<T extends string>({
  label,
  options,
  value,
  onChange,
}: SegmentedControlProps<T>) {
  const { colors } = useTheme();
  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={label}
      // `tint` is `surface.raised` in dark (components.md §5).
      style={[styles.track, { backgroundColor: colors.tint }]}
    >
      {options.map((o) => {
        const selected = o.value === value;
        return (
          <Pressable
            key={o.value}
            accessibilityRole="radio"
            accessibilityState={{ checked: selected }}
            accessibilityLabel={o.label}
            hitSlop={4}
            onPress={() => {
              if (selected) return;
              haptic('selection');
              onChange(o.value);
            }}
            style={[styles.segment, selected && { backgroundColor: colors.primary }]}
          >
            <Text variant="callout" color={selected ? 'onPrimary' : 'text.2'} numberOfLines={1}>
              {o.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  track: { flexDirection: 'row', borderRadius: radii.pill, padding: 4, gap: 4 },
  segment: {
    flex: 1,
    minHeight: 40,
    borderRadius: radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
});
