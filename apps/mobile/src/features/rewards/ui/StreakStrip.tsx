/**
 * The seven-day streak strip (interaction-pass.md RW1; Q37): the last 7 IST days, oldest first, one
 * circle each with a shape inside, so colour is never the only cue (as `Heatmap`): logged = `primary`
 * fill + a check; freeze used = `surface.lavender` + a snowflake; nothing logged = a quiet dash;
 * today = 2 `ink` outline, open until something is logged. It says nothing about buying a freeze.
 * PROPOSED: 32 circles, and the outline stays on today once it's logged.
 * `endsToday={false}`: a past week (P-CheckIn, interaction-pass CI1), with no today on it.
 */
import { Icon, Text, useTheme } from '@paisaroll/ui';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { INSIGHTS } from '@/features/insights/strings';
import { useInsightLabels } from '@/features/insights/ui/labels';

import type { StreakDay } from '../model/rewards';
import { REWARDS } from '../strings';
import { Snowflake } from './Snowflake';

type WeekdayKey = `d${0 | 1 | 2 | 3 | 4 | 5 | 6}`;

const CIRCLE = 32;

export function StreakStrip({
  days,
  endsToday = true,
}: {
  days: readonly StreakDay[];
  endsToday?: boolean;
}) {
  const { t } = useTranslation(REWARDS);
  const { t: ti } = useTranslation(INSIGHTS);
  const { longDay } = useInsightLabels();
  const { colors } = useTheme();
  return (
    <View style={styles.root} testID="streak-strip">
      <View style={styles.row}>
        {days.map(({ date, state }, i) => {
          // GET /streak: the last day is always today. A check-in's week is in the past.
          const today = endsToday && i === days.length - 1;
          const weekday = `d${new Date(`${date}T00:00:00Z`).getUTCDay()}` as WeekdayKey;
          const day = today ? t('strip.todayA11y', { day: longDay(date) }) : longDay(date);
          return (
            <View key={date} style={styles.day}>
              <Text variant="caption" color="text.2" {...HIDDEN}>
                {ti(`dayMap.weekdays.${weekday}`)}
              </Text>
              <View
                accessible
                accessibilityLabel={t('strip.dayA11y', {
                  day,
                  state: t(`strip.${state === 'today' || state === 'frozen' ? 'none' : state}`),
                })}
                style={[
                  styles.circle,
                  state === 'logged' && { backgroundColor: colors.primary },
                  state === 'frozen' && { backgroundColor: colors['surface.lavender'] },
                  today && { borderWidth: 2, borderColor: colors.ink },
                ]}
                testID={`streak-day-${date}`}
              >
                <Shape state={state} on />
              </View>
            </View>
          );
        })}
      </View>
      {/* Each circle already says its state, so the words under them are for sight only. */}
      <View {...HIDDEN}>
        {endsToday ? (
          <Text variant="caption" color="text.2" style={styles.today}>
            {t('strip.today')}
          </Text>
        ) : null}
        <View style={styles.legend}>
          {(['logged', 'frozen', 'none'] as const).map((state) => (
            <View key={state} style={styles.legendItem}>
              <Shape state={state} />
              <Text variant="caption" color="text.2">
                {t(`strip.${state}`)}
              </Text>
            </View>
          ))}
        </View>
      </View>
    </View>
  );
}

const HIDDEN = {
  accessibilityElementsHidden: true,
  importantForAccessibility: 'no-hide-descendants',
} as const;

/** The mark for a state; `on` is on its circle, otherwise beside its word in the legend. */
function Shape({ state, on = false }: { state: StreakDay['state']; on?: boolean }) {
  const { colors } = useTheme();
  if (state === 'logged')
    return <Icon name="check" size={on ? 20 : 16} color={on ? 'onPrimary' : 'text.2'} />;
  if (state === 'frozen') return <Snowflake size={16} color={on ? 'ink' : 'text.2'} />;
  if (state === 'none')
    return <View style={[styles.dash, { backgroundColor: colors['text.3'] }]} />;
  return null;
}

const styles = StyleSheet.create({
  root: { gap: 4 },
  row: { flexDirection: 'row', justifyContent: 'space-between' },
  day: { alignItems: 'center', gap: 4 },
  circle: {
    width: CIRCLE,
    height: CIRCLE,
    borderRadius: CIRCLE / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dash: { width: 8, height: 2, borderRadius: 1 },
  today: { textAlign: 'right' },
  legend: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 16, rowGap: 4 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 4 },
});
