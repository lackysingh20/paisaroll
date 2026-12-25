/**
 * P-Setup, edit mode (PRD §6.3 last row; screens.md `/you/salary`): salary and salary date only; the
 * balance is edited in P-Balance. A salary change asks first ("Your level updates now…"); a new
 * salary date applies from the next cycle, and the current cycle keeps its end date.
 */
import {
  Loaded,
  Button,
  ChipGroup,
  Screen,
  SkeletonBlock,
  StatusText,
  Text,
  haptic,
  ConfirmSheet,
  AmountInput,
  type FieldRef,
} from '@paisaroll/ui';
import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { ApiError, unwrap } from '@/core/api';
import { useOnline } from '@/core/network/useOnline';
import { useSession } from '@/core/session/SessionProvider';
import {
  NETWORK_ERROR,
  errorShownOf,
  useErrorShown,
  type ErrorShown,
} from '@/core/telemetry/screens';
import { useForgetPlanCopy } from '@/features/bridge/plan-data';
import { useRemote, type RemoteState } from '@/features/spends/data/remote';

import { isOffline } from './model/save-plan';
import { ordinal, salaryEdit } from './model/setup';
import { HOME } from './strings';

const DAYS = Array.from({ length: 31 }, (_, i) => String(i + 1));

interface Saved {
  /** Paise, or null when the quiz has no known salary. */
  salary: number | null;
  /** The day in force now, and the one waiting for the next cycle. */
  salaryDay: number;
  nextSalaryDay: number | null;
}

export function SalaryEditScreen() {
  const { state, refresh } = useRemote('salary-edit', async (api): Promise<Saved> => {
    const tracker = await unwrap(api.GET('/tracker/profile'));
    let salary: number | null = null;
    try {
      const p = await unwrap(api.GET('/profile/financial'));
      if (p.answers.salary.status === 'known') salary = p.answers.salary.value;
    } catch (e) {
      if (!(e instanceof ApiError && e.code === 'quiz_not_taken')) throw e;
    }
    return { salary, salaryDay: tracker.salaryDay, nextSalaryDay: tracker.nextSalaryDay };
  });

  return (
    <Loaded
      fill
      skeleton={
        state.kind === 'loading' || state.kind === 'signedOut' ? (
          <Screen>
            <SkeletonBlock height={200} />
          </Screen>
        ) : null
      }
    >
      <Edit state={state} refresh={refresh} />
    </Loaded>
  );
}

function Edit({ state, refresh }: { state: RemoteState<Saved>; refresh: () => void }) {
  const { t } = useTranslation(HOME);
  if (state.kind !== 'ready')
    return (
      <Screen>
        <StatusText text={t('setup.loadError')} />
        <Button variant="secondary" label={t('setup.retry')} onPress={refresh} />
      </Screen>
    );
  return <Form saved={state.data} />;
}

function Form({ saved }: { saved: Saved }) {
  const { t } = useTranslation(HOME);
  const { api } = useSession();
  const [salary, setSalary] = useState(saved.salary);
  const [day, setDay] = useState(saved.nextSalaryDay ?? saved.salaryDay);
  const salaryField = useRef<FieldRef>(null);
  const forgetPlanCopy = useForgetPlanCopy();
  const [picking, setPicking] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [problem, setProblem] = useState<'offline' | 'error' | null>(null);
  const [failure, setFailure] = useState<ErrorShown | null>(null);
  useErrorShown(problem ? failure : null);
  const [saving, setSaving] = useState(false);
  const online = useOnline();

  const edit = salaryEdit(saved.salary, salary);
  const dayChanged = day !== (saved.nextSalaryDay ?? saved.salaryDay);

  function onSave() {
    setSubmitted(true);
    if (edit.error) {
      salaryField.current?.focus();
      haptic('error');
      return;
    }
    if (!edit.changed && !dayChanged) return router.back();
    if (edit.changed) setConfirming(true);
    else void send();
  }

  async function send() {
    setConfirming(false);
    setSaving(true);
    setProblem(null);
    try {
      await unwrap(
        api.PUT('/tracker/profile', {
          body: { salaryDay: day, ...(edit.changed ? { salaryPaise: salary! } : {}) },
        }),
      );
      forgetPlanCopy();
      haptic('spendSaved');
      router.back();
    } catch (e) {
      setFailure(isOffline(e) ? NETWORK_ERROR : errorShownOf(e));
      setProblem(isOffline(e) ? 'offline' : 'error');
      haptic('error');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Screen scroll>
      <Text variant="title2" accessibilityRole="header">
        {t('salaryEdit.title')}
      </Text>
      <AmountInput
        ref={salaryField}
        label={t('setup.salaryLabel')}
        value={salary}
        onChange={setSalary}
        a11yLabel={(label, words) => `${label}, ${words}`}
        error={submitted && edit.error ? t(`setup.${edit.error}`) : null}
        testID="salary-edit-salary"
      />
      <View style={styles.row} testID="salary-edit-day-row">
        <View style={styles.flex}>
          <Text variant="subhead" color="text.2">
            {t('setup.dayLabel')}
          </Text>
          <Text variant="body" testID="salary-edit-day">
            {day === 31 ? t('setup.dayLast') : t('setup.dayValue', { day: ordinal(day) })}
          </Text>
        </View>
        <Button
          variant="text"
          label={t('setup.dayChange')}
          accessibilityLabel={t('setup.dayChangeA11y')}
          accessibilityState={{ expanded: picking }}
          onPress={() => setPicking((p) => !p)}
          testID="salary-edit-day-change"
        />
      </View>
      {picking ? (
        <ChipGroup
          label={t('setup.dayPicker')}
          options={DAYS.map((d) => ({ value: d, label: d }))}
          value={String(day)}
          onChange={(d) => {
            setDay(Number(d));
            setPicking(false);
          }}
        />
      ) : null}
      {day !== saved.salaryDay ? (
        <Text variant="footnote" color="text.2" testID="salary-edit-from-next">
          {t('salaryEdit.dayFromNext')}
        </Text>
      ) : null}

      {problem ? (
        <StatusText
          tone="error"
          text={t(problem === 'offline' ? 'salaryEdit.offline' : 'setup.error')}
          testID="salary-edit-error"
        />
      ) : null}
      <Button
        label={t('salaryEdit.save')}
        onPress={onSave}
        disabled={saving || !online}
        testID="salary-edit-save"
      />
      {online ? null : (
        <StatusText variant="footnote" color="text.3" text={t('setup.needsInternet')} />
      )}
      <ConfirmSheet
        visible={confirming && online}
        title={t('salaryEdit.confirmTitle')}
        body={t('salaryEdit.confirmBody')}
        cancelLabel={t('salaryEdit.keep')}
        confirmLabel={t('salaryEdit.change')}
        onCancel={() => setConfirming(false)}
        onConfirm={() => void send()}
        testID="salary-edit-confirm"
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  flex: { flexGrow: 1, flexShrink: 1 },
});
