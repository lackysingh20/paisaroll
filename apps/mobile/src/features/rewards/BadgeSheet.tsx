/** P-BadgeSheet (PRD §9.7): art, name, how it is earned, and the date or "Locked". */
import { Button, Text, BottomSheet, useSheetExit, StatusText } from '@paisaroll/ui';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { istToday } from '@/features/spends/model/dates';

import { useRewards } from './data/rewards';
import { isBadgeKey } from './model/rewards';
import { REWARDS } from './strings';
import { useRewardsLabels } from './ui/labels';
import { Medallion } from './ui/Medallion';

export function BadgeSheet({ code, now = Date.now }: { code: string; now?: () => number }) {
  const { t } = useTranslation(REWARDS);
  const exit = useSheetExit();
  const close = () => exit.leave(() => router.back());
  const { state, refresh } = useRewards();
  const labels = useRewardsLabels(istToday(now()));
  const item =
    state.kind === 'ready' && isBadgeKey(code)
      ? (state.data.badges.find((b) => b.badge === code) ?? { badge: code, earnedAt: null })
      : null;
  const badge = item ? labels.badge(item) : null;
  return (
    <BottomSheet
      visible={exit.visible}
      onClose={close}
      onClosed={exit.onClosed}
      testID="rewards-badge-sheet"
    >
      {item && badge ? (
        <View style={styles.top}>
          <Medallion badge={item.badge} earned={item.earnedAt !== null} size={96} />
          <Text variant="title2" accessibilityRole="header">
            {badge.name}
          </Text>
          <Text variant="body" style={styles.center}>
            {badge.how}
          </Text>
          <Text variant="subhead" color="text.2" accessibilityLabel={badge.lineA11y}>
            {badge.line}
          </Text>
        </View>
      ) : state.kind === 'offline' || state.kind === 'error' ? (
        <>
          <StatusText text={t(state.kind === 'offline' ? 'offlineNoCopy' : 'error')} />
          <Button
            variant="secondary"
            label={t('retry')}
            onPress={refresh}
            testID="rewards-badge-retry"
          />
        </>
      ) : null}
      <Button variant="text" label={t('close')} onPress={close} testID="rewards-badge-close" />
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  top: { alignItems: 'center', gap: 8 },
  center: { textAlign: 'center' },
});
