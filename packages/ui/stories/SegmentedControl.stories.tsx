import { useState } from 'react';

import { SegmentedControl } from '../src';
import { noop, type Story, type StoryMeta } from './csf';

const OPTIONS = [
  { value: 'week', label: 'Week' },
  { value: 'month', label: 'Month' },
  { value: 'year', label: 'Year' },
] as const;
type Range = (typeof OPTIONS)[number]['value'];

export default {
  title: 'Components/SegmentedControl',
  component: SegmentedControl,
} satisfies StoryMeta;

function Example({ role }: { role: 'tab' | 'radio' }) {
  const [value, setValue] = useState<Range>('week');
  return (
    <SegmentedControl
      label="Range"
      options={OPTIONS}
      value={value}
      onChange={setValue}
      role={role}
    />
  );
}

export const Tabs: Story = { render: () => <Example role="tab" /> };
export const Radios: Story = { render: () => <Example role="radio" /> };
export const LongText: Story = {
  render: () => (
    <SegmentedControl
      label="Range"
      options={[
        { value: 'cycle', label: 'This salary cycle' },
        { value: 'last', label: 'Last salary cycle' },
      ]}
      value="cycle"
      onChange={noop}
    />
  ),
};
