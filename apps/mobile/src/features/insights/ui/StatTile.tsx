/** A story card's stat tile (components.md §28): solid `surface.inverse`, read as one line. */
import { Card, Text } from '@paisaroll/ui';
import { StyleSheet, View } from 'react-native';

import type { Spoken } from './labels';

export function StatTiles({ tiles }: { tiles: readonly { label: string; value: Spoken }[] }) {
  return (
    <View style={styles.grid}>
      {tiles.map(({ label, value }) => (
        <Card
          key={label}
          variant="hero"
          accessible
          accessibilityLabel={`${label}, ${value.a11y}`}
          style={styles.tile}
        >
          <Text variant="subhead" color="onDark.muted">
            {label}
          </Text>
          <Text variant="title3" color="text.onInverse">
            {value.text}
          </Text>
        </Card>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  // Two across; one across when large text needs the room.
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  tile: { flexGrow: 1, flexBasis: '45%', minWidth: 140, gap: 4 },
});
