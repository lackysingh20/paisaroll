/** P-StreakSheet (PRD §9.5): the last 7 days, the streak rules in words, the freezes held, and Get a freeze. */
import { FREEZE } from '@paisaroll/engine';
import { Button, Text, BottomSheet, useSheetExit } from '@paisaroll/ui';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { useRewards } from './data/rewards';
import { REWARDS } from './strings';
import { StreakStrip } from './ui/StreakStrip';

export function StreakSheet() {
  const { t } = useTranslation(REWARDS);
  const exit = useSheetExit();
  const close = () => exit.leave(() => router.back());
  const { state } = useRewards();
  const days = state.kind === 'ready' ? state.data.streak.days : undefined;
  const held = state.kind === 'ready' ? state.data.streak.freezesHeld : null;
  return (
    <BottomSheet
      visible={exit.visible}
      onClose={close}
      onClosed={exit.onClosed}
      testID="rewards-streak-sheet"
    >
      <Text variant="title2" accessibilityRole="header">
        {t('streakSheet.title')}
      </Text>
      {days ? <StreakStrip days={days} /> : null}
      <Text variant="body">{t('streakSheet.daily')}</Text>
      <Text variant="body">{t('streakSheet.freeze', { count: FREEZE.costCoins })}</Text>
      <Text variant="body">{t('streakSheet.hold', { count: FREEZE.maxHeld })}</Text>
      <Text variant="body">{t('streakSheet.frozen')}</Text>
      <Text variant="body">{t('streakSheet.fresh')}</Text>
      {held !== null ? (
        <Text variant="headline">
          {held > 0 ? t('streak.freezes', { count: held }) : t('streak.noFreezes')}
        </Text>
      ) : null}
      {held !== null && held < FREEZE.maxHeld ? (
        <Button
          label={t('streak.getFreeze')}
          onPress={() => exit.leave(() => router.replace('/rewards/freeze'))}
          testID="rewards-streak-get-freeze"
        />
      ) : null}
      <Button variant="text" label={t('close')} onPress={close} testID="rewards-streak-close" />
    </BottomSheet>
  );
}
