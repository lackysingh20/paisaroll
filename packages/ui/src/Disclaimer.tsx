/**
 * Disclaimer (components.md §34): an info icon and the notice in body text, never collapsed and never
 * smaller than body (copy-style §7 rule 2). The words come from the caller's string table.
 * Promoted from WS7's quiz folder.
 */
import { StyleSheet, View } from 'react-native';

import { Icon } from './Icon';
import { Text } from './Text';

export function Disclaimer({ text, testID }: { text: string; testID?: string }) {
  return (
    <View style={styles.root} testID={testID}>
      <Icon name="info" size={20} color="text.2" />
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
