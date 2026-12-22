import type { Story, StoryMeta } from '@paisaroll/ui/stories/csf';
import { StyleSheet, View } from 'react-native';

import { BridgeScene, type BridgeSceneProps } from './BridgeScene';

export default { title: 'Bridge/BridgeScene', component: BridgeScene } satisfies StoryMeta;

const scene = (props: Omit<BridgeSceneProps, 'a11yLabel'>): Story => ({
  render: () => <BridgeScene {...props} a11yLabel="The bridge" />,
});

export const NoQuiz = scene({ stage: 'no_quiz', obstacle: 'unplanned' });
export const Rookie = scene({ stage: 'rookie', obstacle: 'debt', highlightNext: true });
export const Grinder = scene({ stage: 'grinder', obstacle: 'emergency', highlightNext: true });
export const Strategist = scene({ stage: 'strategist', obstacle: 'health', highlightNext: true });
export const MoneyMaster = scene({
  stage: 'money_master',
  obstacle: 'investing',
  highlightNext: true,
});
export const HighRoller = scene({ stage: 'high_roller' });

/** The biggest jump there is. */
export const LevelUp = scene({ from: 'rookie', stage: 'high_roller' });

/** Every prop, in the order of art-direction.md §3.3. */
export const Obstacles: Story = {
  render: () => (
    <View style={styles.all}>
      {(
        [
          'deficit',
          'essentials',
          'debt',
          'health',
          'term',
          'emergency',
          'investing',
          'lifestyle',
          'unplanned',
        ] as const
      ).map((obstacle) => (
        <BridgeScene
          key={obstacle}
          stage="grinder"
          obstacle={obstacle}
          highlightNext
          a11yLabel="The bridge"
        />
      ))}
    </View>
  ),
};

const styles = StyleSheet.create({ all: { gap: 12 } });
