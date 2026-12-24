import { useState } from 'react';

import { AmountInput } from '../src';
import { noop, type Story, type StoryMeta } from './csf';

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
export const LongText: Story = {
  render: () => (
    <AmountInput
      label="How much do you want in your emergency fund?"
      helper="Six months of salary is a full fund. Start with one month, and add to it when you can."
      value={99_99_99_999_00}
      onChange={noop}
      a11yLabel={(label, words) => `${label}, ${words}`}
      error={null}
    />
  ),
};
