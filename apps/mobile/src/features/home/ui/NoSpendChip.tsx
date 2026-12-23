/**
 * "No spend today" on Home (interaction-pass HM3, Q35): the chip of components.md §3 as one action.
 * No coin amount, count or timer on it. It is shown only while today is empty, so it goes on a tap.
 */
import { radii, touchTarget } from '@paisaroll/design-tokens';
import { Icon, Text, useTheme, Pressable } from '@paisaroll/ui';
import { useTranslation } from 'react-i18next';
import { StyleSheet } from 'react-native';

import { SPENDS } from '@/features/spends/strings';

const HEIGHT = 40;
const HIT_SLOP = (touchTarget - HEIGHT) / 2;

export function NoSpendChip({ onPress }: { onPress: () => void }) {
  const { t } = useTranslation(SPENDS);
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('addSheet.noSpend')}
      onPress={onPress}
      hitSlop={{ top: HIT_SLOP, bottom: HIT_SLOP }}
      style={({ pressed }) => [
        styles.chip,
        {
          borderColor: colors['border.control'],
          backgroundColor: pressed ? colors.tint : 'transparent',
        },
      ]}
      testID="home-no-spend"
    >
      <Icon name="check" size={20} color="text.2" />
      <Text variant="callout" style={styles.label}>
        {t('addSheet.noSpend')}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  chip: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: HEIGHT,
    paddingHorizontal: 16,
    borderWidth: 1,
    borderRadius: radii.pill,
  },
  // Wraps in the chip at large text.
  label: { flexShrink: 1 },
});
