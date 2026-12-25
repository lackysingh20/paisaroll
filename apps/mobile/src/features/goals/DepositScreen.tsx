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
  IDENTITY_KEYS,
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
  AmountInput,
  showToast,
  StatusText,
  type FieldRef,
} from '@paisaroll/ui';
import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { ApiError, unwrap, type components } from '@/core/api';
import { useOnline } from '@/core/network/useOnline';
import { useSession } from '@/core/session/SessionProvider';
import { errorShownOf, useErrorShown, type ErrorShown } from '@/core/telemetry/screens';
import { useOutbox } from '@/core/outbox';
import { errorCode, newIdempotencyKey } from '@/features/spends/data/remote';
import { istToday } from '@/features/spends/model/dates';
import type { TrackerSummary } from '@/features/spends/model/summary';
import { SPENDS } from '@/features/spends/strings';
import { DateField } from '@/features/spends/ui/DateField';

import { remoteErrorShown, useGoalDeposits, useGoals, useQueuedDeposits } from './data/goals';
import { depositError, withdrawalError, type Goal } from './model/goals';
import { GOALS } from './strings';
import { MilestoneSheet, type Saved } from './ui/MilestoneSheet';

type Direction = components['schemas']['CreateDepositRequest']['direction'];

export interface DepositScreenProps {
  id: string;
  mode: Direction;
  now?: () => number;
}

export function DepositScreen({ id, mode, now = Date.now }: DepositScreenProps) {
  const { t } = useTranslation(GOALS);
  const { state, refresh } = useGoals();
  const goal = state.kind === 'ready' ? state.data.find((g) => g.id === id) : undefined;
  useErrorShown(remoteErrorShown(state));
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
        ) : state.kind === 'error' ? (
          <View style={styles.section}>
            <StatusText text={t('error')} />
            <Button variant="secondary" label={t('retry')} onPress={refresh} />
          </View>
        ) : (
          <StatusText
            text={t(state.kind === 'offline' ? 'deposit.offlineAdd' : 'detail.notFound')}
          />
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
  const { t: ts } = useTranslation(SPENDS);
  const { api } = useSession();
  const outbox = useOutbox();
  const today = istToday(now());
  const cycleStart = outbox?.snapshot<TrackerSummary>('tracker')?.value.cycle.start;
  const dates = cycleDates(today, cycleStart);
  const [amount, setAmount] = useState<number | null>(null);
  const [date, setDate] = useState<LocalDate>(today);
  const [submitted, setSubmitted] = useState(false);
  // The first field in error gets focus (accessibility.md §3.4).
  const amountField = useRef<FieldRef>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [failure, setFailure] = useState<ErrorShown | null>(null);
  useErrorShown(problem ? failure : null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState<Saved | null>(null);
  /** The level before a deposit that raised it: P-LevelUp follows the toast or sheet (PRD §7.5). */
  const [roseFrom, setRoseFrom] = useState<string | null>(null);
  const leave = (from: string | null) =>
    from ? router.replace({ pathname: '/level-up', params: { from } }) : router.back();
  const attempt = useRef<{ key: string; body: string; recordedAt: string } | null>(null);

  const take = mode === 'withdrawal';
  /** A deposit can wait on the phone; taking money out can't (offline-sync §1). */
  const online = useOnline();
  const blocked = take && !online;
  const error = take ? withdrawalError(amount, goal.savedPaise) : depositError(amount);
  const savedAmount = formatInr(paise(goal.savedPaise));

  async function save() {
    setSubmitted(true);
    if (error || amount === null) {
      amountField.current?.focus();
      haptic('error');
      return;
    }
    const body = { direction: mode, amountPaise: amount, depositDate: date };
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
      const change = res.levelChange;
      const rose =
        change && IDENTITY_KEYS.indexOf(change.to) > IDENTITY_KEYS.indexOf(change.from)
          ? change.from
          : null;
      const crossed = Math.max(0, ...res.milestonesCrossed);
      if (crossed > 0) {
        setRoseFrom(rose);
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
      leave(rose);
    } catch (e) {
      const code = errorCode(e);
      if (code === 'network' && !take && outbox) {
        // The same key: if the server did get it, the outbox's try can't add the money twice.
        try {
          outbox.queueDeposit({
            id: key,
            goalId: goal.id,
            amountPaise: amount,
            depositDate: date,
            recordedAt: Date.parse(recordedAt),
          });
        } catch {
          // The phone's storage is full: the amount stays in the form.
          setFailure(errorShownOf(e));
          setProblem(ts('form.notSaved'));
          haptic('error');
          return;
        }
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
        ref={amountField}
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
      {problem ? <StatusText tone="error" text={problem} /> : null}
      <Button
        testID="deposit-save"
        label={t('deposit.save')}
        onPress={save}
        disabled={saving || blocked}
      />
      {blocked ? <StatusText variant="footnote" color="text.3" text={t('needsInternet')} /> : null}
      <MilestoneSheet saved={saved} onClosed={() => leave(roseFrom)} />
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

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  flex: { flex: 1 },
  section: { gap: 16 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
