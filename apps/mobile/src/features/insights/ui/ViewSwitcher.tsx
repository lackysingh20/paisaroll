/**
 * SegmentedControl, view-switcher variant (components.md §5): a pill track with 2–4 word segments;
 * tab role inside a tab list, selected state; 40 high in a 48 target; selection haptic on change.
 * The value-picker variant is features/emi/ui/SegmentedControl. Candidate for packages/ui.
 */
import { radii } from '@paisaroll/design-tokens';
import { Text, haptic, useTheme } from '@paisaroll/ui';
import { Pressable, StyleSheet, View } from 'react-native';

export function ViewSwitcher<T extends string>({
  label,
  options,
  value,
  onChange,
  testID,
}: {
  label: string;
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  /** Each segment gets `<testID>-<value>`. */
  testID?: string;
}) {
  const { colors } = useTheme();
  return (
    <View
      accessibilityRole="tablist"
      accessibilityLabel={label}
      style={[styles.track, { backgroundColor: colors.tint }]}
    >
      {options.map((o) => {
        const selected = o.value === value;
        return (
          <Pressable
            key={o.value}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            accessibilityLabel={o.label}
            hitSlop={4}
            onPress={() => {
              if (selected) return;
              haptic('selection');
              onChange(o.value);
            }}
            style={[styles.segment, selected && { backgroundColor: colors.primary }]}
            testID={testID ? `${testID}-${o.value}` : undefined}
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
