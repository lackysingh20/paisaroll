import { Icon } from '../src';
import type { Story, StoryMeta } from './csf';

export default { title: 'Components/Icon', component: Icon } satisfies StoryMeta;

export const Sizes: Story = {
  render: () => (
    <>
      <Icon name="grocery" size={16} />
      <Icon name="grocery" size={20} />
      <Icon name="grocery" />
    </>
  ),
};
export const Filled: Story = { render: () => <Icon name="check_circle" color="primary" filled /> };
