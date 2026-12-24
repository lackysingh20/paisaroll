/**
 * HM1 (interaction-pass.md §2.1; components.md §24–§25): the coin balance and the streak as pills,
 * each a picture with its label. Coins never look like money (product rule 7).
 */
import { act, screen, userEvent, waitFor, within } from '@testing-library/react-native';
import { router } from 'expo-router';
import { renderRouter } from 'expo-router/testing-library';

import { platformFetch } from '@/core/api/platform-fetch';
import {
  createMemoryOutbox,
  resetEntriesOutboxForTests,
} from '@/features/spends/testing/memory-outbox';

import { homeRoutes, NOW, serve, signIn, signOut, STREAK, wordsIn } from './testing/signed-in-home';

jest.mock('@/core/api/platform-fetch', () => ({ platformFetch: jest.fn() }));
jest.mock('@/core/outbox/OutboxProvider', () =>
  jest
    .requireActual<typeof import('@/features/spends/testing/memory-outbox')>(
      '@/features/spends/testing/memory-outbox',
    )
    .mockOutboxProvider(),
);

const APP = './src/app';
const user = () => userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
const HIDDEN = { includeHiddenElements: true };
const streak = (over: Partial<typeof STREAK>) => ({
  'GET /streak': { status: 200, body: { ...STREAK, ...over } },
});

beforeEach(async () => {
  jest.useFakeTimers({ now: NOW, advanceTimers: true });
  resetEntriesOutboxForTests(createMemoryOutbox({ now: () => Date.now() }));
  await signIn();
});
afterEach(async () => {
  jest.useRealTimers();
  await signOut();
});

describe('Home coin pill (HM1)', () => {
  it('a coin beside the balance, in a pill that opens Rewards', async () => {
    serve(homeRoutes());
    await renderRouter(APP, { initialUrl: '/' });
    const pill = await screen.findByTestId('home-coins-open');
    expect(within(pill).getByTestId('coin-mark', HIDDEN)).toBeOnTheScreen();
    expect(within(pill).getByText('100 coins')).toBeOnTheScreen();
    expect(pill).toHaveStyle({ borderRadius: 999, minHeight: 40 });
    expect(pill).toHaveAccessibleName('100 coins. Opens rewards.');
    await user().press(pill);
    await waitFor(() => expect(screen).toHavePathname('/rewards'));
  });

  it('never looks like money: no ₹ or rupees, and nothing written on the coin', async () => {
    serve(homeRoutes());
    await renderRouter(APP, { initialUrl: '/' });
    await screen.findByTestId('home-coins-open');
    expect(wordsIn('home-coins-open').join(' ')).not.toMatch(/₹|rupee|Rs\b|\$/i);
    expect(screen.getByTestId('coin-mark', HIDDEN)).toHaveTextContent('');
  });
});

describe('Home streak chip (HM1)', () => {
  it('a flame beside the day count, in a pill that opens how streaks work', async () => {
    serve(homeRoutes());
    await renderRouter(APP, { initialUrl: '/' });
    const chip = await screen.findByTestId('home-streak-open');
    expect(within(chip).getByTestId('streak-flame', HIDDEN)).toBeOnTheScreen();
    expect(within(chip).getByText('6-day streak')).toBeOnTheScreen();
    expect(within(chip).queryAllByTestId('streak-freeze', HIDDEN)).toHaveLength(0);
    expect(chip).toHaveStyle({ borderRadius: 999, minHeight: 40 });
    expect(chip).toHaveAccessibleName('6-day streak');
    await user().press(chip);
    await waitFor(() => expect(screen).toHavePathname('/rewards/streak'));
  });

  it.each([
    [1, '1 streak freeze ready.'],
    [2, '2 streak freezes ready.'],
  ])('one snowflake for each freeze held (%i), and says so', async (freezesHeld, value) => {
    serve(homeRoutes(streak({ freezesHeld })));
    await renderRouter(APP, { initialUrl: '/' });
    const chip = await screen.findByTestId('home-streak-open');
    expect(within(chip).getAllByTestId('streak-freeze', HIDDEN)).toHaveLength(freezesHeld);
    expect(chip).toHaveAccessibleName('6-day streak');
    expect(chip).toHaveAccessibilityValue({ text: value });
  });

  it('no streak yet: "Start a streak", with no urgency or blame', async () => {
    serve(homeRoutes(streak({ current: 0, lastLoggedDay: null, freezesHeld: 1 })));
    await renderRouter(APP, { initialUrl: '/' });
    const chip = await screen.findByTestId('home-streak-open');
    expect(chip).toHaveAccessibleName('Start a streak');
    expect(chip).toHaveAccessibilityValue({ text: '1 streak freeze ready.' });
    expect(wordsIn('home-streak-open').join(' ')).not.toMatch(
      /lose|lost|broke|miss|hurry|last chance|\bonly\b|expire|don.t/i,
    );
  });
});

// PRD §3.2 "Cached content": in the iOS nightly 51412895791 the refresh after a save took longer than
// the app's 15 s limit, and both pills went away although they had loaded.
describe('Home pills when a refresh fails', () => {
  it('keeps the coins and the streak it had, and takes the new ones once a refresh works', async () => {
    serve(homeRoutes());
    await renderRouter(APP, { initialUrl: '/' });
    await screen.findByTestId('home-coins-open');
    await screen.findByTestId('home-streak-open');

    serve({ ...homeRoutes(), 'GET /coins': 'network', 'GET /streak': 'network' });
    jest.mocked(platformFetch).mockClear();
    await act(async () => router.push('/bills'));
    await act(async () => router.back());
    await waitFor(() => {
      const asked = jest.mocked(platformFetch).mock.calls.map(([r]) => new URL(r.url).pathname);
      expect(asked).toEqual(expect.arrayContaining(['/coins', '/streak']));
    });
    await act(async () => jest.advanceTimersByTimeAsync(100));
    expect(screen).toHavePathname('/');
    expect(screen.getByTestId('home-greeting')).toBeOnTheScreen();
    expect(screen.getByTestId('home-coins-open')).toHaveAccessibleName('100 coins. Opens rewards.');
    expect(screen.getByTestId('home-streak-open')).toHaveAccessibleName('6-day streak');

    serve(homeRoutes(streak({ current: 7 })));
    await act(async () => router.push('/bills'));
    await act(async () => router.back());
    await waitFor(() =>
      expect(screen.getByTestId('home-streak-open')).toHaveAccessibleName('7-day streak'),
    );
  });
});

// Lane E hand-off (offline-sync.md §1): coins and the streak are readable offline, so a cold start
// with no connection shows the last values the phone kept, the same pills, nothing new.
describe('Home pills on a cold start offline', () => {
  const kept = (key: 'GET /coins' | 'GET /streak') => (homeRoutes()[key] as { body: unknown }).body;

  it('shows the coins and the streak last kept on the phone', async () => {
    const outbox = createMemoryOutbox({ now: () => Date.now() });
    outbox.saveSnapshot('coins', kept('GET /coins'));
    outbox.saveSnapshot('streak', kept('GET /streak'));
    resetEntriesOutboxForTests(outbox);
    serve({ ...homeRoutes(), 'GET /coins': 'network', 'GET /streak': 'network' });
    await renderRouter(APP, { initialUrl: '/' });
    expect(await screen.findByTestId('home-coins-open')).toHaveAccessibleName(
      '100 coins. Opens rewards.',
    );
    expect(screen.getByTestId('home-streak-open')).toHaveAccessibleName('6-day streak');
  });

  it('keeps what it loads online for the next start', async () => {
    const outbox = createMemoryOutbox({ now: () => Date.now() });
    resetEntriesOutboxForTests(outbox);
    serve(homeRoutes(streak({ current: 7 })));
    await renderRouter(APP, { initialUrl: '/' });
    await waitFor(() =>
      expect(screen.getByTestId('home-streak-open')).toHaveAccessibleName('7-day streak'),
    );
    expect(outbox.snapshot('streak')?.value).toMatchObject({ current: 7 });
    expect(outbox.snapshot('coins')?.value).toEqual(kept('GET /coins'));
  });
});
