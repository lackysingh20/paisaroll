/**
 * Home's statement-suggestion card (I05; conflict-log 89; journeys §4 row 7): tracker days 8–21,
 * fewer than 4 of the last 7 days logged, at most once per 30 days.
 */
import { act, screen, userEvent, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';
import { renderRouter } from 'expo-router/testing-library';
import { createMMKV } from 'react-native-mmkv';

import { createSecureTokenStore } from '@/core/api';
import { TransportError } from '@/core/api/errors';
import { platformFetch } from '@/core/api/platform-fetch';
import { clearDraft } from '@/features/quiz/model/draft-store';
import { resetMemoryCacheForTests } from '@/features/spends/data/remote';
import type { Outbox } from '@/core/outbox';
import type { TrackerSummary } from '@/features/spends/model/summary';
import {
  createMemoryOutbox,
  resetEntriesOutboxForTests,
} from '@/features/spends/testing/memory-outbox';
import { resetToastForTests } from '@/features/spends/ui/Toast';

import { markStatementSuggestionShown, statementSuggestionShown } from './model/prompts';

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
const STATEMENT = {
  id: '0193a1b2-7c1a-7b3e-9f00-2a5b6c7d8e77',
  bank: 'hdfc',
  uploadedAt: new Date(NOW - 86_400_000).toISOString(),
  period: null,
  status: 'applied',
};

type Answer = { status: number; body?: unknown };
type Reply = Answer | 'network' | (() => Promise<Answer>);

function serve(routes: Record<string, Reply>) {
  (platformFetch as jest.Mock).mockImplementation(async (req: Request) => {
    let reply = routes[`${req.method} ${new URL(req.url).pathname}`];
    if (reply === 'network') throw new TransportError('network');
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

let outbox: Outbox;
/** An outbox that has synced at least once, as on any phone past its first launch. */
const syncedOutbox = (): Outbox => {
  const memory = createMemoryOutbox({ now: () => Date.now() });
  return { ...memory, status: () => ({ ...memory.status(), lastSyncedAt: NOW - 60_000 }) };
};
const spendOn = (entryDate: string) =>
  outbox.createEntry({
    type: 'expense',
    amountPaise: 24_000,
    category: 'food',
    entryDate,
    source: 'manual',
  });

const user = () => userEvent.setup({ advanceTimers: jest.advanceTimersByTime });

beforeEach(async () => {
  jest.useFakeTimers({ now: NOW, advanceTimers: true });
  outbox = syncedOutbox();
  resetEntriesOutboxForTests(outbox);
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
  jest.useRealTimers();
  await createSecureTokenStore().clear();
});

const CARD = 'home-context-statement';
const open = async (routes = home()) => {
  serve(routes);
  await renderRouter(APP, { initialUrl: '/' });
  await screen.findByTestId('home-greeting');
};
/** Lets every request answer, so "no card" isn't just "not yet". */
const settle = () => act(async () => jest.advanceTimersByTime(1_000));

describe('P-Home statement suggestion (I05)', () => {
  it('sparse logging in week 2: shows the card; Upload statement opens P-StmtUpload', async () => {
    await open();
    expect(await screen.findByTestId(CARD)).toHaveTextContent(
      "Missed a few days? Upload a bank statement and we'll fill in the picture.",
      { exact: false },
    );
    expect(statementSuggestionShown(USER)).toBe('2026-12-10');
    await user().press(screen.getByRole('button', { name: 'Upload statement' }));
    await waitFor(() => expect(screen).toHavePathname('/statement/upload'));
    expect(screen).toHaveSearchParams({ from: 'suggestion' });
  });

  it('Not now: hides it at once, for 30 days', async () => {
    await open();
    await user().press(await screen.findByRole('button', { name: 'Not now' }));
    expect(screen.queryByTestId(CARD)).toBeNull();
    expect(statementSuggestionShown(USER)).toBe('2026-12-10');
  });

  it('stays for the visit it is shown in, and is gone on the next', async () => {
    await open();
    await screen.findByTestId(CARD);
    await settle();
    expect(screen.getByTestId(CARD)).toBeOnTheScreen();
    await act(async () => router.push('/balance'));
    await act(async () => router.back());
    await settle();
    expect(screen.queryByTestId(CARD)).toBeNull();
  });

  it.each([
    ['2026-11-11', false],
    ['2026-11-10', true],
  ])('last shown on %s: shown again → %s', async (day, shown) => {
    markStatementSuggestionShown(USER, day);
    await open();
    await settle();
    expect(screen.queryByTestId(CARD) !== null).toBe(shown);
  });

  it('counts days, not entries, over today and the 6 days before', async () => {
    // 3 days in the window (one of them twice), and one the day before it.
    ['2026-12-10', '2026-12-08', '2026-12-08', '2026-12-04', '2026-12-03'].forEach(spendOn);
    await open();
    expect(await screen.findByTestId(CARD)).toBeOnTheScreen();
  });

  it('4 logged days, a "No spend today" mark among them: no card', async () => {
    ['2026-12-10', '2026-12-08', '2026-12-04'].forEach(spendOn);
    outbox.markNoSpend('2026-12-09');
    await open();
    await settle();
    expect(screen.queryByTestId(CARD)).toBeNull();
  });

  it.each<[string, Record<string, Reply>]>([
    [
      'a statement was already uploaded',
      { 'GET /statements': { status: 200, body: { statements: [STATEMENT] } } },
    ],
    ["the tracker's start isn't known", { 'GET /tracker/profile': 'network' }],
    ["past uploads aren't known", { 'GET /statements': 'network' }],
  ])('%s: no card', async (_case, over) => {
    await open(home(over));
    await settle();
    expect(screen.queryByTestId(CARD)).toBeNull();
    expect(statementSuggestionShown(USER)).toBeUndefined();
  });

  // The list comes a page at a time (contract listStatements).
  it('a statement uploaded on a later page: no card', async () => {
    const pages = [
      { statements: [{ ...STATEMENT, status: 'failed' }], nextCursor: 'c1' },
      { statements: [STATEMENT], nextCursor: null },
    ];
    let asked = 0;
    await open(
      home({ 'GET /statements': async () => ({ status: 200, body: pages[asked++ % 2] }) }),
    );
    await settle();
    expect(asked).toBeGreaterThan(1);
    expect(screen.queryByTestId(CARD)).toBeNull();
  });

  it('an upload that failed still leaves the gap: shows the card', async () => {
    const failed = { status: 200, body: { statements: [{ ...STATEMENT, status: 'failed' }] } };
    await open(home({ 'GET /statements': failed }));
    expect(await screen.findByTestId(CARD)).toBeOnTheScreen();
  });

  it('a new phone whose entries have not arrived yet: no card', async () => {
    resetEntriesOutboxForTests(createMemoryOutbox({ now: () => Date.now() }));
    await open();
    await settle();
    expect(screen.queryByTestId(CARD)).toBeNull();
  });

  it('waits for the cards above it, so a late check-in never uses up its 30 days', async () => {
    let answer: (a: Answer) => void = () => undefined;
    const checkin = new Promise<Answer>((go) => (answer = go));
    await open(home({ 'GET /checkins/current': () => checkin }));
    await settle();
    expect(screen.queryByTestId(CARD)).toBeNull();
    await act(async () =>
      answer({
        status: 200,
        body: {
          checkin: {
            id: '0193a1b2-7c1a-7b3e-9f00-2a5b6c7d8e01',
            weekEnding: '2026-12-13',
            availableUntil: new Date(NOW + 3 * 86_400_000).toISOString(),
            first: false,
            completedAt: null,
            cards: [],
          },
        },
      }),
    );
    expect(await screen.findByTestId('home-context-checkin')).toBeOnTheScreen();
    expect(statementSuggestionShown(USER)).toBeUndefined();
  });
});
