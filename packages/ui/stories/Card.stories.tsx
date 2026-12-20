import { Card, Text } from '../src';
import type { Story, StoryMeta } from './csf';

export default { title: 'Components/Card', component: Card } satisfies StoryMeta;

export const Variants: Story = {
  render: () => (
    <>
      <Card>
        <Text variant="headline">Default</Text>
      </Card>
      <Card variant="outlined">
        <Text variant="headline">Outlined</Text>
      </Card>
      <Card variant="hero">
        <Text variant="headline">Hero</Text>
      </Card>
    </>
  ),
};
