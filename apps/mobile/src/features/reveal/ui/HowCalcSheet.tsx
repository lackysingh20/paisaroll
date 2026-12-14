/**
 * P-HowCalc (PRD §4.5): words only, no points, weights or thresholds (R1). DIS-2, DIS-3, and DIS-6 or
 * DIS-7 when they apply. The wording needs professional and legal review (Q5).
 */
import { Button, Text } from '@paisaroll/ui';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { Disclaimer } from '@/features/quiz/ui/Disclaimer';

import type { Disclaimers } from '../model/result';
import { REVEAL } from '../strings';
import { BottomSheet } from './BottomSheet';

export function HowCalcSheet({
  visible,
  onClose,
  disclaimers,
}: {
  visible: boolean;
  onClose: () => void;
  disclaimers: Disclaimers;
}) {
  const { t } = useTranslation(REVEAL);
  const sections = [
    ['howCalc.levelTitle', 'howCalc.levelBody'],
    ['howCalc.planTitle', 'howCalc.planBody'],
    ['howCalc.referenceTitle', 'howCalc.referenceBody'],
  ] as const;
  return (
    <BottomSheet visible={visible} onClose={onClose} testID="how-calc">
      <Text variant="title2" accessibilityRole="header">
        {t('howCalc.title')}
      </Text>
      {sections.map(([title, body]) => (
        <View key={title} style={styles.section}>
          <Text variant="headline" accessibilityRole="header">
            {t(title)}
          </Text>
          <Text variant="body">{t(body)}</Text>
        </View>
      ))}
      <Disclaimer text={t('disclaimers.estimates')} />
      <Disclaimer text={t('disclaimers.investing')} />
      {disclaimers.city ? (
        <Disclaimer text={t('disclaimers.city', { city: disclaimers.city })} />
      ) : null}
      {disclaimers.outsideRange ? <Disclaimer text={t('disclaimers.outsideRange')} /> : null}
      <Button
        label={t('howCalc.close')}
        variant="secondary"
        onPress={onClose}
        testID="how-calc-close"
      />
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  section: { gap: 6 },
});
