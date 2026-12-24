/**
 * P-GoalEdit (PRD §7.4): new, edit and suggested. Tiles, a name for "Something else", the target
 * (₹500–₹50,00,000), by when (3 / 6 / 12 months, 6 by default) and the "Save every month" card.
 * Suggested mode is the emergency fund: target from the next milestone, monthly from the plan's
 * Emergency line, by when from the engine ETA (read-only). On the skip path there is no assessment:
 * the server sets one month's salary and there is no milestone line (journeys J2 step 4). Saving
 * needs internet.
 */
import {
  dailyTarget,
  IDENTITIES,
  localDate,
  paise,
  type IdentityKey,
  type LocalDate,
} from '@paisaroll/engine';
import {
  Loaded,
  AmountText,
  Button,
  Card,
  ChipGroup,
  Screen,
  SkeletonBlock,
  Text,
  TextField,
  haptic,
  AmountInput,
  showToast,
  StatusText,
  type ChipGroupRef,
  type FieldRef,
} from '@paisaroll/ui';
import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { ArtObject } from '@/features/art/ArtObject';
import { emptyArt } from '@/features/art/sources';
import { ApiError, unwrap, type components } from '@/core/api';
import { useOnline } from '@/core/network/useOnline';
import { useSession } from '@/core/session/SessionProvider';
import { errorShownOf, useErrorShown, type ErrorShown } from '@/core/telemetry/screens';
import { useShownEvent } from '@/core/telemetry/screens';
import { track } from '@/core/telemetry';
import { errorCode, useRemote, type RemoteState } from '@/features/spends/data/remote';
import { istToday } from '@/features/spends/model/dates';

import { remoteErrorShown, useGoals } from './data/goals';
import {
  addMonths,
  BY_WHEN_MONTHS,
  DEFAULT_BY_WHEN,
  goalPlan,
  nameError,
  targetError,
  type CustomTile,
  type Goal,
  type GoalTile,
} from './model/goals';
import { clearOnboardingGoal, isOnboardingGoal } from './model/onboarding-goal';
import { GOALS } from './strings';
import { useGoalLabels } from './ui/labels';
import { SuggestionChip } from './ui/SuggestionChip';

type Assessment = components['schemas']['Assessment'];
const EF_CAPS = ['ef1', 'ef3', 'ef6'];
/** PRD §7.4 tile order; the emergency fund is offered only while it doesn't exist. */
const TILE_ORDER: readonly GoalTile[] = [
  'new_phone',
  'trip',
  'emergency_fund',
  'bike',
  'wedding',
  'education',
  'other',
];

export interface GoalEditScreenProps {
  /** Edit this custom goal. */
  id?: string;
  /** Open on the suggested emergency fund. */
  suggested?: boolean;
  /** A new goal with this tile selected (P-Goals' tiles). */
  tile?: CustomTile;
  now?: () => number;
}

export function GoalEditScreen({ id, suggested, tile, now = Date.now }: GoalEditScreenProps) {
  const { t } = useTranslation(GOALS);
  const { state, refresh } = useGoals();
  const goals = state.kind === 'ready' ? state.data : [];
  const existing = id ? goals.find((g) => g.id === id) : undefined;
  useErrorShown(id ? remoteErrorShown(state) : null);

  return (
    <Screen edges={['top', 'left', 'right', 'bottom']}>
      <View style={styles.header}>
        <Text variant="title2" accessibilityRole="header" style={styles.flex}>
          {t(id ? 'edit.editTitle' : 'edit.newTitle')}
        </Text>
        <Button variant="text" label={t('close')} onPress={() => router.back()} />
      </View>
      <Loaded
        skeleton={
          id && !existing && state.kind === 'loading' ? <SkeletonBlock height={200} /> : null
        }
      >
        {id && !existing && (state.kind === 'offline' || state.kind === 'error') ? (
          <View style={styles.section}>
            <StatusText text={t(state.kind === 'offline' ? 'offlineNoCopy' : 'error')} />
            <Button variant="secondary" label={t('retry')} onPress={refresh} />
          </View>
        ) : id && !existing ? (
          <Text variant="body">{t('detail.notFound')}</Text>
        ) : (
          <Form
            key={existing?.id ?? 'new'}
            existing={existing}
            hasEmergency={goals.some((g) => g.kind === 'emergency')}
            suggested={suggested === true}
            startTile={tile ?? null}
            now={now}
          />
        )}
      </Loaded>
    </Screen>
  );
}

function Form({
  existing,
  hasEmergency,
  suggested,
  startTile,
  now,
}: {
  existing?: Goal;
  hasEmergency: boolean;
  suggested: boolean;
  startTile: CustomTile | null;
  now: () => number;
}) {
  const { t } = useTranslation(GOALS);
  const labels = useGoalLabels();
  const { api } = useSession();
  const today = istToday(now());
  const [tile, setTile] = useState<GoalTile | null>(
    existing?.tile ?? (suggested ? 'emergency_fund' : startTile),
  );
  const [name, setName] = useState(existing?.tile === 'other' ? existing.name : '');
  const [target, setTarget] = useState<number | null>(existing?.targetPaise ?? null);
  const [byWhen, setByWhen] = useState<string>(existing ? 'keep' : String(DEFAULT_BY_WHEN));
  const [submitted, setSubmitted] = useState(false);
  // The first field in error gets focus (accessibility.md §3.4).
  const nameField = useRef<FieldRef>(null);
  const targetField = useRef<FieldRef>(null);
  const tileField = useRef<ChipGroupRef>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [failure, setFailure] = useState<ErrorShown | null>(null);
  useErrorShown(problem ? failure : null);
  const [saving, setSaving] = useState(false);
  const [onboarding] = useState(isOnboardingGoal);
  useEffect(clearOnboardingGoal, []);

  const online = useOnline();

  const emergency = tile === 'emergency_fund';
  const by: LocalDate =
    byWhen === 'keep' && existing?.targetDate
      ? localDate(existing.targetDate)
      : addMonths(today, +byWhen);
  const errors = {
    tile: tile === null,
    name: tile === 'other' ? nameError(name) : null,
    target: targetError(target),
  };
  const plan =
    target !== null && errors.target === null
      ? goalPlan({ target, saved: existing?.savedPaise ?? 0, today, by })
      : null;

  const tiles = (existing ? [existing.tile] : TILE_ORDER).filter(
    (k) => k !== 'emergency_fund' || !hasEmergency || existing?.tile === k,
  );
  const byOptions = [
    ...(existing?.targetDate
      ? [
          {
            value: 'keep',
            label: t('edit.keepDate', { date: labels.month(existing.targetDate, today) }),
            a11yLabel: t('edit.keepDate', { date: labels.fullMonth(existing.targetDate, today) }),
          },
        ]
      : []),
    ...BY_WHEN_MONTHS.map((m) => ({ value: String(m), label: t('edit.months', { count: m }) })),
  ];

  function fail(e: unknown) {
    const code = errorCode(e);
    setFailure(errorShownOf(e));
    setProblem(
      code === 'network'
        ? t('edit.offline')
        : e instanceof ApiError && e.message
          ? e.message
          : t('error'),
    );
    haptic('error');
  }

  async function save() {
    setSubmitted(true);
    if (errors.tile || errors.name || errors.target || target === null || tile === null) {
      (errors.tile ? tileField : errors.name ? nameField : targetField).current?.focus();
      haptic('error');
      return;
    }
    setSaving(true);
    setProblem(null);
    try {
      if (existing) {
        const patch: components['schemas']['UpdateGoalRequest'] = {};
        const newName = tile === 'other' ? name.trim() : existing.name;
        if (newName !== existing.name) patch.name = newName;
        if (target !== existing.targetPaise) patch.targetPaise = target;
        if (by !== existing.targetDate) patch.targetDate = by;
        await unwrap(
          api.PATCH('/goals/{id}', { params: { path: { id: existing.id } }, body: patch }),
        );
        track('goal_edited', {
          target_lowered: target < existing.targetPaise,
          date_changed: by !== existing.targetDate,
        });
        haptic('spendSaved');
        showToast(t('edit.updated'));
        router.back();
      } else {
        const custom = tile as CustomTile;
        const goal = await unwrap(
          api.POST('/goals', {
            body: {
              kind: 'custom',
              tile: custom,
              name: custom === 'other' ? name.trim() : t(`tiles.${custom}`),
              targetPaise: target,
              targetDate: by,
            },
          }),
        );
        created(goal);
      }
    } catch (e) {
      fail(e);
    } finally {
      setSaving(false);
    }
  }

  function created(goal: Goal) {
    haptic('spendSaved');
    showToast(t('edit.created'));
    if (onboarding) router.dismissTo('/');
    else router.replace(`/goals/${goal.id}`);
  }

  async function startEmergency() {
    setSaving(true);
    setProblem(null);
    try {
      created(await unwrap(api.POST('/goals', { body: { kind: 'emergency' } })));
    } catch (e) {
      fail(e);
    } finally {
      setSaving(false);
    }
  }

  return (
    <View style={styles.section}>
      {tiles.length > 1 ? (
        <View style={styles.question}>
          <Text variant="subhead">{t('edit.tiles')}</Text>
          <ChipGroup<GoalTile>
            ref={tileField}
            label={t('edit.tiles')}
            options={tiles.map((k) => ({ value: k, label: t(`tiles.${k}`) }))}
            value={tile}
            onChange={setTile}
            testID="goal-tile"
          />
        </View>
      ) : null}
      {submitted && errors.tile ? (
        <StatusText tone="error" variant="footnote" text={t('edit.tileRequired')} />
      ) : null}
      {emergency ? (
        <Suggested onStart={startEmergency} saving={saving} />
      ) : (
        <>
          {tile === 'other' ? (
            <TextField
              ref={nameField}
              label={t('edit.name')}
              helper={t('edit.nameHelper')}
              value={name}
              onChangeText={setName}
              maxLength={40}
              error={
                submitted && errors.name
                  ? t(errors.name === 'required' ? 'edit.nameRequired' : 'edit.nameLength')
                  : undefined
              }
              testID="goal-name"
            />
          ) : null}
          <AmountInput
            ref={targetField}
            label={t('edit.target')}
            value={target}
            onChange={setTarget}
            a11yLabel={(_, words) => t('edit.targetA11y', { amount: words })}
            error={
              submitted && errors.target
                ? t(
                    errors.target === 'required'
                      ? 'edit.targetRequired'
                      : errors.target === 'tooSmall'
                        ? 'edit.targetTooSmall'
                        : 'edit.targetTooLarge',
                  )
                : null
            }
            testID="goal-target"
          />
          <View style={styles.question}>
            <Text variant="subhead">{t('edit.byWhen')}</Text>
            <ChipGroup<string>
              label={t('edit.byWhen')}
              options={byOptions}
              value={byWhen}
              onChange={setByWhen}
              testID="goal-by"
            />
          </View>
          {plan ? <SaveEvery monthly={plan.monthly} daily={plan.daily} /> : null}
          {problem ? <StatusText tone="error" text={problem} /> : null}
          <Button
            testID="goal-save"
            label={t(existing ? 'edit.save' : 'edit.start')}
            onPress={save}
            disabled={saving || !online}
          />
          {online ? null : (
            <StatusText variant="footnote" color="text.3" text={t('needsInternet')} />
          )}
        </>
      )}
      {emergency && problem ? <StatusText tone="error" text={problem} /> : null}
    </View>
  );
}

function SaveEvery({ monthly, daily }: { monthly: number; daily: number }) {
  const { t } = useTranslation(GOALS);
  const labels = useGoalLabels();
  const perDay = labels.both((f) => t('edit.perDay', { amount: f(daily) }));
  return (
    <Card variant="outlined" style={styles.card}>
      <Text variant="subhead">{t('edit.saveEvery')}</Text>
      <AmountText paise={paise(monthly)} variant="amountL" />
      <Text variant="body" color="text.2" accessibilityLabel={perDay.a11y} style={styles.tabular}>
        {perDay.text}
      </Text>
    </Card>
  );
}

/** The assessment behind the suggested emergency fund; null on the skip path (404 quiz_not_taken). */
export function useSuggestedAssessment() {
  return useRemote<Assessment | null>('assessment:suggested', async (api) => {
    try {
      return await unwrap(api.GET('/assessment'));
    } catch (e) {
      if (e instanceof ApiError && e.code === 'quiz_not_taken') return null;
      throw e;
    }
  });
}

const efAction = (a: Assessment) =>
  a.next.actions.find((x) => EF_CAPS.includes(x.cap) && !x.confirm);

/** "Reach ₹50,000 → The Strategist" (PRD §7.4 suggested mode), or null without such a milestone. */
export function reachLine(
  t: ReturnType<typeof useTranslation<typeof GOALS>>['t'],
  labels: ReturnType<typeof useGoalLabels>,
  a: Assessment,
): { text: string; a11y: string } | null {
  const action = efAction(a);
  const identity = a.next.next as IdentityKey | null;
  if (!action || !identity) return null;
  const target = action.amountPaise ?? a.plan.emergencyTargetPaise;
  const name = IDENTITIES[identity].name;
  return {
    text: labels.both((f) => t('edit.reach', { amount: f(target), identity: name })).text,
    a11y: t('edit.reachA11y', { amount: labels.both((f) => f(target)).a11y, identity: name }),
  };
}

/** The suggested emergency fund (PRD §7.4 suggested mode; plan §4 stage 4). */
function Suggested({ onStart, saving }: { onStart: () => void; saving: boolean }) {
  const { state, refresh } = useSuggestedAssessment();
  useErrorShown(remoteErrorShown(state));
  useShownEvent(
    'goal_suggestion_shown',
    state.kind === 'ready' ? { goal_type: 'emergency_fund' } : null,
  );
  return (
    <Loaded skeleton={state.kind === 'loading' ? <SkeletonBlock height={160} /> : null}>
      <Suggestion state={state} refresh={refresh} onStart={onStart} saving={saving} />
    </Loaded>
  );
}

function Suggestion({
  state,
  refresh,
  onStart,
  saving,
}: {
  state: RemoteState<Assessment | null>;
  refresh: () => void;
  onStart: () => void;
  saving: boolean;
}) {
  const { t } = useTranslation(GOALS);
  const labels = useGoalLabels();
  if (state.kind === 'loading') return null;
  if (state.kind === 'offline' || state.kind === 'error' || state.kind === 'signedOut') {
    return (
      <View style={styles.section}>
        <ArtObject source={state.kind === 'offline' ? emptyArt.offline : emptyArt.error} />
        <StatusText
          text={
            state.kind === 'error' && state.message
              ? state.message
              : t(state.kind === 'offline' ? 'edit.offline' : 'error')
          }
        />
        <Button variant="secondary" label={t('retry')} onPress={refresh} />
      </View>
    );
  }
  const a = state.data;
  if (!a) {
    return (
      <View style={styles.section}>
        <Text variant="headline">{t('edit.oneMonth')}</Text>
        <SuggestedButtons onStart={onStart} saving={saving} />
      </View>
    );
  }
  const eta = efAction(a)?.etaMonths ?? null;
  const reach = reachLine(t, labels, a);
  const monthly = a.plan.emergencyPaise;
  return (
    <View style={styles.section}>
      {reach ? (
        <Text variant="headline" accessibilityLabel={reach.a11y} style={styles.tabular}>
          {reach.text}
        </Text>
      ) : null}
      {a.provisional ? <SuggestionChip testID="goal-suggested-provisional" /> : null}
      {monthly > 0 ? <SaveEvery monthly={monthly} daily={dailyTarget(paise(monthly))} /> : null}
      {eta !== null ? (
        <View style={styles.gap}>
          <Text variant="subhead">{t('edit.byWhen')}</Text>
          <Text variant="body">{t('edit.eta', { count: eta })}</Text>
        </View>
      ) : null}
      <SuggestedButtons onStart={onStart} saving={saving} />
    </View>
  );
}

function SuggestedButtons({ onStart, saving }: { onStart: () => void; saving: boolean }) {
  const { t } = useTranslation(GOALS);
  const online = useOnline();
  return (
    <>
      <Button
        testID="goal-suggested-start"
        label={t('edit.start')}
        onPress={onStart}
        disabled={saving || !online}
      />
      {online ? null : <StatusText variant="footnote" color="text.3" text={t('needsInternet')} />}
      <Button
        testID="goal-suggested-later"
        variant="text"
        label={t('edit.later')}
        // After sign-up there is nothing to go back to: Home.
        onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
      />
    </>
  );
}

const styles = StyleSheet.create({
  question: { gap: 8 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  flex: { flex: 1 },
  section: { gap: 16 },
  gap: { gap: 4 },
  card: { gap: 4 },
  tabular: { fontVariant: ['tabular-nums'] },
});
