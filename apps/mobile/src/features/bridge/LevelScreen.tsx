/**
 * P-Level, the level detail (PRD §4.8; screens.md `/level`; direction-ac.md §3.3): the rings for the
 * identity's stage with the next arc outlined, identity and tagline, the ladder, what's stopping you, the next
 * milestone and the three next steps, as on the reveal (D3). Skip path: the empty rings with
 * "Spends money without a clear monthly plan" and Find my money level. Words only for screen readers.
 */
import { IDENTITIES } from '@paisaroll/engine';
import {
  Loaded,
  MoneyRings,
  Button,
  Card,
  Screen,
  SkeletonBlock,
  Text,
  Disclaimer,
  ProvisionalChip,
  StatusText,
} from '@paisaroll/ui';
import { router, useIsFocused } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { bridgeCard } from '@/features/home/model/bridge';
import { HOME } from '@/features/home/strings';
import { milestoneLines, missingLine } from '@/features/reveal/model/copy';
import { REVEAL } from '@/features/reveal/strings';
import { Ladder } from '@/features/reveal/ui/Ladder';
import { StepCards } from '@/features/reveal/ui/StepCards';
import { useErrorShown, useShownEvent } from '@/core/telemetry/screens';
import { useRemote, type RemoteState } from '@/features/spends/data/remote';

import { fromApi, loadAssessment, type ApiAssessment } from './assessment';
import { HowCalcFromSaved } from './HowCalcFromSaved';
import { remoteErrorShown } from './error-shown';

export function LevelScreen() {
  const { state, refresh } = useRemote('level:assessment', loadAssessment);
  useErrorShown(remoteErrorShown(state));
  const shown = state.kind === 'ready' ? state.data : null;
  useShownEvent('level_viewed', shown ? { obstacle_code: shown.bridge.obstacle } : null);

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
  const focused = useIsFocused();
  const [howCalc, setHowCalc] = useState(false);
  if (state.kind !== 'ready')
    return (
      <Screen>
        <StatusText text={t('level.loadError')} testID="level-load-error" />
        <Button variant="secondary" label={t('setup.retry')} onPress={refresh} />
      </Screen>
    );

  const a = state.data;
  const card = bridgeCard(tr, a);
  const scene = (
    <View style={styles.rings}>
      <MoneyRings
        stage={card.stage}
        size="lg"
        highlightNext={card.next !== null}
        paused={!focused}
        a11yLabel={card.a11yLabel}
        testID="level-scene"
      />
    </View>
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
          <ProvisionalChip
            label={tr('identity.provisional')}
            hint={tr('identity.provisionalHint')}
            onPress={() => router.push('/plan/inputs?open=unknown')}
            testID="level-provisional"
          />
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

      <StepCards steps={result.steps} onAct={(href) => router.push(href)} testID="level" />

      <Button variant="secondary" label={t('level.seePlan')} onPress={() => router.push('/plan')} />
      <Button
        variant="text"
        label={t('level.changeNumbers')}
        onPress={() => router.push('/plan/inputs')}
      />
      <Button
        variant="text"
        label={tr('actions.howCalc')}
        onPress={() => setHowCalc(true)}
        testID="level-how"
      />
      {a.provisional ? <Disclaimer text={tr('disclaimers.provisional')} /> : null}
      <Disclaimer text={tr('disclaimers.estimates')} />
      <Disclaimer text={tr('disclaimers.general')} testID="level-dis-1" />
      {howCalc ? <HowCalcFromSaved assessment={a} onClose={() => setHowCalc(false)} /> : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  rings: { alignItems: 'center' },
  section: { gap: 8 },
});
