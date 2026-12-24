/**
 * P-Grade, the report card (PRD §8.8): letters only, never a number. Each category against the
 * user's own 3-cycle average; the overall letter; "Fix one thing" opens that category's spends.
 * Before the 4th salary day: "Building your baseline" (conflict-log 32).
 */
import { paise } from '@paisaroll/engine';
import {
  Loaded,
  AmountText,
  Button,
  Card,
  Screen,
  SkeletonBlock,
  Text,
  categoryIcons,
  IconTile,
  StatusText,
  useReflow,
} from '@paisaroll/ui';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { ArtObject } from '@/features/art/ArtObject';
import { emptyArt } from '@/features/art/sources';
import { useShownEvent } from '@/core/telemetry/screens';

import { useReportCard } from './data/insights';
import { INSIGHTS } from './strings';
import { useInsightLabels } from './ui/labels';

/** events.md §4.7 `grade_viewed`. */
const GRADE = {
  A: 'a',
  'A-': 'a_minus',
  'B+': 'b_plus',
  B: 'b',
  'B-': 'b_minus',
  'C+': 'c_plus',
  C: 'c',
  D: 'd',
} as const;

export function GradeScreen() {
  const { t } = useTranslation(INSIGHTS);
  const l = useInsightLabels();
  const reflow = useReflow();
  const { state, refresh } = useReportCard();
  const card = state.kind === 'ready' ? state.data : null;
  useShownEvent('grade_viewed', card?.status === 'ready' ? { grade: GRADE[card.overall] } : null);

  return (
    <Screen edges={['top', 'left', 'right', 'bottom']} testID="grade">
      <View style={styles.header}>
        <Text variant="title2" accessibilityRole="header" style={styles.flex}>
          {t('grade.title')}
        </Text>
        <Button variant="text" label={t('back')} onPress={() => router.back()} />
      </View>
      <Loaded
        skeleton={
          state.kind === 'loading' || state.kind === 'signedOut' ? (
            <SkeletonBlock height={240} />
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
        {card?.status === 'building_baseline' ? (
          <Card style={styles.section}>
            <Text variant="title3" accessibilityRole="header">
              {t('grade.building')}
            </Text>
            <Text variant="body">{t('grade.buildingBody', { count: card.cyclesLeft })}</Text>
          </Card>
        ) : null}
        {card?.status === 'ready' ? (
          <>
            <Text variant="body" color="text.2">
              {t('grade.intro')}
            </Text>
            <Card
              variant="hero"
              accessible
              accessibilityLabel={[
                t('grade.overallA11y', { grade: t(`grade.spoken.${card.overall}`) }),
                card.soFar ? t('grade.soFar') : null,
              ]
                .filter(Boolean)
                .join('. ')}
              style={styles.section}
              testID="grade-overall"
            >
              <Text variant="subhead" color="onDark.muted">
                {t('grade.overall')}
              </Text>
              <Text variant="display" color="text.onInverse">
                {card.overall}
              </Text>
              {card.soFar ? (
                <Text variant="footnote" color="onDark.muted">
                  {t('grade.soFar')}
                </Text>
              ) : null}
            </Card>
            <View style={styles.section}>
              <Text variant="title3" accessibilityRole="header">
                {t('grade.categories')}
              </Text>
              {card.categories.map((c) => (
                <View
                  key={c.category}
                  accessible
                  accessibilityLabel={t('grade.categoryA11y', {
                    category: l.category(c.category),
                    grade: c.grade,
                    amount: l.words(c.spentPaise),
                  })}
                  style={[styles.row, reflow.row]}
                  testID={`grade-category-${c.category}`}
                >
                  <IconTile name={categoryIcons[c.category]} />
                  <Text variant="headline" style={reflow.main}>
                    {l.category(c.category)}
                  </Text>
                  <AmountText paise={paise(c.spentPaise)} variant="amountM" />
                  <Text variant="title3" style={styles.letter}>
                    {c.grade}
                  </Text>
                </View>
              ))}
            </View>
            {card.fixOne ? (
              <Button
                variant="secondary"
                label={t('grade.fixOne', { category: l.category(card.fixOne) })}
                accessibilityHint={t('grade.fixOneHint')}
                onPress={() =>
                  router.push({ pathname: '/entries', params: { category: card.fixOne! } })
                }
                testID="grade-fix-one"
              />
            ) : null}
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
  row: { minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: 12 },
  letter: { minWidth: 32, textAlign: 'right' },
});
