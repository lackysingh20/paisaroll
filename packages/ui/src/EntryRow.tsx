/**
 * ListRow, entry variant (components.md §11): "Lunch · Food · 1:15 pm · −₹250", read as one
 * element. A pending row says it's waiting to sync; a rejected row shows why, with Fix and Delete,
 * and is never dropped silently (offline-sync §6). Strings come in translated. Promoted from WS8's
 * `EntryRow`.
 */
import type { Paise } from '@paisaroll/engine';
import { Pressable, StyleSheet, View } from 'react-native';

import { AmountText } from './AmountText';
import { Button } from './Button';
import { Icon, type IconName } from './Icon';
import { IconTile } from './IconTile';
import { Text } from './Text';
import { useTheme } from './theme';

export interface EntryRowProps {
  /** Leading tile: the category's icon. */
  icon?: IconName;
  title: string;
  /** "Food · 1:15 pm". */
  subtitle: string;
  amount: Paise;
  /** `in` is income (+, success colour); `out` is a spend (−). */
  direction: 'in' | 'out';
  /** The whole row as one sentence: "Lunch, Food, 1:15 pm, two hundred fifty rupees spent". */
  accessibilityLabel: string;
  /** Shown under the subtitle with a clock while the entry waits to sync. */
  pendingLabel?: string;
  rejected?: { message: string; fixLabel: string; deleteLabel: string };
  /** Opens the entry to edit; omitted for read-only rows. */
  onPress?: () => void;
  onDelete?: () => void;
  /** What a swipe on the row reveals, for screen readers (accessibility.md §3.5). */
  actions?: readonly { name: string; label: string; onPress: () => void }[];
  testID?: string;
}

export function EntryRow({
  icon,
  title,
  subtitle,
  amount,
  direction,
  accessibilityLabel,
  pendingLabel,
  rejected,
  onPress,
  onDelete,
  actions,
  testID,
}: EntryRowProps) {
  const { colors } = useTheme();
  const income = direction === 'in';
  return (
    <View style={styles.root}>
      <Pressable
        accessible
        accessibilityRole={onPress ? 'button' : undefined}
        accessibilityLabel={accessibilityLabel}
        accessibilityActions={actions?.map(({ name, label }) => ({ name, label }))}
        onAccessibilityAction={
          actions &&
          (({ nativeEvent }) => actions.find((a) => a.name === nativeEvent.actionName)?.onPress())
        }
        disabled={!onPress}
        onPress={onPress}
        style={({ pressed }) => [
          styles.row,
          { backgroundColor: pressed ? colors.tint : 'transparent' },
        ]}
        testID={testID}
      >
        {icon ? <IconTile name={icon} /> : null}
        <View style={styles.text}>
          <Text variant="headline" numberOfLines={1}>
            {title}
          </Text>
          <Text variant="subhead" color="text.2">
            {subtitle}
          </Text>
          {pendingLabel ? (
            <View style={styles.chip} testID="waiting-to-sync">
              <Icon name="schedule" size={16} color="text.2" />
              <Text variant="footnote" color="text.2">
                {pendingLabel}
              </Text>
            </View>
          ) : null}
        </View>
        <View style={styles.amount}>
          <Text variant="amountM" color={income ? 'success' : 'ink'} importantForAccessibility="no">
            {income ? '+' : '−'}
          </Text>
          <AmountText paise={amount} color={income ? 'success' : 'ink'} />
        </View>
      </Pressable>
      {rejected ? (
        <View style={styles.reject}>
          <Text variant="footnote" color="error">
            {rejected.message}
          </Text>
          <View style={styles.actions}>
            {onPress ? (
              <Button label={rejected.fixLabel} variant="secondary" onPress={onPress} />
            ) : null}
            {onDelete ? (
              <Button label={rejected.deleteLabel} variant="text" onPress={onDelete} />
            ) : null}
          </View>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: 4 },
  row: {
    minHeight: 72,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 8,
    borderRadius: 8,
  },
  text: { flex: 1, gap: 2 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  amount: { flexDirection: 'row', alignItems: 'baseline' },
  reject: { gap: 8, paddingBottom: 8 },
  actions: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
});
