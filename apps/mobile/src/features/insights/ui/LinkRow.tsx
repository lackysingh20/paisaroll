/** ListRow, navigation variant (components.md §11): a title and a chevron; the whole row is one button. */
import { Text, useTheme, Icon, IconTile, type IconName, useReflow, Pressable } from '@paisaroll/ui';
import { StyleSheet } from 'react-native';

export function LinkRow({
  icon,
  label,
  a11y,
  hint,
  expanded,
  onPress,
  testID,
  children,
}: {
  /** Leading tile, e.g. the category's icon. */
  icon?: IconName;
  label: string;
  a11y?: string;
  hint?: string;
  /** For a row that opens choices under itself: whether they are open. */
  expanded?: boolean;
  onPress: () => void;
  testID?: string;
  children?: React.ReactNode;
}) {
  const { colors } = useTheme();
  const reflow = useReflow();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={a11y ?? label}
      accessibilityHint={hint}
      accessibilityState={{ expanded }}
      onPress={onPress}
      style={({ pressed }) => [
        styles.row,
        reflow.row,
        { borderBottomColor: colors['border.subtle'] },
        pressed && { backgroundColor: colors.tint },
      ]}
      testID={testID}
    >
      {icon ? <IconTile name={icon} /> : null}
      <Text variant="headline" style={reflow.main}>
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
});
