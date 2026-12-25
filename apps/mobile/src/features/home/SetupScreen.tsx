/**
 * P-Setup, create mode (PRD §6.3; journeys J1 step 16): salary only when the quiz has none, the
 * salary date (default the 1st), and today's balance. Saving needs internet and earns the setup
 * coins on the server; then the suggested emergency-fund goal (J1 step 17; on the skip path, J2
 * step 4).
 */
import {
  Loaded,
  Button,
  Card,
  ChipGroup,
  Screen,
  SkeletonBlock,
  StatusText,
  Text,
  haptic,
  AmountInput,
  type FieldRef,
} from '@paisaroll/ui';
import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useOnline } from '@/core/network/useOnline';
import { ApiError, unwrap } from '@/core/api';
import { useSession } from '@/core/session/SessionProvider';
import {
  NETWORK_ERROR,
  errorShownOf,
  useErrorShown,
  useShownEvent,
  type ErrorShown,
} from '@/core/telemetry/screens';
import { useForgetPlanCopy } from '@/features/bridge/plan-data';
import { suggestOnboardingGoal } from '@/features/goals/model/onboarding-goal';
import { useRemote } from '@/features/spends/data/remote';

import { markPromptDue } from './model/prompts';
import { isOffline } from './model/save-plan';
import { DEFAULT_SALARY_DAY, ordinal, setupErrors } from './model/setup';
import { HOME } from './strings';

const DAYS = Array.from({ length: 31 }, (_, i) => String(i + 1));

/** Whether the quiz has a known salary (none on the skip path). */
function useSavedAnswers() {
  return useRemote('setup:profile', async (api) => {
    try {
      const p = await unwrap(api.GET('/profile/financial'));
      return { salaryKnown: p.answers.salary.status === 'known' };
    } catch (e) {
      if (e instanceof ApiError && e.code === 'quiz_not_taken') return { salaryKnown: false };
      throw e;
    }
  });
}

export function SetupScreen() {
  const { state, refresh } = useSavedAnswers();
  useShownEvent(
    'tracker_setup_started',
    state.kind === 'ready' ? { salary_needed: !state.data.salaryKnown } : null,
  );
  return (
    <Loaded
      fill
      skeleton={
        state.kind === 'loading' || state.kind === 'signedOut' ? (
          <Screen>
            <SkeletonBlock height={240} />
          </Screen>
        ) : null
      }
    >
      <Setup state={state} refresh={refresh} />
    </Loaded>
  );
}

function Setup({ state, refresh }: Omit<ReturnType<typeof useSavedAnswers>, 'set'>) {
  const { t } = useTranslation(HOME);
  const { api, userId } = useSession();
  const [salary, setSalary] = useState<number | null>(null);
  const [day, setDay] = useState(DEFAULT_SALARY_DAY);
  const salaryField = useRef<FieldRef>(null);
  const balanceField = useRef<FieldRef>(null);
  const forgetPlanCopy = useForgetPlanCopy();
  const [picking, setPicking] = useState(false);
  const [balance, setBalance] = useState<number | null>(null);
  const [submitted, setSubmitted] = useState(false);
  const [problem, setProblem] = useState<'offline' | 'error' | null>(null);
  const [failure, setFailure] = useState<ErrorShown | null>(null);
  useErrorShown(problem ? failure : null);
  const [saving, setSaving] = useState(false);
  const online = useOnline();

  if (state.kind !== 'ready')
    return (
      <Screen>
        <StatusText text={t('setup.loadError')} />
        <Button variant="secondary" label={t('setup.retry')} onPress={refresh} />
      </Screen>
    );

  const { salaryKnown } = state.data;
  const askSalary = !salaryKnown;
  const errors = setupErrors({ askSalary, salary, balance });

  async function save() {
    if (saving || !online) return; // Enter in the box isn't stopped by a disabled button
    setSubmitted(true);
    if (errors.salary || errors.balance) {
      (errors.salary ? salaryField : balanceField).current?.focus();
      haptic('error');
      return;
    }
    setSaving(true);
    setProblem(null);
    try {
      await unwrap(
        api.PUT('/tracker/profile', {
          body: {
            salaryDay: day,
            balancePaise: balance!,
            ...(askSalary ? { salaryPaise: salary! } : {}),
          },
        }),
      );
      forgetPlanCopy();
      haptic('spendSaved');
      if (userId) {
        markPromptDue(userId, 'analyticsCard');
        markPromptDue(userId, 'firstSpend');
      }
      suggestOnboardingGoal();
      router.replace('/goals/new?suggested=emergency');
    } catch (e) {
      setFailure(isOffline(e) ? NETWORK_ERROR : errorShownOf(e));
      setProblem(isOffline(e) ? 'offline' : 'error');
      haptic('error');
    } finally {
      setSaving(false);
    }
  }

  const dayText = day === 31 ? t('setup.dayLast') : t('setup.dayValue', { day: ordinal(day) });

  return (
    <Screen scroll edges={['top', 'left', 'right', 'bottom']}>
      <Text variant="title2" accessibilityRole="header">
        {t('setup.title')}
      </Text>
      {askSalary ? (
        <AmountInput
          ref={salaryField}
          label={t('setup.salaryLabel')}
          value={salary}
          onChange={setSalary}
          a11yLabel={(label, words) => `${label}, ${words}`}
          error={submitted && errors.salary ? t(`setup.${errors.salary}`) : null}
          testID="setup-salary"
        />
      ) : null}

      <View style={styles.row} testID="setup-day-row">
        <View style={styles.flex}>
          <Text variant="subhead" color="text.2">
            {t('setup.dayLabel')}
          </Text>
          <Text variant="body" testID="setup-day">
            {day === DEFAULT_SALARY_DAY ? `${dayText} · ${t('setup.dayDefault')}` : dayText}
          </Text>
        </View>
        <Button
          variant="text"
          label={t('setup.dayChange')}
          accessibilityLabel={t('setup.dayChangeA11y')}
          accessibilityState={{ expanded: picking }}
          onPress={() => setPicking((p) => !p)}
          testID="setup-day-change"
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

      <AmountInput
        ref={balanceField}
        label={t('setup.balanceLabel')}
        helper={t('setup.balanceHelper')}
        value={balance}
        onChange={setBalance}
        a11yLabel={(label, words) => `${label}, ${words}`}
        error={submitted && errors.balance ? t(`setup.${errors.balance}`) : null}
        onSubmitEditing={save}
        testID="setup-balance"
      />

      <Card>
        <Text variant="body">{t('setup.info')}</Text>
      </Card>
      <Button
        variant="text"
        label={t('setup.statement')}
        onPress={() => router.push('/statement/upload?from=setup')}
        testID="setup-statement"
      />

      {problem ? (
        <StatusText
          tone="error"
          text={t(problem === 'offline' ? 'setup.offline' : 'setup.error')}
          testID="setup-error"
        />
      ) : null}
      <Button
        label={t('setup.next')}
        onPress={save}
        disabled={saving || !online}
        testID="setup-save"
      />
      {online ? null : (
        <StatusText variant="footnote" color="text.3" text={t('setup.needsInternet')} />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  flex: { flexGrow: 1, flexShrink: 1 },
});
