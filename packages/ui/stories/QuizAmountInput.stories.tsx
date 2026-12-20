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

function Demo({ initial, zero }: { initial: QuizAmountValue | undefined; zero?: boolean }) {
  const [value, setValue] = useState(initial);
  return (
    <QuizAmountInput
      label="Monthly salary, after tax"
      helper="It sets the size of your plan."
      value={value}
      onChange={setValue}
      scale={SCALE}
      strings={STRINGS}
      zeroChipLabel={zero ? 'None' : undefined}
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
