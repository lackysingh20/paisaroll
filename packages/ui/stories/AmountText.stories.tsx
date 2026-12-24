import { paise } from '@paisaroll/engine';

import { AmountText } from '../src';
import type { Story, StoryMeta } from './csf';

export default { title: 'Components/AmountText', component: AmountText } satisfies StoryMeta;

export const Sizes: Story = {
  render: () => (
    <>
      <AmountText paise={paise(1_00_00_000)} variant="amountXL" />
      <AmountText paise={paise(25_00_000)} variant="amountL" />
      <AmountText paise={paise(24_000)} variant="amountM" />
    </>
  ),
};
/** The largest amount the app shows. */
export const LongText: Story = {
  render: () => <AmountText paise={paise(99_99_99_999_00)} variant="amountXL" />,
};
