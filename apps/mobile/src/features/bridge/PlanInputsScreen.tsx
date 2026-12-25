/**
 * P-PlanInputs (PRD §4.7; screens.md `/plan/inputs`): the five quiz steps, each with a one-line
 * summary of the saved answers ("Not sure" steps show an Add chip). A row opens that step pre-filled.
 * Save (online only, sync §1) re-runs the assessment and shows "Here's what changed" (identity, plan
 * lines, milestone) → P-Plan, or P-LevelUp when the level rose (never for a level-down, §4.9).
 */
import { amountToWords, formatInr, IDENTITIES, IDENTITY_KEYS, paise } from '@paisaroll/engine';
import {
  Loaded,
  Button,
  Screen,
  SkeletonBlock,
  Text,
  useTheme,
  BottomSheet,
  haptic,
  useSheetExit,
  Pressable,
  StatusText,
} from '@paisaroll/ui';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useOnline } from '@/core/network/useOnline';
import { ApiError, unwrap } from '@/core/api';
import { useSession } from '@/core/session/SessionProvider';
import {
  NETWORK_ERROR,
  errorShownOf,
  useErrorShown,
  type ErrorShown,
} from '@/core/telemetry/screens';
import { track } from '@/core/telemetry';
import { isOffline } from '@/features/home/model/save-plan';
import { HOME } from '@/features/home/strings';
import {
  fromEngineAnswers,
  spendSummary,
  toEngineAnswers,
  type AmountAnswer,
  type OtherCover,
  type QuizDraftAnswers,
  type QuizStep,
} from '@/features/quiz/model/answers';
import { QUIZ } from '@/features/quiz/strings';
import { milestoneLines, planRows } from '@/features/reveal/model/copy';
import { REVEAL } from '@/features/reveal/strings';

import { fromApi, loadAssessment, type ApiAssessment } from './assessment';
import { useForgetPlanCopy } from './plan-data';
import { hasNotSure, isChanged, planEdit, usePlanEdit, whatChanged } from './plan-edit';

const STEPS = [1, 2, 3, 4, 5] as const;
const TITLE_KEYS = {
  1: 'step1.title',
  2: 'step2.title',
  3: 'step3.title',
  4: 'step4.title',
  5: 'step5.title',
} as const;

type Load = 'loading' | 'ready' | 'error';
type SaveError = 'offline' | 'stale' | 'underAge' | 'other' | null;

export function PlanInputsScreen() {
  const { api } = useSession();
  const edit = usePlanEdit();
  const [load, setLoad] = useState<Load>('loading');
  const [attempt, setAttempt] = useState(0);
  const [failure, setFailure] = useState<ErrorShown | null>(null);
  useErrorShown(load === 'error' ? failure : null);

  // Seed the working copy from the saved answers; drop it when the list closes.
  useEffect(() => {
    let active = true;
    Promise.all([unwrap(api.GET('/profile/financial')), loadAssessment(api)])
      .then(([profile, before]) => {
        if (!active) return;
        if (!before) throw new Error('quiz_not_taken');
        planEdit.start({
          version: profile.version,
          saved: fromEngineAnswers(profile.answers as Parameters<typeof fromEngineAnswers>[0]),
          before,
        });
        setLoad('ready');
      })
      .catch((e: unknown) => {
        if (!active) return;
        setFailure(errorShownOf(e));
        setLoad('error');
      });
    return () => {
      active = false;
      planEdit.clear();
    };
  }, [api, attempt]);

  // `?step=4` (a next step's "Add my answer") opens that question once, with the list behind it.
  // `?open=unknown` (the Provisional chip, journeys J3 step 5) opens the first step, in quiz order,
  // with a "Not sure" answer (conflict-log 107 C2); the list stays behind it, each with its Add chip.
  const { step: asked, open } = useLocalSearchParams<{ step?: string; open?: string }>();
  const unknown =
    edit && open === 'unknown' ? STEPS.filter((n) => hasNotSure(n, edit.answers)) : [];
  const target = STEPS.find((n) => String(n) === asked) ?? unknown[0];
  const opened = useRef(false);
  const ready = load === 'ready' && edit !== null;
  useEffect(() => {
    if (!ready || !target || opened.current) return;
    opened.current = true;
    router.push(`/plan/inputs/${target}`);
  }, [ready, target]);

  return (
    <Loaded
      fill
      skeleton={
        load === 'loading' || (load === 'ready' && !edit) ? (
          <Screen>
            <SkeletonBlock height={320} />
          </Screen>
        ) : null
      }
    >
      <PlanInputs
        edit={load === 'error' ? null : edit}
        onRetry={() => {
          setLoad('loading');
          setAttempt((n) => n + 1);
        }}
      />
    </Loaded>
  );
}

function PlanInputs({
  edit,
  onRetry,
}: {
  /** Null when the saved answers couldn't be loaded. */
  edit: ReturnType<typeof usePlanEdit>;
  onRetry: () => void;
}) {
  const { t } = useTranslation(HOME);
  const { t: tq } = useTranslation(QUIZ);
  const { api } = useSession();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<SaveError>(null);
  const [failure, setFailure] = useState<ErrorShown | null>(null);
  useErrorShown(error ? failure : null);
  const forgetPlanCopy = useForgetPlanCopy();
  const [after, setAfter] = useState<ApiAssessment | null>(null);
  const online = useOnline();

  if (!edit)
    return (
      <Screen>
        <StatusText text={t('inputs.loadError')} testID="plan-inputs-load-error" />
        <Button variant="secondary" label={t('setup.retry')} onPress={onRetry} />
      </Screen>
    );

  const save = async () => {
    const answers = toEngineAnswers(edit.answers);
    if (!answers) return;
    setSaving(true);
    setError(null);
    try {
      const res = await unwrap(
        api.PUT('/profile/financial', {
          body: { answers, source: 'plan_inputs', baseVersion: edit.version },
        }),
      );
      forgetPlanCopy();
      track('plan_inputs_saved', whatChanged(edit));
      setAfter(res.assessment);
    } catch (e) {
      setFailure(isOffline(e) ? NETWORK_ERROR : errorShownOf(e));
      setError(
        isOffline(e)
          ? 'offline'
          : e instanceof ApiError && e.status === 409
            ? 'stale'
            : e instanceof ApiError && e.code === 'under_18'
              ? 'underAge'
              : 'other',
      );
      haptic('error');
    } finally {
      setSaving(false);
    }
  };

  const finish = () => {
    if (!after) return;
    const rose =
      IDENTITY_KEYS.indexOf(after.identity) > IDENTITY_KEYS.indexOf(edit.before.identity);
    setAfter(null);
    if (rose) router.replace({ pathname: '/level-up', params: { from: edit.before.identity } });
    else router.dismissTo('/plan');
  };

  const errorText = {
    offline: t('inputs.offline'),
    stale: t('inputs.stale'),
    underAge: tq('underAge.title'),
    other: t('inputs.saveError'),
  };

  return (
    <Screen testID="plan-inputs">
      <Text variant="title1" accessibilityRole="header">
        {t('inputs.title')}
      </Text>
      <Text variant="body" color="text.2">
        {t('inputs.intro')}
      </Text>
      <View style={styles.list}>
        {STEPS.map((step) => (
          <StepRow key={step} step={step} title={tq(TITLE_KEYS[step])} answers={edit.answers} />
        ))}
      </View>
      {error ? <StatusText text={errorText[error]} testID="plan-inputs-error" /> : null}
      <Button
        label={t('inputs.save')}
        disabled={!isChanged(edit) || saving || !online}
        onPress={save}
        testID="plan-inputs-save"
      />
      {online ? null : (
        <StatusText
          variant="footnote"
          color="text.3"
          text={t('inputs.needsInternet')}
          testID="plan-inputs-needs-internet"
        />
      )}
      {after ? <ChangedSheet before={edit.before} after={after} onDone={finish} /> : null}
    </Screen>
  );
}

function StepRow({
  step,
  title,
  answers,
}: {
  step: QuizStep;
  title: string;
  answers: QuizDraftAnswers;
}) {
  const { t } = useTranslation(HOME);
  const { colors } = useTheme();
  const summary = useSummary(step, answers);
  const add = hasNotSure(step, answers);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[title, summary.label, add ? t('inputs.addA11y') : null]
        .filter(Boolean)
        .join('. ')}
      accessibilityHint={t('inputs.openHint')}
      onPress={() => router.push(`/plan/inputs/${step}`)}
      style={({ pressed }) => [
        styles.row,
        {
          borderBottomColor: colors['border.subtle'],
          backgroundColor: pressed ? colors.tint : 'transparent',
        },
      ]}
      testID={`plan-inputs-step-${step}`}
    >
      <View style={styles.rowText}>
        <Text variant="headline">{title}</Text>
        <Text variant="body" color="text.2">
          {summary.text}
        </Text>
      </View>
      {add ? (
        <View style={[styles.chip, { backgroundColor: colors.tint }]}>
          <Text variant="footnote">{t('inputs.add')}</Text>
        </View>
      ) : null}
    </Pressable>
  );
}

/** The one-line summary of a step's answers, with amounts as ₹ on screen and words when read. */
function useSummary(step: QuizStep, d: QuizDraftAnswers): { text: string; label: string } {
  const { t } = useTranslation(HOME);
  const { t: tq } = useTranslation(QUIZ);
  const parts: { text: string; label: string }[] = [];
  const plain = (s: string) => parts.push({ text: s, label: s });
  const amount = (label: string, a: AmountAnswer | undefined) => {
    if (!a) return;
    if (a.kind === 'amount') {
      const p = paise(a.paise);
      parts.push({
        text: t('inputs.amount', { label, amount: formatInr(p) }),
        label: t('inputs.amount', { label, amount: amountToWords(p) }),
      });
    } else plain(t('inputs.amount', { label, amount: tq(a.kind === 'none' ? 'none' : 'notSure') }));
  };
  const cover = (label: string, c: OtherCover | undefined, na: string) => {
    if (!c) return;
    const value = { yes: tq('step3.yes'), no: tq('step3.no'), unknown: tq('notSure'), na }[c];
    plain(t('inputs.cover', { label, value }));
  };

  if (step === 1) {
    if (d.age)
      plain(
        d.age.kind === 'years'
          ? t('inputs.age', { years: d.age.years })
          : tq('step1.age.preferNot'),
      );
    if (d.city) plain(d.city.kind === 'city' ? d.city.name : tq('step1.city.other'));
    amount(t('inputs.salary'), d.salary);
  } else if (step === 2) {
    const { spent } = spendSummary(d);
    parts.push({
      text: t('inputs.spends', { amount: formatInr(spent) }),
      label: t('inputs.spends', { amount: amountToWords(spent) }),
    });
  } else if (step === 3) {
    cover(t('inputs.health'), d.selfHealth, tq('notSure'));
    cover(t('inputs.family'), d.familyHealth, tq('step3.familyHealth.na'));
    cover(t('inputs.term'), d.term, tq('step3.term.na'));
  } else if (step === 4) amount(tq('step4.label'), d.emergencyFund);
  else amount(tq('step5.label'), d.monthlyInvestments);

  const sep = t('inputs.sep');
  return {
    text: parts.map((p) => p.text).join(sep),
    label: parts.map((p) => p.label).join(sep),
  };
}

/** "Here's what changed" (PRD §4.7): identity, the plan lines that moved, and the milestone. */
function ChangedSheet({
  before,
  after,
  onDone,
}: {
  before: ApiAssessment;
  after: ApiAssessment;
  onDone: () => void;
}) {
  const { t } = useTranslation(HOME);
  const { t: tr } = useTranslation(REVEAL);
  const exit = useSheetExit();
  const close = () => exit.leave(onDone);
  const from = IDENTITY_KEYS.indexOf(before.identity);
  const to = IDENTITY_KEYS.indexOf(after.identity);
  const identity = IDENTITIES[after.identity].name;
  const result = fromApi(after);
  const oldRows = planRows(tr, fromApi(before));
  const newRows = planRows(tr, result) ?? [];
  const changed = newRows.filter((row) => {
    const old = oldRows?.find((r) => r.key === row.key);
    return !old || old.paise !== row.paise;
  });
  const milestone = milestoneLines(tr, result);
  return (
    <BottomSheet
      visible={exit.visible}
      onClose={close}
      onClosed={exit.onClosed}
      testID="plan-inputs-changed"
    >
      <Text variant="title3" accessibilityRole="header">
        {t('inputs.changedTitle')}
      </Text>
      <Text variant="headline" testID="plan-inputs-identity">
        {t(
          to > from
            ? 'inputs.identityUp'
            : to < from
              ? 'inputs.identityDown'
              : 'inputs.identitySame',
          {
            identity,
          },
        )}
      </Text>
      {changed.length ? (
        changed.map((row) => {
          const old = oldRows?.find((r) => r.key === row.key);
          const fromP = old?.paise ?? paise(0);
          return (
            <Text
              key={row.key}
              variant="body"
              accessibilityLabel={t('inputs.lineChangeA11y', {
                label: row.label,
                from: amountToWords(fromP),
                to: amountToWords(row.paise),
              })}
              testID={`plan-inputs-line-${row.key}`}
            >
              {t('inputs.lineChange', {
                label: row.label,
                from: formatInr(fromP),
                to: formatInr(row.paise),
              })}
            </Text>
          );
        })
      ) : (
        <Text variant="body">{t('inputs.noLineChange')}</Text>
      )}
      <Text variant="body" accessibilityLabel={milestone.line.label}>
        {milestone.line.text}
      </Text>
      {after.trigger === 'salary_changed' ? (
        <Text variant="body" color="text.2">
          {t('inputs.nextSalaryDay')}
        </Text>
      ) : null}
      <Button label={t('inputs.done')} onPress={onDone} testID="plan-inputs-done" />
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  list: { gap: 8 },
  row: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  rowText: { flex: 1, gap: 4 },
  chip: { paddingHorizontal: 12, paddingVertical: 4, borderRadius: 999 },
});
