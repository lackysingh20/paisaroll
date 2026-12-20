/**
 * StepProgress (components.md §16): "Step 2 of 5" with five segments. The segments are decorative and
 * hidden from screen readers; the count is read with the question heading. Promoted from WS7's quiz
 * folder.
 */
import { radii } from '@paisaroll/design-tokens';
import { StyleSheet, View } from 'react-native';

import { Text } from './Text';
import { useTheme } from './theme';

export interface StepProgressProps {
  step: number;
  total: number;
  /** Visible count. Story cards show the segments only. */
  label?: string;
}

export function StepProgress({ step, total, label }: StepProgressProps) {
  const { colors } = useTheme();
  return (
    <View
      style={styles.root}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <View style={styles.segments}>
        {Array.from({ length: total }, (_, i) => (
          <View
            key={i}
            testID="step-segment"
            style={[styles.segment, { backgroundColor: i < step ? colors.primary : colors.tint }]}
          />
        ))}
      </View>
      {label ? (
        <Text variant="footnote" color="text.2">
          {label}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: 8 },
  segments: { flexDirection: 'row', gap: 4 },
  segment: { flex: 1, height: 4, borderRadius: radii.pill },
});
