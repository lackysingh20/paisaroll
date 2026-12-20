import { StyleSheet, View } from 'react-native';

import { Screen, Text } from '../src';
import type { Story, StoryMeta } from './csf';

export default { title: 'Components/Screen', component: Screen } satisfies StoryMeta;

export const Default: Story = {
  render: () => (
    <View style={styles.frame}>
      <Screen edges={[]}>
        <Text variant="title1">Screen</Text>
        <Text>Padding 16 and a 24 gap between blocks; scrolls when it overflows.</Text>
      </Screen>
    </View>
  ),
};

const styles = StyleSheet.create({ frame: { height: 240 } });
