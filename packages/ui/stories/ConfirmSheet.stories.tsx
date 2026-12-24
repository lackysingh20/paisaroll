import { ConfirmSheet } from '../src';
import { noop, type Story, type StoryMeta } from './csf';

const Sheet = () => (
  <ConfirmSheet
    visible
    title="Delete this goal?"
    body="Its deposits stay in your history."
    cancelLabel="Keep goal"
    confirmLabel="Delete goal"
    destructive
    onCancel={noop}
    onConfirm={noop}
  />
);

// A sheet is a modal: one theme per story.
export default { title: 'Components/ConfirmSheet', component: ConfirmSheet } satisfies StoryMeta;

export const Light: Story = { render: Sheet, parameters: { scheme: 'light' } };
export const Dark: Story = { render: Sheet, parameters: { scheme: 'dark' } };
export const Standard: Story = {
  render: () => (
    <ConfirmSheet
      visible
      title="Reset every category?"
      body="Every category goes back to its usual bucket from this cycle."
      cancelLabel="Keep my buckets"
      confirmLabel="Reset"
      onCancel={noop}
      onConfirm={noop}
    />
  ),
  parameters: { scheme: 'light' },
};
export const LongText: Story = {
  render: () => (
    <ConfirmSheet
      visible
      title="Delete the spends and bills that came from this statement?"
      body="Your other entries stay. Coins from this goal that you haven’t spent will be taken back, and the money you saved goes back to your spending balance."
      cancelLabel="Keep my spends and bills"
      confirmLabel="Delete the spends and bills"
      destructive
      onCancel={noop}
      onConfirm={noop}
    />
  ),
  parameters: { scheme: 'light' },
};
