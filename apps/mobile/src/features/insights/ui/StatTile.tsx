/**
 * A story card's stat tile (components.md §28): solid `surface.inverse`, read as one line. One with
 * `opens` is a button with a chevron (interaction-pass.md MR1).
 */
import { Card, Icon, Text, useLargeText } from '@paisaroll/ui';
import { StyleSheet, View } from 'react-native';

import type { Spoken } from './labels';

export interface Stat {
  label: string;
  value: Spoken;
  /** What a tap opens; `hint` says it to screen readers. */
  opens?: { onPress: () => void; hint: string; testID: string };
}

export function StatTiles({ tiles }: { tiles: readonly Stat[] }) {
  const large = useLargeText();
  return (
    <View style={styles.grid}>
      {tiles.map(({ label, value, opens }) => (
        <Card
          key={label}
          variant="hero"
          accessible
          accessibilityLabel={`${label}, ${value.a11y}`}
          accessibilityHint={opens?.hint}
          onPress={opens?.onPress}
          testID={opens?.testID}
          style={[styles.tile, large && styles.wide]}
        >
          <View style={styles.label}>
            <Text variant="subhead" color="onDark.muted" style={styles.flex}>
              {label}
            </Text>
            {opens ? <Icon name="chevron_right" size={20} color="onDark.muted" /> : null}
          </View>
          <Text variant="title3" color="text.onInverse">
            {value.text}
          </Text>
        </Card>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  // Two across; one across at large text (accessibility.md §7).
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  label: { flexDirection: 'row', alignItems: 'center' },
  flex: { flex: 1 },
  tile: { flexGrow: 1, flexBasis: '45%', minWidth: 140, gap: 4 },
  wide: { flexBasis: '100%' },
});
