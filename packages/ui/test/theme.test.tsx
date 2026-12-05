import { colors } from '@paisaroll/design-tokens';
import { render, screen } from '@testing-library/react-native';
import { Text as RNText } from 'react-native';

import { ThemeProvider, useTheme } from '../src';

jest.mock('react-native/Libraries/Utilities/useColorScheme', () => ({
  __esModule: true,
  default: jest.fn(() => 'light'),
}));
const useColorScheme = jest.requireMock('react-native/Libraries/Utilities/useColorScheme')
  .default as jest.Mock;

function Probe() {
  const theme = useTheme();
  return <RNText>{`${theme.scheme} ${theme.colors.bg}`}</RNText>;
}

describe('ThemeProvider', () => {
  it('follows the phone setting and updates live when it changes', async () => {
    useColorScheme.mockReturnValue('light');
    const { rerender } = await render(
      <ThemeProvider>
        <Probe />
      </ThemeProvider>,
    );
    expect(screen.getByText(`light ${colors.light.bg}`)).toBeOnTheScreen();

    useColorScheme.mockReturnValue('dark');
    await rerender(
      <ThemeProvider>
        <Probe />
      </ThemeProvider>,
    );
    expect(screen.getByText(`dark ${colors.dark.bg}`)).toBeOnTheScreen();
  });

  it('falls back to light when the phone reports no preference', async () => {
    useColorScheme.mockReturnValue(null);
    await render(
      <ThemeProvider>
        <Probe />
      </ThemeProvider>,
    );
    expect(screen.getByText(`light ${colors.light.bg}`)).toBeOnTheScreen();
  });

  it('useTheme throws outside a provider', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
    await expect(render(<Probe />)).rejects.toThrow('inside <ThemeProvider>');
  });
});
