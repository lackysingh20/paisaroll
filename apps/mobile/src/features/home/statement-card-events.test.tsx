/** The I05 card's analytics (events.md §4.4): shown, Upload statement tapped, Not now tapped. */
import { act, screen, userEvent, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';
import { renderRouter } from 'expo-router/testing-library';
import { createMMKV } from 'react-native-mmkv';

import { createSecureTokenStore } from '@/core/api';
import { platformFetch } from '@/core/api/platform-fetch';
import * as analytics from '@/core/telemetry/analytics';
import { clearDraft } from '@/features/quiz/model/draft-store';
import { resetMemoryCacheForTests } from '@/features/spends/data/remote';
import type { Outbox } from '@/core/outbox';
import type { TrackerSummary } from '@/features/spends/model/summary';
import {
  createMemoryOutbox,
  resetEntriesOutboxForTests,
} from '@/features/spends/testing/memory-outbox';
import { resetToastForTests } from '@/features/spends/ui/Toast';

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

const SUMMARY: TrackerSummary = {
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
const PROFILE = {
  version: 1,
  answers: { salary: { status: 'known', value: 5_000_000 } },
  updatedAt: new Date(NOW).toISOString(),
};

const TRACKER = {
  salaryDay: 1,
  nextSalaryDay: null,
  balance: { amountPaise: 2_000_000, updatedAt: new Date(NOW).toISOString() },
  trackingSince: '2026-12-01',
  setUpAt: new Date(NOW - 9 * 86_400_000).toISOString(),
};

type Answer = { status: number; body?: unknown };
type Reply = Answer | (() => Promise<Answer>);

function serve(routes: Record<string, Reply>) {
  (platformFetch as jest.Mock).mockImplementation(async (req: Request) => {
    let reply = routes[`${req.method} ${new URL(req.url).pathname}`];
    if (typeof reply === 'function') reply = await reply();
    if (!reply) return new Response(null, { status: 404 });
    return new Response(reply.body === undefined ? null : JSON.stringify(reply.body), {
      status: reply.status,
      headers: { 'content-type': 'application/json' },
    });
  });
}

/** Every one-time moment but the invite, so nothing above this card is due. */
const ALL_MOMENTS = [
  'analytics_card',
  'reminders_prompt',
  'reminders_prompt_retry',
  'parser_prompt',
  'money_type_reveal',
  'first_checkin',
  'freeze_intro',
];
/** Tracker day 10 today; `invite_prompt` not seen, so the invite card isn't due. */
const home = (over: Record<string, Reply> = {}): Record<string, Reply> => ({
  'GET /tracker/summary': { status: 200, body: SUMMARY },
  'GET /profile/financial': { status: 200, body: PROFILE },
  'GET /goals': { status: 200, body: { goals: [] } },
  'GET /me/moments': {
    status: 200,
    body: { seen: ALL_MOMENTS },
  },
  'GET /tracker/profile': { status: 200, body: TRACKER },
  'GET /statements': { status: 200, body: { statements: [] } },
  ...over,
});

/** An outbox that has synced at least once, as on any phone past its first launch. */
const syncedOutbox = (): Outbox => {
  const memory = createMemoryOutbox({ now: () => Date.now() });
  return { ...memory, status: () => ({ ...memory.status(), lastSyncedAt: NOW - 60_000 }) };
};

let track: jest.SpyInstance;
/** The card's events so far, in order, with what was sent. */
const sent = () =>
  track.mock.calls
    .filter(([name]) => String(name).startsWith('statement_suggestion_'))
    .map(([name, props]) => [name, props ?? {}] as unknown);

const user = () => userEvent.setup({ advanceTimers: jest.advanceTimersByTime });

beforeEach(async () => {
  jest.useFakeTimers({ now: NOW, advanceTimers: true });
  track = jest.spyOn(analytics, 'track').mockImplementation(() => undefined);
  resetEntriesOutboxForTests(syncedOutbox());
  resetMemoryCacheForTests();
  resetToastForTests();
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
  track.mockRestore();
  jest.useRealTimers();
  await createSecureTokenStore().clear();
});

const CARD = 'home-context-statement';
const SHOWN = ['statement_suggestion_shown', {}];
const open = async (routes = home()) => {
  serve(routes);
  await renderRouter(APP, { initialUrl: '/' });
  await screen.findByTestId('home-greeting');
};
const settle = () => act(async () => jest.advanceTimersByTime(1_000));

describe('I05 card events', () => {
  it('shown: once for the visit, however often Home renders', async () => {
    await open();
    await screen.findByTestId(CARD);
    // Opening and closing the add sheet renders Home again.
    await user().press(screen.getByTestId('add-button'));
    await screen.findByTestId('add-sheet');
    await settle();
    expect(screen.getByTestId(CARD)).toBeOnTheScreen();
    expect(sent()).toEqual([SHOWN]);
  });

  it('shown: still once when midnight passes during the visit', async () => {
    await open();
    await screen.findByTestId(CARD);
    jest.setSystemTime(NOW + 86_400_000);
    await user().press(screen.getByTestId('add-button'));
    await settle();
    expect(screen.getByTestId(CARD)).toBeOnTheScreen();
    expect(sent()).toEqual([SHOWN]);
  });

  it('shown: not again on coming back to Home, where the card is gone', async () => {
    await open();
    await screen.findByTestId(CARD);
    await act(async () => router.push('/balance'));
    await act(async () => router.back());
    await settle();
    expect(screen.queryByTestId(CARD)).toBeNull();
    expect(sent()).toEqual([SHOWN]);
  });

  it('shown: not sent when the card comes due after Home has left the screen', async () => {
    let answer: (a: Answer) => void = () => undefined;
    const tracker = new Promise<Answer>((go) => (answer = go));
    await open({ ...home(), 'GET /tracker/profile': () => tracker });
    await act(async () => router.push('/balance'));
    await act(async () => answer({ status: 200, body: TRACKER }));
    await settle();
    expect(sent()).toEqual([]);
  });

  it('no card: nothing sent', async () => {
    await open({
      ...home(),
      'GET /tracker/profile': { status: 200, body: { ...TRACKER, trackingSince: '2026-12-09' } },
    });
    await settle();
    expect(screen.queryByTestId(CARD)).toBeNull();
    expect(sent()).toEqual([]);
  });

  it('Upload statement: tapped, once', async () => {
    await open();
    await user().press(await screen.findByTestId('home-statement-upload'));
    await waitFor(() => expect(screen).toHavePathname('/statement/upload'));
    await settle();
    expect(sent()).toEqual([SHOWN, ['statement_suggestion_tapped', {}]]);
  });

  it('Not now: dismissed, once', async () => {
    await open();
    await user().press(await screen.findByTestId('home-statement-not-now'));
    await settle();
    expect(screen.queryByTestId(CARD)).toBeNull();
    expect(sent()).toEqual([SHOWN, ['statement_suggestion_dismissed', {}]]);
  });
});
