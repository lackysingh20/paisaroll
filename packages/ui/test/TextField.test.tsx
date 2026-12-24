import { colors } from '@paisaroll/design-tokens';
import { screen, userEvent } from '@testing-library/react-native';
import { useState } from 'react';
import { AccessibilityInfo } from 'react-native';

import { TextField, ThemeProvider } from '../src';
import { renderThemed } from './utils';

function Phone({ error }: { error?: string }) {
  const [value, setValue] = useState('');
  return (
    <TextField
      label="Mobile number"
      prefix="+91"
      helper="We'll send a code to this number."
      error={error}
      value={value}
      onChangeText={setValue}
      keyboardType="number-pad"
      testID="phone"
    />
  );
}

describe('TextField', () => {
  it('is named by its visible label, shows the prefix and helper, and takes input', async () => {
    await renderThemed(<Phone />);
    const input = screen.getByLabelText('Mobile number');
    expect(screen.getByText('Mobile number')).toBeOnTheScreen();
    expect(screen.getByText('+91')).toBeOnTheScreen();
    expect(screen.getByText("We'll send a code to this number.")).toBeOnTheScreen();
    await userEvent.setup().type(input, '9876543210');
    expect(input).toHaveDisplayValue('9876543210');
  });

  it('marks optional fields in the label and the accessible name', async () => {
    await renderThemed(<TextField label="Email" optionalText="(optional)" testID="email" />);
    expect(screen.getByLabelText('Email (optional)')).toBeOnTheScreen();
  });

  it('shows an error that says how to fix it, in place of the helper', async () => {
    await renderThemed(<Phone error="Enter a valid 10-digit mobile number" />);
    expect(screen.getByText('Enter a valid 10-digit mobile number')).toHaveStyle({
      color: colors.light.error,
    });
    expect(screen.queryByText("We'll send a code to this number.")).not.toBeOnTheScreen();
    expect(screen.getByLabelText('Mobile number')).toHaveProp(
      'accessibilityHint',
      'Enter a valid 10-digit mobile number',
    );
  });

  it('code variant uses large tabular digits', async () => {
    await renderThemed(<TextField label="One-time code, 6 digits" variant="code" testID="otp" />);
    expect(screen.getByTestId('otp')).toHaveStyle({ fontSize: 20, fontVariant: ['tabular-nums'] });
  });

  it('uses theme colours in dark mode', async () => {
    await renderThemed(<TextField label="Name" testID="name" />, 'dark');
    expect(screen.getByTestId('name')).toHaveStyle({ color: colors.dark.ink });
  });

  it('announces a new error to VoiceOver (iOS has no live regions)', async () => {
    const announce = jest
      .spyOn(AccessibilityInfo, 'announceForAccessibilityWithOptions')
      .mockImplementation(() => undefined);
    const { rerender } = await renderThemed(<Phone />);
    await rerender(
      <ThemeProvider scheme="light">
        <Phone error="Enter a valid 10-digit mobile number" />
      </ThemeProvider>,
    );
    expect(announce).toHaveBeenCalledWith('Enter a valid 10-digit mobile number', { queue: true });
    announce.mockRestore();
  });
});

it.each([false, true])('takes a tap over 48 dp of its height (multiline %s)', async (multiline) => {
  await renderThemed(<TextField label="Name" testID="name" multiline={multiline} />);
  expect(screen.getByTestId('name')).toHaveStyle({ minHeight: 48 });
  // The words of a longer message start where they did: 48 is reached by the space around them.
  if (multiline) expect(screen.getByTestId('name')).toHaveStyle({ paddingVertical: 14 });
});
