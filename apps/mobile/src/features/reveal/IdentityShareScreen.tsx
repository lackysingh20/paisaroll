/**
 * P-Share, identity variant (PRD §8.10, §4.4 row 9; components.md §29), opened from P-Reveal: the
 * identity, its tagline and the next milestone's name, with PaisaRoll branding and DIS-12. Never an
 * amount, salary or balance (§4.10 rule 13). From P-Reveal the result is the quiz draft on this
 * phone; with `?from=assessment` (P-LevelUp and P-MonthlyRead, conflict-log 107 F4) it is the saved
 * assessment. Shared as text through the system share sheet: an image needs a capture
 * library (ADR first). "Next: {identity}" is PROPOSED (lane-B OQ-B18).
 * Text scales normally: PRD §8.10 caps scaling on the image only, and this is a preview, not an image.
 */
import { IDENTITIES, type AssessmentResult } from '@paisaroll/engine';
import { Button, Card, Screen, StatusText, Text } from '@paisaroll/ui';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { fromApi, loadAssessment } from '@/features/bridge/assessment';
import { loadDraft } from '@/features/quiz/model/draft-store';
import { useRemote } from '@/features/spends/data/remote';
import { INSIGHTS } from '@/features/insights/strings';
import { shareCard } from '@/core/telemetry/share-card';

import { runAssessment, type RevealOutcome } from './model/result';
import { REVEAL } from './strings';

export function IdentityShareScreen() {
  const { from } = useLocalSearchParams<{ from?: string }>();
  return from === 'assessment' ? <FromAssessment /> : <FromDraft />;
}

/** P-Reveal: the result the reveal shows, from the quiz draft on this phone. */
function FromDraft() {
  const [outcome, setOutcome] = useState<RevealOutcome | null>(null);
  useEffect(() => {
    let active = true;
    void loadDraft().then((draft) => active && setOutcome(runAssessment(draft?.answers)));
    return () => {
      active = false;
    };
  }, []);
  return (
    <IdentityShare
      loaded={outcome !== null}
      result={outcome?.kind === 'ok' ? outcome.result : null}
    />
  );
}

/** P-LevelUp and P-MonthlyRead: the saved assessment (signed in). */
function FromAssessment() {
  const { state } = useRemote('share:assessment', loadAssessment);
  const data = state.kind === 'ready' ? state.data : null;
  return <IdentityShare loaded={state.kind !== 'loading'} result={data ? fromApi(data) : null} />;
}

function IdentityShare({ loaded, result }: { loaded: boolean; result: AssessmentResult | null }) {
  const { t } = useTranslation(REVEAL);
  const { t: ts } = useTranslation(INSIGHTS);
  const identity = result ? IDENTITIES[result.identity] : null;
  const nextKey = result && result.next.kind !== 'stay' ? result.next.next : null;
  const next = nextKey ? t('share.next', { identity: IDENTITIES[nextKey].name }) : null;
  const footer = ts('share.footer');
  /** Its own full stop would be doubled by the joins below. */
  const line = identity?.line.replace(/\.$/, '');

  return (
    <Screen edges={['top', 'left', 'right', 'bottom']}>
      <View style={styles.header}>
        <Text variant="title2" accessibilityRole="header" style={styles.flex}>
          {ts('share.title')}
        </Text>
        <Button
          variant="text"
          label={ts('close')}
          onPress={() => router.back()}
          testID="share-close"
        />
      </View>
      {loaded && !identity ? <StatusText text={ts('share.unknown')} /> : null}
      {identity ? (
        <>
          <Card
            variant="hero"
            style={styles.card}
            accessible
            accessibilityLabel={ts('share.previewA11y', {
              text: [t('share.label'), identity.name, line, next, footer]
                .filter(Boolean)
                .join('. '),
            })}
            testID="share-card"
          >
            <Text variant="subhead" color="accent.onInverse">
              {ts('share.brand')}
            </Text>
            <Text variant="footnote" color="onDark.muted">
              {t('share.label')}
            </Text>
            <Text variant="display" color="text.onInverse">
              {identity.name}
            </Text>
            <Text variant="body" color="text.onInverse">
              {identity.line}
            </Text>
            {next ? (
              <Text variant="headline" color="text.onInverse">
                {next}
              </Text>
            ) : null}
            <Text variant="caption" color="onDark.muted">
              {footer}
            </Text>
          </Card>
          <Button
            label={ts('share.send')}
            onPress={() =>
              void shareCard('identity', {
                message: [
                  t('share.message', { identity: identity.name, line: identity.line }),
                  next,
                  footer,
                ]
                  .filter(Boolean)
                  .join(' '),
              })
            }
            testID="share-send"
          />
        </>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  flex: { flex: 1 },
  card: { gap: 12, minHeight: 360, justifyContent: 'center' },
});
