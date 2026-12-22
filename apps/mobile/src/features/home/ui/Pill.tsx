/** The container CoinPill and StreakChip share (components.md §24–§25): 40 high, a 48 target. */
import { radii, touchTarget } from '@paisaroll/design-tokens';
import { useTheme } from '@paisaroll/ui';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet } from 'react-native';

const HEIGHT = 40;
const HIT_SLOP = (touchTarget - HEIGHT) / 2;

export function Pill({
  label,
  value,
  onPress,
  testID,
  children,
}: {
  /** The whole pill, for screen readers. */
  label: string;
  /** More for screen readers, read out after the label. */
  value?: string;
  onPress: () => void;
  testID: string;
  children: ReactNode;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityValue={value === undefined ? undefined : { text: value }}
      onPress={onPress}
      hitSlop={{ top: HIT_SLOP, bottom: HIT_SLOP }}
      style={({ pressed }) => [
        styles.pill,
        { backgroundColor: pressed ? colors['tint.pressed'] : colors.tint },
      ]}
      testID={testID}
    >
      {children}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  pill: {
    minHeight: HEIGHT,
    borderRadius: radii.pill,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
});
