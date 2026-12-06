import { colors } from '@paisaroll/design-tokens';
import { screen, userEvent } from '@testing-library/react-native';
import { useState } from 'react';

import { Checkbox } from '../src';
import { renderThemed } from './utils';

function Consent({ error }: { error?: boolean }) {
  const [checked, setChecked] = useState(false);
  return (
    <Checkbox
      label="I agree to the Terms and Privacy Policy"
      checked={checked}
      onChange={setChecked}
      error={error}
    />
  );
}

describe('Checkbox', () => {
  it('starts unticked and the whole row toggles it', async () => {
    const user = userEvent.setup();
    await renderThemed(<Consent />);
    const box = screen.getByRole('checkbox', { name: 'I agree to the Terms and Privacy Policy' });
    expect(box).not.toBeChecked();
    await user.press(box);
    expect(box).toBeChecked();
    await user.press(box);
    expect(box).not.toBeChecked();
  });

  it('is at least 48 tall', async () => {
    await renderThemed(<Consent />);
    expect(screen.getByRole('checkbox')).toHaveStyle({ minHeight: 48 });
  });

  it('can be disabled', async () => {
    const onChange = jest.fn();
    await renderThemed(<Checkbox label="Locked" checked={false} onChange={onChange} disabled />);
    await userEvent.setup().press(screen.getByRole('checkbox'));
    expect(onChange).not.toHaveBeenCalled();
    expect(screen.getByRole('checkbox')).toBeDisabled();
  });

  it('shows the error border on an unticked required box', async () => {
    const { toJSON } = await renderThemed(<Consent error />);
    expect(JSON.stringify(toJSON())).toContain(colors.light.error);
  });
});
