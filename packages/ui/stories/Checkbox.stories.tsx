import { Checkbox } from '../src';
import { noop, type Story, type StoryMeta } from './csf';

export default { title: 'Components/Checkbox', component: Checkbox } satisfies StoryMeta;

export const States: Story = {
  render: () => (
    <>
      <Checkbox label="I agree to the Terms and Privacy Policy" checked={false} onChange={noop} />
      <Checkbox label="Send me account updates" checked onChange={noop} />
      <Checkbox
        label="I agree to the Terms and Privacy Policy"
        checked={false}
        error
        onChange={noop}
      />
      <Checkbox label="Send me offers" checked={false} disabled onChange={noop} />
    </>
  ),
};
export const WithError: Story = {
  render: () => (
    <Checkbox
      label="I agree to the Terms and Privacy Policy"
      checked={false}
      error
      onChange={noop}
    />
  ),
};
export const Disabled: Story = {
  render: () => (
    <>
      <Checkbox label="Send me offers" checked={false} disabled onChange={noop} />
      <Checkbox label="Send me account updates" checked disabled onChange={noop} />
    </>
  ),
};
/** P-StmtUpload's, the longest in the app. */
export const LongText: Story = {
  render: () => (
    <Checkbox
      label="I allow PaisaRoll to read this statement once to find my salary, bills and spending pattern. The file is deleted right after reading, and the PDF’s file password is never saved. It won’t be shared with anyone."
      checked
      onChange={noop}
    />
  ),
};
