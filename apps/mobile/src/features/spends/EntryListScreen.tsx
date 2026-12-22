/**
 * P-EntryList (PRD §6.11): every entry of a cycle grouped by day, newest first, filtered by type
 * (and by category when an insight opens it). This cycle is read from the phone; a past cycle is
 * read from the server and can't be changed (PRD §6.12).
 */
import { localDate, type LocalDate } from '@paisaroll/engine';
import {
  Loaded,
  AnimatedRows,
  Button,
  ChipGroup,
  Screen,
  SkeletonBlock,
  Text,
  ConfirmSheet,
  showToast,
} from '@paisaroll/ui';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { ArtObject } from '@/features/art/ArtObject';
import { emptyArt } from '@/features/art/sources';
import { ApiError, unwrap, type components } from '@/core/api';
import { useSession } from '@/core/session/SessionProvider';
import { track } from '@/core/telemetry/analytics';

import { deleteTitleKey, isEditable } from './EntryScreen';
import { useLiveOutbox, useTrackerSummary } from './data/hooks';
import { useOutbox, type LocalEntry } from '@/core/outbox';
import {
  errorShownOf,
  NETWORK_ERROR,
  useErrorShown,
  type ErrorShown,
} from '@/core/telemetry/screens';
import { istToday } from './model/dates';
import { entryDeletedProps } from './model/events';
import { SPENDS } from './strings';
import { DayHeading, LocalEntryRow } from './ui/LocalEntryRow';

type Filter = 'all' | 'expense' | 'income';
type ServerEntry = components['schemas']['Entry'];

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
  | { kind: 'ready'; entries: LocalEntry[] }
  | { kind: 'offline' }
  | { kind: 'error'; failure: ErrorShown };

function usePastCycle(start: string | undefined): { state: PastState; retry: () => void } {
  const { api } = useSession();
  const [state, setState] = useState<PastState>({ kind: 'loading' });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!start) return;
    let active = true;
    (async () => {
      const out: LocalEntry[] = [];
      let cursor: string | undefined;
      do {
        const page = await unwrap(
          api.GET('/cycles/{start}/entries', { params: { path: { start }, query: { cursor } } }),
        );
        out.push(...page.entries.map(fromServer));
        cursor = page.nextCursor ?? undefined;
      } while (cursor);
      return out;
    })().then(
      (entries) => active && setState({ kind: 'ready', entries }),
      (e: unknown) =>
        active &&
        setState(
          e instanceof ApiError && e.code !== 'network'
            ? { kind: 'error', failure: errorShownOf(e) }
            : { kind: 'offline' },
        ),
    );
    return () => {
      active = false;
    };
  }, [api, start, attempt]);
  return {
    state,
    retry: () => {
      setState({ kind: 'loading' });
      setAttempt((a) => a + 1);
    },
  };
}

export interface EntryListScreenProps {
  /** A closed cycle's start date: read-only, from the server. Omitted: this cycle. */
  cycleStart?: string;
  category?: string;
  /** One day only (a `YYYY-MM-DD` from P-DayMap). */
  day?: string;
  now?: () => number;
}

export function EntryListScreen({
  cycleStart,
  category,
  day,
  now = Date.now,
}: EntryListScreenProps) {
  const { t } = useTranslation(SPENDS);
  const stableOutbox = useOutbox();
  const outbox = useLiveOutbox(stableOutbox);
  const { state: summary } = useTrackerSummary(stableOutbox);
  const past = usePastCycle(cycleStart);
  const [filter, setFilter] = useState<Filter>('all');
  const [deleting, setDeleting] = useState<LocalEntry | null>(null);
  const today = istToday(now());
  const readOnly = cycleStart !== undefined;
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
      (!day || e.entryDate === day),
  );
  const days = [...new Set(shown.map((e) => e.entryDate))].sort().reverse() as LocalDate[];

  return (
    <View style={styles.fill}>
      <Screen edges={['top', 'left', 'right', 'bottom']}>
        <View style={styles.header}>
          <Text variant="title2" accessibilityRole="header" style={styles.flex}>
            {t('list.title')}
          </Text>
          <Button variant="text" label={t('list.back')} onPress={() => router.back()} />
        </View>
        {readOnly ? (
          <Text variant="body" color="text.2">
            {t('list.readOnly')}
          </Text>
        ) : null}
        <ChipGroup<Filter>
          label={t('list.title')}
          options={[
            { value: 'all', label: t('list.all') },
            { value: 'expense', label: t('list.spends') },
            { value: 'income', label: t('list.income') },
          ]}
          value={filter}
          onChange={setFilter}
        />
        <Loaded
          skeleton={
            readOnly && past.state.kind === 'loading' ? <SkeletonBlock height={240} /> : null
          }
        >
          {readOnly && (past.state.kind === 'offline' || past.state.kind === 'error') ? (
            <View style={styles.section}>
              <ArtObject
                source={past.state.kind === 'offline' ? emptyArt.offline : emptyArt.error}
              />
              <Text variant="body">
                {t(past.state.kind === 'offline' ? 'list.offline' : 'list.error')}
              </Text>
              <Button variant="secondary" label={t('list.retry')} onPress={past.retry} />
            </View>
          ) : null}
          {source && shown.length === 0 ? (
            <Text variant="body" color="text.2">
              {t('list.empty')}
            </Text>
          ) : null}
          {(readOnly ? source : outbox) ? (
            // A new filter or range is a new list: only saves and deletes animate.
            <AnimatedRows key={`${filter}-${from}`} gap={24}>
              {days.map((day) => (
                <View key={day} style={styles.section}>
                  <DayHeading day={day} today={today} />
                  <AnimatedRows gap={4}>
                    {shown
                      .filter((e) => e.entryDate === day)
                      .map((e) => (
                        <LocalEntryRow
                          key={e.id}
                          entry={e}
                          onPress={
                            !readOnly && isEditable(e)
                              ? () => router.push(`/entry/${e.id}`)
                              : undefined
                          }
                          onDelete={!readOnly && isEditable(e) ? () => setDeleting(e) : undefined}
                        />
                      ))}
                  </AnimatedRows>
                </View>
              ))}
            </AnimatedRows>
          ) : null}
        </Loaded>
      </Screen>
      <ConfirmSheet
        destructive
        visible={deleting !== null}
        title={t(deleteTitleKey(deleting?.type))}
        body={t('entry.deleteBody')}
        cancelLabel={t('entry.deleteCancel')}
        confirmLabel={t('entry.deleteConfirm')}
        onCancel={() => setDeleting(null)}
        onConfirm={() => {
          if (deleting) {
            outbox?.deleteEntry(deleting.id);
            track('entry_deleted', entryDeletedProps(deleting, today));
          }
          setDeleting(null);
          showToast(t('form.deleted'));
        }}
        testID="delete"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  flex: { flex: 1 },
  section: { gap: 4 },
});
