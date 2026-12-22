/**
 * P-Plan (PRD §4.6; screens.md `/plan`): "Your monthly plan" with the cycle and Provisional chip, the
 * five plan bars as on the reveal (Essentials → the quiz's buckets, Investing → DIS-3), the Monthly
 * Roll card for this cycle, the deficit banner, Update your plan, and DIS-1/DIS-2. Skip path: Find
 * your money level. Before tracker setup the bars come from the assessment and the Roll card is a
 * setup prompt (PROPOSED). Amounts are read as words.
 */
import { closeRoll, localDate, paise, type Paise } from '@paisaroll/engine';
import {
  Loaded,
  Button,
  Card,
  Screen,
  SkeletonBlock,
  Text,
  Disclaimer,
  ProvisionalChip,
} from '@paisaroll/ui';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { HOME } from '@/features/home/strings';
import { planRows } from '@/features/reveal/model/copy';
import { REVEAL } from '@/features/reveal/strings';
import { AmountRow, PlanBreakdown } from '@/features/reveal/ui/PlanBreakdown';
import { useErrorShown } from '@/core/telemetry/screens';
import { useRemote, type RemoteState } from '@/features/spends/data/remote';
import { istToday } from '@/features/spends/model/dates';
import { useDateLabels } from '@/features/spends/ui/labels';

import { fromApi, planFromApi } from './assessment';
import { remoteErrorShown } from './error-shown';
import { loadPlan, type MonthlyPlan, type PlanData } from './plan-data';

export function PlanScreen({ now = Date.now }: { now?: () => number }) {
  const { state, refresh } = useRemote('plan:current', loadPlan);
  useErrorShown(remoteErrorShown(state));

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
  if (state.kind !== 'ready')
    return (
      <Screen>
        <Text variant="body" accessibilityLiveRegion="polite" testID="plan-load-error">
          {t('plan.loadError')}
        </Text>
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

  return (
    <Screen testID="plan">
      <View style={styles.section}>
        {title}
        {plan ? (
          <Text variant="body" color="text.2" testID="plan-cycle">
            {t('plan.cycle', {
              range: labels.cycle(
                localDate(plan.cycle.start),
                localDate(plan.cycle.end),
                istToday(now()),
              ),
            })}
          </Text>
        ) : null}
        {provisional ? (
          <ProvisionalChip label={tr('identity.provisional')} testID="plan-provisional" />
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
      {provisional ? <Disclaimer text={tr('disclaimers.provisional')} /> : null}
      <Disclaimer text={tr('disclaimers.estimates')} testID="plan-dis-2" />
      <Disclaimer text={tr('disclaimers.general')} testID="plan-dis-1" />
    </Screen>
  );
}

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
  const opening = paise(roll.openingPaise);
  const contribution = paise(roll.contributionPaise);
  const spent = paise(roll.spentPaise);
  const left =
    closed && roll.closingPaise !== null
      ? paise(roll.closingPaise)
      : closeRoll({ opening, contribution, spend: spent }).closing;
  const full = cap > 0 && opening + contribution >= cap;
  return (
    <Card variant="outlined" testID="plan-roll-card">
      <Text variant="headline" accessibilityRole="header">
        {t('plan.rollTitle')}
      </Text>
      <AmountRow label={t('plan.opening')} amount={opening} testID="plan-roll-opening" />
      <AmountRow label={t('plan.added')} amount={contribution} testID="plan-roll-added" />
      <AmountRow label={t('plan.used')} amount={spent} testID="plan-roll-used" />
      <AmountRow
        label={t(closed ? 'plan.closing' : 'plan.leftNow')}
        amount={left}
        testID="plan-roll-left"
      />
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
});
