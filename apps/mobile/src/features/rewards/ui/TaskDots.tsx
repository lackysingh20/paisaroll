/** One dot a step, filled when done (interaction-pass RW2). The words beside it say the same. */
import { useTheme } from '@paisaroll/ui';
import { StyleSheet, View } from 'react-native';

export function TaskDots({ done, total }: { done: number; total: number }) {
  const { colors } = useTheme();
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={styles.row}
    >
      {Array.from({ length: total }, (_, i) => (
        <View
          key={i}
          testID={i < done ? 'task-dot-done' : 'task-dot'}
          style={[
            styles.dot,
            { borderColor: colors.primary },
            i < done && { backgroundColor: colors.primary },
          ]}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 4 },
  dot: { width: 10, height: 10, borderRadius: 5, borderWidth: 1.5 },
});
