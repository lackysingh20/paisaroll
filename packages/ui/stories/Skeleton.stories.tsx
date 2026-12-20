import { Skeleton, SkeletonBlock } from '../src';
import type { Story, StoryMeta } from './csf';

export default { title: 'Components/Skeleton', component: Skeleton } satisfies StoryMeta;

export const Loading: Story = {
  render: () => (
    <Skeleton accessibilityLabel="Loading your plan">
      <SkeletonBlock height={24} width="60%" />
      <SkeletonBlock height={96} radius="xl" />
      <SkeletonBlock height={16} width="80%" />
    </Skeleton>
  ),
};
export const Paused: Story = {
  render: () => (
    <Skeleton accessibilityLabel="Loading">
      <SkeletonBlock height={48} paused />
    </Skeleton>
  ),
};
