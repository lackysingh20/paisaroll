import { Pressable, Text } from '../src';
import { type Story, type StoryMeta } from './csf';

export default { title: 'Components/Pressable', component: Pressable } satisfies StoryMeta;

export const Row: Story = {
  render: () => (
    <Pressable
      accessibilityRole="button"
      onPress={() => undefined}
      style={{ minHeight: 48, justifyContent: 'center' }}
    >
      <Text variant="headline">Rent</Text>
    </Pressable>
  ),
};
