/**
 * P-Spends, Activity view (PRD §6.6): header with the cycle chip, the balance card, the add bar,
 * and the last 5 entries with their sync state. Entries are read from the phone, so this works
 * offline. The Insights segment (P-Insights, PRD §8.2) switches the content below the header. The
 * goal card and upcoming bills come from the server, with the last copy kept for offline.
 */
import { localDate, type LocalDate } from '@paisaroll/engine';
import {
  AnimatedRows,
  Button,
  EmptyState,
  Screen,
  SegmentedControl,
  Text,
  haptic,
  ConfirmSheet,
  showToast,
  VoiceInputBar,
} from '@paisaroll/ui';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { track } from '@/core/telemetry/analytics';
import { useBills } from '@/features/bills/data/bills';
import { useGoals } from '@/features/goals/data/goals';
import { depositGoals } from '@/features/goals/model/goals';
import { InsightsView } from '@/features/insights/InsightsView';
import { INSIGHTS } from '@/features/insights/strings';

import { deleteTitleKey, isEditable } from './EntryScreen';
import { useLiveOutbox, useTrackerSummary } from './data/hooks';
import { useOutbox, type LocalEntry } from '@/core/outbox';
import { istToday } from './model/dates';
import { entryDeletedProps, outdatedReason } from './model/events';
import { SPENDS } from './strings';
import { AddSheet, type AddChoice } from './ui/AddSheet';
import { LocalEntryRow } from './ui/LocalEntryRow';
import { emptyArt } from '@/features/art/sources';
import { GoalCard } from './ui/GoalCard';
import { MoneyCard } from './ui/MoneyCard';
import { UpcomingBills } from './ui/UpcomingBills';
import { useDateLabels } from './ui/labels';

/** PROPOSED (PRD §6.6 row 6): the last 5 entries. */
const RECENT_COUNT = 5;

export type SpendsView = 'activity' | 'insights';

export function SpendsScreen({
  now = Date.now,
  initialView = 'activity',
}: {
  now?: () => number;
  initialView?: SpendsView;
}) {
  const { t } = useTranslation(SPENDS);
  const { t: ti } = useTranslation(INSIGHTS);
  const [view, setView] = useState<SpendsView>(initialView);
  const labels = useDateLabels();
  const stableOutbox = useOutbox();
  const outbox = useLiveOutbox(stableOutbox);
  const { state, refresh } = useTrackerSummary(stableOutbox);
  const goals = useGoals().state;
  const bills = useBills().state;
  const [adding, setAdding] = useState(false);
  // As on Home: a sheet is a native modal, so it would cover a screen opened over this one by a link.
  useFocusEffect(useCallback(() => () => setAdding(false), []));
  const [deleting, setDeleting] = useState<LocalEntry | null>(null);

  const nowMs = now();
  const today = istToday(nowMs);
  const cycle = state.kind === 'ready' ? state.summary.cycle : null;
  const from: LocalDate = cycle ? localDate(cycle.start) : today;
  const entries = outbox?.listEntries({ from, to: today }) ?? [];
  const setUp = state.kind === 'ready' || state.kind === 'offline' || state.kind === 'error';
  const offline = state.kind === 'offline' || (state.kind === 'ready' && state.offline);
  const todayEmpty =
    outbox !== null &&
    outbox.listEntries({ from: today, to: today }).length === 0 &&
    !outbox.isNoSpendMarked(today);

  // Once per visit and reason, when the outdated card is on screen (events.md §4.4).
  const outdated = state.kind === 'ready' ? state.summary.outdated : null;
  useEffect(() => {
    if (outdated) track('balance_outdated_shown', { reason: outdatedReason(outdated) });
  }, [outdated]);

  function choose(choice: AddChoice) {
    setAdding(false);
    if (choice === 'spend') router.push('/entry/new?type=expense');
    else if (choice === 'income') router.push('/entry/new?type=income');
    else if (choice === 'investment') router.push('/entry/new?type=investment');
    else if (choice === 'many') router.push('/voice');
    else if (choice === 'balance') router.push('/balance');
    else if (choice === 'statement') router.push('/statement/upload?from=add_sheet');
    else if (choice === 'noSpend' && outbox) {
      outbox.markNoSpend(today);
      track('no_spend_marked');
      track('entry_added', {
        type: 'no_spend',
        category: null,
        source: 'manual',
        offline,
        backdated: false,
      });
      haptic('spendSaved');
      showToast(t('addSheet.noSpendSaved'));
    }
  }

  return (
    <View style={styles.fill}>
      <Screen>
        <View style={styles.header}>
          <Text variant="title1" accessibilityRole="header" style={styles.flex}>
            {t('title')}
          </Text>
          {cycle ? (
            <Button
              variant="secondary"
              label={labels.cycle(localDate(cycle.start), localDate(cycle.end), today)}
              accessibilityLabel={t('cycleChip.a11y', {
                range: labels.cycle(localDate(cycle.start), localDate(cycle.end), today),
              })}
              onPress={() => router.push('/cycles')}
              testID="cycle-chip"
            />
          ) : null}
        </View>
        <SegmentedControl<SpendsView>
          role="tab"
          label={ti('segment.label')}
          options={[
            { value: 'activity', label: ti('segment.activity') },
            { value: 'insights', label: ti('segment.insights') },
          ]}
          value={view}
          onChange={setView}
          testID="spends-segment"
        />
        {view === 'insights' ? <InsightsView /> : null}
        {view === 'activity' ? (
          <MoneyCard state={state} entries={entries} today={today} now={nowMs} onRetry={refresh} />
        ) : null}
        {view === 'activity' && setUp ? <GoalCard state={goals} today={today} /> : null}
        {view === 'activity' && setUp ? (
          <VoiceInputBar
            label={t('addBar.label')}
            placeholder={t('addBar.placeholder')}
            addLabel={t('addBar.addA11y')}
            onSubmitText={(text) => router.push({ pathname: '/voice', params: { text } })}
            onAdd={() => setAdding(true)}
          />
        ) : null}
        {view === 'activity' && setUp ? (
          <UpcomingBills
            state={bills}
            nextSalaryDate={cycle?.nextSalaryDate ?? null}
            today={today}
          />
        ) : null}
        {view === 'activity' && setUp ? (
          <View style={styles.section}>
            <View style={styles.header}>
              <Text variant="title3" accessibilityRole="header" style={styles.flex}>
                {t('recent.title')}
              </Text>
              {entries.length > 0 ? (
                <Button
                  variant="text"
                  label={t('recent.seeAll')}
                  onPress={() => router.push('/entries')}
                />
              ) : null}
            </View>
            {entries.length === 0 ? (
              <EmptyState
                icon="receipt_long"
                art={emptyArt.spends}
                title={t('recent.emptyTitle')}
                body={t('recent.emptyBody')}
                action={{
                  label: t('recent.emptyAction'),
                  onPress: () => router.push('/entry/new?type=expense'),
                }}
              />
            ) : null}
            {outbox ? (
              // A new key when the cycle's start is known, so its entries don't all animate in.
              <AnimatedRows key={from} gap={8}>
                {entries.slice(0, RECENT_COUNT).map((e) => (
                  <LocalEntryRow
                    key={e.id}
                    entry={e}
                    onPress={isEditable(e) ? () => router.push(`/entry/${e.id}`) : undefined}
                    onDelete={isEditable(e) ? () => setDeleting(e) : undefined}
                  />
                ))}
              </AnimatedRows>
            ) : null}
          </View>
        ) : null}
      </Screen>
      <AddSheet
        visible={adding}
        onClose={() => setAdding(false)}
        onChoose={choose}
        canMarkNoSpend={todayEmpty}
        canAddInvestment
        offline={offline}
        goals={goals.kind === 'ready' ? depositGoals(goals.data) : []}
        onChooseGoal={(id) => {
          setAdding(false);
          router.push(`/goals/${id}/deposit`);
        }}
      />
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
  section: { gap: 8 },
});
