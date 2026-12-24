import { Card, Skeleton, SkeletonBlock, Text } from '../src';
import { noop, type Story, type StoryMeta } from './csf';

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
export const Pressable: Story = {
  render: () => (
    <Card onPress={noop} accessibilityLabel="Rent">
      <Text variant="headline">Rent</Text>
    </Card>
  ),
};
export const Disabled: Story = {
  render: () => (
    <Card onPress={noop} disabled accessibilityLabel="Rent">
      <Text variant="headline">Rent</Text>
    </Card>
  ),
};
export const Loading: Story = {
  render: () => (
    <Card>
      <Skeleton accessibilityLabel="Loading">
        <SkeletonBlock height={24} width={160} />
        <SkeletonBlock height={48} />
      </Skeleton>
    </Card>
  ),
};
export const LongText: Story = {
  render: () => (
    <Card>
      <Text variant="headline">Know someone whose salary disappears by the 20th?</Text>
      <Text color="text.2">
        Your balance hasn’t changed for a while. Update it to keep ₹ a day right, and we’ll take
        care of the rest until your next salary.
      </Text>
    </Card>
  ),
};
