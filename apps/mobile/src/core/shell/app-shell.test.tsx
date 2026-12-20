import { colors } from '@paisaroll/design-tokens';
import { screen, userEvent, waitFor } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';

import { createSecureTokenStore } from '@/core/api';
import { resetLaunchForTests } from '@/features/home/launch';
import {
  clearIntroSeenForTests,
  hasSeenIntro,
  markIntroSeen,
} from '@/features/intro/model/introSeen';
import { resetDraftStoreForTests, saveDraft } from '@/features/quiz/model/draft-store';
import { PARITY } from '@/features/quiz/model/fixtures';

jest.mock('react-native/Libraries/Utilities/useColorScheme', () => ({
  __esModule: true,
  default: jest.fn(() => 'light'),
}));
const useColorScheme = jest.requireMock('react-native/Libraries/Utilities/useColorScheme')
  .default as jest.Mock;

const APP = './src/app';
/** P-Home's heading is the greeting by time of day (PRD §6.2 row 1, §5.7 rule 6). */
const GREETING = /^Good (morning|afternoon|evening)/;

/** Home is for signed-in users; signed out, it sends people to the intro or Welcome (PRD §4.2). */
async function signIn() {
  await createSecureTokenStore().save({
    accessToken: 'test-access',
    accessExpiresAt: Date.now() + 15 * 60_000,
    refreshToken: 'test-refresh',
    userId: '0193a1b2-7c1a-7b3e-9f00-2a5b6c7d8e9f',
  });
}

describe('app shell', () => {
  beforeEach(() => {
    useColorScheme.mockReturnValue('light');
    resetLaunchForTests();
    resetDraftStoreForTests();
    clearIntroSeenForTests();
  });
  afterEach(() => createSecureTokenStore().clear());

  it('opens on the Home tab with its greeting', async () => {
    await signIn();
    await renderRouter(APP, { initialUrl: '/' });
    expect(await screen.findByRole('header', { name: GREETING })).toBeOnTheScreen();
    expect(screen).toHavePathname('/');
  });

  it('/spends opens the real Spends screen, which asks for tracker setup when signed out', async () => {
    await renderRouter(APP, { initialUrl: '/spends' });
    expect(screen.getByRole('header', { name: 'Spends' })).toBeOnTheScreen();
    expect(await screen.findByText('Track your salary and save for a goal')).toBeOnTheScreen();
  });

  it('/goals opens the real Goals screen, with its empty state when signed out', async () => {
    await renderRouter(APP, { initialUrl: '/goals' });
    expect(screen.getByRole('header', { name: 'Goals' })).toBeOnTheScreen();
    expect(screen.getByRole('header', { name: 'Save for what matters' })).toBeOnTheScreen();
  });

  it('/you opens the real You screen, with its settings rows when signed out', async () => {
    await renderRouter(APP, { initialUrl: '/you' });
    expect(screen.getByTestId('you-screen')).toBeOnTheScreen();
    expect(screen.getByRole('header', { name: 'You' })).toBeOnTheScreen();
    expect(await screen.findByTestId('you-row-privacy')).toBeOnTheScreen();
  });

  it('full-screen flow /quiz opens the real quiz at step 1', async () => {
    await renderRouter(APP, { initialUrl: '/quiz' });
    expect(
      await screen.findByRole('header', { name: "Step 1 of 5. Let's get to know you" }),
    ).toBeOnTheScreen();
  });

  it('full-screen flow /reveal opens the real reveal', async () => {
    await saveDraft({ answers: PARITY, step: 5, finished: true });
    await renderRouter(APP, { initialUrl: '/reveal' });
    expect(await screen.findByRole('header', { name: 'You are The Grinder' })).toBeOnTheScreen();
  });

  it.each([
    ['/monthly-read', 'Your month'],
    ['/check-in', 'Weekly check-in'],
  ])('full-screen flow %s has a stub that closes back to Home', async (url, title) => {
    await signIn();
    await renderRouter(APP, { initialUrl: url });
    expect(screen.getByRole('header', { name: title })).toBeOnTheScreen();
    await userEvent.setup().press(screen.getByRole('button', { name: 'Close' }));
    expect(await screen.findByRole('header', { name: GREETING })).toBeOnTheScreen();
    expect(screen).toHavePathname('/');
  });

  it('a flow opened from a link sits on top of the tabs', async () => {
    await signIn();
    await renderRouter(APP, { initialUrl: '/quiz' });
    expect(screen).toHavePathname('/quiz');
    await waitFor(() =>
      expect(screen.getByRole('header', { name: GREETING, hidden: true })).toBeTruthy(),
    );
  });

  it('follows the phone dark setting', async () => {
    useColorScheme.mockReturnValue('dark');
    await signIn();
    await renderRouter(APP, { initialUrl: '/' });
    expect(await screen.findByText(GREETING)).toHaveStyle({ color: colors.dark.ink });
  });
});

describe('app shell, signed-out launch (PRD §4.2, §12.1)', () => {
  beforeEach(() => {
    useColorScheme.mockReturnValue('light');
    resetLaunchForTests();
    resetDraftStoreForTests();
    clearIntroSeenForTests();
  });

  it('first launch opens P-Intro', async () => {
    await renderRouter(APP, { initialUrl: '/' });
    await waitFor(() => expect(screen).toHavePathname('/intro'));
  });

  it('finishing the intro stores "intro seen" on the device', async () => {
    await renderRouter(APP, { initialUrl: '/' });
    await waitFor(() => expect(screen).toHavePathname('/intro'));
    const user = userEvent.setup();
    await user.press(screen.getByRole('button', { name: 'Skip' }));
    await user.press(await screen.findByRole('button', { name: 'I already have an account' }));
    expect(hasSeenIntro()).toBe(true);
  });

  it('intro already seen and no session: opens P-Welcome, not the intro again', async () => {
    markIntroSeen();
    await renderRouter(APP, { initialUrl: '/' });
    await waitFor(() => expect(screen).toHavePathname('/welcome'));
  });

  it('an unfinished quiz resumes where it left off', async () => {
    markIntroSeen();
    await saveDraft({ answers: PARITY, step: 3, finished: false });
    await renderRouter(APP, { initialUrl: '/' });
    await waitFor(() => expect(screen).toHavePathname('/quiz'));
    expect(await screen.findByTestId('quiz-step-3')).toBeOnTheScreen();
  });
});
