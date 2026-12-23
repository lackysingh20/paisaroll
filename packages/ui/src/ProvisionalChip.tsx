/**
 * The provisional chip (components.md, identity card): a quiet outlined label beside the identity
 * when an answer was "Not sure" (product rule 2). Text, not colour, carries the meaning.
 * Promoted from WS7's reveal folder. With `onPress` it is a button that opens where the "Not sure"
 * answers are added (journeys J3 step 5).
 */
import { radii, spacing } from '@paisaroll/design-tokens';
import { StyleSheet, View } from 'react-native';

import { Pressable } from './Pressable';
import { Text } from './Text';
import { useTheme } from './theme';

export function ProvisionalChip({
  label,
  hint,
  onPress,
  testID,
}: {
  label: string;
  /** Says where a tap goes; with `onPress`. */
  hint?: string;
  onPress?: () => void;
  testID?: string;
}) {
  const { colors } = useTheme();
  const text = (
    <Text variant="subhead" color="text.2">
      {label}
    </Text>
  );
  if (!onPress)
    return (
      <View style={[styles.chip, { borderColor: colors['border.control'] }]} testID={testID}>
        {text}
      </View>
    );
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={hint}
      onPress={onPress}
      hitSlop={HIT_SLOP}
      style={({ pressed }) => [
        styles.chip,
        { borderColor: colors['border.control'] },
        pressed ? { backgroundColor: colors.tint } : null,
      ]}
      testID={testID}
    >
      {text}
    </Pressable>
  );
}

/** The chip is about 36 high; the slop makes the target 48 (components.md §3). */
const HIT_SLOP = { top: 6, bottom: 6 };

const styles = StyleSheet.create({
  chip: {
    alignSelf: 'flex-start',
    borderWidth: 1,
    borderRadius: radii.pill,
    paddingHorizontal: spacing[4],
    paddingVertical: spacing[2],
  },
});
