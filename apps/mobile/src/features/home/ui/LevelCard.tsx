/**
 * P-Home's level card (direction-ac.md §3.2; PRD §6.2 row 7): the rings beside the identity, its
 * tagline and "Next: …", then a "Next step" row with what is in the way. Both open P-Level.
 */
import { touchTarget } from '@paisaroll/design-tokens';
import type { ObstacleKey } from '@paisaroll/engine';
import {
  Card,
  Disclaimer,
  Icon,
  MoneyRings,
  ProvisionalChip,
  Text,
  type IconName,
} from '@paisaroll/ui';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet, useWindowDimensions, View } from 'react-native';

import type { BridgeCard } from '../model/bridge';
import { REVEAL } from '@/features/reveal/strings';

import { HOME } from '../strings';

/** PROPOSED: picked from the icons already in the app's fonts. */
const OBSTACLE_ICONS: Record<ObstacleKey, IconName> = {
  deficit: 'payments',
  essentials: 'home',
  debt: 'event_repeat',
  health: 'medical_services',
  term: 'family_restroom',
  emergency: 'savings',
  investing: 'insights',
  lifestyle: 'shopping_bag',
  unplanned: 'event',
};
/** PROPOSED: from this text size on, the words go under the rings. */
const STACK_FONT_SCALE = 1.3;

export function LevelCard({
  card,
  paused,
  onOpen,
}: {
  card: BridgeCard;
  paused: boolean;
  onOpen: () => void;
}) {
  const { t } = useTranslation(HOME);
  const { t: tr } = useTranslation(REVEAL);
  const stacked = useWindowDimensions().fontScale >= STACK_FONT_SCALE;
  // PROPOSED: without the quiz, or with nothing in the way, the line isn't a step, so it stays inside.
  const step = card.identity ? card.obstacleKey : null;
  return (
    <>
      <Card
        accessibilityLabel={card.a11yLabel}
        accessibilityHint={t('level.openHint')}
        onPress={onOpen}
        testID="home-bridge-open"
      >
        <View style={stacked ? styles.column : styles.row} testID="home-bridge">
          <MoneyRings
            stage={card.stage}
            size="sm"
            highlightNext={card.next !== null}
            paused={paused}
            a11yLabel={card.a11yLabel}
            testID="home-bridge-scene"
          />
          <View style={stacked ? styles.words : [styles.words, styles.beside]}>
            <Text variant="caption" color="text.2" style={styles.overline}>
              {t('level.overline')}
            </Text>
            {card.heading ? <Text variant="title2">{card.heading}</Text> : null}
            {card.provisional ? (
              <ProvisionalChip
                label={tr('identity.provisional')}
                hint={tr('identity.provisionalHint')}
                onPress={() => router.push('/plan/inputs?open=unknown')}
                testID="home-provisional"
              />
            ) : null}
            {card.tagline ? (
              <Text variant="body" color="text.2">
                {card.tagline}
              </Text>
            ) : null}
            {step ? null : (
              <Text variant="body" color="text.2">
                {card.obstacle}
              </Text>
            )}
            {card.next ? (
              <Text variant="footnote" accessibilityLabel={card.next.label}>
                {card.next.text}
              </Text>
            ) : null}
          </View>
        </View>
      </Card>
      {step ? (
        <Card
          accessibilityLabel={`${t('level.nextStep')}. ${card.obstacle}`}
          accessibilityHint={t('level.openHint')}
          onPress={onOpen}
          style={styles.step}
          testID="home-next-step"
        >
          <Icon name={OBSTACLE_ICONS[step]} color="primary" testID={`obstacle-${step}`} />
          <View style={styles.beside}>
            <Text variant="subhead">{t('level.nextStep')}</Text>
            <Text variant="body" color="text.2">
              {card.obstacle}
            </Text>
          </View>
        </Card>
      ) : null}
      {card.provisional ? (
        <Disclaimer text={tr('disclaimers.provisional')} testID="home-dis-5" />
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  column: { gap: 16 },
  words: { gap: 4 },
  beside: { flex: 1 },
  overline: { textTransform: 'uppercase' },
  step: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: touchTarget },
});
