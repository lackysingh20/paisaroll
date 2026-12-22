/** ListRow, navigation variant (components.md §11): a title and a chevron; the whole row is one button. */
import { Text, useTheme, Icon, IconTile, type IconName } from '@paisaroll/ui';
import { Pressable, StyleSheet } from 'react-native';

export function LinkRow({
  icon,
  label,
  a11y,
  hint,
  onPress,
  testID,
  children,
}: {
  /** Leading tile, e.g. the category's icon. */
  icon?: IconName;
  label: string;
  a11y?: string;
  hint?: string;
  onPress: () => void;
  testID?: string;
  children?: React.ReactNode;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={a11y ?? label}
      accessibilityHint={hint}
      onPress={onPress}
      style={({ pressed }) => [
        styles.row,
        { borderBottomColor: colors['border.subtle'] },
        pressed && { backgroundColor: colors.tint },
      ]}
      testID={testID}
    >
      {icon ? <IconTile name={icon} /> : null}
      <Text variant="headline" style={styles.flex}>
        {label}
      </Text>
      {children}
      <Icon name="chevron_right" size={20} color="text.3" />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  flex: { flex: 1 },
});
