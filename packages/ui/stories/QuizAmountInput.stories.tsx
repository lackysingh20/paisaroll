import { useState } from 'react';

import { QuizAmountInput, type QuizAmountValue } from '../src';
import type { Story, StoryMeta } from './csf';

const SCALE = [0, 10_000, 25_000, 50_000, 75_000, 1_00_000, 2_00_000] as const;
const STRINGS = {
  notSure: 'Not sure',
  optional: '(optional)',
  amountA11y: (label: string, amount: string) => `${label}, ${amount}`,
  sliderA11y: (label: string) => `${label} slider`,
};

function Demo({
  initial,
  zero,
  error,
  label = 'Monthly salary, after tax',
  helper = 'It sets the size of your plan.',
}: {
  initial: QuizAmountValue | undefined;
  zero?: boolean;
  error?: string;
  label?: string;
  helper?: string;
}) {
  const [value, setValue] = useState(initial);
  return (
    <QuizAmountInput
      label={label}
      helper={helper}
      value={value}
      onChange={setValue}
      scale={SCALE}
      strings={STRINGS}
      zeroChipLabel={zero ? 'None' : undefined}
      error={error}
    />
  );
}

export default {
  title: 'Components/QuizAmountInput',
  component: QuizAmountInput,
} satisfies StoryMeta;

export const Untouched: Story = { render: () => <Demo initial={undefined} /> };
export const Amount: Story = {
  render: () => <Demo initial={{ kind: 'amount', paise: 50_000_00 }} />,
};
export const NotSure: Story = { render: () => <Demo initial={{ kind: 'unknown' }} /> };
export const WithZeroChip: Story = { render: () => <Demo initial={{ kind: 'none' }} zero /> };
export const WithError: Story = {
  render: () => (
    <Demo
      initial={{ kind: 'amount', paise: 500_00 }}
      error="Enter an amount from ₹1,000 to ₹10,00,000"
    />
  ),
};
export const LongText: Story = {
  render: () => (
    <Demo
      initial={{ kind: 'amount', paise: 9_99_99_99_999_00 }}
      zero
      label="Home & bills, with what you send for the house at home"
      helper="Rent or home-loan EMI, electricity, internet, mobile recharge, maintenance. A home-loan EMI goes here, not under loans."
    />
  ),
};
