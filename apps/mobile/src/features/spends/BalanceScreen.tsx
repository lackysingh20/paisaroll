/**
 * P-Balance (PRD §6.10): "Money in your bank today", ₹0–₹50,00,000. Saving resets the balance base
 * and clears the outdated state. Needs internet (offline-sync §1): offline, the input is kept and
 * the screen says so.
 */
import {
  AmountInput,
  Button,
  Screen,
  Text,
  haptic,
  showToast,
  StatusText,
  type FieldRef,
} from '@paisaroll/ui';
import { router } from 'expo-router';
import { useState, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useOnline } from '@/core/network/useOnline';
import { ApiError, unwrap } from '@/core/api';
import { useSession } from '@/core/session/SessionProvider';
import { track } from '@/core/telemetry/analytics';
import { errorShownOf, useErrorShown, type ErrorShown } from '@/core/telemetry/screens';

import { useOutbox } from '@/core/outbox';
import { onPhoneClock, type TrackerSummary } from './model/summary';
import { SPENDS } from './strings';

/** ₹50,00,000 (PRD §6.3, §6.10). */
export const MAX_BALANCE_PAISE = 500_000_000;

export function BalanceScreen() {
  const { t } = useTranslation(SPENDS);
  const { api } = useSession();
  const outbox = useOutbox();
  const [amount, setAmount] = useState<number | null>(null);
  const [submitted, setSubmitted] = useState(false);
  // The first field in error gets focus (accessibility.md §3.4).
  const amountField = useRef<FieldRef>(null);
  const [problem, setProblem] = useState<'offline' | 'error' | null>(null);
  const [failure, setFailure] = useState<ErrorShown | null>(null);
  useErrorShown(problem ? failure : null);
  const [saving, setSaving] = useState(false);
  const online = useOnline();

  const invalid = amount === null ? 'required' : amount > MAX_BALANCE_PAISE ? 'tooLarge' : null;

  async function save() {
    if (saving || !online) return; // Enter in the box isn't stopped by a disabled button
    setSubmitted(true);
    if (invalid || amount === null) {
      amountField.current?.focus();
      haptic('error');
      return;
    }
    setSaving(true);
    setProblem(null);
    try {
      const wasOutdated = !!outbox?.snapshot<TrackerSummary>('tracker')?.value.outdated;
      const askedAt = Date.now();
      const summary = await unwrap(api.PUT('/tracker/balance', { body: { amountPaise: amount } }));
      track('balance_updated', { was_outdated: wasOutdated, source: 'manual' });
      outbox?.saveSnapshot('tracker', onPhoneClock(summary, askedAt));
      haptic('spendSaved');
      showToast(t('balance.saved'));
      router.back();
    } catch (e) {
      setProblem(e instanceof ApiError && e.code !== 'network' ? 'error' : 'offline');
      setFailure(errorShownOf(e));
      haptic('error');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Screen edges={['top', 'left', 'right', 'bottom']}>
      <View style={styles.header}>
        <Text variant="title2" accessibilityRole="header" style={styles.flex}>
          {t('balance.title')}
        </Text>
        <Button variant="text" label={t('balance.close')} onPress={() => router.back()} />
      </View>
      <AmountInput
        ref={amountField}
        label={t('balance.label')}
        helper={t('balance.helper')}
        value={amount}
        onChange={setAmount}
        a11yLabel={(label, words) => `${label}, ${words}`}
        error={
          submitted && invalid
            ? t(invalid === 'required' ? 'balance.required' : 'balance.tooLarge')
            : null
        }
        onSubmitEditing={save}
        autoFocus
        testID="balance-amount"
      />
      {problem ? (
        <StatusText
          tone="error"
          text={t(problem === 'offline' ? 'balance.offline' : 'balance.error')}
          testID="balance-error"
        />
      ) : null}
      <Button
        label={t('balance.save')}
        onPress={save}
        disabled={saving || !online}
        testID="balance-save"
      />
      {online ? null : (
        <StatusText variant="footnote" color="text.3" text={t('balance.needsInternet')} />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  flex: { flex: 1 },
});
