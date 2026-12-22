import { useState } from 'react';

import { AmountInput } from '../src';
import type { Story, StoryMeta } from './csf';

function Demo({
  initial,
  error,
  compact,
}: {
  initial: number | null;
  error?: string;
  compact?: boolean;
}) {
  const [value, setValue] = useState(initial);
  return (
    <AmountInput
      label="Amount"
      helper="What you spent"
      value={value}
      onChange={setValue}
      a11yLabel={(label, words) => `${label}, ${words}`}
      error={error ?? null}
      compact={compact}
    />
  );
}

export default { title: 'Components/AmountInput', component: AmountInput } satisfies StoryMeta;

export const Empty: Story = { render: () => <Demo initial={null} /> };
export const Filled: Story = { render: () => <Demo initial={2_40_000} /> };
/** In a list row; the row shows the label and the error. */
export const Compact: Story = { render: () => <Demo initial={null} compact /> };
export const WithError: Story = {
  render: () => <Demo initial={0} error="Enter an amount above ₹0" />,
};
