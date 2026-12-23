import { StatusText } from '../src';
import { type Story, type StoryMeta } from './csf';

export default { title: 'Components/StatusText', component: StatusText } satisfies StoryMeta;

export const Info: Story = {
  render: () => <StatusText text="You’re offline. This is your last saved plan." />,
};

export const Problem: Story = {
  render: () => <StatusText tone="error" text="That didn’t save. Try again." />,
};
