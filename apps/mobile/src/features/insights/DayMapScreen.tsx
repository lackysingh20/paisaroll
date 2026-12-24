/**
 * P-DayMap (PRD §8.5; components.md §22): the cycle as a calendar heatmap with a worded legend,
 * facts as text (no-spend days vs last cycle, biggest day, biggest weekday average), weekday
 * average bars, and a list view with the same days, which large text opens (conflict-log 107, M11).
 * A day with spends opens that day's entries.
 */
import {
  Loaded,
  Button,
  Screen,
  SkeletonBlock,
  Text,
  StatusText,
  useLargeText,
  useReflow,
} from '@paisaroll/ui';
import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { ArtObject } from '@/features/art/ArtObject';
import { emptyArt } from '@/features/art/sources';
import type { components } from '@/core/api';
import { useShownEvent } from '@/core/telemetry/screens';
import { track } from '@/core/telemetry';
import { istToday } from '@/features/spends/model/dates';
import { SPENDS } from '@/features/spends/strings';
import { BarChart } from '@/features/statements/ui/BarChart';

import { useDayMap } from './data/insights';
import { INSIGHTS } from './strings';
import { HeatmapCell, Swatch, heatmapCell, type Band } from './ui/Heatmap';
import { useInsightLabels } from './ui/labels';
import { LinkRow } from './ui/LinkRow';

type DayMap = components['schemas']['DayMap'];
type WeekdayKey = `d${0 | 1 | 2 | 3 | 4 | 5 | 6}`;

const SPEND_BANDS: readonly Band[] = ['light', 'medium', 'dark'];

export function DayMapScreen({ now = Date.now }: { now?: () => number }) {
  const { t } = useTranslation(INSIGHTS);
  const { state, refresh } = useDayMap();
  // Large text opens the list (accessibility.md §7) until the user picks a view.
  const large = useLargeText();
  const [picked, setPicked] = useState<boolean | null>(null);
  const list = picked ?? large;
  const today = istToday(now());
  useShownEvent(
    'daymap_opened',
    state.kind === 'loading' || state.kind === 'signedOut' ? null : {},
  );

  return (
    <Screen edges={['top', 'left', 'right', 'bottom']} testID="daymap">
      <View style={styles.header}>
        <Text variant="title2" accessibilityRole="header" style={styles.flex}>
          {t('dayMap.title')}
        </Text>
        <Button
          variant="text"
          label={t('back')}
          onPress={() => router.back()}
          testID="daymap-back"
        />
      </View>
      <Loaded
        skeleton={
          state.kind === 'loading' || state.kind === 'signedOut' ? (
            <SkeletonBlock height={320} />
          ) : null
        }
      >
        {state.kind === 'offline' || state.kind === 'error' ? (
          <View style={styles.section}>
            <ArtObject source={state.kind === 'offline' ? emptyArt.offline : emptyArt.error} />
            <StatusText text={t(state.kind === 'offline' ? 'offline' : 'error')} />
            <Button variant="secondary" label={t('retry')} onPress={refresh} />
          </View>
        ) : null}
        {state.kind === 'ready' ? (
          <>
            {state.offline ? <StatusText color="text.2" text={t('offlineCached')} /> : null}
            <Button
              variant="secondary"
              label={t(list ? 'dayMap.calendarView' : 'dayMap.listView')}
              onPress={() => setPicked(!list)}
              testID="daymap-list-toggle"
            />
            <Ready map={state.data} today={today} list={list} />
          </>
        ) : null}
      </Loaded>
    </Screen>
  );
}

function Ready({ map, today, list }: { map: DayMap; today: string; list: boolean }) {
  const { t } = useTranslation(INSIGHTS);
  const { t: ts } = useTranslation(SPENDS);
  const l = useInsightLabels();
  const reflow = useReflow();

  const open = (day: string) => {
    track('daymap_day_opened');
    router.push({ pathname: '/entries', params: { day } });
  };
  const label = (d: DayMap['days'][number]) => {
    const day = l.longDay(d.date);
    const base = SPEND_BANDS.includes(d.band)
      ? `${t('dayMap.cellA11y', {
          day,
          band: t(`dayMap.band.${d.band as 'light' | 'medium' | 'dark'}`),
          amount: l.words(d.spentPaise),
        })}. ${t('dayMap.opens')}`
      : t('dayMap.cellPlain', {
          day,
          state: t(
            d.band === 'no_spend'
              ? 'dayMap.noSpend'
              : d.band === 'nothing_logged'
                ? 'dayMap.nothingLogged'
                : 'dayMap.future',
          ),
        });
    return d.date === today ? t('dayMap.today', { day: base }) : base;
  };

  const lead = map.days.length ? new Date(`${map.days[0]!.date}T00:00:00Z`).getUTCDay() : 0;
  const top = map.weekdayAverages.reduce((m, w) => (w.averagePaise > m.averagePaise ? w : m));
  const hasSpend = map.days.some((d) => SPEND_BANDS.includes(d.band));

  return (
    <>
      {list ? (
        <View>
          {map.days
            .filter((d) => d.band !== 'future')
            .map((d) =>
              SPEND_BANDS.includes(d.band) ? (
                <LinkRow
                  key={d.date}
                  label={l.shortDay(d.date)}
                  a11y={label(d)}
                  onPress={() => open(d.date)}
                  testID={`daymap-row-${d.date}`}
                >
                  <Text variant="body">{l.inr(d.spentPaise)}</Text>
                </LinkRow>
              ) : (
                <View
                  key={d.date}
                  accessible
                  accessibilityLabel={label(d)}
                  style={[styles.row, reflow.row]}
                  testID={`daymap-row-${d.date}`}
                >
                  <Text variant="headline" style={reflow.main}>
                    {l.shortDay(d.date)}
                  </Text>
                  <Text variant="subhead" color="text.2">
                    {t(d.band === 'no_spend' ? 'dayMap.noSpend' : 'dayMap.nothingLogged')}
                  </Text>
                </View>
              ),
            )}
        </View>
      ) : (
        <View style={styles.grid}>
          <View
            style={styles.week}
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
          >
            {[0, 1, 2, 3, 4, 5, 6].map((d) => (
              <Text key={d} variant="caption" color="text.3" style={styles.weekday}>
                {t(`dayMap.weekdays.${`d${d}` as WeekdayKey}`)}
              </Text>
            ))}
          </View>
          <View style={styles.cells}>
            {Array.from({ length: lead }, (_, i) => (
              <View key={`pad-${i}`} style={styles.pad} />
            ))}
            {map.days.map((d) => (
              <HeatmapCell
                key={d.date}
                day={+d.date.slice(8, 10)}
                band={d.band}
                today={d.date === today}
                a11y={label(d)}
                onPress={SPEND_BANDS.includes(d.band) ? () => open(d.date) : undefined}
                testID={`daymap-day-${d.date}`}
              />
            ))}
          </View>
        </View>
      )}

      <View style={styles.legend} testID="daymap-legend">
        <LegendItem band="no_spend" label={t('dayMap.noSpend')} />
        <LegendItem band="nothing_logged" label={t('dayMap.nothingLogged')} />
        <View style={styles.legendItem}>
          <Text variant="footnote">{t('dayMap.less')}</Text>
          <Swatch band="light" />
          <Swatch band="medium" />
          <Swatch band="dark" />
          <Text variant="footnote">{t('dayMap.more')}</Text>
        </View>
      </View>

      {!hasSpend ? (
        <Text variant="body" color="text.2">
          {t('dayMap.empty')}
        </Text>
      ) : null}

      <View style={styles.section} testID="daymap-facts">
        <Text variant="title3" accessibilityRole="header">
          {t('dayMap.facts')}
        </Text>
        <Text variant="body">
          {map.noSpendDaysLastCycle === null
            ? t('dayMap.noSpendDays', { count: map.noSpendDays })
            : `${t('dayMap.noSpendDays', { count: map.noSpendDays })} · ${t('dayMap.lastCycle', { count: map.noSpendDaysLastCycle })}`}
        </Text>
        {map.biggestDay ? (
          <Fact
            line={{
              text: t('dayMap.biggestDay', {
                day: l.shortDay(map.biggestDay.date),
                amount: l.inr(map.biggestDay.spentPaise),
              }),
              a11y: t('dayMap.biggestDay', {
                day: l.longDay(map.biggestDay.date),
                amount: l.words(map.biggestDay.spentPaise),
              }),
            }}
          />
        ) : null}
        {top.averagePaise > 0 ? (
          <Fact
            line={l.both((f) =>
              t('dayMap.biggestWeekday', {
                weekday: l.weekday(top.weekday),
                amount: f(top.averagePaise),
              }),
            )}
          />
        ) : null}
      </View>

      {top.averagePaise > 0 ? (
        <BarChart
          title={t('dayMap.weekdayChart')}
          summary={t('dayMap.weekdaySummary', {
            weekday: l.weekday(top.weekday),
            amount: l.words(top.averagePaise),
          })}
          bars={map.weekdayAverages.map((w) => ({
            label: ts(`date.weekdays.${`d${w.weekday}` as WeekdayKey}`),
            value: w.averagePaise,
            valueText: l.inr(w.averagePaise),
            a11y: t('dayMap.weekdayBar', {
              weekday: l.weekday(w.weekday),
              amount: l.words(w.averagePaise),
            }),
          }))}
          highestWord={t('dayMap.highest')}
          testID="daymap-weekdays"
        />
      ) : null}
    </>
  );
}

function LegendItem({ band, label }: { band: Band; label: string }) {
  return (
    <View style={styles.legendItem}>
      <Swatch band={band} />
      <Text variant="footnote" style={styles.shrink}>
        {label}
      </Text>
    </View>
  );
}

function Fact({ line }: { line: { text: string; a11y: string } }) {
  return (
    <Text variant="body" accessibilityLabel={line.a11y}>
      {line.text}
    </Text>
  );
}

const GAP = 4;
const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  flex: { flex: 1 },
  shrink: { flexShrink: 1 },
  section: { gap: 8 },
  grid: { gap: GAP, alignSelf: 'center', width: 7 * heatmapCell + 6 * GAP },
  week: { flexDirection: 'row', gap: GAP },
  weekday: { width: heatmapCell, textAlign: 'center' },
  cells: { flexDirection: 'row', flexWrap: 'wrap', gap: GAP },
  pad: { width: heatmapCell, height: heatmapCell },
  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  row: { minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: 12 },
});
