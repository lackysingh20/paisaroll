/**
 * GoalProgress (components.md §21): name, percent, a bar with ticks at 25, 50 and 75% (shape, not
 * colour), "₹6,000 of ₹15,000 · by Mar" and the pace. Compact (a list row that opens the goal) or
 * full (P-GoalDetail). Read as one element with the amounts in words. Candidate for packages/ui.
 */
import { radii } from '@paisaroll/design-tokens';
import { Text, useTheme } from '@paisaroll/ui';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { progressPercent, type Goal } from '../model/goals';
import { GOALS } from '../strings';
import type { Spoken } from './labels';

const TICKS = [25, 50, 75] as const;

export interface GoalProgressProps {
  goal: Goal;
  savedOf: Spoken;
  pace?: Spoken | null;
  onPress?: () => void;
  disabled?: boolean;
  testID?: string;
}

export function GoalProgress({
  goal,
  savedOf,
  pace,
  onPress,
  disabled,
  testID,
}: GoalProgressProps) {
  const { t } = useTranslation(GOALS);
  const { colors } = useTheme();
  const percent = progressPercent(goal.savedPaise, goal.targetPaise);
  const milestone = [...goal.milestonesReached].filter((m) => m < 100).sort((a, b) => b - a)[0];
  const label =
    `${t('progress.a11y', { name: goal.name, percent })}. ${savedOf.a11y}` +
    (pace ? `. ${pace.a11y}` : '');
  const content = (
    <>
      <View style={styles.row}>
        <Text variant="headline" style={styles.flex}>
          {goal.name}
        </Text>
        <Text variant="headline" style={styles.tabular}>
          {t('progress.percent', { percent })}
        </Text>
      </View>
      {/* `tint` is `surface.raised` in the dark theme (components.md §21 tokens). */}
      <View style={[styles.track, { backgroundColor: colors.tint }]}>
        <View style={[styles.fill, { width: `${percent}%`, backgroundColor: colors.primary }]} />
        {TICKS.map((tick) => (
          <View
            key={tick}
            style={[
              styles.tick,
              { left: `${tick}%`, backgroundColor: colors.ink, borderColor: colors.bg },
            ]}
          />
        ))}
      </View>
      <Text variant="subhead" color="text.2" style={styles.tabular}>
        {savedOf.text}
      </Text>
      {pace ? (
        <Text variant="subhead" color="text.2" style={styles.tabular}>
          {pace.text}
        </Text>
      ) : null}
      {milestone && goal.status === 'active' ? (
        <Text variant="caption" color="primary">
          {t('progress.done', { percent: milestone })}
        </Text>
      ) : null}
    </>
  );
  if (onPress) {
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityState={{ disabled: disabled === true }}
        disabled={disabled}
        onPress={onPress}
        style={({ pressed }) => [
          styles.card,
          {
            borderColor: colors['border.subtle'],
            backgroundColor: pressed ? colors.tint : 'transparent',
          },
        ]}
        testID={testID}
      >
        {content}
      </Pressable>
    );
  }
  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={label}
      accessibilityValue={{ min: 0, max: 100, now: percent }}
      style={styles.full}
      testID={testID}
    >
      {content}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: radii.lg, padding: 16, gap: 8, minHeight: 48 },
  full: { gap: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  flex: { flex: 1 },
  tabular: { fontVariant: ['tabular-nums'] },
  track: { height: 8, borderRadius: radii.pill, overflow: 'hidden' },
  fill: { height: 8, borderRadius: radii.pill },
  tick: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    width: 4,
    marginLeft: -2,
    borderLeftWidth: 1,
    borderRightWidth: 1,
  },
});
