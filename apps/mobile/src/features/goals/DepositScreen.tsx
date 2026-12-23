/**
 * P-Deposit (PRD §7.5): add money (₹1 upwards) or take money out (up to the saved amount, neutral
 * words, R5), dated today by default within the current cycle. A deposit that can't reach the server
 * goes to the outbox (conflict-log 103); taking money out offline keeps the input and says so. A retry of the same action reuses its idempotency key and the time it was first
 * saved, so the server can tell a late deposit (conflict-log 95). A crossed milestone shows the
 * milestone sheet, without the success haptic (conflict-log 66).
 */
import {
  addDays,
  amountToWords,
  formatInr,
  localDate,
  paise,
  type LocalDate,
} from '@paisaroll/engine';
import {
  ActionChip,
  Loaded,
  Button,
  Screen,
  SkeletonBlock,
  Text,
  haptic,
  BottomSheet,
  useSheetExit,
  AmountInput,
  showToast,
} from '@paisaroll/ui';
import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { ApiError, unwrap, type components } from '@/core/api';
import { useSession } from '@/core/session/SessionProvider';
import { errorShownOf, useErrorShown, type ErrorShown } from '@/core/telemetry/screens';
import { useOutbox } from '@/core/outbox';
import { errorCode, newIdempotencyKey } from '@/features/spends/data/remote';
import { istToday } from '@/features/spends/model/dates';
import type { TrackerSummary } from '@/features/spends/model/summary';
import { DateField } from '@/features/spends/ui/DateField';

import { useGoalDeposits, useGoals, useQueuedDeposits } from './data/goals';
import { depositError, withdrawalError, type Goal } from './model/goals';
import { GOALS } from './strings';

type Direction = components['schemas']['CreateDepositRequest']['direction'];
type Saved = { milestone: number; coins: number; name: string };

export interface DepositScreenProps {
  id: string;
  mode: Direction;
  now?: () => number;
}

export function DepositScreen({ id, mode, now = Date.now }: DepositScreenProps) {
  const { t } = useTranslation(GOALS);
  const { state } = useGoals();
  const goal = state.kind === 'ready' ? state.data.find((g) => g.id === id) : undefined;
  return (
    <Screen edges={['top', 'left', 'right', 'bottom']}>
      <View style={styles.header}>
        <Text variant="title2" accessibilityRole="header" style={styles.flex}>
          {t(mode === 'withdrawal' ? 'deposit.takeTitle' : 'deposit.addTitle')}
        </Text>
        <Button variant="text" label={t('close')} onPress={() => router.back()} />
      </View>
      <Loaded skeleton={!goal && state.kind === 'loading' ? <SkeletonBlock height={120} /> : null}>
        {goal ? (
          <Form goal={goal} mode={mode} now={now} />
        ) : (
          <Text variant="body">
            {t(state.kind === 'offline' ? 'deposit.offlineAdd' : 'detail.notFound')}
          </Text>
        )}
      </Loaded>
    </Screen>
  );
}

/** Today back to the current cycle's start, newest first; today alone without a cycle. */
function cycleDates(today: LocalDate, start: string | undefined): LocalDate[] {
  const out: LocalDate[] = [today];
  if (!start) return out;
  for (let d = addDays(today, -1); d >= localDate(start); d = addDays(d, -1)) out.push(d);
  return out;
}

function Form({ goal, mode, now }: { goal: Goal; mode: Direction; now: () => number }) {
  const { t } = useTranslation(GOALS);
  const { api } = useSession();
  const outbox = useOutbox();
  const today = istToday(now());
  const cycleStart = outbox?.snapshot<TrackerSummary>('tracker')?.value.cycle.start;
  const dates = cycleDates(today, cycleStart);
  const [amount, setAmount] = useState<number | null>(null);
  const [date, setDate] = useState<LocalDate>(today);
  const [submitted, setSubmitted] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [failure, setFailure] = useState<ErrorShown | null>(null);
  useErrorShown(problem ? failure : null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState<Saved | null>(null);
  const attempt = useRef<{ key: string; body: string; recordedAt: string } | null>(null);

  const take = mode === 'withdrawal';
  const error = take ? withdrawalError(amount, goal.savedPaise) : depositError(amount);
  const savedAmount = formatInr(paise(goal.savedPaise));

  async function save() {
    setSubmitted(true);
    if (error || amount === null) {
      haptic('error');
      return;
    }
    const body = { direction: 'deposit' as Direction, amountPaise: amount, depositDate: date };
    const json = JSON.stringify(body);
    // Same action, same key: a retry after a lost reply can't add the money twice.
    if (attempt.current?.body !== json)
      attempt.current = {
        key: newIdempotencyKey(),
        body: json,
        recordedAt: new Date(now()).toISOString(),
      };
    const { key, recordedAt } = attempt.current;
    setSaving(true);
    setProblem(null);
    try {
      const res = await unwrap(
        api.POST('/goals/{id}/deposits', {
          params: { path: { id: goal.id }, header: { 'idempotency-key': key } },
          // Only a deposit can be a background one (api.md rule 8).
          body: take ? body : { ...body, recordedAt, clientTime: new Date(now()).toISOString() },
        }),
      );
      // The deposit save is a light confirm; milestones get no success haptic (conflict-log 66).
      haptic('spendSaved');
      const crossed = Math.max(0, ...res.milestonesCrossed);
      if (crossed > 0) {
        setSaved({ milestone: crossed, coins: res.coinsAwarded, name: res.goal.name });
        return;
      }
      const shown = formatInr(paise(amount));
      const spoken = amountToWords(paise(amount));
      if (take)
        showToast(
          t('deposit.takenOut', { amount: shown }),
          t('deposit.takenOut', { amount: spoken }),
        );
      else
        showToast(
          t('deposit.added', { amount: shown, name: goal.name }),
          t('deposit.added', { amount: spoken, name: goal.name }),
        );
      router.back();
    } catch (e) {
      const code = errorCode(e);
      if (code === 'network' && !take && outbox) {
        // The same key: if the server did get it, the outbox's try can't add the money twice.
        outbox.queueDeposit({
          id: key,
          goalId: goal.id,
          amountPaise: amount,
          depositDate: date,
          recordedAt: Date.parse(recordedAt),
        });
        haptic('spendSaved');
        showToast(t('deposit.savedOffline'));
        router.back();
        return;
      }
      setFailure(errorShownOf(e));
      setProblem(
        code === 'network'
          ? t(take ? 'deposit.offlineTake' : 'deposit.offlineAdd')
          : e instanceof ApiError && e.message
            ? e.message
            : t('error'),
      );
      haptic('error');
    } finally {
      setSaving(false);
    }
  }

  return (
    <View style={styles.section}>
      <AmountInput
        label={t('deposit.amount')}
        helper={take ? t('deposit.takeHelper', { amount: savedAmount }) : undefined}
        value={amount}
        onChange={setAmount}
        a11yLabel={(_, words) => t('deposit.amountA11y', { amount: words })}
        error={
          submitted && error
            ? error === 'tooLarge'
              ? t('deposit.tooLarge', { amount: savedAmount })
              : t(error === 'required' ? 'deposit.required' : 'deposit.tooSmall')
            : null
        }
        autoFocus
        testID="deposit-amount"
      />
      {take ? null : <OneTapAmounts goal={goal} onPick={setAmount} />}
      <DateField value={date} options={dates} today={today} onChange={setDate} />
      {problem ? (
        <Text variant="body" color="error" accessibilityLiveRegion="polite">
          {problem}
        </Text>
      ) : null}
      <Button testID="deposit-save" label={t('deposit.save')} onPress={save} disabled={saving} />
      <MilestoneSheet saved={saved} onClosed={() => router.back()} />
    </View>
  );
}

/**
 * This month's pace and the last deposit, one tap each (interaction-pass.md GD2). Only the user's own
 * two numbers, never a larger one; the box stays empty until one is tapped. A tap saves nothing.
 */
function OneTapAmounts({ goal, onPick }: { goal: Goal; onPick: (paise: number) => void }) {
  const { t } = useTranslation(GOALS);
  const { state } = useGoalDeposits(goal.id);
  // A deposit waiting on this phone is newer than any on the server.
  const waiting = useQueuedDeposits().findLast(
    (d) => d.goalId === goal.id && d.syncState === 'pending',
  );
  const last =
    waiting ?? (state.kind === 'ready' ? state.data.find((d) => d.amountPaise > 0) : undefined);
  const monthly = goal.monthlyTargetPaise;
  const chips = [
    ...(monthly > 0 ? [{ key: 'monthly', amount: monthly } as const] : []),
    ...(last && last.amountPaise !== monthly
      ? [{ key: 'again', amount: last.amountPaise } as const]
      : []),
  ];
  if (chips.length === 0) return null;
  return (
    <View style={styles.chips}>
      {chips.map(({ key, amount }) => (
        <ActionChip
          key={key}
          label={t(`deposit.${key}`, { amount: formatInr(paise(amount)) })}
          accessibilityLabel={t(`deposit.${key}A11y`, { amount: amountToWords(paise(amount)) })}
          onPress={() => onPick(amount)}
          testID={`deposit-chip-${key}`}
        />
      ))}
    </View>
  );
}

/** The in-app celebration (PRD §7.6 rule 8): a sheet, no success haptic. */
function MilestoneSheet({ saved, onClosed }: { saved: Saved | null; onClosed: () => void }) {
  const { t } = useTranslation(GOALS);
  const exit = useSheetExit();
  const close = () => exit.leave(onClosed);
  return (
    <BottomSheet
      visible={saved !== null && exit.visible}
      onClose={close}
      onClosed={exit.onClosed}
      testID="milestone-sheet"
    >
      {saved ? (
        <>
          <Text variant="title2" accessibilityRole="header">
            {saved.milestone >= 100
              ? t('milestone.didIt')
              : t('milestone.done', { percent: saved.milestone })}
          </Text>
          <Text variant="body">{saved.name}</Text>
          {saved.coins > 0 ? (
            <Text variant="headline" color="primary">
              {t('milestone.coins', { count: saved.coins })}
            </Text>
          ) : null}
        </>
      ) : null}
      <Button testID="milestone-ok" label={t('milestone.ok')} onPress={close} />
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  flex: { flex: 1 },
  section: { gap: 16 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
