/**
 * Disclaimer (components.md §34): an info icon and the notice in body text, never collapsed and never
 * smaller than body (copy-style §7 rule 2). The words come from the caller's string table.
 * Promoted from WS7's quiz folder.
 */
import { SymbolView } from 'expo-symbols';
import { StyleSheet, View } from 'react-native';

import { Text } from './Text';
import { useTheme } from './theme';

export function Disclaimer({ text, testID }: { text: string; testID?: string }) {
  const { colors } = useTheme();
  return (
    <View style={styles.root} testID={testID}>
      <SymbolView
        name={{ ios: 'info.circle', android: 'info' }}
        size={20}
        tintColor={colors['text.2']}
        accessibilityElementsHidden
        importantForAccessibility="no"
      />
      <Text variant="body" color="text.2" style={styles.text}>
        {text}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flexDirection: 'row', gap: 8, alignItems: 'flex-start' },
  text: { flex: 1 },
});
