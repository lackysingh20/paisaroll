/**
 * StepProgress (components.md §16): "Step 2 of 5" with five segments. The segments are decorative and
 * hidden from screen readers; the count is read with the question heading. Promoted from WS7's quiz
 * folder.
 */
import { radii } from '@paisaroll/design-tokens';
import { Animated, StyleSheet, View } from 'react-native';

import { Text } from './Text';
import { useTheme } from './theme';
import { useMotionValue } from './useMotionValue';

export interface StepProgressProps {
  step: number;
  total: number;
  /** The step before this one, where the bar mounts anew with each step: it fills from there. */
  from?: number;
  /** Visible count. Story cards show the segments only. */
  label?: string;
}

export function StepProgress({ step, total, from = step, label }: StepProgressProps) {
  return (
    <View
      style={styles.root}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <View style={styles.segments}>
        {Array.from({ length: total }, (_, i) => (
          <Segment key={i} done={i < step} wasDone={i < from} />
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

/** Fills from its start over `short`; instant under Reduce Motion (motion-haptics.md §5). */
function Segment({ done, wasDone }: { done: boolean; wasDone: boolean }) {
  const { colors } = useTheme();
  const fill = useMotionValue(done ? 1 : 0, {
    from: wasDone ? 1 : 0,
    duration: 'short',
    easing: 'standard',
  });
  return (
    <View
      testID="step-segment"
      style={[styles.segment, { backgroundColor: done ? colors.primary : colors.tint }]}
    >
      {/* On the way, the empty track covers the final colour and the fill grows over it. */}
      <Animated.View
        style={[
          StyleSheet.absoluteFill,
          {
            backgroundColor: colors.tint,
            opacity: fill.interpolate({ inputRange: [0, 0.999, 1], outputRange: [1, 1, 0] }),
          },
        ]}
      />
      <Animated.View
        style={[
          StyleSheet.absoluteFill,
          styles.fill,
          { backgroundColor: colors.primary, transform: [{ scaleX: fill }] },
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: 8 },
  segments: { flexDirection: 'row', gap: 4 },
  segment: { flex: 1, height: 4, borderRadius: radii.pill, overflow: 'hidden' },
  fill: { transformOrigin: 'left' },
});
