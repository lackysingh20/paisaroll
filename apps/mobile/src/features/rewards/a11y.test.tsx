/** The accessibility pass (gate G3) for the rewards screens, P-CheckIn and P-EMI. */
import { act, screen, userEvent, waitFor } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';
import { AccessibilityInfo, Platform, StyleSheet } from 'react-native';

import { createSecureTokenStore, type components } from '@/core/api';
import { platformFetch } from '@/core/api/platform-fetch';
import { auditA11y, canScrollTo, turnOnItsSide } from '@/core/testing/a11y-audit';
import { NARROW, squeeze, whatDoesntFit } from '@/core/testing/narrow';
import { resetMemoryCacheForTests } from '@/features/spends/data/remote';
import {
  createMemoryOutbox,
  resetEntriesOutboxForTests,
} from '@/features/spends/testing/memory-outbox';
import { resetToastForTests } from '@/features/spends/ui/Toast';

import type { CoinBalance, CoinEntry, Streak, Theme } from './model/rewards';

jest.mock('@/core/api/platform-fetch', () => ({ platformFetch: jest.fn() }));
jest.mock('@/core/outbox/OutboxProvider', () =>
  jest
    .requireActual<typeof import('@/features/spends/testing/memory-outbox')>(
      '@/features/spends/testing/memory-outbox',
    )
    .mockOutboxProvider(),
);
type Checkin = NonNullable<components['schemas']['Checkin']>;
type Card = Checkin['cards'][number];
const APP = './src/app';
/** 10 Dec 2026, 11:30 am IST. */
const NOW = Date.UTC(2026, 11, 10, 6, 0);

const COINS: CoinBalance = {
  balance: 120,
  nextExpiry: { coins: 60, on: '2026-12-31' },
  tasks: [
    { reason: 'streak_week', coins: 20, state: 'in_progress', progress: { done: 5, total: 7 } },
    { reason: 'tracker_setup', coins: 50, state: 'earned', progress: null },
    { reason: 'first_goal', coins: 25, state: 'available', progress: null },
  ],
};
const STREAK: Streak = {
  current: 6,
  best: 6,
  freezesHeld: 1,
  todayLogged: true,
  lastLoggedDay: '2026-12-10',
};
const BADGES = {
  badges: [
    { badge: 'streak_7', earnedAt: '2026-11-12T06:00:00Z' },
    { badge: 'goal_achiever', earnedAt: null },
    { badge: 'no_spend_hero', earnedAt: null },
    { badge: 'saver_10k', earnedAt: null },
    { badge: 'a_grade', earnedAt: null },
    { badge: 'squad_builder', earnedAt: null },
  ],
};
const THEMES: Theme[] = [
  { theme: 'classic', priceCoins: 0, owned: true, selected: true },
  { theme: 'sunset', priceCoins: 50, owned: false, selected: false },
  { theme: 'royal_night', priceCoins: 100, owned: true, selected: false },
];

const ID = '0193a1b2-0000-7000-8000-0000000000c1';

const WEEK: Card = { kind: 'your_week', daysLogged: 6, streak: 14 };
const SPENDING: Card = {
  kind: 'spending',
  spentThisWeekPaise: 320_000,
  lifestyleLeftPaise: 180_000,
};
const WIN: Card = { kind: 'win', win: 'goal_deposit', amountPaise: 200_000, days: null };
const TRY: Card = { kind: 'try_next', step: 'emergency' };
const COMING: Card = {
  kind: 'coming_up',
  bills: [{ name: 'Rent', amountPaise: 1_500_000, dueDate: '2026-12-20' }],
  daysToSalary: 19,
};
const CHECKIN: Checkin = {
  id: ID,
  weekEnding: '2026-12-13',
  availableUntil: '2026-12-20T13:30:00.000Z',
  first: false,
  completedAt: null,
  cards: [WEEK, SPENDING, WIN, TRY, COMING],
};
const ENTRIES: CoinEntry[] = [
  {
    id: '0193a1b2-0000-7000-8000-000000000002',
    type: 'spend',
    reason: 'streak_freeze',
    coins: -50,
    on: '2026-12-09',
    expiresOn: null,
    detail: null,
  },
  {
    id: '0193a1b2-0000-7000-8000-000000000001',
    type: 'earn',
    reason: 'tracker_setup',
    coins: 50,
    on: '2026-11-02',
    expiresOn: '2027-11-02',
    detail: null,
  },
  {
    id: '0193a1b2-0000-7000-8000-000000000003',
    type: 'reverse',
    reason: 'reversal',
    coins: -25,
    on: '2025-10-01',
    expiresOn: null,
    detail: 'goal_deleted',
  },
];

type Reply = { status: number; body?: unknown };
const ok = (body: unknown): Reply => ({ status: 200, body });
const FAILED: Reply = {
  status: 500,
  body: { error: { code: 'internal', message: '', requestId: 'r' } },
};
const ERROR = 'Something went wrong on our side. Try again in a moment.';
const ROUTES: Record<string, Reply> = {
  'GET /coins': ok(COINS),
  'GET /streak': ok(STREAK),
  'GET /badges': ok(BADGES),
  'GET /themes': ok({ themes: THEMES }),
  'GET /coins/history': ok({ entries: ENTRIES, nextCursor: 'c2' }),
  'GET /coins/pending': ok({
    items: [
      { id: 'p', reason: 'referral', coins: 50, heldOn: '2026-12-08', expectedOn: '2026-12-15' },
    ],
  }),
  'GET /checkins/current': ok({ checkin: CHECKIN }),
};
function serve(over: Record<string, Reply> = {}) {
  const routes = { ...ROUTES, ...over };
  (platformFetch as jest.Mock).mockImplementation(async (req: Request) => {
    const reply = routes[`${req.method} ${new URL(req.url).pathname}`];
    return reply
      ? new Response(reply.body === undefined ? null : JSON.stringify(reply.body), {
          status: reply.status,
          headers: { 'content-type': 'application/json' },
        })
      : new Response(null, { status: 404 });
  });
}

const os = Platform.OS;
let said: jest.SpyInstance;
const user = () => userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
const open = (initialUrl: string) => renderRouter(APP, { initialUrl });
/** What VoiceOver was told. */
const heard = () => said.mock.calls.map(([words]) => String(words));
const flat = (id: string) => StyleSheet.flatten(screen.getByTestId(id).props.style);

beforeEach(async () => {
  jest.useFakeTimers({ now: NOW, advanceTimers: true });
  Platform.OS = 'ios';
  said = jest
    .spyOn(AccessibilityInfo, 'announceForAccessibilityWithOptions')
    .mockClear()
    .mockImplementation(() => undefined);
  resetEntriesOutboxForTests(createMemoryOutbox({ now: () => Date.now() }));
  resetMemoryCacheForTests();
  resetToastForTests();
  serve();
  await createSecureTokenStore().save({
    accessToken: 'a',
    accessExpiresAt: NOW + 30 * 86_400_000,
    refreshToken: 'r',
    userId: '0193a1b2-7c1a-7b3e-9f00-2a5b6c7d8e9f',
  });
});
afterEach(async () => {
  Platform.OS = os;
  jest.useRealTimers();
  await createSecureTokenStore().clear();
});

/** Dates and an amount that an existing test expects as shown (docs/qa/accessibility-audit.md, owner questions). */
const KNOWN = [
  /^money: ₹10K Saver badge, locked\. Save ₹10,000 in total/,
  /^month: .+ badge, earned \d+ [A-Z][a-z]{2}$/,
  /^month: (Used|Earned|Taken back|Pending), .+ coins, (expected )?\d+ [A-Z][a-z]{2}( \d{4})?$/,
];
const findings = () => auditA11y().filter((f) => !KNOWN.some((p) => p.test(f)));

describe('every control named and big enough, amounts and dates in words, nothing cut', () => {
  it.each([
    ['/rewards', 'rewards-balance'],
    ['/rewards/badge/saver_10k', 'rewards-badge-sheet'],
    ['/rewards/badge/streak_7', 'rewards-badge-sheet'],
    ['/rewards/freeze', 'rewards-freeze-confirm'],
    ['/rewards/streak', 'rewards-streak-sheet'],
    ['/rewards/history', 'rewards-history-more'],
    ['/rewards/themes', 'rewards-theme-classic'],
    ['/tools/emi', 'emi-result'],
  ])('%s', async (path, id) => {
    await open(path);
    await screen.findByTestId(id);
    await act(async () => void jest.advanceTimersByTime(1_000));
    expect(findings()).toEqual([]);
  });

  it('every card of the check-in', async () => {
    await open('/check-in');
    for (const kind of ['your_week', 'spending', 'win', 'try_next', 'coming_up']) {
      await screen.findByTestId(`check-in-card-${kind}`);
      expect(findings()).toEqual([]);
      if (kind !== 'coming_up') await user().press(screen.getByTestId('check-in-next'));
    }
  });
});

describe('names say what each control is for (2.4.6)', () => {
  it('Use and Buy name their theme', async () => {
    await open('/rewards/themes');
    expect(await screen.findByTestId('rewards-theme-use-royal_night')).toHaveAccessibleName(
      'Use Royal night',
    );
    expect(screen.getByTestId('rewards-theme-buy-sunset')).toHaveAccessibleName('Buy Sunset');
  });

  it('Use names the streak freeze', async () => {
    await open('/rewards');
    expect(await screen.findByTestId('rewards-use-freeze')).toHaveAccessibleName(
      'Use Streak freeze',
    );
  });

  it('the badge sheet keeps its heading', async () => {
    await open('/rewards/badge/no_spend_hero');
    expect(await screen.findByRole('header', { name: 'No-Spend Hero' })).toBeOnTheScreen();
  });

  it('All ways to earn says whether the list is open', async () => {
    await open('/rewards');
    const button = await screen.findByTestId('rewards-all-ways');
    expect(button).toBeCollapsed();
    await user().press(button);
    expect(button).toBeExpanded();
  });
});

describe('what changes is said (4.1.3)', () => {
  it.each([
    ['/rewards', 'GET /coins'],
    ['/rewards/badge/streak_7', 'GET /coins'],
    ['/rewards/history', 'GET /coins/history'],
    ['/rewards/themes', 'GET /themes'],
    ['/check-in', 'GET /checkins/current'],
  ])('%s says that it did not load', async (path, route) => {
    serve({ [route]: FAILED });
    await open(path);
    await waitFor(() => expect(heard()).toContain(ERROR));
  });

  it('a streak freeze that did not go through', async () => {
    serve({ 'POST /streak/freezes': FAILED });
    await open('/rewards/freeze');
    await waitFor(() => expect(screen.getByTestId('rewards-freeze-confirm')).toBeEnabled());
    await user().press(screen.getByTestId('rewards-freeze-confirm'));
    await waitFor(() => expect(heard()).toContain(ERROR));
  });

  it('older coin history that did not load', async () => {
    await open('/rewards/history');
    const more = await screen.findByTestId('rewards-history-more');
    serve({ 'GET /coins/history': FAILED });
    await user().press(more);
    await waitFor(() => expect(heard()).toContain(ERROR));
  });

  it('a theme that could not be bought or used', async () => {
    serve({ 'POST /themes/sunset/purchase': FAILED, 'PUT /themes/selected': FAILED });
    await open('/rewards/themes');
    await user().press(await screen.findByTestId('rewards-theme-use-royal_night'));
    await waitFor(() => expect(heard()).toContain(ERROR));
    said.mockClear();
    await user().press(screen.getByTestId('rewards-theme-buy-sunset'));
    await user().press(await screen.findByTestId('rewards-theme-confirm'));
    await waitFor(() => expect(heard()).toContain(ERROR));
  });

  it('a check-in that could not be finished', async () => {
    serve({ [`POST /checkins/${ID}/complete`]: FAILED });
    await open('/check-in');
    for (let i = 0; i < 4; i++) await user().press(await screen.findByTestId('check-in-next'));
    await user().press(await screen.findByTestId('check-in-done'));
    await waitFor(() => expect(heard()).toContain(ERROR));
  });

  it('a new EMI, once the inputs settle, with amounts in words', async () => {
    await open('/tools/emi');
    await screen.findByTestId('emi-result');
    await act(async () => void jest.advanceTimersByTime(2_000));
    said.mockClear();
    await user().press(screen.getByRole('radio', { name: 'Personal loan' }));
    await user().press(screen.getByRole('radio', { name: '9 months' }));
    await user().press(screen.getByRole('radio', { name: '6 months' }));
    expect(heard()).toEqual([]);
    await act(async () => void jest.advanceTimersByTime(2_000));
    expect(heard()).toEqual(['Monthly EMI, three thousand five hundred seventy-one rupees']);
  });
});

describe('text at 200% (§7): what sits side by side goes underneath', () => {
  it.each([
    ['/rewards', 'rewards-use-freeze-row'],
    ['/rewards', 'rewards-task-tracker_setup'],
    ['/rewards/history', `rewards-history-${ENTRIES[0]!.id}`],
    ['/rewards/history', 'rewards-history-pending-p'],
    ['/tools/emi', 'emi-totals'],
  ])('%s: %s', async (path, id) => {
    await open(path);
    await screen.findByTestId(id);
    expect(flat(id).flexWrap).toBe('wrap');
  });
});

// The one grid that keeps its columns: names wrap and nothing is cut (conflict-log 107, M15).
it('badges stay two to a row at 200% text', async () => {
  await open('/rewards');
  expect(flat((await screen.findAllByTestId(/^rewards-badge-/))[0]!.props.testID)).toMatchObject({
    width: '50%',
  });
  expect(findings()).toEqual([]);
});

describe('on its side, at 200% text (1.3.4)', () => {
  let turnBack: () => void;
  beforeEach(() => {
    turnBack = turnOnItsSide();
  });
  afterEach(() => turnBack());

  it.each([
    ['/rewards', 'rewards-disclaimer'],
    ['/rewards/freeze', 'rewards-freeze-cancel'],
    ['/rewards/streak', 'rewards-streak-close'],
    ['/rewards/history', 'rewards-history-more'],
    ['/rewards/themes', 'rewards-theme-buy-sunset'],
    ['/check-in', 'check-in-next'],
    ['/tools/emi', 'emi-totals'],
  ])('%s scrolls to its last control', async (path, id) => {
    await open(path);
    await screen.findByTestId(id);
    expect(canScrollTo(id)).toBe(true);
    expect(findings()).toEqual([]);
  });
});

describe.each(NARROW)('on %s, nothing runs off the screen (1.4.10)', (_, size) => {
  let putBack: () => void;
  beforeEach(() => {
    putBack = squeeze(size);
  });
  afterEach(() => putBack());

  it.each([
    ['/rewards', 'rewards-balance'],
    ['/rewards/badge/saver_10k', 'rewards-badge-sheet'],
    ['/rewards/freeze', 'rewards-freeze-confirm'],
    ['/rewards/streak', 'rewards-streak-sheet'],
    ['/rewards/history', 'rewards-history-more'],
    ['/rewards/themes', 'rewards-theme-classic'],
    ['/check-in', 'check-in-next'],
    ['/tools/emi', 'emi-result'],
  ])('%s', async (path, id) => {
    await open(path);
    await screen.findByTestId(id);
    expect(whatDoesntFit()).toEqual([]);
  });
});
