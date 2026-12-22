/**
 * "Left until salary after this" (PRD §6.9; interaction-pass EN1), for P-Entry; P-VoiceText can use
 * it too. Plain ink and no colour change; a new value replaces the old one at once.
 */
import { amountToWords, paise } from '@paisaroll/engine';
import { AmountText, Text } from '@paisaroll/ui';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { AccessibilityInfo, StyleSheet, View } from 'react-native';

import { SPENDS } from '../strings';

/** PROPOSED: how long typing pauses before a screen reader hears the new value. */
export const TYPING_PAUSE_MS = 1_000;

export function LeftAfter({
  leftPaise,
  changed,
  testID,
}: {
  leftPaise: number;
  /** The user has changed the amount: say the new value once they pause. */
  changed: boolean;
  testID?: string;
}) {
  const { t } = useTranslation(SPENDS);
  const spoken = t('form.leftAfterA11y', { amount: amountToWords(paise(leftPaise)) });
  useEffect(() => {
    if (!changed) return;
    const pause = setTimeout(
      () => AccessibilityInfo.announceForAccessibility(spoken),
      TYPING_PAUSE_MS,
    );
    return () => clearTimeout(pause);
  }, [changed, spoken]);
  return (
    <View style={styles.row} testID={testID}>
      <Text variant="subhead" color="text.2">
        {t('form.leftAfter')}
      </Text>
      <AmountText paise={paise(leftPaise)} variant="amountM" />
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    columnGap: 12,
    rowGap: 4,
  },
});
