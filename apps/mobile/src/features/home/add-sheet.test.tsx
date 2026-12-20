/**
 * P-Home's add sheet (PRD §6.2, §6.7) and where Home and P-Setup open P-StmtUpload from
 * (`statement_upload_started.from`, events.md §4.4).
 */
import { screen, userEvent, waitFor, within } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';

import { createSecureTokenStore } from '@/core/api';
import { TransportError } from '@/core/api/errors';
import { platformFetch } from '@/core/api/platform-fetch';
import * as analytics from '@/core/telemetry/analytics';
import type { Goal } from '@/features/goals/model/goals';
import { clearDraft } from '@/features/quiz/model/draft-store';
import { resetMemoryCacheForTests } from '@/features/spends/data/remote';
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

const PHONE: Goal = {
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
const EF: Goal = {
  ...PHONE,
  id: '0193a1b2-0000-7000-8000-0000000000ef',
  kind: 'emergency',
  tile: 'emergency_fund',
  name: 'Emergency fund',
  targetPaise: 5_000_000,
  savedPaise: 2_000_000,
  targetDate: null,
  etaMonths: 4,
};

type Reply = { status: number; body?: unknown } | 'network';

function serve(routes: Record<string, Reply>) {
  (platformFetch as jest.Mock).mockImplementation(async (req: Request) => {
    const reply = routes[`${req.method} ${new URL(req.url).pathname}`];
    if (reply === 'network') throw new TransportError('network');
    if (!reply) return new Response(null, { status: 404 });
    return new Response(reply.body === undefined ? null : JSON.stringify(reply.body), {
      status: reply.status,
      headers: { 'content-type': 'application/json' },
    });
  });
}

const home = (goals: Goal[]): Record<string, Reply> => ({
  'GET /tracker/summary': { status: 200, body: SUMMARY },
  'GET /profile/financial': { status: 200, body: PROFILE },
  'GET /goals': { status: 200, body: { goals } },
});

let track: jest.SpyInstance;
const started = () =>
  track.mock.calls
    .filter(([name]) => name === 'statement_upload_started')
    .map(([, props]) => (props ?? {}) as unknown);

const user = () => userEvent.setup({ advanceTimers: jest.advanceTimersByTime });

beforeEach(async () => {
  jest.useFakeTimers({ now: NOW, advanceTimers: true });
  track = jest.spyOn(analytics, 'track').mockImplementation(() => undefined);
  resetEntriesOutboxForTests(createMemoryOutbox({ now: () => Date.now() }));
  resetMemoryCacheForTests();
  resetToastForTests();
  await clearDraft();
  await createSecureTokenStore().save({
    accessToken: 'test-access',
    accessExpiresAt: NOW + 3_600_000,
    refreshToken: 'test-refresh',
    userId: '0193a1b2-7c1a-7b3e-9f00-2a5b6c7d8e9f',
  });
});

afterEach(async () => {
  track.mockRestore();
  jest.useRealTimers();
  await createSecureTokenStore().clear();
});

async function openHomeSheet() {
  await renderRouter(APP, { initialUrl: '/' });
  await user().press(await screen.findByTestId('add-button'));
  await screen.findByTestId('add-sheet');
}

describe('P-Home add sheet: Add money to a goal (PRD §6.7)', () => {
  it('pick the goal, emergency fund first → P-Deposit', async () => {
    serve(home([PHONE, EF]));
    await openHomeSheet();
    await user().press(await screen.findByTestId('add-goal'));
    const picker = await screen.findByTestId('goal-picker');
    expect(
      within(picker)
        .getAllByTestId(/^goal-pick-/)
        .map((r) => r.props.testID),
    ).toEqual([`goal-pick-${EF.id}`, `goal-pick-${PHONE.id}`]);
    await user().press(within(picker).getByTestId(`goal-pick-${PHONE.id}`));
    await waitFor(() => expect(screen).toHavePathname(`/goals/${PHONE.id}/deposit`));
  });

  it('no active goal: no goal row', async () => {
    serve(home([]));
    await openHomeSheet();
    await screen.findByTestId('add-statement');
    expect(screen.queryByTestId('add-goal')).toBeNull();
  });
});

describe('P-Home add sheet: Add an investment (PRD §6.7; WS8 request)', () => {
  it('shows the row and opens /entry/new?type=investment, as Spends does', async () => {
    serve(home([]));
    await openHomeSheet();
    await user().press(await screen.findByTestId('add-investment'));
    await waitFor(() => expect(screen).toHavePathname('/entry/new'));
    expect(screen).toHaveSearchParams({ type: 'investment' });
    expect(await screen.findByRole('header', { name: 'Add an investment' })).toBeOnTheScreen();
  });
});

describe('statement_upload_started from Home and P-Setup (events.md §4.4)', () => {
  it("Home's add sheet opens it with from=add_sheet", async () => {
    serve(home([]));
    await openHomeSheet();
    await user().press(await screen.findByTestId('add-statement'));
    await waitFor(() => expect(started()).toEqual([{ from: 'add_sheet' }]));
  });

  it('P-Setup opens it with from=setup', async () => {
    serve({ 'GET /profile/financial': { status: 200, body: PROFILE } });
    await renderRouter(APP, { initialUrl: '/setup' });
    await user().press(await screen.findByTestId('setup-statement'));
    await waitFor(() => expect(started()).toEqual([{ from: 'setup' }]));
  });
});
