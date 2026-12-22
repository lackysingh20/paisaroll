/** `<ArtImage>`: art stills in light and dark (art-direction.md §1), faded in over `short`. */
import { durations } from '@paisaroll/design-tokens';
import { act, screen } from '@testing-library/react-native';
import type { ReactElement } from 'react';
import { AccessibilityInfo, StyleSheet } from 'react-native';

import { ArtImage, ThemeProvider } from '../src';
import { mockReduceMotion, renderThemed } from './utils';

const themed = (ui: ReactElement) => <ThemeProvider scheme="light">{ui}</ThemeProvider>;

jest.mock('expo-image', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  return { Image: View };
});

const source = { light: 1, dark: 2 };
const image = () => screen.getByTestId('art', { includeHiddenElements: true });
afterEach(() => jest.restoreAllMocks());

describe('ArtImage', () => {
  it.each(['light', 'dark'] as const)('shows the %s art at its fixed shape', async (scheme) => {
    mockReduceMotion(false);
    await renderThemed(<ArtImage source={source} aspectRatio={1.5} testID="art" />, scheme);
    expect(image().props.source).toBe(source[scheme]);
    expect(StyleSheet.flatten(image().props.style)).toMatchObject({ aspectRatio: 1.5 });
  });

  it('fades in over short', async () => {
    mockReduceMotion(false);
    await renderThemed(<ArtImage source={source} aspectRatio={1} testID="art" />);
    expect(image().props.transition).toBe(durations.short);
  });

  it('is there at once under Reduce Motion', async () => {
    mockReduceMotion(true);
    await renderThemed(<ArtImage source={source} aspectRatio={1} testID="art" />);
    expect(image().props.transition).toBe(0);
  });

  it('waits for the motion setting, so the fade is never the wrong one', async () => {
    const setting = mockReduceMotion(false);
    jest
      .spyOn(AccessibilityInfo, 'isReduceMotionEnabled')
      .mockReturnValue(new Promise<boolean>(() => undefined));
    await renderThemed(<ArtImage source={source} aspectRatio={1} testID="art" />);
    expect(image().props.source).toBeNull();
    await act(async () => setting.change(false));
    expect(image().props.source).toBe(1);
  });

  it('is decorative without a label, an image with one', async () => {
    mockReduceMotion(false);
    const view = await renderThemed(<ArtImage source={source} aspectRatio={1} testID="art" />);
    expect(screen.queryByTestId('art')).toBeNull();
    await view.rerender(
      themed(
        <ArtImage source={source} aspectRatio={1} accessibilityLabel="A bridge" testID="art" />,
      ),
    );
    expect(screen.getByRole('image', { name: 'A bridge' })).toBeOnTheScreen();
  });
});
