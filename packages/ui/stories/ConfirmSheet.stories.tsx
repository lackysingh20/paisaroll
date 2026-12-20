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
