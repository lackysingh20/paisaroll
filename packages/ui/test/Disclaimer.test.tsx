import { colors } from '@paisaroll/design-tokens';
import { screen } from '@testing-library/react-native';

import { Disclaimer } from '../src';
import { renderThemed } from './utils';

describe('Disclaimer', () => {
  it.each(['light', 'dark'] as const)('shows the notice in body text.2 in %s', async (scheme) => {
    await renderThemed(<Disclaimer text="Not a bank." testID="dis" />, scheme);
    expect(screen.getByTestId('dis')).toBeOnTheScreen();
    expect(screen.getByText('Not a bank.')).toHaveStyle({
      color: colors[scheme]['text.2'],
      fontSize: 16,
    });
  });
});
