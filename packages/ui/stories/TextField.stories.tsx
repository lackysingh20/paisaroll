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
