/**
 * P-Level, the bridge detail (PRD §4.8; screens.md `/level`): the bridge for the identity's stage with
 * the next plank highlighted, identity and tagline, the ladder, what's stopping you, the next
 * milestone and the three next steps, as on the reveal (D3). Skip path: the no-quiz bridge with
 * "Spends money without a clear monthly plan" and Find my money level. Words only for screen readers.
 */
import { IDENTITIES } from '@paisaroll/engine';
import {
  Loaded,
  AmountText,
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

import { bridgeCard } from '@/features/home/model/bridge';
import { HOME } from '@/features/home/strings';
import { milestoneLines, missingLine, stepLines } from '@/features/reveal/model/copy';
import { REVEAL } from '@/features/reveal/strings';
import { Ladder } from '@/features/reveal/ui/Ladder';
import { useErrorShown } from '@/core/telemetry/screens';
import { useRemote, type RemoteState } from '@/features/spends/data/remote';

import { fromApi, loadAssessment, type ApiAssessment } from './assessment';
import { BridgeScene } from './BridgeScene';
import { remoteErrorShown } from './error-shown';

export function LevelScreen() {
  const { state, refresh } = useRemote('level:assessment', loadAssessment);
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
      <Level state={state} refresh={refresh} />
    </Loaded>
  );
}

function Level({
  state,
  refresh,
}: {
  state: RemoteState<ApiAssessment | null>;
  refresh: () => void;
}) {
  const { t } = useTranslation(HOME);
  const { t: tr } = useTranslation(REVEAL);
  if (state.kind !== 'ready')
    return (
      <Screen>
        <Text variant="body" accessibilityLiveRegion="polite" testID="level-load-error">
          {t('level.loadError')}
        </Text>
        <Button variant="secondary" label={t('setup.retry')} onPress={refresh} />
      </Screen>
    );

  const a = state.data;
  const card = bridgeCard(tr, a);
  const scene = (
    <BridgeScene
      stage={card.stage}
      highlightNext={card.next !== null}
      a11yLabel={card.a11yLabel}
      testID="level-scene"
    />
  );

  if (!a)
    return (
      <Screen testID="level">
        <Text variant="title2" accessibilityRole="header">
          {t('level.title')}
        </Text>
        {scene}
        <Text variant="body">{card.obstacle}</Text>
        <Button label={t('home.findLevel')} onPress={() => router.push('/quiz')} />
        <Disclaimer text={tr('disclaimers.general')} />
      </Screen>
    );

  const result = fromApi(a);
  const identity = IDENTITIES[a.identity];
  const milestone = milestoneLines(tr, result);
  const steps = result.steps.map((s) => stepLines(tr, s));
  const fundStep = result.steps.some((s) => s.key === 'emergency' && !s.confirm);

  return (
    <Screen testID="level">
      {scene}
      <View style={styles.section}>
        <Text variant="title1" accessibilityRole="header" testID="level-identity">
          {tr('identity.heading', { identity: identity.name })}
        </Text>
        <Text variant="title3" color="text.2">
          {identity.line}
        </Text>
        {a.provisional ? (
          <ProvisionalChip label={tr('identity.provisional')} testID="level-provisional" />
        ) : null}
      </View>
      <Ladder current={a.identity} animate={false} />

      <Card variant="hero" testID="level-stopping">
        <Text variant="headline" color="text.onInverse" accessibilityRole="header">
          {t('level.stopping')}
        </Text>
        <Text variant="body" color="text.onInverse">
          {missingLine(tr, result)}
        </Text>
      </Card>

      <Card variant="outlined" testID="level-milestone">
        <Text variant="headline" accessibilityLabel={milestone.line.label}>
          {milestone.line.text}
        </Text>
        {milestone.note ? <Text variant="body">{milestone.note}</Text> : null}
      </Card>

      {steps.length ? (
        <View style={styles.section}>
          <Text variant="title3" accessibilityRole="header">
            {tr('steps.title')}
          </Text>
          {steps.map((step, i) => (
            <Card key={step.title} variant="outlined" testID={`level-step-${i + 1}`}>
              <Text variant="headline">{step.title}</Text>
              {step.amount !== null ? <AmountText paise={step.amount} variant="amountM" /> : null}
              <Text variant="body" color="text.2" accessibilityLabel={step.reason.label}>
                {step.reason.text}
              </Text>
              <Text variant="body" accessibilityLabel={step.action.label}>
                {step.action.text}
              </Text>
            </Card>
          ))}
        </View>
      ) : null}

      {fundStep ? (
        <Button
          label={t('level.startFund')}
          onPress={() => router.push('/goals/new?suggested=emergency')}
        />
      ) : null}
      <Button variant="secondary" label={t('level.seePlan')} onPress={() => router.push('/plan')} />
      <Button
        variant="text"
        label={t('level.changeNumbers')}
        onPress={() => router.push('/plan/inputs')}
      />
      {a.provisional ? <Disclaimer text={tr('disclaimers.provisional')} /> : null}
      <Disclaimer text={tr('disclaimers.estimates')} />
      <Disclaimer text={tr('disclaimers.general')} testID="level-dis-1" />
    </Screen>
  );
}

const styles = StyleSheet.create({
  section: { gap: 8 },
});
