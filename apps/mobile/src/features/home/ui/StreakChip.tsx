/**
 * StreakChip (components.md §24; interaction-pass HM1): the day count, a snowflake for each freeze
 * held, a clock while today is still syncing, and P-StreakSheet on a tap.
 */
import { Crossfade, Icon, Text } from '@paisaroll/ui';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import type { PendingStreak } from '@/features/rewards/data/pending';

import { HOME } from '../strings';
import { Pill } from './Pill';
import { Flame, Snowflake } from './PillGlyphs';

export function StreakChip({
  streak,
  freezesHeld,
  onPress,
}: {
  streak: PendingStreak;
  freezesHeld: number;
  onPress: () => void;
}) {
  const { t } = useTranslation(HOME);
  const days =
    streak.current > 0 ? t('home.streak', { count: streak.current }) : t('home.streakStart');
  return (
    <Pill
      label={streak.syncing ? t('home.streakSyncingA11y', { count: streak.current }) : days}
      // Read out after the label, so the label stays the streak alone.
      value={freezesHeld > 0 ? t('home.freezesA11y', { count: freezesHeld }) : undefined}
      onPress={onPress}
      testID="home-streak-open"
    >
      <Flame />
      <View style={styles.words}>
        <Crossfade value={streak.current}>
          <Text variant="callout" style={styles.tabular} testID="home-streak">
            {days}
          </Text>
        </Crossfade>
      </View>
      {Array.from({ length: freezesHeld }, (_, i) => (
        <Snowflake key={i} />
      ))}
      {streak.syncing ? (
        // PROPOSED: the clock EntryRow uses for "Waiting to sync", in `text.2`.
        <View
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          testID="home-streak-syncing"
        >
          <Icon name="schedule" size={16} color="text.2" />
        </View>
      ) : null}
    </Pill>
  );
}

const styles = StyleSheet.create({
  tabular: { fontVariant: ['tabular-nums'] },
  words: { flexShrink: 1 },
});
