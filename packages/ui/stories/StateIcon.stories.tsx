import { StateIcon } from '../src';
import type { Story, StoryMeta } from './csf';

export default { title: 'Components/StateIcon', component: StateIcon } satisfies StoryMeta;

export const Offline: Story = { render: () => <StateIcon name="cloud_off" /> };
export const SomethingWentWrong: Story = { render: () => <StateIcon name="error" /> };
