import { useState } from 'react';

import { Slider } from '../src';
import type { Story, StoryMeta } from './csf';

function Demo({ initial, dimmed }: { initial: number | null; dimmed?: boolean }) {
  const [index, setIndex] = useState(initial);
  return (
    <Slider
      steps={7}
      index={index}
      onChange={setIndex}
      dimmed={dimmed}
      accessibilityLabel="Monthly salary"
      valueText={index === null ? 'Not set' : `Step ${index + 1} of 7`}
    />
  );
}

export default { title: 'Components/Slider', component: Slider } satisfies StoryMeta;

export const Untouched: Story = { render: () => <Demo initial={null} /> };
export const Set: Story = { render: () => <Demo initial={3} /> };
export const Dimmed: Story = { render: () => <Demo initial={3} dimmed /> };
