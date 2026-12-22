/** The seven-day streak strip on P-Rewards and P-StreakSheet (interaction-pass.md RW1; Q37). */
import { colors, durations } from '@paisaroll/design-tokens';
import { ThemeProvider } from '@paisaroll/ui';
import { act, render, screen, userEvent, waitFor, within } from '@testing-library/react-native';
import { router } from 'expo-router';
import { renderRouter } from 'expo-router/testing-library';
import { Animated, StyleSheet } from 'react-native';

import { createSecureTokenStore, type components } from '@/core/api';
import { TransportError } from '@/core/api/errors';
import { platformFetch } from '@/core/api/platform-fetch';
import { resetMemoryCacheForTests } from '@/features/spends/data/remote';
import {
  createMemoryOutbox,
  resetEntriesOutboxForTests,
} from '@/features/spends/testing/memory-outbox';
import { resetToastForTests } from '@/features/spends/ui/Toast';

import { StreakStrip } from './ui/StreakStrip';

jest.mock('@/core/api/platform-fetch', () => ({ platformFetch: jest.fn() }));
jest.mock('@/core/outbox/OutboxProvider', () =>
  jest
    .requireActual<typeof import('@/features/spends/testing/memory-outbox')>(
      '@/features/spends/testing/memory-outbox',
    )
    .mockOutboxProvider(),
);

type StreakWeek = components['schemas']['StreakWeek'];
type State = StreakWeek['days'][number]['state'];

const APP = './src/app';
/** Thursday 10 Dec 2026, 11:30 am IST. */
const NOW = Date.UTC(2026, 11, 10, 6, 0);

/** 4–10 December with these states. */
const days = (...states: State[]) =>
  states.map((state, i) => ({ date: `2026-12-${String(4 + i).padStart(2, '0')}`, state }));
const MIXED = days('logged', 'logged', 'frozen', 'logged', 'logged', 'none', 'today');
const STREAK: StreakWeek = {
  current: 4,
  best: 6,
  freezesHeld: 1,
  todayLogged: false,
  lastLoggedDay: '2026-12-08',
  days: MIXED,
};
const COINS = { balance: 120, nextExpiry: null, tasks: [] };

let streak: object;
/** Reads fail; writes still work. */
let offline: boolean;
function serve(extra: Record<string, unknown> = {}) {
  (platformFetch as jest.Mock).mockImplementation(async (req: Request) => {
    const key = `${req.method} ${new URL(req.url).pathname}`;
    if (offline && req.method === 'GET') throw new TransportError('network');
    const bodies: Record<string, unknown> = {
      'GET /coins': COINS,
      'GET /streak': streak,
      'GET /badges': { badges: [] },
      ...extra,
    };
    return key in bodies ? Response.json(bodies[key]) : new Response(null, { status: 404 });
  });
}

const user = () => userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
const cell = (date: string) => screen.getByTestId(`streak-day-${date}`);
const styleOf = (date: string) => StyleSheet.flatten(cell(date).props.style);
const cellNames = () =>
  screen.getAllByTestId(/^streak-day-/).map((c) => c.props.accessibilityLabel as string);

beforeEach(async () => {
  jest.useFakeTimers({ now: NOW, advanceTimers: true });
  streak = STREAK;
  offline = false;
  resetEntriesOutboxForTests(createMemoryOutbox({ now: () => Date.now() }));
  resetMemoryCacheForTests();
  resetToastForTests();
  await createSecureTokenStore().save({
    accessToken: 'a',
    accessExpiresAt: NOW + 3_600_000,
    refreshToken: 'r',
    userId: '0193a1b2-7c1a-7b3e-9f00-2a5b6c7d8e9f',
  });
});

afterEach(async () => {
  jest.restoreAllMocks();
  jest.useRealTimers();
  await createSecureTokenStore().clear();
});

describe('StreakStrip', () => {
  const strip = (week = MIXED, scheme: 'light' | 'dark' = 'light') =>
    render(
      <ThemeProvider scheme={scheme}>
        <StreakStrip days={week} />
      </ThemeProvider>,
    );

  it('names each day and its state, oldest first', async () => {
    await strip();
    expect(cellNames()).toEqual([
      'Friday 4 December: Logged',
      'Saturday 5 December: Logged',
      'Sunday 6 December: Freeze used',
      'Monday 7 December: Logged',
      'Tuesday 8 December: Logged',
      'Wednesday 9 December: Nothing logged',
      'Today, Thursday 10 December: Nothing logged',
    ]);
  });

  it.each(['light', 'dark'] as const)(
    'logged is filled, frozen has a snowflake, today is outlined, an empty day is plain (%s)',
    async (scheme) => {
      await strip(MIXED, scheme);
      const c = colors[scheme];
      expect(styleOf('2026-12-04').backgroundColor).toBe(c.primary);
      expect(styleOf('2026-12-10')).toMatchObject({ borderWidth: 2, borderColor: c.ink });
      expect(styleOf('2026-12-10').backgroundColor).toBeUndefined();
      expect(styleOf('2026-12-09').backgroundColor).toBeUndefined();
      expect(styleOf('2026-12-09').borderWidth).toBeUndefined();
      const HIDDEN = { includeHiddenElements: true };
      expect(within(cell('2026-12-06')).getByTestId('snowflake', HIDDEN)).toBeOnTheScreen();
      expect(within(cell('2026-12-04')).queryByTestId('snowflake', HIDDEN)).toBeNull();
    },
  );

  it('today, once logged, is filled and still outlined', async () => {
    await strip(days('none', 'none', 'none', 'none', 'none', 'none', 'logged'));
    expect(styleOf('2026-12-10')).toMatchObject({
      backgroundColor: colors.light.primary,
      borderWidth: 2,
      borderColor: colors.light.ink,
    });
    expect(cellNames().at(-1)).toBe('Today, Thursday 10 December: Logged');
  });

  it('says every state in words under the circles, with no word of blame', async () => {
    await strip();
    for (const word of ['Logged', 'Freeze used', 'Nothing logged', 'Today'])
      expect(screen.getByText(word, { includeHiddenElements: true })).toBeTruthy();
    const words = JSON.stringify(screen.toJSON());
    expect(words).not.toMatch(/miss|lost|broke|fail|forgot|skipp/i);
  });
});

describe('P-Rewards and P-StreakSheet', () => {
  it('P-Rewards shows the strip in the streak card', async () => {
    serve();
    await renderRouter(APP, { initialUrl: '/rewards' });
    const card = await screen.findByTestId('rewards-streak');
    expect(within(card).getAllByTestId(/^streak-day-/)).toHaveLength(7);
  });

  it('P-StreakSheet shows it above the rules', async () => {
    serve();
    await renderRouter(APP, { initialUrl: '/rewards/streak' });
    expect(await screen.findByTestId('streak-strip')).toBeOnTheScreen();
    expect(screen.getByText(/covers one missed day/)).toBeOnTheScreen();
  });

  it('an answer without the days (an older server): the card without the strip', async () => {
    const { days: _, ...old } = STREAK;
    streak = old;
    serve();
    await renderRouter(APP, { initialUrl: '/rewards' });
    expect(await screen.findByText('4-day streak')).toBeOnTheScreen();
    expect(screen.queryByTestId('streak-strip')).toBeNull();
  });

  it('buying a freeze keeps the strip', async () => {
    const { days: _, ...bought } = { ...STREAK, freezesHeld: 2 };
    serve({ 'POST /streak/freezes': { streak: bought, coins: { ...COINS, balance: 70 } } });
    await renderRouter(APP, { initialUrl: '/rewards' });
    await user().press(await screen.findByTestId('rewards-get-freeze'));
    await screen.findByTestId('rewards-freeze-confirm');
    offline = true; // nothing loads again after the purchase, so what it stored stays on screen
    await user().press(screen.getByTestId('rewards-freeze-confirm'));
    await waitFor(() => expect(screen).toHavePathname('/rewards'));
    expect(await screen.findByText('2 streak freezes ready')).toBeOnTheScreen();
    expect(screen.getByTestId('streak-strip')).toBeOnTheScreen();
  });

  it('the count crossfades over short when today is logged', async () => {
    serve();
    await renderRouter(APP, { initialUrl: '/rewards' });
    await screen.findByText('4-day streak');
    await act(async () => router.push('/rewards/streak'));
    await screen.findByTestId('rewards-streak-sheet');
    streak = {
      ...STREAK,
      current: 5,
      todayLogged: true,
      days: days('logged', 'logged', 'frozen', 'logged', 'logged', 'none', 'logged'),
    };
    const timing = jest.spyOn(Animated, 'timing');
    await user().press(screen.getByTestId('rewards-streak-close'));
    expect(await screen.findByText('5-day streak')).toBeOnTheScreen();
    expect(
      timing.mock.calls.some(([, c]) => c.toValue === 1 && c.duration === durations.short),
    ).toBe(true);
    expect(cellNames().at(-1)).toBe('Today, Thursday 10 December: Logged');
  });
});
