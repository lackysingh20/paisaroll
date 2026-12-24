/**
 * CoinPill (components.md §25; interaction-pass HM1): the coin balance, "+N pending" when there is
 * some, and Rewards on a tap. Coins are never money: no ₹, and the label says "coins".
 */
import { CoinGlyph, Crossfade, Text } from '@paisaroll/ui';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { HOME } from '../strings';
import { Pill } from './Pill';

export function CoinPill({
  balance,
  pending,
  onPress,
}: {
  balance: number;
  pending: number;
  onPress: () => void;
}) {
  const { t } = useTranslation(HOME);
  return (
    <Pill
      label={
        pending > 0
          ? t('home.coinsPendingA11y', { count: balance, pending })
          : t('home.coinsA11y', { count: balance })
      }
      onPress={onPress}
      testID="home-coins-open"
    >
      <CoinGlyph size={20} testID="coin-mark" />
      <View style={styles.words}>
        <Crossfade value={balance}>
          <Text variant="callout" style={styles.tabular} testID="home-coins">
            {t('home.coins', { count: balance })}
          </Text>
        </Crossfade>
      </View>
      {pending > 0 ? (
        <Text variant="callout" color="text.2" style={styles.tabular} testID="home-coins-pending">
          {t('home.coinsPending', { count: pending })}
        </Text>
      ) : null}
    </Pill>
  );
}

const styles = StyleSheet.create({
  tabular: { fontVariant: ['tabular-nums'] },
  words: { flexShrink: 1 },
});
