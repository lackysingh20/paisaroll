import { colors, typeScale } from '@paisaroll/design-tokens';
import { screen } from '@testing-library/react-native';

import { Text } from '../src';
import { renderThemed } from './utils';

describe('Text', () => {
  it('defaults to body in ink', async () => {
    await renderThemed(<Text>Salary aayi</Text>);
    expect(screen.getByText('Salary aayi')).toHaveStyle({
      fontSize: typeScale.body.fontSize,
      lineHeight: typeScale.body.lineHeight,
      color: colors.light.ink,
    });
  });

  it('follows the type scale and the theme colour', async () => {
    await renderThemed(
      <Text variant="title1" color="text.2">
        Your plan
      </Text>,
      'dark',
    );
    expect(screen.getByText('Your plan')).toHaveStyle({
      fontSize: 28,
      lineHeight: 34,
      color: colors.dark['text.2'],
    });
  });

  it('uses the Plus Jakarta Sans face for the weight (iOS PostScript name)', async () => {
    await renderThemed(<Text variant="display">The Grinder</Text>);
    expect(screen.getByText('The Grinder')).toHaveStyle({
      fontFamily: 'PlusJakartaSans-ExtraBold',
    });
  });

  it('keeps font scaling on', async () => {
    await renderThemed(<Text>Scale me</Text>);
    expect(screen.getByText('Scale me')).not.toHaveProp('allowFontScaling', false);
  });

  it('uses tabular figures only for amount styles', async () => {
    await renderThemed(
      <>
        <Text variant="amountL">123</Text>
        <Text variant="body">456</Text>
      </>,
    );
    expect(screen.getByText('123')).toHaveStyle({ fontVariant: ['tabular-nums'] });
    expect(screen.getByText('456')).not.toHaveStyle({ fontVariant: ['tabular-nums'] });
  });
});
