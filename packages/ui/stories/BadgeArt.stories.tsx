import { StyleSheet, View } from 'react-native';

import { BADGE_ART, BadgeArt, type BadgeArtName } from '../src';
import type { Story, StoryMeta } from './csf';

export default { title: 'Components/BadgeArt', component: BadgeArt } satisfies StoryMeta;

const all = (earned: boolean) => (
  <View style={styles.grid}>
    {(Object.keys(BADGE_ART) as BadgeArtName[]).map((badge) => (
      <BadgeArt key={badge} badge={badge} earned={earned} size={96} />
    ))}
  </View>
);

export const Earned: Story = { render: () => all(true) };
export const Locked: Story = { render: () => all(false) };

const styles = StyleSheet.create({ grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 16 } });
