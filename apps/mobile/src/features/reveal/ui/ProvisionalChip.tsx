/**
 * The provisional chip (components.md, identity card): a quiet outlined label beside the identity
 * when an answer was "Not sure" (product rule 2). Text, not colour, carries the meaning.
 * Candidate for packages/ui.
 */
import { radii, spacing } from '@paisaroll/design-tokens';
import { Text, useTheme } from '@paisaroll/ui';
import { StyleSheet, View } from 'react-native';

export function ProvisionalChip({ label, testID }: { label: string; testID?: string }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.chip, { borderColor: colors['border.control'] }]} testID={testID}>
      <Text variant="subhead" color="text.2">
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  chip: {
    alignSelf: 'flex-start',
    borderWidth: 1,
    borderRadius: radii.pill,
    paddingHorizontal: spacing[4],
    paddingVertical: spacing[2],
  },
});
