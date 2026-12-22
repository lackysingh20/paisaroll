import { Loaded, SkeletonBlock, Text } from '../src';
import { type Story, type StoryMeta } from './csf';

export default { title: 'Components/Loaded', component: Loaded } satisfies StoryMeta;

export const Loading: Story = {
  render: () => (
    <Loaded skeleton={<SkeletonBlock height={80} />}>
      <Text>Rent is due on 5 Dec</Text>
    </Loaded>
  ),
};
export const Ready: Story = {
  render: () => (
    <Loaded skeleton={null}>
      <Text>Rent is due on 5 Dec</Text>
    </Loaded>
  ),
};
