/**
 * P-Plan (PRD §4.6; screens.md `/plan`): "Your monthly plan" with the cycle and Provisional chip, the
 * five plan bars as on the reveal (Essentials → the quiz's buckets, Investing → DIS-3), the Monthly
 * Roll card for this cycle, the deficit banner, Update your plan, and DIS-1/DIS-2. Skip path: Find
 * your money level. Before tracker setup the bars come from the assessment and the Roll card is a
 * setup prompt (PROPOSED). Amounts are read as words.
 */
import { radii } from '@paisaroll/design-tokens';
import {
  amountToWords,
  closeRoll,
  formatInr,
  localDate,
  paise,
  type Paise,
} from '@paisaroll/engine';
import {
  Loaded,
  Button,
  Card,
  Screen,
  SkeletonBlock,
  Text,
  Disclaimer,
  Icon,
  ProvisionalChip,
  useTheme,
  Pressable,
  StatusText,
} from '@paisaroll/ui';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { HOME } from '@/features/home/strings';
import { planRows } from '@/features/reveal/model/copy';
import { REVEAL } from '@/features/reveal/strings';
import { AmountRow, PlanBreakdown } from '@/features/reveal/ui/PlanBreakdown';
import { useOutbox } from '@/core/outbox';
import { track } from '@/core/telemetry';
import { useErrorShown, useShownEvent } from '@/core/telemetry/screens';
import { useRemote, type RemoteCache, type RemoteState } from '@/features/spends/data/remote';
import { istToday } from '@/features/spends/model/dates';
import { useDateLabels } from '@/features/spends/ui/labels';

import { fromApi, planFromApi } from './assessment';
import { HowCalcFromSaved } from './HowCalcFromSaved';
import { remoteErrorShown } from './error-shown';
import { loadPlan, type MonthlyPlan, type PlanData } from './plan-data';

export function PlanScreen({ now = Date.now }: { now?: () => number }) {
  const outbox = useOutbox();
  // The last plan, for offline reads (offline-sync §1). In an object: before the quiz it is null,
  // which a snapshot can't hold.
  const cache = useMemo<RemoteCache<PlanData | null> | undefined>(
    () =>
      outbox
        ? {
            read: () => outbox.snapshot<{ data: PlanData | null }>('plan')?.value.data,
            save: (plan) => outbox.saveSnapshot('plan', { data: plan }),
          }
        : undefined,
    [outbox],
  );
  const { state, refresh } = useRemote('plan:current', loadPlan, cache);
  useErrorShown(remoteErrorShown(state));
  const shown = state.kind === 'ready' ? state.data : null;
  useShownEvent(
    'plan_viewed',
    shown
      ? {
          provisional: (shown.plan ?? shown.assessment).provisional,
          deficit: (shown.plan?.planned ?? shown.assessment.plan).deficitPaise > 0,
        }
      : null,
  );

  return (
    <Loaded
      fill
      skeleton={
        state.kind === 'loading' || state.kind === 'signedOut' ? (
          <Screen>
            <SkeletonBlock height={320} />
          </Screen>
        ) : null
      }
    >
      <Plan state={state} refresh={refresh} now={now} />
    </Loaded>
  );
}

function Plan({
  state,
  refresh,
  now,
}: {
  state: RemoteState<PlanData | null>;
  refresh: () => void;
  now: () => number;
}) {
  const { t } = useTranslation(HOME);
  const { t: tr } = useTranslation(REVEAL);
  const labels = useDateLabels();
  const [howCalc, setHowCalc] = useState(false);
  if (state.kind !== 'ready')
    return (
      <Screen>
        <StatusText text={t('plan.loadError')} testID="plan-load-error" />
        <Button variant="secondary" label={t('setup.retry')} onPress={refresh} />
      </Screen>
    );

  const title = (
    <Text variant="title1" accessibilityRole="header">
      {tr('plan.title')}
    </Text>
  );

  if (!state.data)
    return (
      <Screen testID="plan">
        {title}
        <Text variant="body">{t('plan.empty')}</Text>
        <Button label={t('home.findLevel')} onPress={() => router.push('/quiz')} />
        <Disclaimer text={tr('disclaimers.general')} />
      </Screen>
    );

  const { assessment, plan, answers } = state.data;
  const base = fromApi(assessment);
  const result = plan ? { ...base, plan: planFromApi(plan.planned) } : base;
  const provisional = plan ? plan.provisional : assessment.provisional;
  const rows = planRows(tr, result);
  const cycle = (words: typeof labels.cycle) =>
    plan ? words(localDate(plan.cycle.start), localDate(plan.cycle.end), istToday(now())) : '';

  return (
    <Screen testID="plan">
      <View style={styles.section}>
        {title}
        {state.offline ? <StatusText color="text.2" text={t('plan.offline')} /> : null}
        {plan ? (
          <Text
            variant="body"
            color="text.2"
            accessibilityLabel={t('plan.cycle', { range: cycle(labels.spoken.cycle) })}
            testID="plan-cycle"
          >
            {t('plan.cycle', { range: cycle(labels.cycle) })}
          </Text>
        ) : null}
        {provisional ? (
          <ProvisionalChip
            label={tr('identity.provisional')}
            hint={tr('identity.provisionalHint')}
            onPress={() => router.push('/plan/inputs?open=unknown')}
            testID="plan-provisional"
          />
        ) : null}
      </View>

      {result.plan.deficit > 0 ? (
        <Card variant="outlined" testID="plan-deficit">
          <Text variant="body" accessibilityLiveRegion="polite">
            {t('plan.deficit')}
          </Text>
        </Card>
      ) : null}

      {rows ? (
        <PlanBreakdown rows={rows} wipe={false} answers={answers} />
      ) : (
        <Text variant="body">{tr('plan.noSalary')}</Text>
      )}

      {plan ? (
        <RollCard roll={plan.roll} closed={plan.status === 'closed'} cap={result.plan.rollCap} />
      ) : (
        <Card variant="outlined" testID="plan-no-tracker">
          <Text variant="body">{t('plan.noTracker')}</Text>
          <Button
            variant="secondary"
            label={t('plan.setUp')}
            onPress={() => router.push('/setup')}
          />
        </Card>
      )}

      <Button
        testID="plan-update"
        label={t('plan.update')}
        onPress={() => router.push('/plan/inputs')}
      />
      <Button
        variant="text"
        label={tr('actions.howCalc')}
        onPress={() => {
          track('how_calculated_opened', { from: 'plan' });
          setHowCalc(true);
        }}
        testID="plan-how"
      />
      {provisional ? <Disclaimer text={tr('disclaimers.provisional')} /> : null}
      <Disclaimer text={tr('disclaimers.estimates')} testID="plan-dis-2" />
      <Disclaimer text={tr('disclaimers.general')} testID="plan-dis-1" />
      {howCalc ? (
        <HowCalcFromSaved
          assessment={assessment}
          answers={answers}
          onClose={() => setHowCalc(false)}
        />
      ) : null}
    </Screen>
  );
}

/**
 * The Monthly Roll as one bar, used and left (interaction-pass PL2): the amounts print under it and
 * "At the start" and "Added this month" are one tap down. Screen readers hear all four on the
 * closed card. PROPOSED: the "₹500 used" / "₹3,000 left" wording.
 */
function RollCard({
  roll,
  closed,
  cap,
}: {
  roll: MonthlyPlan['roll'];
  closed: boolean;
  cap: Paise;
}) {
  const { t } = useTranslation(HOME);
  const { colors } = useTheme();
  const [open, setOpen] = useState(false);
  const opening = paise(roll.openingPaise);
  const contribution = paise(roll.contributionPaise);
  const spent = paise(roll.spentPaise);
  const left =
    closed && roll.closingPaise !== null
      ? paise(roll.closingPaise)
      : closeRoll({ opening, contribution, spend: spent }).closing;
  const full = cap > 0 && opening + contribution >= cap;
  const whole = opening + contribution;
  const leftLabel = t(closed ? 'plan.closing' : 'plan.leftNow');
  const spoken = (label: string, amount: Paise) =>
    t('plan.rowA11y', { label, amount: amountToWords(amount) });
  return (
    <Card variant="outlined" testID="plan-roll-card">
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={[
          t('plan.rollTitle'),
          spoken(t('plan.opening'), opening),
          spoken(t('plan.added'), contribution),
          spoken(t('plan.used'), spent),
          spoken(leftLabel, left),
        ].join('. ')}
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen(!open)}
        style={styles.rollHeader}
        testID="plan-roll-toggle"
      >
        <Text variant="headline" style={styles.flex}>
          {t('plan.rollTitle')}
        </Text>
        <View style={{ transform: [{ rotate: open ? '-90deg' : '90deg' }] }}>
          <Icon name="chevron_right" size={20} color="text.3" />
        </View>
      </Pressable>
      <View style={[styles.track, { backgroundColor: colors.tint }]}>
        <View
          testID="plan-roll-fill"
          style={[
            styles.fill,
            {
              width: `${whole > 0 ? (Math.min(spent, whole) / whole) * 100 : 0}%`,
              backgroundColor: colors.primary,
            },
          ]}
        />
      </View>
      <View style={styles.rollAmounts}>
        <Text
          variant="callout"
          accessibilityLabel={spoken(t('plan.used'), spent)}
          testID="plan-roll-used"
        >
          {t('plan.rollUsed', { amount: formatInr(spent) })}
        </Text>
        <Text
          variant="callout"
          accessibilityLabel={spoken(leftLabel, left)}
          testID="plan-roll-left"
        >
          {t(closed ? 'plan.rollCarried' : 'plan.rollLeft', { amount: formatInr(left) })}
        </Text>
      </View>
      {open ? (
        <>
          <AmountRow label={t('plan.opening')} amount={opening} testID="plan-roll-opening" />
          <AmountRow label={t('plan.added')} amount={contribution} testID="plan-roll-added" />
        </>
      ) : null}
      <Text variant="body" color="text.2">
        {t('plan.rollBody')}
      </Text>
      {full ? (
        <Text variant="body" testID="plan-roll-full">
          {t('plan.rollFull')}
        </Text>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  section: { gap: 8 },
  flex: { flex: 1 },
  rollHeader: { flexDirection: 'row', alignItems: 'center', minHeight: 48 },
  track: { height: 8, borderRadius: radii.pill, overflow: 'hidden', marginVertical: 8 },
  fill: { height: '100%', borderRadius: radii.pill },
  rollAmounts: { flexDirection: 'row', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 },
});
