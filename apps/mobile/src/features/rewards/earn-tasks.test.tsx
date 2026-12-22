/**
 * RW2 (interaction-pass.md §2.7; components.md §11 Task): each earn task opens the place where it is
 * done, and the 7-day task draws its progress. A tap never earns coins by itself.
 */
import { screen, userEvent, waitFor, within } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';

import { platformFetch } from '@/core/api/platform-fetch';
import {
  homeRoutes,
  NOW,
  serve,
  signIn,
  signOut,
  STREAK,
  wordsIn,
} from '@/features/home/testing/signed-in-home';
import {
  createMemoryOutbox,
  resetEntriesOutboxForTests,
  type Outbox,
} from '@/features/spends/testing/memory-outbox';

import type { CoinTask } from './model/rewards';

jest.mock('@/core/api/platform-fetch', () => ({ platformFetch: jest.fn() }));
jest.mock('@/core/outbox/OutboxProvider', () =>
  jest
    .requireActual<typeof import('@/features/spends/testing/memory-outbox')>(
      '@/features/spends/testing/memory-outbox',
    )
    .mockOutboxProvider(),
);

const APP = './src/app';
const HIDDEN = { includeHiddenElements: true };
const user = () => userEvent.setup({ advanceTimers: jest.advanceTimersByTime });

const WEEK: CoinTask = {
  reason: 'streak_week',
  coins: 20,
  state: 'in_progress',
  progress: { done: 1, total: 7 },
};
const NO_SPEND: CoinTask = {
  reason: 'no_spend_day',
  coins: 5,
  state: 'available',
  progress: { done: 2, total: 8 },
};
const SETUP: CoinTask = { reason: 'tracker_setup', coins: 50, state: 'available', progress: null };
const GOAL: CoinTask = { reason: 'first_goal', coins: 25, state: 'available', progress: null };
const REFERRAL: CoinTask = {
  reason: 'referral',
  coins: 100,
  state: 'available',
  progress: { done: 0, total: 5 },
};

let outbox: Outbox;
beforeEach(async () => {
  jest.useFakeTimers({ now: NOW, advanceTimers: true });
  outbox = createMemoryOutbox({ now: () => Date.now() });
  resetEntriesOutboxForTests(outbox);
  await signIn();
});
afterEach(async () => {
  jest.useRealTimers();
  await signOut();
});

async function openRewards(...tasks: CoinTask[]) {
  serve(
    homeRoutes({
      'GET /coins': { status: 200, body: { balance: 100, nextExpiry: null, tasks } },
      'GET /streak': { status: 200, body: STREAK },
      'GET /badges': { status: 200, body: { badges: [] } },
    }),
  );
  await renderRouter(APP, { initialUrl: '/rewards' });
  await screen.findByTestId('rewards-balance');
}
const row = (task: CoinTask) => screen.getByTestId(`rewards-task-${task.reason}`);

describe('earn tasks (RW2)', () => {
  it.each<[string, CoinTask, string, Record<string, string>]>([
    ['Log 7 days opens Add a spend', WEEK, '/entry/new', { type: 'expense' }],
    ['a no-spend day opens the add sheet', NO_SPEND, '/add', {}],
    ['a friend opens Invite friends', REFERRAL, '/invite', { from: 'rewards' }],
    ['tracker setup opens setup', SETUP, '/setup', {}],
    ['a first goal opens a new goal', GOAL, '/goals/new', {}],
  ])('%s', async (_, task, path, params) => {
    await openRewards(task);
    expect(row(task)).toHaveProp('accessibilityRole', 'button');
    await user().press(row(task));
    await waitFor(() => expect(screen).toHavePathname(path));
    expect(screen).toHaveSearchParams(params);
  });

  it('before setup there is nothing to log a spend against: the 7-day task opens setup', async () => {
    await openRewards(WEEK, SETUP);
    await user().press(row(WEEK));
    await waitFor(() => expect(screen).toHavePathname('/setup'));
  });

  it('the 7-day task draws one dot a day and says what remains, not a deadline', async () => {
    await openRewards(WEEK);
    const task = within(row(WEEK));
    expect(task.getAllByTestId('task-dot-done', HIDDEN)).toHaveLength(1);
    expect(task.getAllByTestId('task-dot', HIDDEN)).toHaveLength(6);
    expect(task.getByText('6 days left')).toBeOnTheScreen();
    expect(row(WEEK)).toHaveAccessibleName('Log 7 days in a row, 6 days left');
    expect(wordsIn('rewards-task-streak_week').join(' ')).not.toMatch(
      /hurry|last chance|lose|\bonly\b|almost|don.t miss|expire/i,
    );
  });

  it('a monthly cap is not progress to finish: no dots for it', async () => {
    await openRewards(NO_SPEND);
    expect(within(row(NO_SPEND)).queryByTestId('task-dot', HIDDEN)).toBeNull();
    expect(row(NO_SPEND)).toHaveAccessibleName('Mark a no-spend day, +5 coins');
  });

  it('an earned task is finished: nothing to open', async () => {
    await openRewards({ ...SETUP, state: 'earned' });
    expect(row(SETUP)).not.toHaveProp('accessibilityRole', 'button');
    await user().press(row(SETUP));
    expect(screen).toHavePathname('/rewards');
  });

  it('a tap earns nothing by itself', async () => {
    await openRewards(NO_SPEND);
    await user().press(row(NO_SPEND));
    await waitFor(() => expect(screen).toHavePathname('/add'));
    expect(outbox.isNoSpendMarked('2026-12-10')).toBe(false);
    expect(outbox.status().pending).toBe(0);
    const writes = (platformFetch as jest.Mock).mock.calls.filter(
      ([req]: [Request]) => req.method !== 'GET' && !req.url.includes('/events'),
    );
    expect(writes).toEqual([]);
  });
});
