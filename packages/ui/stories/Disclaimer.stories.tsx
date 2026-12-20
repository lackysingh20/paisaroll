import { Disclaimer } from '../src';
import type { Story, StoryMeta } from './csf';

export default { title: 'Components/Disclaimer', component: Disclaimer } satisfies StoryMeta;

export const Default: Story = {
  render: () => (
    <Disclaimer text="PaisaRoll is not a bank, NBFC or SEBI-registered adviser. This is general guidance, not advice." />
  ),
};
