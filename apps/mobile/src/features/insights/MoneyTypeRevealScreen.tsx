/**
 * P-MoneyTypeReveal (PRD §8.7): one story card on first unlock with the type name, proof line and
 * "also" type; Share opens the money-type share card; See my insights opens P-Insights. Theme art
 * (art-direction.md) isn't in the app yet, so the card is the hero surface. "Shown once" (journeys
 * AR8) belongs to whatever opens it (first unlock, N16).
 */
import { Loaded, Button, Card, Screen, SkeletonBlock, Text, StatusText } from '@paisaroll/ui';
import { router } from 'expo-router';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useSession } from '@/core/session/SessionProvider';
import { ArtObject } from '@/features/art/ArtObject';
import { markMoneyTypeRevealSeen } from '@/features/home/model/prompts';
import { emptyArt } from '@/features/art/sources';

import { useMoneyType } from './data/insights';
import { ProofLine } from './MoneyTypeScreen';
import { INSIGHTS } from './strings';
import { useInsightLabels } from './ui/labels';

export function MoneyTypeRevealScreen() {
  const { t } = useTranslation(INSIGHTS);
  const l = useInsightLabels();
  const { state, refresh } = useMoneyType();
  const current = state.kind === 'ready' ? state.data.current : null;
  const { userId } = useSession();
  const shown = current?.status === 'ready';
  // Seen once it shows, however it was opened (Insights or N16), so Insights won't open it again.
  useEffect(() => {
    if (shown && userId) markMoneyTypeRevealSeen(userId);
  }, [shown, userId]);

  return (
    <Screen edges={['top', 'left', 'right', 'bottom']}>
      <View style={styles.header}>
        <Text variant="subhead" color="text.2" style={styles.flex}>
          {t('reveal.label')}
        </Text>
        <Button variant="text" label={t('close')} onPress={() => router.back()} />
      </View>
      <Loaded
        skeleton={
          state.kind === 'loading' || state.kind === 'signedOut' ? (
            <SkeletonBlock height={320} />
          ) : null
        }
      >
        {state.kind === 'offline' || state.kind === 'error' ? (
          <View style={styles.section}>
            <ArtObject source={state.kind === 'offline' ? emptyArt.offline : emptyArt.error} />
            <StatusText text={t(state.kind === 'offline' ? 'offline' : 'error')} />
            <Button variant="secondary" label={t('retry')} onPress={refresh} />
          </View>
        ) : null}
        {current?.status === 'locked' ? <Text variant="body">{t('moneyType.locked')}</Text> : null}
        {current?.status === 'ready' ? (
          <>
            <Card variant="hero" style={styles.card} testID="money-type-reveal">
              <Text variant="display" color="text.onInverse" accessibilityRole="header">
                {l.type(current.type)}
              </Text>
              <ProofLine line={l.proof(current.type, current.proof)} color="text.onInverse" />
              {current.also ? (
                <Text variant="body" color="accent.onInverse">
                  {t('moneyType.also', { type: l.type(current.also) })}
                </Text>
              ) : null}
            </Card>
            <Button
              label={t('reveal.share')}
              onPress={() => router.push('/share/money-type')}
              testID="money-type-reveal-share"
            />
            <Button
              variant="secondary"
              label={t('reveal.seeInsights')}
              onPress={() => router.replace('/spends?view=insights')}
              testID="money-type-reveal-insights"
            />
          </>
        ) : null}
      </Loaded>
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  flex: { flex: 1 },
  section: { gap: 8 },
  card: { gap: 12, minHeight: 320, justifyContent: 'center' },
});
