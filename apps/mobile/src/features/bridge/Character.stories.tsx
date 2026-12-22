import type { Story, StoryMeta } from '@paisaroll/ui/stories/csf';
import { StyleSheet, View } from 'react-native';

import { Character, type CharacterMood } from './Character';

export default { title: 'Bridge/Character', component: Character } satisfies StoryMeta;

const MOODS: CharacterMood[] = ['idle', 'happy', 'thinking', 'proud'];

/** Idle, happy, thinking, proud. */
export const Moods: Story = {
  render: () => (
    <View style={styles.row}>
      {MOODS.map((mood) => (
        <Character key={mood} mood={mood} width={72} />
      ))}
    </View>
  ),
};

/** As small as on Home's bridge. */
export const Small: Story = { render: () => <Character width={36} /> };

const styles = StyleSheet.create({ row: { flexDirection: 'row', gap: 12 } });
