import { colors } from '@paisaroll/design-tokens';
import { screen, userEvent } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';

jest.mock('react-native/Libraries/Utilities/useColorScheme', () => ({
  __esModule: true,
  default: jest.fn(() => 'light'),
}));
const useColorScheme = jest.requireMock('react-native/Libraries/Utilities/useColorScheme')
  .default as jest.Mock;

const APP = './src/app';

describe('app shell', () => {
  beforeEach(() => useColorScheme.mockReturnValue('light'));

  it('opens on the Home tab with its empty state', async () => {
    await renderRouter(APP, { initialUrl: '/' });
    expect(screen).toHavePathname('/');
    expect(screen.getByRole('header', { name: 'Home' })).toBeOnTheScreen();
    expect(screen.getByRole('header', { name: 'Your day shows up here' })).toBeOnTheScreen();
  });

  it.each([
    ['/spends', 'Spends', 'No spends yet'],
    ['/goals', 'Goals', 'No goals yet'],
    ['/you', 'You', 'Your profile and settings'],
  ])('%s shows its placeholder', async (url, title, empty) => {
    await renderRouter(APP, { initialUrl: url });
    expect(screen.getByRole('header', { name: title })).toBeOnTheScreen();
    expect(screen.getByRole('header', { name: empty })).toBeOnTheScreen();
  });

  it.each([
    ['/quiz', 'Money level quiz'],
    ['/reveal', 'Your money level'],
    ['/monthly-read', 'Your month'],
    ['/check-in', 'Weekly check-in'],
  ])('full-screen flow %s has a stub that closes back to Home', async (url, title) => {
    await renderRouter(APP, { initialUrl: url });
    expect(screen.getByRole('header', { name: title })).toBeOnTheScreen();
    await userEvent.setup().press(screen.getByRole('button', { name: 'Close' }));
    expect(screen).toHavePathname('/');
  });

  it('a flow opened from a link sits on top of the tabs', async () => {
    await renderRouter(APP, { initialUrl: '/quiz' });
    expect(screen).toHavePathname('/quiz');
    expect(screen.getByRole('header', { name: 'Home', hidden: true })).toBeTruthy();
  });

  it('follows the phone dark setting', async () => {
    useColorScheme.mockReturnValue('dark');
    await renderRouter(APP, { initialUrl: '/' });
    expect(screen.getByText('Home')).toHaveStyle({ color: colors.dark.ink });
  });
});
