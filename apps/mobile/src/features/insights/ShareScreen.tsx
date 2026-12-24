/**
 * P-Share (PRD §8.10; components.md §29), money-type variant: the money type name and its one-line
 * description with PaisaRoll branding and DIS-12; never an amount, salary, balance or grade.
 * Sharing goes through the system share sheet as text: rendering the card to an image needs a
 * capture library the app doesn't have (ADR needed). The identity variant (P-Reveal, P-MonthlyRead,
 * P-LevelUp) isn't built here (report).
 */
import { Loaded, Button, Card, Screen, SkeletonBlock, Text } from '@paisaroll/ui';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { shareCard } from '@/core/telemetry/share-card';

import { useMoneyType } from './data/insights';
import { INSIGHTS } from './strings';
import { useInsightLabels } from './ui/labels';

export function ShareScreen({ kind }: { kind: string }) {
  const { t } = useTranslation(INSIGHTS);
  const l = useInsightLabels();
  const { state } = useMoneyType();
  const current = kind === 'money-type' && state.kind === 'ready' ? state.data.current : null;
  const ready = current?.status === 'ready' ? current : null;

  return (
    <Screen edges={['top', 'left', 'right', 'bottom']}>
      <View style={styles.header}>
        <Text variant="title2" accessibilityRole="header" style={styles.flex}>
          {t('share.title')}
        </Text>
        <Button
          variant="text"
          label={t('close')}
          onPress={() => router.back()}
          testID="share-close"
        />
      </View>
      <Loaded
        skeleton={
          kind === 'money-type' && state.kind === 'loading' ? <SkeletonBlock height={320} /> : null
        }
      >
        {!ready && !(kind === 'money-type' && state.kind === 'loading') ? (
          <Text variant="body">{t('share.unknown')}</Text>
        ) : null}
        {ready ? (
          <>
            <Card
              variant="hero"
              style={styles.card}
              accessible
              accessibilityLabel={t('share.previewA11y', {
                text: `${t('share.moneyTypeLabel')}: ${l.type(ready.type)}. ${l.describe(ready.type)} ${t('share.footer')}`,
              })}
              testID="share-card"
            >
              <Text variant="subhead" color="accent.onInverse" maxFontSizeMultiplier={1.3}>
                {t('share.brand')}
              </Text>
              <Text variant="footnote" color="onDark.muted" maxFontSizeMultiplier={1.3}>
                {t('share.moneyTypeLabel')}
              </Text>
              <Text variant="display" color="text.onInverse" maxFontSizeMultiplier={1.3}>
                {l.type(ready.type)}
              </Text>
              <Text variant="body" color="text.onInverse" maxFontSizeMultiplier={1.3}>
                {l.describe(ready.type)}
              </Text>
              <Text variant="caption" color="onDark.muted" maxFontSizeMultiplier={1.3}>
                {t('share.footer')}
              </Text>
            </Card>
            <Button
              label={t('share.send')}
              onPress={() =>
                void shareCard('money_type', {
                  message: t('share.message', {
                    type: l.type(ready.type),
                    line: l.describe(ready.type),
                    footer: t('share.footer'),
                  }),
                })
              }
              testID="share-send"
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
  card: { gap: 12, minHeight: 360, justifyContent: 'center' },
});
