import { colors } from '@paisaroll/design-tokens';
import { screen } from '@testing-library/react-native';

import { ProvisionalChip } from '../src';
import { renderThemed } from './utils';

describe('ProvisionalChip', () => {
  it.each(['light', 'dark'] as const)('an outlined label in %s', async (scheme) => {
    await renderThemed(<ProvisionalChip label="Provisional" testID="chip" />, scheme);
    const c = colors[scheme];
    expect(screen.getByTestId('chip')).toHaveStyle({
      borderColor: c['border.control'],
      borderWidth: 1,
    });
    expect(screen.getByText('Provisional')).toHaveStyle({ color: c['text.2'] });
  });
});
