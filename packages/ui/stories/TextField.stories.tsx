import { TextField } from '../src';
import { noop, type Story, type StoryMeta } from './csf';

export default { title: 'Components/TextField', component: TextField } satisfies StoryMeta;

export const Phone: Story = {
  render: () => (
    <TextField label="Mobile number" prefix="+91" value="98765 43210" onChangeText={noop} />
  ),
};
export const Optional: Story = {
  render: () => (
    <TextField
      label="Invite code"
      optionalText="(optional)"
      helper="From a friend's invite"
      value=""
      onChangeText={noop}
    />
  ),
};
export const Code: Story = {
  render: () => (
    <TextField label="6-digit code" variant="code" value="123456" onChangeText={noop} />
  ),
};
export const WithError: Story = {
  render: () => (
    <TextField
      label="Mobile number"
      prefix="+91"
      value="98765"
      error="Enter a 10-digit mobile number"
      onChangeText={noop}
    />
  ),
};
export const Empty: Story = {
  render: () => <TextField label="Mobile number" prefix="+91" value="" onChangeText={noop} />,
};
export const Disabled: Story = {
  render: () => (
    <TextField
      label="Mobile number"
      prefix="+91"
      value="98765 43210"
      editable={false}
      onChangeText={noop}
    />
  ),
};
export const LongText: Story = {
  render: () => (
    <>
      <TextField
        label="What do you want to save for this year?"
        optionalText="(optional)"
        helper="A name only you see. You can change it later, and nothing you saved is lost."
        value="A second-hand bike for the ride to work"
        onChangeText={noop}
      />
      <TextField
        label="Your spends"
        value="Lunch 250, auto 80, chai 20, groceries 1,240 and 500 for petrol yesterday"
        error="Fix or remove the lines above to save. Each one needs an amount."
        multiline
        onChangeText={noop}
      />
    </>
  ),
};
