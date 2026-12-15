/** A labelled switch row, 48dp or taller (components.md Switch; not in packages/ui yet). */
import { touchTarget } from '@paisaroll/design-tokens';
import { Text, useTheme } from '@paisaroll/ui';
import { StyleSheet, Switch, View } from 'react-native';

export function SwitchRow(props: {
  label: string;
  value: boolean;
  onChange: (v: boolean) => void;
}) {
  const { colors } = useTheme();
  return (
    <View style={styles.row}>
      <Text variant="body" style={styles.flex} importantForAccessibility="no">
        {props.label}
      </Text>
      <Switch
        accessibilityLabel={props.label}
        value={props.value}
        onValueChange={props.onChange}
        trackColor={{ false: colors['border.control'], true: colors.primary }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { minHeight: touchTarget, flexDirection: 'row', alignItems: 'center', gap: 12 },
  flex: { flex: 1 },
});
