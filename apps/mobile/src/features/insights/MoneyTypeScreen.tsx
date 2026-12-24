/**
 * P-MoneyType (PRD §8.6), presented as a sheet-style screen: the type, its proof line, the "also"
 * type, "So far this month" mid-cycle, how the type is decided in words, and the last 6 months.
 * Locked until 10 spends (PRD §8.2 row 4).
 */
import {
  Loaded,
  Button,
  Card,
  Screen,
  SkeletonBlock,
  Text,
  StatusText,
  useReflow,
} from '@paisaroll/ui';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { ArtObject } from '@/features/art/ArtObject';
import { emptyArt } from '@/features/art/sources';
import { useShownEvent } from '@/core/telemetry/screens';

import { useMoneyType } from './data/insights';
import { INSIGHTS } from './strings';
import { useInsightLabels } from './ui/labels';

export function MoneyTypeScreen() {
  const { t } = useTranslation(INSIGHTS);
  const l = useInsightLabels();
  const reflow = useReflow();
  const { state, refresh } = useMoneyType();
  const current = state.kind === 'ready' ? state.data.current : null;
  useShownEvent(
    'money_type_viewed',
    current?.status === 'ready' ? { type_code: current.type, so_far: current.soFar } : null,
  );

  return (
    <Screen edges={['top', 'left', 'right', 'bottom']} testID="money-type">
      <View style={styles.header}>
        <Text variant="title2" accessibilityRole="header" style={styles.flex}>
          {t('moneyType.title')}
        </Text>
        <Button variant="text" label={t('close')} onPress={() => router.back()} />
      </View>
      <Loaded
        skeleton={
          state.kind === 'loading' || state.kind === 'signedOut' ? (
            <SkeletonBlock height={200} />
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
        {state.kind === 'ready' ? (
          <>
            {state.data.current.status === 'locked' ? (
              <Card variant="hero">
                <Text variant="body" color="text.onInverse">
                  {t('moneyType.locked')}
                </Text>
              </Card>
            ) : (
              <Card variant="hero" style={styles.section}>
                <Text variant="title1" color="text.onInverse" accessibilityRole="header">
                  {l.type(state.data.current.type)}
                </Text>
                <ProofLine
                  line={l.proof(state.data.current.type, state.data.current.proof)}
                  color="text.onInverse"
                />
                {state.data.current.soFar ? (
                  <Text variant="footnote" color="onDark.muted">
                    {t('moneyType.soFar')}
                  </Text>
                ) : null}
                {state.data.current.inARow >= 3 ? (
                  <Text variant="footnote" color="onDark.muted">
                    {t('moneyType.inARow', { count: state.data.current.inARow })}
                  </Text>
                ) : null}
                {state.data.current.also ? (
                  <Text variant="body" color="accent.onInverse">
                    {t('moneyType.also', { type: l.type(state.data.current.also) })}
                  </Text>
                ) : null}
              </Card>
            )}
            <View style={styles.section}>
              <Text variant="title3" accessibilityRole="header">
                {t('moneyType.how')}
              </Text>
              <Text variant="body">{t('moneyType.howBody')}</Text>
            </View>
            <View style={styles.section}>
              <Text variant="title3" accessibilityRole="header">
                {t('moneyType.history')}
              </Text>
              {state.data.history.length === 0 ? (
                <Text variant="body" color="text.2">
                  {t('moneyType.historyEmpty')}
                </Text>
              ) : (
                state.data.history.map((h) => (
                  <View
                    key={h.cycleStart}
                    accessible
                    accessibilityLabel={t('moneyType.historyA11y', {
                      month: l.fullMonth(h.cycleStart),
                      type: l.type(h.type),
                    })}
                    style={[styles.row, reflow.row]}
                    testID={`money-type-history-${h.cycleStart}`}
                  >
                    <Text variant="headline" style={reflow.main}>
                      {l.type(h.type)}
                    </Text>
                    <Text variant="subhead" color="text.2">
                      {l.month(h.cycleStart)}
                    </Text>
                  </View>
                ))
              )}
            </View>
          </>
        ) : null}
      </Loaded>
    </Screen>
  );
}

export function ProofLine({
  line,
  color,
}: {
  line: { text: string; a11y: string };
  color: 'text.onInverse' | 'ink';
}) {
  return (
    <Text variant="body" color={color} accessibilityLabel={line.a11y}>
      {line.text}
    </Text>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  flex: { flex: 1 },
  section: { gap: 8 },
  row: { minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: 12 },
});
