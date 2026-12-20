/** ListRow, navigation variant (components.md §11): a title and a chevron; the whole row is one button. */
import { Text, useTheme } from '@paisaroll/ui';
import { SymbolView } from 'expo-symbols';
import { Pressable, StyleSheet } from 'react-native';

export function LinkRow({
  label,
  a11y,
  hint,
  onPress,
  testID,
  children,
}: {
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
      <Text variant="headline" style={styles.flex}>
        {label}
      </Text>
      {children}
      <SymbolView
        name={{ ios: 'chevron.right', android: 'chevron_right' }}
        size={20}
        tintColor={colors['text.3']}
        accessibilityElementsHidden
        importantForAccessibility="no"
      />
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
