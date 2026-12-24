/**
 * P-StmtReview, "Check what we found" (PRD §6.15; screens.md §5): one switch per found item —
 * salary and salary day, each bill, today's balance (or "What's your balance today?" when the
 * statement is older than 7 days), and "Also add this cycle's spends" (off; likely duplicates
 * unticked). Apply sends only what's on, sets the tracker up when there's none, and opens P-Spends
 * with a toast. The plan isn't changed. Needs internet.
 */
import { amountToWords, formatInr, paise, type LocalDate } from '@paisaroll/engine';
import {
  Loaded,
  Button,
  ConfirmSheet,
  Screen,
  SkeletonBlock,
  Text,
  TextField,
  haptic,
  showToast,
  StatusText,
} from '@paisaroll/ui';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { ApiError, unwrap } from '@/core/api';
import { useOutbox } from '@/core/outbox';
import { useOnline } from '@/core/network/useOnline';
import { useSession } from '@/core/session/SessionProvider';
import {
  NETWORK_ERROR,
  errorShownOf,
  useErrorShown,
  type ErrorShown,
} from '@/core/telemetry/screens';
import { SwitchRow } from '@/features/bills/ui/SwitchRow';
import { HOME } from '@/features/home/strings';
import { useTrackerSummary } from '@/features/spends/data/hooks';
import { useSavedSalary } from '@/features/spends/data/salary';
import { istToday } from '@/features/spends/model/dates';
import { SPENDS } from '@/features/spends/strings';

import { forgetPreview, previewOf, type StatementPreview } from './data/preview';
import {
  applyBody,
  balanceIsRecent,
  initialReview,
  type ReviewContext,
  type ReviewState,
} from './model/review';
import { STATEMENTS } from './strings';

type MonthKey = `m${1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12}`;

export function StmtReviewScreen({ now = Date.now }: { now?: () => number }) {
  const { t } = useTranslation(STATEMENTS);
  const { id } = useLocalSearchParams<{ id: string }>();
  const preview = previewOf(id);
  const outbox = useOutbox();
  const { state: tracker, refresh: refreshTracker } = useTrackerSummary(outbox);
  const { state: salary, refresh: refreshSalary } = useSavedSalary();

  const ready =
    (tracker.kind === 'ready' || tracker.kind === 'notSetUp') &&
    (salary.kind === 'ready' || salary.kind === 'error' || salary.kind === 'signedOut');
  /** What it checks against didn't load: nothing can be applied yet. */
  const failed =
    tracker.kind === 'offline' || salary.kind === 'offline'
      ? 'offline'
      : tracker.kind === 'error'
        ? 'error'
        : null;
  useErrorShown(
    preview && failed ? (tracker.kind === 'error' ? tracker.failure : NETWORK_ERROR) : null,
  );
  const ctx: ReviewContext = {
    savedSalaryPaise: salary.kind === 'ready' ? salary.data : null,
    trackerSetUp: tracker.kind === 'ready',
    today: istToday(now()) as LocalDate,
  };

  return (
    <Screen edges={['top', 'left', 'right', 'bottom']}>
      <View style={styles.header}>
        <Text variant="title2" accessibilityRole="header" style={styles.flex}>
          {t('review.title')}
        </Text>
        <Button variant="text" label={t('back')} onPress={() => router.back()} />
      </View>
      <Loaded skeleton={preview && !ready && !failed ? <SkeletonBlock height={160} /> : null}>
        {!preview ? (
          <View style={styles.body}>
            <Text variant="body">{t('gone')}</Text>
            <Button label={t('upload.title')} onPress={() => router.replace('/statement/upload')} />
          </View>
        ) : failed ? (
          <View style={styles.body}>
            <StatusText text={t(failed)} />
            <Button
              variant="secondary"
              label={t('retry')}
              onPress={() => {
                refreshTracker();
                refreshSalary();
              }}
            />
          </View>
        ) : (
          <Review preview={preview} ctx={ctx} />
        )}
      </Loaded>
    </Screen>
  );
}

function Review({ preview, ctx }: { preview: StatementPreview; ctx: ReviewContext }) {
  const { t } = useTranslation(STATEMENTS);
  const { t: ts } = useTranslation(SPENDS);
  const { t: th } = useTranslation(HOME);
  const { api } = useSession();
  /** Turning on a different salary is a salary change: asked first (PRD §6.15, §6.19 AC6). */
  const [confirmSalary, setConfirmSalary] = useState(false);
  const [state, setState] = useState<ReviewState>(() => initialReview(preview, ctx));
  const [problem, setProblem] = useState<string | null>(null);
  const [failure, setFailure] = useState<ErrorShown | null>(null);
  useErrorShown(problem ? failure : null);
  const [busy, setBusy] = useState(false);
  const online = useOnline();
  const { found } = preview;
  const inr = (p: number) => formatInr(paise(p));
  const words = (p: number) => amountToWords(paise(p));
  const set = (patch: Partial<ReviewState>) => setState((s) => ({ ...s, ...patch }));
  const recent = balanceIsRecent(preview, ctx.today);
  const date = (d: string, months: 'months' | 'monthsFull' = 'months') =>
    ts('date.dayMonth', {
      day: +d.slice(8, 10),
      month: ts(`date.${months}.${`m${+d.slice(5, 7)}` as MonthKey}`),
    });

  async function apply() {
    const result = applyBody(preview, state, ctx);
    if ('problem' in result) {
      setProblem(t('review.setupNeeds'));
      setFailure(null);
      haptic('error');
      return;
    }
    setBusy(true);
    setProblem(null);
    try {
      await unwrap(
        api.POST('/statements/{id}/apply', {
          params: { path: { id: preview.statementId } },
          body: result.body,
        }),
      );
      forgetPreview(preview.statementId);
      haptic('spendSaved');
      showToast(ctx.trackerSetUp ? t('review.applied') : t('review.setUp'));
      router.replace('/spends');
    } catch (e) {
      haptic('error');
      setFailure(errorShownOf(e));
      setProblem(
        e instanceof ApiError && e.message
          ? e.message
          : e instanceof ApiError && (e.code === 'network' || e.code === 'timeout')
            ? t('offline')
            : t('error'),
      );
    } finally {
      setBusy(false);
    }
  }

  const salaryDiffers =
    found.salary !== null &&
    ctx.savedSalaryPaise !== null &&
    ctx.savedSalaryPaise !== found.salary.amountPaise;

  return (
    <View style={styles.body}>
      <Text variant="body" color="text.2">
        {t('review.intro')}
      </Text>
      {found.salary ? (
        <View>
          <SwitchRow
            label={t('review.salary', {
              amount: inr(found.salary.amountPaise),
              day: found.salary.dayOfMonth,
            })}
            value={state.salaryOn}
            onChange={(salaryOn) =>
              salaryOn && salaryDiffers ? setConfirmSalary(true) : set({ salaryOn })
            }
            testID="review-salary"
          />
          {salaryDiffers ? (
            <Text variant="footnote" color="text.2">
              {t('review.savedSalary', { amount: inr(ctx.savedSalaryPaise!) })}
            </Text>
          ) : null}
        </View>
      ) : null}
      {found.bills.map((b) => (
        <SwitchRow
          key={b.key}
          label={t('review.bill', { name: b.name, amount: inr(b.amountPaise), day: b.dayOfMonth })}
          value={state.bills[b.key] ?? false}
          onChange={(on) => set({ bills: { ...state.bills, [b.key]: on } })}
        />
      ))}
      {recent && found.closingBalance ? (
        <SwitchRow
          label={t('review.balance', { amount: inr(found.closingBalance.amountPaise) })}
          value={state.balanceOn}
          onChange={(balanceOn) => set({ balanceOn })}
        />
      ) : (
        <TextField
          label={t('review.balanceAsk')}
          prefix="₹"
          value={state.balanceText}
          onChangeText={(text) => {
            const digits = text.replace(/\D/g, '').slice(0, 10);
            set({ balanceText: digits ? formatInr(paise(Number(digits) * 100)).slice(1) : '' });
          }}
          keyboardType="number-pad"
          inputMode="numeric"
          accessibilityHint={
            state.balanceText
              ? words(Number(state.balanceText.replace(/\D/g, '')) * 100)
              : undefined
          }
          testID="review-balance"
        />
      )}
      {preview.thisCycleDebits.length > 0 ? (
        <SwitchRow
          label={t('review.spends')}
          value={state.spendsOn}
          onChange={(spendsOn) => set({ spendsOn })}
        />
      ) : null}
      {state.spendsOn
        ? preview.thisCycleDebits.map((d, i) => (
            <View key={`${d.date}-${i}`}>
              <SwitchRow
                label={t('review.spend', {
                  note: d.description,
                  amount: inr(d.amountPaise),
                  date: date(d.date),
                })}
                a11yLabel={t('review.spend', {
                  note: d.description,
                  amount: words(d.amountPaise),
                  date: date(d.date, 'monthsFull'),
                })}
                value={state.spends[i] ?? false}
                onChange={(on) => set({ spends: state.spends.map((v, j) => (j === i ? on : v)) })}
              />
              {d.likelyDuplicate ? (
                <Text variant="footnote" color="text.2">
                  {t('review.duplicate')}
                </Text>
              ) : null}
            </View>
          ))
        : null}
      {problem ? <StatusText tone="error" text={problem} /> : null}
      <Button
        label={t('review.apply')}
        onPress={apply}
        disabled={busy || !online}
        testID="review-apply"
      />
      {online ? null : (
        <StatusText variant="footnote" color="text.3" text={t('upload.needsInternet')} />
      )}
      <ConfirmSheet
        visible={confirmSalary}
        title={th('salaryEdit.confirmTitle')}
        body={th('salaryEdit.confirmBody')}
        cancelLabel={th('salaryEdit.keep')}
        confirmLabel={th('salaryEdit.change')}
        onCancel={() => setConfirmSalary(false)}
        onConfirm={() => {
          setConfirmSalary(false);
          set({ salaryOn: true });
        }}
        testID="review-salary-confirm"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  body: { gap: 16, paddingTop: 16, paddingBottom: 24 },
  flex: { flex: 1 },
});
