/** A link that arrives while Home's add sheet is open: the sheet closes, so the screen isn't covered. */
import { act, screen, userEvent, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';
import { renderRouter } from 'expo-router/testing-library';
import { createMMKV } from 'react-native-mmkv';

import { createSecureTokenStore } from '@/core/api';
import { platformFetch } from '@/core/api/platform-fetch';
import { clearDraft } from '@/features/quiz/model/draft-store';
import { resetMemoryCacheForTests } from '@/features/spends/data/remote';
import {
  createMemoryOutbox,
  resetEntriesOutboxForTests,
} from '@/features/spends/testing/memory-outbox';

jest.mock('@/core/api/platform-fetch', () => ({ platformFetch: jest.fn() }));
jest.mock('@/core/outbox/OutboxProvider', () =>
  jest
    .requireActual<typeof import('@/features/spends/testing/memory-outbox')>(
      '@/features/spends/testing/memory-outbox',
    )
    .mockOutboxProvider(),
);

const APP = './src/app';
const USER = '0193a1b2-7c1a-7b3e-9f00-2a5b6c7d8e9f';
/** 10 Dec 2026, 11:30 am IST. */
const NOW = Date.UTC(2026, 11, 10, 6, 0);

type LinkListener = (event: { url: string }) => void;
const listeners = new Set<LinkListener>();
// The testing library stubs expo-linking's listener with a no-op, so links would go nowhere. Expo
// Router reads the function once, so it's replaced before the first render, on the mock itself.
jest.requireMock<{ addEventListener: unknown }>('expo-linking').addEventListener = (
  _type: 'url',
  listener: LinkListener,
) => {
  listeners.add(listener);
  return { remove: () => void listeners.delete(listener) };
};

const GOAL = {
  id: '0193a1b2-0000-7000-8000-000000000001',
  kind: 'custom',
  tile: 'new_phone',
  name: 'New phone',
  targetPaise: 1_500_000,
  savedPaise: 600_000,
  openingPaise: 0,
  targetDate: '2027-03-10',
  etaMonths: null,
  monthlyTargetPaise: 150_000,
  dailyTargetPaise: 5_000,
  milestonesReached: [25],
  status: 'active',
  createdAt: '2026-11-01T10:00:00+05:30',
  achievedAt: null,
};
const SUMMARY = {
  asOf: new Date(NOW - 60_000).toISOString(),
  cycle: {
    start: '2026-12-01',
    end: '2026-12-31',
    nextSalaryDate: '2027-01-01',
    status: 'open',
    lateEntriesUntil: null,
  },
  balancePaise: 2_000_000,
  balanceUpdatedAt: new Date(NOW - 2 * 3_600_000).toISOString(),
  outdated: null,
  billsDuePaise: 500_000,
  setAsidePaise: 600_000,
  leftUntilSalaryPaise: 900_000,
  perDayPaise: 40_909,
  daysToSalary: 22,
  spentPaise: 0,
  incomePaise: 0,
  lifestyleLeftPaise: 300_000,
  beyondRollPaise: 0,
};

const BODIES: Record<string, unknown> = {
  'GET /tracker/summary': SUMMARY,
  'GET /goals': { goals: [GOAL] },
  'GET /profile/financial': {
    version: 4,
    answers: { salary: { status: 'known', value: 5_000_000 } },
    updatedAt: new Date(NOW).toISOString(),
  },
  'GET /coins': { balance: 120, pendingCoins: 0, nextExpiry: null, tasks: [] },
  'GET /streak': { current: 7, best: 7, freezesHeld: 0, todayLogged: true, lastLoggedDay: null },
  'GET /me/moments': { seen: [] },
  'PUT /me/moments/freeze_intro': {},
};

function serve() {
  (platformFetch as jest.Mock).mockImplementation(async (req: Request) => {
    const key = `${req.method} ${new URL(req.url).pathname}`;
    if (!(key in BODIES)) return new Response(null, { status: 404 });
    return new Response(JSON.stringify(BODIES[key]), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    });
  });
}

const openLink = (url: string) => act(async () => listeners.forEach((l) => l({ url })));

beforeEach(async () => {
  jest.useFakeTimers({ now: NOW, advanceTimers: true });
  resetEntriesOutboxForTests(createMemoryOutbox({ now: () => Date.now() }));
  resetMemoryCacheForTests();
  await clearDraft();
  createMMKV({ id: 'paisaroll.home' }).clearAll();
  await createSecureTokenStore().save({
    accessToken: 'test-access',
    accessExpiresAt: NOW + 3_600_000,
    refreshToken: 'test-refresh',
    userId: USER,
  });
});

afterEach(async () => {
  jest.useRealTimers();
  await createSecureTokenStore().clear();
});

const user = () => userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
const anywhere = { includeHiddenElements: true };

async function openHomeSheet() {
  serve();
  await renderRouter(APP, { initialUrl: '/' });
  await user().press(await screen.findByTestId('add-button'));
  await screen.findByTestId('add-sheet');
}

describe("a link that arrives while Home's add sheet is open", () => {
  it.each([
    ['another screen', 'paisaroll://plan', '/plan', () => router.back()],
    ['another tab', 'paisaroll://goals', '/goals', () => router.navigate('/')],
  ])(
    '%s: opens uncovered, and the sheet stays closed back on Home',
    async (_c, url, path, goHome) => {
      await openHomeSheet();
      await openLink(url);
      await waitFor(() => expect(screen).toHavePathname(path));
      expect(screen.queryByTestId('add-sheet', anywhere)).toBeNull();
      // The user opened it, so unlike Home's own prompts it doesn't come back by itself.
      await act(async () => goHome());
      await waitFor(() => expect(screen).toHavePathname('/'));
      expect(await screen.findByTestId('add-button')).toBeOnTheScreen();
      expect(screen.queryByTestId('add-sheet', anywhere)).toBeNull();
    },
  );

  it('while picking a goal: closes the picker, and the sheet next opens on its first list', async () => {
    await openHomeSheet();
    await user().press(await screen.findByTestId('add-goal'));
    await screen.findByTestId('goal-picker');
    await openLink('paisaroll://plan');
    await waitFor(() => expect(screen).toHavePathname('/plan'));
    expect(screen.queryByTestId('goal-picker', anywhere)).toBeNull();
    await act(async () => router.back());
    await user().press(await screen.findByTestId('add-button'));
    expect(await screen.findByTestId('add-goal')).toBeOnTheScreen();
    expect(screen.queryByTestId('goal-picker')).toBeNull();
  });
});
