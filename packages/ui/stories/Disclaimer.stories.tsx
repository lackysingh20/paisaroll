import { Disclaimer } from '../src';
import type { Story, StoryMeta } from './csf';

export default { title: 'Components/Disclaimer', component: Disclaimer } satisfies StoryMeta;

export const Default: Story = {
  render: () => (
    <Disclaimer text="PaisaRoll is not a bank, NBFC or SEBI-registered adviser. This is general guidance, not advice." />
  ),
};
/** DIS-2 and DIS-1 together, as on P-Plan. */
export const LongText: Story = {
  render: () => (
    <Disclaimer text="Plans, levels and ₹ a day are estimates based on what you enter. Your real numbers may differ. PaisaRoll is a money-habits coach. It is not a bank, NBFC or SEBI-registered investment adviser, and nothing in the app is investment advice." />
  ),
};
