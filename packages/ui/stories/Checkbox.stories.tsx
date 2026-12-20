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
