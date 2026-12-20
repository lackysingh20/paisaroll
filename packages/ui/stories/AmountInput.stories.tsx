import { useState } from 'react';

import { AmountInput } from '../src';
import type { Story, StoryMeta } from './csf';

function Demo({ initial, error }: { initial: number | null; error?: string }) {
  const [value, setValue] = useState(initial);
  return (
    <AmountInput
      label="Amount"
      helper="What you spent"
      value={value}
      onChange={setValue}
      a11yLabel={(label, words) => `${label}, ${words}`}
      error={error ?? null}
    />
  );
}

export default { title: 'Components/AmountInput', component: AmountInput } satisfies StoryMeta;

export const Empty: Story = { render: () => <Demo initial={null} /> };
export const Filled: Story = { render: () => <Demo initial={2_40_000} /> };
export const WithError: Story = {
  render: () => <Demo initial={0} error="Enter an amount above ₹0" />,
};
