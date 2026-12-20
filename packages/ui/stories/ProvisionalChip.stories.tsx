import { ProvisionalChip } from '../src';
import type { Story, StoryMeta } from './csf';

export default {
  title: 'Components/ProvisionalChip',
  component: ProvisionalChip,
} satisfies StoryMeta;

export const Default: Story = { render: () => <ProvisionalChip label="Provisional" /> };
