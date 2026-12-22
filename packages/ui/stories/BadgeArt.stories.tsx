import { StyleSheet, View } from 'react-native';

import { BADGE_ICONS, BadgeArt, type BadgeArtName } from '../src';
import type { Story, StoryMeta } from './csf';

export default { title: 'Components/BadgeArt', component: BadgeArt } satisfies StoryMeta;

const all = (earned: boolean, size: 56 | 96) => (
  <View style={styles.grid}>
    {(Object.keys(BADGE_ICONS) as BadgeArtName[]).map((badge) => (
      <BadgeArt key={badge} badge={badge} earned={earned} size={size} />
    ))}
  </View>
);

export const Earned: Story = { render: () => all(true, 56) };
export const Locked: Story = { render: () => all(false, 56) };
export const OnTheBadgeSheet: Story = { render: () => all(true, 96) };

const styles = StyleSheet.create({ grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 16 } });
