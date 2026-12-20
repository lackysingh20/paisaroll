import { StepProgress } from '../src';
import type { Story, StoryMeta } from './csf';

export default { title: 'Components/StepProgress', component: StepProgress } satisfies StoryMeta;

export const Steps: Story = {
  render: () => (
    <>
      <StepProgress step={1} total={5} label="Step 1 of 5" />
      <StepProgress step={3} total={5} label="Step 3 of 5" />
      <StepProgress step={5} total={5} label="Step 5 of 5" />
    </>
  ),
};
