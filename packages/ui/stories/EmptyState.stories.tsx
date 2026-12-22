import { EmptyState } from '../src';
import { noop, type Story, type StoryMeta } from './csf';

export default { title: 'Components/EmptyState', component: EmptyState } satisfies StoryMeta;

export const WithAction: Story = {
  render: () => (
    <EmptyState
      icon="flag"
      title="No goals yet"
      body="Pick something to save for. Small amounts add up."
      action={{ label: 'Add a goal', onPress: noop }}
    />
  ),
};
export const TextOnly: Story = {
  render: () => <EmptyState title="Nothing here yet" body="Your spends will show here." />,
};
