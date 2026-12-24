import { BottomSheet, Text } from '../src';
import { noop, type Story, type StoryMeta } from './csf';

const Sheet = () => (
  <BottomSheet visible onClose={noop}>
    <Text variant="title3">How streaks work</Text>
    <Text>Log one spend, or mark No spend today, to keep your streak.</Text>
  </BottomSheet>
);

// A sheet is a modal: one theme per story, so two sheets never open at once.
export default { title: 'Components/BottomSheet', component: BottomSheet } satisfies StoryMeta;

export const Light: Story = { render: Sheet, parameters: { scheme: 'light' } };
export const Dark: Story = { render: Sheet, parameters: { scheme: 'dark' } };
/** Taller than the screen, so it scrolls. */
export const LongText: Story = {
  render: () => (
    <BottomSheet visible onClose={noop}>
      <Text variant="title3">How streaks work</Text>
      {Array.from({ length: 12 }, (_, i) => (
        <Text key={i}>
          Log at least one spend, or tap “No spend today”, every day to keep your streak going. A
          frozen day keeps your streak going but doesn’t add a day to it.
        </Text>
      ))}
    </BottomSheet>
  ),
  parameters: { scheme: 'light' },
};
