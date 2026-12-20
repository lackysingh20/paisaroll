/**
 * P-Bucket (PRD §8.3): Week / Month segment; the bucket card with total, planned and the status in
 * words; what's inside (each category with its amount and number of spends, from the entries on
 * the phone); the last 3 months as bars; "Wrong bucket?" opens the category map for that category.
 * Not built: the Year view and "18% more than usual" per category, which need data the API doesn't
 * send yet (report).
 */
import { paise } from '@paisaroll/engine';
import { AmountText, Button, Card, Screen, SkeletonBlock, Text } from '@paisaroll/ui';
import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useOutbox } from '@/core/outbox';
import { useLiveOutbox } from '@/features/spends/data/hooks';
import { istToday } from '@/features/spends/model/dates';
import { BarChart } from '@/features/statements/ui/BarChart';

import { useCategoryMap, useInsightsSummary, useLastCycles } from './data/insights';
import { addDaysIso, breakdown, bucketStatus, type Bucket, type Category } from './model/insights';
import { INSIGHTS } from './strings';
import { useInsightLabels } from './ui/labels';
import { LinkRow } from './ui/LinkRow';
import { ViewSwitcher } from './ui/ViewSwitcher';

type Period = 'week' | 'month';

export function BucketScreen({ bucket, now = Date.now }: { bucket: Bucket; now?: () => number }) {
  const { t } = useTranslation(INSIGHTS);
  const l = useInsightLabels();
  const outbox = useLiveOutbox(useOutbox());
  const summary = useInsightsSummary().state;
  const map = useCategoryMap().state;
  const months = useLastCycles().state;
  const [period, setPeriod] = useState<Period>('month');
  const today = istToday(now());

  const data = summary.kind === 'ready' ? summary.data : null;
  const row = data?.buckets.find((b) => b.bucket === bucket) ?? null;
  const from = period === 'week' ? addDaysIso(today, -6) : (data?.cycle.start ?? today);
  const bucketOf: Partial<Record<Category, Bucket>> =
    map.kind === 'ready'
      ? Object.fromEntries(map.data.categories.map((c) => [c.category, c.bucket]))
      : {};
  const inside = breakdown(outbox?.listEntries({ from, to: today }) ?? [], bucketOf, bucket, {
    from,
    to: today,
  });
  const total =
    period === 'week' ? inside.reduce((s, r) => s + r.paise, 0) : (row?.actualPaise ?? 0);
  const status = row && data ? l.status(bucketStatus(row, data.roll)) : null;

  const bars =
    months.kind === 'ready'
      ? months.data.map(({ cycle, summary: s }) => {
          const paise = s.buckets.find((b) => b.bucket === bucket)?.actualPaise ?? 0;
          const month = l.month(cycle.start);
          return {
            label: month,
            value: paise,
            valueText: l.inr(paise),
            a11y: `${month}, ${l.words(paise)}`,
            note: cycle.status === 'open' ? t('bucket.soFar') : undefined,
          };
        })
      : [];
  const top = bars.reduce<(typeof bars)[number] | null>(
    (m, b) => (!m || b.value > m.value ? b : m),
    null,
  );

  return (
    <Screen edges={['top', 'left', 'right', 'bottom']} testID="bucket-screen">
      <View style={styles.header}>
        <Text variant="title2" accessibilityRole="header" style={styles.flex}>
          {l.bucket(bucket)}
        </Text>
        <Button variant="text" label={t('back')} onPress={() => router.back()} />
      </View>
      <ViewSwitcher<Period>
        label={t('bucket.period')}
        options={[
          { value: 'week', label: t('bucket.week') },
          { value: 'month', label: t('bucket.month') },
        ]}
        value={period}
        onChange={setPeriod}
        testID="bucket-period"
      />
      {summary.kind === 'loading' ? <SkeletonBlock height={120} /> : null}
      {summary.kind === 'offline' || summary.kind === 'error' ? (
        <Text variant="body">{t(summary.kind === 'offline' ? 'offline' : 'error')}</Text>
      ) : null}
      {data ? (
        <Card testID="bucket-card" style={styles.section}>
          <AmountText paise={paise(total)} variant="amountL" />
          {period === 'week' ? (
            <Text variant="footnote" color="text.2">
              {t('bucket.weekNote')}
            </Text>
          ) : (
            <>
              {row?.plannedPaise != null ? (
                <Spoken
                  line={l.both((f) => t('bucket.planned', { amount: f(row.plannedPaise!) }))}
                />
              ) : null}
              {status ? (
                <Text variant="body" accessibilityLabel={status.a11y}>
                  {status.text}
                </Text>
              ) : null}
            </>
          )}
        </Card>
      ) : null}

      <View style={styles.section}>
        <Text variant="title3" accessibilityRole="header">
          {t('bucket.inside')}
        </Text>
        <Text variant="footnote" color="text.2">
          {t('bucket.wrongBucket')}
        </Text>
        {inside.length === 0 ? (
          <Text variant="body" color="text.2">
            {t('bucket.insideEmpty')}
          </Text>
        ) : (
          inside.map((r) => {
            const name = l.category(r.category);
            const spends = t('bucket.spends', { count: r.count });
            return (
              <LinkRow
                key={r.category}
                label={name}
                a11y={`${t('bucket.rowA11y', { category: name, amount: l.words(r.paise), spends })}. ${t('bucket.move')}`}
                onPress={() =>
                  router.push({ pathname: '/categories', params: { category: r.category } })
                }
                testID={`bucket-category-${r.category}`}
              >
                <View style={styles.amount}>
                  <AmountText paise={paise(r.paise)} variant="amountM" />
                  <Text variant="footnote" color="text.2">
                    {spends}
                  </Text>
                </View>
              </LinkRow>
            );
          })
        )}
      </View>

      {bars.length > 0 && top ? (
        <BarChart
          title={t('bucket.months')}
          summary={t('bucket.monthsSummary', { month: top.label, amount: l.words(top.value) })}
          bars={bars}
          highestWord={t('bucket.highest')}
          testID="bucket-months"
        />
      ) : null}
    </Screen>
  );
}

function Spoken({ line }: { line: { text: string; a11y: string } }) {
  return (
    <Text variant="body" color="text.2" accessibilityLabel={line.a11y}>
      {line.text}
    </Text>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  flex: { flex: 1 },
  section: { gap: 8 },
  amount: { alignItems: 'flex-end' },
});
