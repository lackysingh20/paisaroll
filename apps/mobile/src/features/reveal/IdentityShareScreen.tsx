/**
 * P-Share, identity variant (PRD §8.10, §4.4 row 9; components.md §29), opened from P-Reveal: the
 * identity, its tagline and the next milestone's name, with PaisaRoll branding and DIS-12. Never an
 * amount, salary or balance (§4.10 rule 13). The result is the one P-Reveal shows, from the quiz
 * draft on this phone. Shared as text through the system share sheet: an image needs a capture
 * library (ADR first). "Next: {identity}" is PROPOSED (lane-B OQ-B18).
 */
import { IDENTITIES } from '@paisaroll/engine';
import { Button, Card, Screen, Text } from '@paisaroll/ui';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Share, StyleSheet, View } from 'react-native';

import { loadDraft } from '@/features/quiz/model/draft-store';
import { INSIGHTS } from '@/features/insights/strings';

import { runAssessment, type RevealOutcome } from './model/result';
import { REVEAL } from './strings';

export function IdentityShareScreen() {
  const { t } = useTranslation(REVEAL);
  const { t: ts } = useTranslation(INSIGHTS);
  const [outcome, setOutcome] = useState<RevealOutcome | null>(null);

  useEffect(() => {
    let active = true;
    void loadDraft().then((draft) => active && setOutcome(runAssessment(draft?.answers)));
    return () => {
      active = false;
    };
  }, []);

  const result = outcome?.kind === 'ok' ? outcome.result : null;
  const identity = result ? IDENTITIES[result.identity] : null;
  const nextKey = result && result.next.kind !== 'stay' ? result.next.next : null;
  const next = nextKey ? t('share.next', { identity: IDENTITIES[nextKey].name }) : null;
  const footer = ts('share.footer');

  return (
    <Screen edges={['top', 'left', 'right', 'bottom']}>
      <View style={styles.header}>
        <Text variant="title2" accessibilityRole="header" style={styles.flex}>
          {ts('share.title')}
        </Text>
        <Button variant="text" label={ts('close')} onPress={() => router.back()} />
      </View>
      {outcome && !identity ? <Text variant="body">{ts('share.unknown')}</Text> : null}
      {identity ? (
        <>
          <Card
            variant="hero"
            style={styles.card}
            accessible
            accessibilityLabel={ts('share.previewA11y', {
              text: [t('share.label'), identity.name, identity.line, next, footer]
                .filter(Boolean)
                .join('. '),
            })}
            testID="share-card"
          >
            <Text variant="subhead" color="accent.onInverse" maxFontSizeMultiplier={1.3}>
              {ts('share.brand')}
            </Text>
            <Text variant="footnote" color="onDark.muted" maxFontSizeMultiplier={1.3}>
              {t('share.label')}
            </Text>
            <Text variant="display" color="text.onInverse" maxFontSizeMultiplier={1.3}>
              {identity.name}
            </Text>
            <Text variant="body" color="text.onInverse" maxFontSizeMultiplier={1.3}>
              {identity.line}
            </Text>
            {next ? (
              <Text variant="headline" color="text.onInverse" maxFontSizeMultiplier={1.3}>
                {next}
              </Text>
            ) : null}
            <Text variant="caption" color="onDark.muted" maxFontSizeMultiplier={1.3}>
              {footer}
            </Text>
          </Card>
          <Button
            label={ts('share.send')}
            onPress={() =>
              void Share.share({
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
