/**
 * A labelled switch row, 48dp or taller (components.md §9 Switch, §10 ListRow; not in packages/ui
 * yet). The whole row is one element with the switch role and the row title as its label, so a tap
 * anywhere on it toggles.
 */
import { touchTarget } from '@paisaroll/design-tokens';
import { Text, useTheme } from '@paisaroll/ui';
import { Pressable, StyleSheet, Switch } from 'react-native';

export function SwitchRow(props: {
  label: string;
  value: boolean;
  onChange: (v: boolean) => void;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={props.label}
      accessibilityState={{ checked: props.value }}
      onPress={() => props.onChange(!props.value)}
      style={styles.row}
    >
      <Text variant="body" style={styles.flex} importantForAccessibility="no">
        {props.label}
      </Text>
      <Switch
        accessible={false}
        importantForAccessibility="no-hide-descendants"
        value={props.value}
        onValueChange={props.onChange}
        trackColor={{ false: colors['border.control'], true: colors.primary }}
      />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { minHeight: touchTarget, flexDirection: 'row', alignItems: 'center', gap: 12 },
  flex: { flex: 1 },
});
