/**
 * P-GoalDetail (PRD §7.3): GoalProgress with its milestone ticks, the pace, money in and out, Add
 * money and Take money out (→ P-Deposit), Edit (custom goals) and Delete (ConfirmSheet). Achieved:
 * the badge, "You did it" and Start a new goal. Changes need internet, except Add money: offline
 * deposits wait in the outbox and are listed with the history (conflict-log 103).
 */
import { localDate } from '@paisaroll/engine';
import {
  Loaded,
  Button,
  Card,
  Icon,
  Screen,
  SkeletonBlock,
  Text,
  haptic,
  useTheme,
  ConfirmSheet,
  showToast,
  StatusText,
  useReflow,
} from '@paisaroll/ui';
import { router } from 'expo-router';
import { useImperativeHandle, useRef, useState, type Ref } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { unwrap } from '@/core/api';
import { useOutbox, type QueuedDeposit } from '@/core/outbox';
import { useSession } from '@/core/session/SessionProvider';
import { track } from '@/core/telemetry';
import { errorShownOf, useErrorShown, type ErrorShown } from '@/core/telemetry/screens';
import { errorCode } from '@/features/spends/data/remote';
import { istToday } from '@/features/spends/model/dates';
import { useDateLabels } from '@/features/spends/ui/labels';
import { showNotSaved } from '@/features/spends/ui/not-saved';

import { remoteErrorShown, useGoalDeposits, useGoals, useQueuedDeposits } from './data/goals';
import { coinsMayBeTakenBack, type Goal, type GoalDeposit } from './model/goals';
import { GOALS } from './strings';
import { GoalDateCard } from './ui/GoalDateCard';
import { GoalProgress } from './ui/GoalProgress';
import { useGoalLabels } from './ui/labels';

export function GoalDetailScreen({ id, now = Date.now }: { id: string; now?: () => number }) {
  const { t } = useTranslation(GOALS);
  const { state, set, refresh } = useGoals();
  useErrorShown(remoteErrorShown(state));
  const goal = state.kind === 'ready' ? state.data.find((g) => g.id === id) : undefined;
  const history = useRef<HistoryHandle>(null);

  return (
    <View style={styles.fill}>
      <Screen
        edges={['top', 'left', 'right', 'bottom']}
        onNearEnd={() => history.current?.nearEnd()}
      >
        <View style={styles.header}>
          <Text variant="title2" accessibilityRole="header" style={styles.flex}>
            {goal?.name ?? t('title')}
          </Text>
          <Button
            variant="text"
            label={t('close')}
            onPress={() => router.back()}
            testID="goal-detail-close"
          />
        </View>
        <Loaded skeleton={state.kind === 'loading' ? <SkeletonBlock height={160} /> : null}>
          {state.kind === 'offline' || state.kind === 'error' ? (
            <>
              <StatusText text={t(state.kind === 'offline' ? 'offlineNoCopy' : 'error')} />
              <Button variant="secondary" label={t('retry')} onPress={refresh} />
            </>
          ) : null}
          {state.kind === 'ready' && !goal ? (
            <Text variant="body">{t('detail.notFound')}</Text>
          ) : null}
          {goal && state.kind === 'ready' ? (
            <Detail
              goal={goal}
              offline={state.offline}
              now={now}
              history={history}
              onChanged={(next) => set(state.data.map((g) => (g.id === next.id ? next : g)))}
            />
          ) : null}
        </Loaded>
      </Screen>
    </View>
  );
}

function Detail({
  goal,
  offline,
  now,
  history,
  onChanged,
}: {
  goal: Goal;
  offline: boolean;
  now: () => number;
  history: Ref<HistoryHandle>;
  onChanged: (goal: Goal) => void;
}) {
  const { t } = useTranslation(GOALS);
  const labels = useGoalLabels();
  const { api } = useSession();
  const today = istToday(now());
  const queued = useQueuedDeposits();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [failure, setFailure] = useState<ErrorShown | null>(null);
  useErrorShown(problem ? failure : null);
  const achieved = goal.status === 'achieved';
  const pace =
    goal.kind === 'emergency'
      ? labels.pace(goal)
      : labels.both((f) =>
          t('detail.pace', {
            monthly: f(goal.monthlyTargetPaise),
            daily: f(goal.dailyTargetPaise),
          }),
        );

  async function remove() {
    setConfirmDelete(false);
    setProblem(null);
    try {
      await unwrap(api.DELETE('/goals/{id}', { params: { path: { id: goal.id } } }));
      // Not `had_reward`: only the server knows which coins this goal earned.
      track('goal_deleted');
      showToast(t('detail.deleted'));
      router.dismissTo('/goals');
    } catch (e) {
      setProblem(errorCode(e) === 'network' ? t('detail.deleteOffline') : t('error'));
      setFailure(errorShownOf(e));
      haptic('error');
    }
  }

  return (
    <View style={styles.section}>
      <GoalProgress
        goal={goal}
        savedOf={labels.savedOf(goal, today)}
        queued={labels.queued(goal, queued)}
        testID="goal-progress"
      />
      {achieved ? (
        <Card variant="outlined" style={styles.section}>
          <Text variant="caption" color="primary">
            {t('detail.achievedBadge')}
          </Text>
          <Text variant="title3" accessibilityRole="header">
            {t('detail.didIt')}
          </Text>
          <Button
            label={t('detail.startNew')}
            disabled={offline}
            onPress={() => router.push('/goals/new')}
          />
        </Card>
      ) : (
        <>
          <Text variant="body" accessibilityLabel={pace.a11y} style={styles.tabular}>
            {pace.text}
          </Text>
          <Button
            testID="goal-add-money"
            label={t('detail.addMoney')}
            onPress={() => router.push(`/goals/${goal.id}/deposit?mode=deposit`)}
          />
          <Button
            variant="secondary"
            testID="goal-take-out"
            label={t('detail.takeOut')}
            disabled={offline || goal.savedPaise <= 0}
            onPress={() => router.push(`/goals/${goal.id}/deposit?mode=withdrawal`)}
          />
          {goal.kind === 'custom' && goal.targetDate ? (
            <GoalDateCard
              key={goal.targetDate}
              goal={{ ...goal, targetDate: goal.targetDate }}
              today={today}
              offline={offline}
              onSaved={onChanged}
            />
          ) : null}
        </>
      )}
      <View style={styles.actions}>
        {goal.kind === 'custom' && !achieved ? (
          <Button
            variant="text"
            label={t('detail.edit')}
            disabled={offline}
            onPress={() => router.push(`/goals/${goal.id}/edit`)}
            testID="goal-detail-edit"
          />
        ) : null}
        <Button
          variant="text"
          label={t('detail.delete')}
          disabled={offline}
          onPress={() => setConfirmDelete(true)}
          testID="goal-detail-delete"
        />
      </View>
      {offline ? <StatusText variant="footnote" color="text.3" text={t('needsInternet')} /> : null}
      {problem ? <StatusText tone="error" text={problem} /> : null}
      <History
        ref={history}
        goalId={goal.id}
        queued={queued.filter((d) => d.goalId === goal.id)}
        today={today}
      />
      <ConfirmSheet
        destructive
        visible={confirmDelete && !offline}
        title={t('detail.deleteTitle')}
        body={
          coinsMayBeTakenBack(goal)
            ? `${t('detail.deleteBody')} ${t('detail.deleteCoins')}`
            : t('detail.deleteBody')
        }
        cancelLabel={t('detail.deleteCancel')}
        confirmLabel={t('detail.deleteConfirm')}
        onCancel={() => setConfirmDelete(false)}
        onConfirm={remove}
        testID="delete-goal"
      />
    </View>
  );
}

interface HistoryHandle {
  /** The member has scrolled near the end: read the next page. */
  nearEnd: () => void;
}

function History({
  ref,
  goalId,
  queued,
  today,
}: {
  ref: Ref<HistoryHandle>;
  goalId: string;
  queued: QueuedDeposit[];
  today: ReturnType<typeof istToday>;
}) {
  const { t } = useTranslation(GOALS);
  const { state, refresh, more, loadMore } = useGoalDeposits(goalId);
  useErrorShown(remoteErrorShown(state));
  useErrorShown(more.kind === 'loading' || more.kind === 'idle' ? null : remoteErrorShown(more));
  // After a failure only Try again asks again, so scrolling doesn't repeat it.
  useImperativeHandle(ref, () => ({
    nearEnd: () => {
      if (more.kind === 'idle') void loadMore();
    },
  }));
  return (
    <View style={styles.section}>
      <Text variant="title3" accessibilityRole="header">
        {t('detail.history')}
      </Text>
      {queued.toReversed().map((d) => (
        <QueuedRow key={d.id} deposit={d} today={today} />
      ))}
      <Loaded gap={12} skeleton={state.kind === 'loading' ? <SkeletonBlock height={56} /> : null}>
        {state.kind === 'offline' || state.kind === 'error' ? (
          <>
            <StatusText
              color="text.2"
              text={t(state.kind === 'offline' ? 'detail.historyOffline' : 'error')}
            />
            <Button variant="secondary" label={t('retry')} onPress={refresh} />
          </>
        ) : null}
        {state.kind === 'ready' && state.data.length === 0 && queued.length === 0 ? (
          <Text variant="body" color="text.2">
            {t('detail.noHistory')}
          </Text>
        ) : null}
        {state.kind === 'ready'
          ? state.data.map((d) => <DepositRow key={d.id} deposit={d} today={today} />)
          : null}
      </Loaded>
      {more.kind === 'idle' ? null : (
        <Loaded
          gap={12}
          skeleton={
            more.kind === 'loading' ? (
              <View testID="deposits-more-loading">
                <SkeletonBlock height={56} />
              </View>
            ) : null
          }
        >
          {more.kind === 'loading' ? null : (
            <>
              <StatusText
                color="text.2"
                text={t(more.kind === 'offline' ? 'detail.historyOffline' : 'error')}
              />
              <Button variant="secondary" label={t('retry')} onPress={loadMore} />
            </>
          )}
        </Loaded>
      )}
    </View>
  );
}

const REASONS = ['cycle_closed', 'goal_not_active'] as const;

/** A deposit the server doesn't have: waiting to sync, or refused with the reason and Remove. */
function QueuedRow({
  deposit,
  today,
}: {
  deposit: QueuedDeposit;
  today: ReturnType<typeof istToday>;
}) {
  const { t } = useTranslation(GOALS);
  const { colors } = useTheme();
  const outbox = useOutbox();
  const dates = useDateLabels();
  const labels = useGoalLabels();
  const amount = labels.both((f) => f(deposit.amountPaise));
  const date = dates.day(localDate(deposit.depositDate), today);
  const refused = deposit.syncState === 'rejected';
  const reason = t(
    `queued.reasons.${REASONS.find((code) => code === deposit.rejectCode) ?? 'other'}`,
  );
  const label = t(refused ? 'queued.refused' : 'detail.added');
  const row = t('detail.rowA11y', {
    label,
    amount: amount.a11y,
    date: dates.spoken.day(localDate(deposit.depositDate), today),
  });
  const reflow = useReflow();
  return (
    <View style={[styles.queued, { borderBottomColor: colors['border.subtle'] }]}>
      <View
        accessible
        accessibilityLabel={`${row}. ${refused ? reason : t('queued.rowA11y')}`}
        style={[styles.queuedRow, reflow.row]}
        testID="queued-deposit"
      >
        <View style={reflow.main}>
          <Text variant="body">{label}</Text>
          <Text variant="subhead" color="text.2">
            {date}
          </Text>
          {refused ? (
            <Text variant="footnote" color="text.2">
              {reason}
            </Text>
          ) : (
            <View style={styles.waiting}>
              <Icon name="schedule" size={16} color="text.2" />
              <Text variant="footnote" color="text.2">
                {t('queued.waiting')}
              </Text>
            </View>
          )}
        </View>
        <Text variant="headline" color="text.2" style={styles.tabular}>
          {`${refused ? '' : '+'}${amount.text}`}
        </Text>
      </View>
      {refused ? (
        <Button
          variant="text"
          label={t('queued.remove')}
          accessibilityLabel={`${t('queued.remove')}, ${row}`}
          onPress={() => {
            try {
              outbox?.removeDeposit(deposit.id);
            } catch {
              showNotSaved();
            }
          }}
          testID="queued-deposit-remove"
        />
      ) : null}
    </View>
  );
}

function DepositRow({
  deposit,
  today,
}: {
  deposit: GoalDeposit;
  today: ReturnType<typeof istToday>;
}) {
  const { t } = useTranslation(GOALS);
  const { colors } = useTheme();
  const dates = useDateLabels();
  const labels = useGoalLabels();
  const added = deposit.amountPaise >= 0;
  const amount = labels.both((f) => f(Math.abs(deposit.amountPaise)));
  const date = dates.day(localDate(deposit.depositDate), today);
  const label = t(added ? 'detail.added' : 'detail.takenOut');
  const reflow = useReflow();
  return (
    <View
      accessible
      accessibilityLabel={t('detail.rowA11y', {
        label,
        amount: amount.a11y,
        date: dates.spoken.day(localDate(deposit.depositDate), today),
      })}
      style={[styles.row, reflow.row, { borderBottomColor: colors['border.subtle'] }]}
      testID={`deposit-${deposit.id}`}
    >
      <View style={reflow.main}>
        <Text variant="body">{label}</Text>
        <Text variant="subhead" color="text.2">
          {date}
        </Text>
      </View>
      {/* copy-style §8: lists show "+₹1,000" and "−₹250" (U+2212). */}
      <Text variant="headline" style={styles.tabular}>
        {`${added ? '+' : '−'}${amount.text}`}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  flex: { flex: 1 },
  section: { gap: 12 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tabular: { fontVariant: ['tabular-nums'] },
  queued: { borderBottomWidth: StyleSheet.hairlineWidth },
  queuedRow: { minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: 8 },
  waiting: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  row: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
});
