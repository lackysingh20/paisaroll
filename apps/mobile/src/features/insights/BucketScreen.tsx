/**
 * P-Bucket (PRD §8.3): Week / Month / Year segment; the bucket card with total, planned and the
 * status in words; what's inside (each category with its amount, how it compares with its usual
 * once the server has 3 cycles, and its number of spends, from the entries on the phone); the last
 * 3 months as bars. A category opens its entries for this cycle; "Move a category to another bucket"
 * opens the category map. Year shows the last
 * 12 tracked cycles from `/insights/year` (the phone doesn't keep a year of entries).
 */
import { paise } from '@paisaroll/engine';
import {
  Loaded,
  AmountText,
  Button,
  Card,
  Screen,
  SegmentedControl,
  SkeletonBlock,
  Text,
  categoryIcons,
  StatusText,
} from '@paisaroll/ui';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useOutbox } from '@/core/outbox';
import { track } from '@/core/telemetry/analytics';
import { useLiveOutbox } from '@/features/spends/data/hooks';
import { istToday } from '@/features/spends/model/dates';

import { useBucketYear, useCategoryMap, useInsightsSummary, useLastCycles } from './data/insights';
import {
  addDaysIso,
  breakdown,
  bucketStatus,
  vsUsual,
  type Bucket,
  type Category,
} from './model/insights';
import { INSIGHTS } from './strings';
import { CycleBars } from './ui/CycleBars';
import { useInsightLabels } from './ui/labels';
import { LinkRow } from './ui/LinkRow';

type Period = 'week' | 'month' | 'year';

export function BucketScreen({ bucket, now = Date.now }: { bucket: Bucket; now?: () => number }) {
  const { t } = useTranslation(INSIGHTS);
  const l = useInsightLabels();
  const outbox = useLiveOutbox(useOutbox());
  const { state: summary, refresh: refreshSummary } = useInsightsSummary();
  const { state: map, refresh: refreshMap } = useCategoryMap();
  const { state: months, refresh: refreshMonths } = useLastCycles();
  const retry = () => {
    refreshSummary();
    refreshMap();
    refreshMonths();
  };
  const [period, setPeriod] = useState<Period>('month');
  const today = istToday(now());

  useEffect(() => {
    track('bucket_opened', { bucket, period });
  }, [bucket, period]);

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
  // Week's total is what's inside, added up, so it needs the map as well.
  const card = summary.kind === 'ready' && period === 'week' ? map : summary;
  const status = row && data ? l.status(bucketStatus(row, data.roll)) : null;
  const usualOf = new Map((data?.usual ?? []).map((u) => [u.category, u.usualPaise]));
  const usualLine = (category: Category, amount: number) => {
    if (period !== 'month') return null;
    const vs = vsUsual(amount, usualOf.get(category));
    if (!vs) return null;
    return vs.kind === 'same'
      ? t('bucket.usualSame')
      : t(vs.kind === 'more' ? 'bucket.usualMore' : 'bucket.usualLess', { pct: vs.pct });
  };

  const bars =
    months.kind === 'ready'
      ? months.data.map(({ cycle, summary: s }) => ({
          start: cycle.start,
          soFar: cycle.status === 'open',
          paise: s.buckets.find((b) => b.bucket === bucket)?.actualPaise ?? 0,
        }))
      : [];

  return (
    <Screen edges={['top', 'left', 'right', 'bottom']} testID="bucket-screen">
      <View style={styles.header}>
        <Text variant="title2" accessibilityRole="header" style={styles.flex}>
          {l.bucket(bucket)}
        </Text>
        <Button
          variant="text"
          label={t('back')}
          onPress={() => router.back()}
          testID="bucket-back"
        />
      </View>
      <SegmentedControl<Period>
        role="tab"
        label={t('bucket.period')}
        options={[
          { value: 'week', label: t('bucket.week') },
          { value: 'month', label: t('bucket.month') },
          { value: 'year', label: t('bucket.year') },
        ]}
        value={period}
        onChange={setPeriod}
        testID="bucket-period"
      />
      {period === 'year' ? (
        <YearView bucket={bucket} />
      ) : (
        <Loaded skeleton={card.kind === 'loading' ? <SkeletonBlock height={120} /> : null}>
          {card.kind === 'offline' || card.kind === 'error' ? (
            <Failed offline={card.kind === 'offline'} onRetry={retry} />
          ) : null}
          {data && card.kind === 'ready' ? (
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
        </Loaded>
      )}

      {period !== 'year' ? (
        <View style={styles.section}>
          <Text variant="title3" accessibilityRole="header">
            {t('bucket.inside')}
          </Text>
          <Loaded gap={8} skeleton={map.kind === 'loading' ? <SkeletonBlock height={56} /> : null}>
            {map.kind !== 'ready' ? (
              // Said once: the card above says it when it could not load either.
              card.kind === 'ready' ? (
                <Failed offline={map.kind === 'offline'} onRetry={retry} />
              ) : null
            ) : inside.length === 0 ? (
              <Text variant="body" color="text.2">
                {t('bucket.insideEmpty')}
              </Text>
            ) : (
              inside.map((r) => {
                const name = l.category(r.category);
                const count = t('bucket.spends', { count: r.count });
                const usual = usualLine(r.category, r.paise);
                const spends = usual ? t('bucket.withUsual', { usual, spends: count }) : count;
                const spoken = usual ? t('bucket.withUsualA11y', { usual, spends: count }) : count;
                return (
                  <LinkRow
                    key={r.category}
                    icon={categoryIcons[r.category]}
                    label={name}
                    a11y={`${t('bucket.rowA11y', { category: name, amount: l.words(r.paise), spends: spoken })}. ${t('bucket.seeEntries')}`}
                    onPress={() =>
                      router.push({ pathname: '/entries', params: { category: r.category } })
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
          </Loaded>
          <Button
            variant="secondary"
            label={t('bucket.move')}
            onPress={() => router.push('/categories')}
            testID="bucket-move"
          />
        </View>
      ) : null}

      {period !== 'year' ? (
        <CycleBars
          bucket={bucket}
          title={t('bucket.months')}
          cycles={bars}
          testID="bucket-months"
        />
      ) : null}
    </Screen>
  );
}

/** Year (PRD §8.3): the total over the cycles listed and one bar per cycle, the open one so far. */
function YearView({ bucket }: { bucket: Bucket }) {
  const { state: year, refresh } = useBucketYear();
  return (
    <Loaded skeleton={year.kind === 'loading' ? <SkeletonBlock height={120} /> : null}>
      <Year bucket={bucket} year={year} onRetry={refresh} />
    </Loaded>
  );
}

function Year({
  bucket,
  year,
  onRetry,
}: {
  bucket: Bucket;
  year: ReturnType<typeof useBucketYear>['state'];
  onRetry: () => void;
}) {
  const { t } = useTranslation(INSIGHTS);
  if (year.kind === 'offline' || year.kind === 'error')
    return <Failed offline={year.kind === 'offline'} onRetry={onRetry} />;
  if (year.kind !== 'ready') return null;
  const bars = year.data.cycles.map(({ cycle, soFar, buckets }) => ({
    start: cycle.start,
    soFar,
    paise: buckets.find((b) => b.bucket === bucket)?.actualPaise ?? 0,
  }));
  const total = bars.reduce((s, b) => s + b.paise, 0);
  return (
    <>
      <Card testID="bucket-card" style={styles.section}>
        <AmountText paise={paise(total)} variant="amountL" />
        <Text variant="footnote" color="text.2">
          {t('bucket.yearNote', { count: bars.length })}
        </Text>
      </Card>
      <CycleBars bucket={bucket} title={t('bucket.yearTitle')} cycles={bars} testID="bucket-year" />
    </>
  );
}

/** It didn't load: why, and Try again. */
function Failed({ offline, onRetry }: { offline: boolean; onRetry: () => void }) {
  const { t } = useTranslation(INSIGHTS);
  return (
    <View style={styles.section}>
      <StatusText text={t(offline ? 'offline' : 'error')} />
      <Button variant="secondary" label={t('retry')} onPress={onRetry} testID="bucket-retry" />
    </View>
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
