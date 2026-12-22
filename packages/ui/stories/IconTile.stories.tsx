import { CATEGORY_IDS } from '@paisaroll/engine';

import { categoryIcons, IconTile } from '../src';
import type { Story, StoryMeta } from './csf';

export default { title: 'Components/IconTile', component: IconTile } satisfies StoryMeta;

export const Categories: Story = {
  render: () => (
    <>
      {CATEGORY_IDS.map((c) => (
        <IconTile key={c} name={categoryIcons[c]} />
      ))}
    </>
  ),
};
