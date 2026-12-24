/**
 * P-EntryList (PRD §6.11): every entry of a cycle grouped by day, newest first, filtered by type
 * (and by category when an insight or a bucket opens it; the category is then the title, PROPOSED).
 * This cycle is read from the phone; a past cycle is
 * read from the server and can't be changed (PRD §6.12).
 */
import {
  amountToWords,
  CATEGORY_IDS,
  localDate,
  paise,
  type CategoryId,
  type LocalDate,
} from '@paisaroll/engine';
import {
  Loaded,
  AmountText,
  AnimatedList,
  Button,
  ChipGroup,
  Screen,
  SegmentedControl,
  SkeletonBlock,
  Text,
  StatusText,
} from '@paisaroll/ui';
import { router } from 'expo-router';
import { memo, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { ArtObject } from '@/features/art/ArtObject';
import { emptyArt } from '@/features/art/sources';
import { ApiError, unwrap, type components } from '@/core/api';
import { useSession } from '@/core/session/SessionProvider';
import { track } from '@/core/telemetry/analytics';

import { isEditable } from './EntryScreen';
import { deleteWithUndo } from './data/deletes';
import { useLiveOutbox, useTrackerSummary } from './data/hooks';
import { useOutbox, type LocalEntry, type Outbox } from '@/core/outbox';
import {
  errorShownOf,
  NETWORK_ERROR,
  useErrorShown,
  type ErrorShown,
} from '@/core/telemetry/screens';
import { istToday } from './model/dates';
import { SPENDS } from './strings';
import { InsightsView } from '@/features/insights/InsightsView';
import { useCategoryMap, useInsightsSummary } from '@/features/insights/data/insights';
import { BUCKETS, DEFAULT_BUCKET } from '@/features/insights/model/insights';
import { INSIGHTS } from '@/features/insights/strings';
import { DayHeading, LocalEntryRow } from './ui/LocalEntryRow';
import { useDateLabels } from './ui/labels';

/** By type only: no category or bucket picker in V1 (conflict-log 107 C9). */
type Filter = 'all' | 'expense' | 'income' | 'investment';
type ServerEntry = components['schemas']['Entry'];
type BucketCategories = Record<string, readonly string[]>;

/** A server entry shown in a closed cycle. */
function fromServer(e: ServerEntry): LocalEntry {
  return {
    id: e.id,
    type: e.type,
    amountPaise: e.amountPaise,
    category: e.category,
    incomeKind: e.incomeKind,
    note: e.note,
    entryDate: e.entryDate,
    source: e.source,
    occurredAt: Date.parse(e.occurredAt),
    syncState: 'synced',
    rejectCode: null,
  };
}

type PastState =
  | { kind: 'loading' }
  /** `buckets`: which categories were in each bucket that cycle (owner B3), from the server. */
  | { kind: 'ready'; entries: LocalEntry[]; buckets: BucketCategories; offline: boolean }
  | { kind: 'offline' }
  | { kind: 'error'; failure: ErrorShown };

type PastCycle = { entries: LocalEntry[]; buckets: BucketCategories };
/** The past cycles opened in this app session, per user's outbox, for offline reads (offline-sync §1). */
const keptCycles = new WeakMap<Outbox, Map<string, PastCycle>>();
const keptCyclesOf = (outbox: Outbox): Map<string, PastCycle> => {
  const kept = keptCycles.get(outbox) ?? new Map<string, PastCycle>();
  keptCycles.set(outbox, kept);
  return kept;
};

function usePastCycle(
  start: string | undefined,
  outbox: Outbox | null,
): { state: PastState; retry: () => void } {
  const { api } = useSession();
  const [state, setState] = useState<PastState>({ kind: 'loading' });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!start) return;
    let active = true;
    const kept = outbox ? keptCyclesOf(outbox) : null;
    (async () => {
      const out: LocalEntry[] = [];
      let buckets: BucketCategories = {};
      let cursor: string | undefined;
      do {
        const page = await unwrap(
          api.GET('/cycles/{start}/entries', { params: { path: { start }, query: { cursor } } }),
        );
        out.push(...page.entries.map(fromServer));
        buckets = page.bucketCategories;
        cursor = page.nextCursor ?? undefined;
      } while (cursor);
      return { entries: out, buckets };
    })().then(
      (cycle) => {
        if (!active) return;
        kept?.set(start, cycle);
        setState({ kind: 'ready', ...cycle, offline: false });
      },
      (e: unknown) => {
        if (!active) return;
        const copy = kept?.get(start);
        if (copy) setState({ kind: 'ready', ...copy, offline: true });
        else if (e instanceof ApiError && e.code !== 'network')
          setState({ kind: 'error', failure: errorShownOf(e) });
        else setState({ kind: 'offline' });
      },
    );
    return () => {
      active = false;
    };
  }, [api, start, attempt, outbox]);
  return {
    state,
    retry: () => {
      setState({ kind: 'loading' });
      setAttempt((a) => a + 1);
    },
  };
}

const isCategory = (value: string | undefined): value is CategoryId =>
  (CATEGORY_IDS as readonly string[]).includes(value ?? '');

export interface EntryListScreenProps {
  /** A closed cycle's start date: read-only, from the server. Omitted: this cycle. */
  cycleStart?: string;
  category?: string;
  /** One bucket's spends, by the user's category map (PRD §6.11). */
  bucket?: string;
  /** One day only (a `YYYY-MM-DD` from P-DayMap). */
  day?: string;
  now?: () => number;
}

export function EntryListScreen({
  cycleStart,
  category,
  bucket,
  day,
  now = Date.now,
}: EntryListScreenProps) {
  const { t } = useTranslation(SPENDS);
  const { t: ti } = useTranslation(INSIGHTS);
  const stableOutbox = useOutbox();
  const outbox = useLiveOutbox(stableOutbox);
  const { state: summary } = useTrackerSummary(stableOutbox);
  const past = usePastCycle(cycleStart, stableOutbox);
  const inBucket = useInBucket(bucket, past.state.kind === 'ready' ? past.state.buckets : null);
  const [filter, setFilter] = useState<Filter>('all');
  const [view, setView] = useState<'activity' | 'insights'>('activity');
  const today = istToday(now());
  const readOnly = cycleStart !== undefined;
  // A whole closed cycle is P-Spends read-only (conflict-log 107 L3); a filtered list stays a list.
  const pastSpends = readOnly && !category && !bucket && !day;
  useErrorShown(
    !readOnly
      ? null
      : past.state.kind === 'offline'
        ? NETWORK_ERROR
        : past.state.kind === 'error'
          ? past.state.failure
          : null,
  );
  useEffect(() => {
    if (cycleStart) track('cycle_viewed');
  }, [cycleStart]);

  const from: LocalDate = summary.kind === 'ready' ? localDate(summary.summary.cycle.start) : today;
  const source: LocalEntry[] | null = readOnly
    ? past.state.kind === 'ready'
      ? past.state.entries
      : null
    : (outbox?.listEntries({ from, to: today }) ?? []);
  const shown = (source ?? []).filter(
    (e) =>
      (filter === 'all' || e.type === filter) &&
      (!category || e.category === category) &&
      (!inBucket || inBucket(e)) &&
      (!day || e.entryDate === day),
  );
  const days = [...new Set(shown.map((e) => e.entryDate))].sort().reverse() as LocalDate[];
  const loading = readOnly && past.state.kind === 'loading';
  const items: Item[] = (view === 'insights' ? [] : days).flatMap((d) => [
    { day: d },
    ...shown.filter((e) => e.entryDate === d).map((entry) => ({ entry })),
  ]);

  const back = (
    <Button
      variant="text"
      label={t('list.back')}
      onPress={() => router.back()}
      testID="entry-list-back"
    />
  );
  const header = (
    <View style={styles.top}>
      {pastSpends ? (
        <PastCycleHead cycleStart={cycleStart} today={today} back={back} />
      ) : (
        <View style={styles.header}>
          <Text
            variant="title2"
            accessibilityRole="header"
            style={styles.flex}
            testID="entry-list-title"
          >
            {isCategory(category)
              ? t(`categories.${category}`)
              : isBucket(bucket)
                ? ti(`buckets.${bucket}`)
                : t('list.title')}
          </Text>
          {back}
        </View>
      )}
      {readOnly ? (
        <Text variant="body" color="text.2">
          {t('list.readOnly')}
        </Text>
      ) : null}
      {readOnly && past.state.kind === 'ready' && past.state.offline ? (
        <StatusText color="text.2" text={t('card.offline')} />
      ) : null}
      {pastSpends ? (
        <SegmentedControl<'activity' | 'insights'>
          role="tab"
          label={ti('segment.label')}
          options={[
            { value: 'activity', label: ti('segment.activity') },
            { value: 'insights', label: ti('segment.insights') },
          ]}
          value={view}
          onChange={setView}
          testID="past-cycle-segment"
        />
      ) : null}
      {view === 'insights' ? <InsightsView cycle={cycleStart} /> : null}
      {view === 'insights' ? null : (
        <>
          <ChipGroup<Filter>
            label={t('list.title')}
            options={[
              { value: 'all', label: t('list.all') },
              { value: 'expense', label: t('list.spends') },
              { value: 'income', label: t('list.income') },
              { value: 'investment', label: t('list.investments') },
            ]}
            value={filter}
            onChange={setFilter}
            testID="entry-list-filter"
          />
          <Loaded skeleton={loading ? <SkeletonBlock height={240} /> : null}>
            {readOnly && (past.state.kind === 'offline' || past.state.kind === 'error') ? (
              <View style={styles.section}>
                <ArtObject
                  source={past.state.kind === 'offline' ? emptyArt.offline : emptyArt.error}
                />
                <StatusText
                  text={t(past.state.kind === 'offline' ? 'list.offline' : 'list.error')}
                />
                <Button variant="secondary" label={t('list.retry')} onPress={past.retry} />
              </View>
            ) : null}
            {source && shown.length === 0 ? (
              <StatusText color="text.2" text={t('list.empty')} />
            ) : null}
          </Loaded>
        </>
      )}
    </View>
  );

  return (
    <GestureHandlerRootView style={styles.fill}>
      <Screen
        edges={['top', 'left', 'right', 'bottom']}
        scroll={false}
        contentStyle={styles.screen}
        testID="entry-list"
      >
        <AnimatedList
          items={items}
          keyOf={keyOf}
          // A new filter or range is a new list: only saves and deletes animate.
          listKey={`${filter}-${from}`}
          loading={loading}
          gap={GAP}
          header={header}
          contentContainerStyle={styles.content}
          renderItem={(item) =>
            'day' in item ? (
              <View style={styles.day}>
                <DayHeading day={item.day} today={today} />
              </View>
            ) : (
              <EntryItem
                entry={item.entry}
                readOnly={readOnly}
                outbox={stableOutbox}
                today={today}
              />
            )
          }
        />
      </Screen>
    </GestureHandlerRootView>
  );
}

interface EntryItemProps {
  entry: LocalEntry;
  readOnly: boolean;
  outbox: Outbox | null;
  today: LocalDate;
}

/**
 * One entry, drawn again only when a value of it changed: every save and sync hands the list new
 * copies of all its entries.
 */
const EntryItem = memo(
  function EntryItem({ entry, readOnly, outbox, today }: EntryItemProps) {
    const editable = !readOnly && isEditable(entry);
    return (
      <LocalEntryRow
        entry={entry}
        onPress={editable ? () => router.push(`/entry/${entry.id}`) : undefined}
        onDelete={editable ? () => deleteWithUndo(outbox!, entry, today) : undefined}
      />
    );
  },
  (a, b) =>
    a.readOnly === b.readOnly &&
    a.outbox === b.outbox &&
    a.today === b.today &&
    (Object.keys(b.entry) as (keyof LocalEntry)[]).every((k) => a.entry[k] === b.entry[k]),
);

/**
 * A closed cycle's head (conflict-log 107 L3): its range as the title and what it spent, from
 * `/insights/summary?cycle=`. No balance card: the balance is this cycle's only.
 */
function PastCycleHead({
  cycleStart,
  today,
  back,
}: {
  cycleStart: string;
  today: LocalDate;
  back: React.ReactNode;
}) {
  const { t } = useTranslation(SPENDS);
  const labels = useDateLabels();
  const { state } = useInsightsSummary(cycleStart);
  const summary = state.kind === 'ready' ? state.data : null;
  return (
    <View style={styles.section}>
      <View style={styles.header}>
        <Text
          variant="title2"
          accessibilityRole="header"
          style={styles.flex}
          accessibilityLabel={
            summary
              ? labels.spoken.cycle(
                  localDate(summary.cycle.start),
                  localDate(summary.cycle.end),
                  today,
                )
              : undefined
          }
          testID="entry-list-title"
        >
          {summary
            ? labels.cycle(localDate(summary.cycle.start), localDate(summary.cycle.end), today)
            : t('list.title')}
        </Text>
        {back}
      </View>
      {summary ? (
        <View style={styles.totals}>
          <PastTotal
            label={t('card.income')}
            amount={summary.incomePaise}
            testID="past-cycle-income"
          />
          <PastTotal
            label={t('card.spent')}
            amount={summary.spentPaise}
            testID="past-cycle-spent"
          />
        </View>
      ) : null}
    </View>
  );
}

/** One of a closed cycle's totals, read in words. */
function PastTotal({ label, amount, testID }: { label: string; amount: number; testID: string }) {
  return (
    <View
      accessible
      accessibilityLabel={`${label}, ${amountToWords(paise(amount))}`}
      style={styles.total}
      testID={testID}
    >
      <Text variant="footnote" color="text.2">
        {label}
      </Text>
      <AmountText paise={paise(amount)} variant="amountM" />
    </View>
  );
}

/** A day's heading, then its entries: one flat list, so a long month can be mounted in parts. */
type Item = { day: LocalDate } | { entry: LocalEntry };
const keyOf = (item: Item) => ('day' in item ? item.day : item.entry.id);

/** Under each row and heading. */
const GAP = 4;
/** Between two days, and above the first. */
const DAY_GAP = 24;

const styles = StyleSheet.create({
  fill: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  flex: { flex: 1 },
  section: { gap: 4 },
  totals: { flexDirection: 'row', flexWrap: 'wrap', gap: 24 },
  total: { minWidth: 120 },
  // The list scrolls instead of the Screen, with the Screen's own padding and gap.
  screen: { padding: 0 },
  content: { flexGrow: 1, padding: 16 },
  // The empty Loaded's gap is the first day's: together with the day's own it is DAY_GAP.
  top: { gap: DAY_GAP, marginBottom: GAP - DAY_GAP },
  day: { paddingTop: DAY_GAP - GAP },
});

type Bucket = (typeof BUCKETS)[number];
const isBucket = (b: string | undefined): b is Bucket => BUCKETS.includes(b as Bucket);

/**
 * A test for one bucket's spends: a past cycle's own map from the server, else the user's category
 * map, else the default buckets (as P-Bucket counts them). Only spends are in a bucket. Null when no
 * bucket is asked for.
 */
function useInBucket(bucket: string | undefined, pastBuckets: BucketCategories | null) {
  const map = useCategoryMap().state;
  if (!isBucket(bucket)) return null;
  // A past cycle: the categories that were in the bucket that month, from the server (owner B3).
  if (pastBuckets) {
    const kept = pastBuckets[bucket] ?? [];
    return (e: Pick<LocalEntry, 'type' | 'category'>) =>
      e.type === 'expense' && e.category !== null && kept.includes(e.category);
  }
  const moved = new Map(
    map.kind === 'ready' ? map.data.categories.map((c) => [c.category, c.bucket]) : [],
  );
  return (e: Pick<LocalEntry, 'type' | 'category'>) =>
    e.type === 'expense' &&
    e.category !== null &&
    (moved.get(e.category) ?? DEFAULT_BUCKET[e.category as keyof typeof DEFAULT_BUCKET]) === bucket;
}
