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
export const Offline: Story = {
  render: () => (
    <EmptyState
      icon="cloud_off"
      title="No internet"
      body="You’re offline. Connect to the internet to see your bills."
    />
  ),
};
export const LongText: Story = {
  render: () => (
    <EmptyState
      icon="flag"
      title="No check-in right now, and that’s fine"
      body="Keep logging and your next one will show up here. Log at least one spend, or tap “No spend today”, every day to keep your streak going."
      action={{ label: 'Find your money level to see your plan', onPress: noop }}
    />
  ),
};
