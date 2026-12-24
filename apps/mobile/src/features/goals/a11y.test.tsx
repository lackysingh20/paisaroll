/** The accessibility pass (gate G3) for P-Goals, P-GoalDetail, P-GoalEdit and P-Deposit. */
import { act, screen, userEvent, waitFor } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';
import { AccessibilityInfo, Platform, StyleSheet } from 'react-native';

import { createSecureTokenStore } from '@/core/api';
import { platformFetch } from '@/core/api/platform-fetch';
import { auditA11y, canScrollTo, turnOnItsSide } from '@/core/testing/a11y-audit';
import { NARROW, squeeze, whatDoesntFit } from '@/core/testing/narrow';
import { resetMemoryCacheForTests } from '@/features/spends/data/remote';
import {
  createMemoryOutbox,
  resetEntriesOutboxForTests,
  type Outbox,
} from '@/features/spends/testing/memory-outbox';
import type { TrackerSummary } from '@/features/spends/model/summary';

import { resetToastForTests } from '../spends/ui/Toast';
import type { Goal } from './model/goals';

jest.mock('@/core/api/platform-fetch', () => ({ platformFetch: jest.fn() }));
jest.mock('@/core/outbox/OutboxProvider', () =>
  jest
    .requireActual<typeof import('@/features/spends/testing/memory-outbox')>(
      '@/features/spends/testing/memory-outbox',
    )
    .mockOutboxProvider(),
);

const APP = './src/app';
const NOW = Date.UTC(2026, 11, 10, 6, 0);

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
  openingPaise: 1_000_000,
  targetDate: null,
  etaMonths: 4,
  monthlyTargetPaise: 750_000,
  dailyTargetPaise: 25_000,
};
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
  balanceUpdatedAt: new Date(NOW).toISOString(),
  outdated: null,
  billsDuePaise: 0,
  setAsidePaise: 0,
  leftUntilSalaryPaise: 2_000_000,
  perDayPaise: 90_909,
  daysToSalary: 22,
  spentPaise: 0,
  incomePaise: 0,
  lifestyleLeftPaise: null,
  beyondRollPaise: 0,
};

const DONE: Goal = {
  ...PHONE,
  id: '0193a1b2-0000-7000-8000-000000000003',
  name: 'Trip',
  tile: 'trip',
  savedPaise: 1_500_000,
  status: 'achieved',
  achievedAt: '2026-12-01T10:00:00+05:30',
};
const DEPOSIT = {
  id: '0193a1b2-0000-7000-8000-0000000000d1',
  goalId: PHONE.id,
  amountPaise: 200_000,
  depositDate: '2026-12-02',
  createdAt: '2026-12-02T10:00:00+05:30',
};
const ERROR = 'Something went wrong on our side. Try again in a moment.';

type Reply = { status: number; body: unknown };
const FAILED: Reply = {
  status: 500,
  body: { error: { code: 'internal', message: '', requestId: 'r' } },
};
function serve(over: Record<string, Reply> = {}) {
  const routes: Record<string, Reply> = {
    'GET /goals': { status: 200, body: { goals: [PHONE, EF, DONE] } },
    [`GET /goals/${PHONE.id}/deposits`]: { status: 200, body: { deposits: [DEPOSIT] } },
    [`GET /goals/${EF.id}/deposits`]: { status: 200, body: { deposits: [] } },
    ...over,
  };
  (platformFetch as jest.Mock).mockImplementation(async (req: Request) => {
    const reply = routes[`${req.method} ${new URL(req.url).pathname}`];
    return reply
      ? new Response(JSON.stringify(reply.body), {
          status: reply.status,
          headers: { 'content-type': 'application/json' },
        })
      : new Response(null, { status: 404 });
  });
}

const os = Platform.OS;
let outbox: Outbox;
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
  outbox = createMemoryOutbox({ now: () => Date.now() });
  outbox.saveSnapshot('tracker', SUMMARY);
  resetEntriesOutboxForTests(outbox);
  resetMemoryCacheForTests();
  resetToastForTests();
  serve();
  await createSecureTokenStore().save({
    accessToken: 'a',
    accessExpiresAt: NOW + 3_600_000,
    refreshToken: 'r',
    userId: '0193a1b2-7c1a-7b3e-9f00-2a5b6c7d8e9f',
  });
});
afterEach(async () => {
  Platform.OS = os;
  jest.useRealTimers();
  await createSecureTokenStore().clear();
});

/**
 * Labels that an existing test expects with a short month, so they stay until the owner agrees to
 * change those tests (docs/qa/accessibility-audit.md, owner questions).
 */
const PINNED = [
  /^month: Salary cycle 1–31 Dec\. Change cycle$/, // the Spends tab, mounted behind
  /^month: .+ percent\. .+, by [A-Z][a-z]{2}( \d{4})?(\. .+)?$/,
  /^month: (Added|Taken out) .+ rupees, \w{3} \d+ [A-Z][a-z]{2}$/,
  /^month: [A-Z][a-z]{2} \d{4}$/,
  /^month: By [A-Z][a-z]{2} \d{4}$/,
];

const findings = () => auditA11y().filter((f) => !PINNED.some((p) => p.test(f)));

describe('every control named and big enough, amounts and dates in words, nothing cut', () => {
  it.each([
    ['/goals', `goal-${PHONE.id}`],
    [`/goals/${PHONE.id}`, 'goal-date-slider'],
    [`/goals/${EF.id}`, 'goal-progress'],
    [`/goals/${DONE.id}`, 'goal-progress'],
    ['/goals/new', 'goal-save'],
    ['/goals/new?tile=other', 'goal-name'],
    [`/goals/${PHONE.id}/edit`, 'goal-save'],
    [`/goals/${PHONE.id}/deposit?mode=deposit`, 'deposit-save'],
    [`/goals/${PHONE.id}/deposit?mode=withdrawal`, 'deposit-save'],
  ])('%s', async (path, id) => {
    await open(path);
    await screen.findByTestId(id);
    await act(async () => void jest.advanceTimersByTime(4_000));
    expect(findings()).toEqual([]);
  });

  it('P-Goals with no goals yet', async () => {
    serve({ 'GET /goals': { status: 200, body: { goals: [] } } });
    await open('/goals');
    await screen.findByTestId('goal-start-trip');
    expect(findings()).toEqual([]);
  });
});

describe('what changes is said (4.1.3)', () => {
  it.each(['/goals', `/goals/${PHONE.id}`])('%s says that it did not load', async (path) => {
    serve({ 'GET /goals': FAILED });
    await open(path);
    await waitFor(() => expect(heard()).toContain(ERROR));
  });

  it('the history that did not load', async () => {
    serve({ [`GET /goals/${PHONE.id}/deposits`]: FAILED });
    await open(`/goals/${PHONE.id}`);
    await waitFor(() => expect(heard()).toContain(ERROR));
  });

  it('a goal with no tile', async () => {
    await open('/goals/new');
    await user().press(await screen.findByTestId('goal-save'));
    await waitFor(() => expect(heard()).toContain('Pick what you’re saving for'));
  });

  it('a deposit that did not go through', async () => {
    serve({ [`POST /goals/${PHONE.id}/deposits`]: FAILED });
    await open(`/goals/${PHONE.id}/deposit?mode=deposit`);
    await user().press(await screen.findByTestId('deposit-chip-monthly'));
    await user().press(screen.getByTestId('deposit-save'));
    await waitFor(() => expect(heard()).toContain(ERROR));
  });

  it('the date and pace after one month later, in full', async () => {
    await open(`/goals/${PHONE.id}`);
    await user().press(await screen.findByTestId('goal-date-later'));
    await waitFor(() =>
      expect(heard().at(-1)).toMatch(/^April 2027\. .+ rupees a month.+ rupees a day\)$/),
    );
  });
});

describe('labels and focus', () => {
  it('a waiting deposit gives its day in full', async () => {
    outbox.queueDeposit({
      id: '0193a1b2-0000-7000-8000-0000000000d2',
      goalId: PHONE.id,
      amountPaise: 50_000,
      depositDate: '2026-12-05' as never,
      recordedAt: NOW,
    });
    await open(`/goals/${PHONE.id}`);
    expect(await screen.findByTestId('queued-deposit')).toHaveAccessibleName(/Saturday 5 December/);
  });

  it('the goal form shows its two questions, not only says them (3.3.2)', async () => {
    await open('/goals/new');
    await screen.findByTestId('goal-save');
    expect(screen.getByText('What are you saving for?')).toBeOnTheScreen();
    expect(screen.getByText('By when')).toBeOnTheScreen();
  });

  it('a keyboard skips the card’s spare press area (2.4.3)', async () => {
    await open('/goals');
    const rest = await screen.findByTestId(`goal-${PHONE.id}-rest`, {
      includeHiddenElements: true,
    });
    expect(rest.props.focusable).toBe(false);
  });
});

describe('text at 200% (§7): what sits side by side goes underneath', () => {
  it.each([
    [`/goals/${PHONE.id}`, 'goal-progress-title'],
    [`/goals/${PHONE.id}`, 'goal-date-row'],
    [`/goals/${PHONE.id}`, `deposit-${DEPOSIT.id}`],
  ])('%s: %s', async (path, id) => {
    await open(path);
    await screen.findByTestId(id);
    expect(flat(id).flexWrap).toBe('wrap');
  });
});

describe('on its side, at 200% text (1.3.4)', () => {
  let turnBack: () => void;
  beforeEach(() => {
    turnBack = turnOnItsSide();
  });
  afterEach(() => turnBack());

  it.each([
    ['/goals', `goal-${PHONE.id}`],
    [`/goals/${PHONE.id}`, 'goal-date-slider'],
    ['/goals/new', 'goal-save'],
    [`/goals/${PHONE.id}/deposit?mode=deposit`, 'deposit-save'],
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
    ['/goals', `goal-${PHONE.id}`],
    [`/goals/${PHONE.id}`, 'goal-date-slider'],
    [`/goals/${EF.id}`, 'goal-progress'],
    [`/goals/${DONE.id}`, 'goal-progress'],
    ['/goals/new', 'goal-save'],
    [`/goals/${PHONE.id}/edit`, 'goal-save'],
    [`/goals/${PHONE.id}/deposit?mode=deposit`, 'deposit-save'],
  ])('%s', async (path, id) => {
    await open(path);
    await screen.findByTestId(id);
    expect(whatDoesntFit()).toEqual([]);
  });
});

describe('a load that failed can be tried again where it says so (conflict-log 107, M20)', () => {
  it('the goal', async () => {
    serve({ 'GET /goals': FAILED });
    await open(`/goals/${PHONE.id}`);
    const again = await screen.findByRole('button', { name: 'Try again' });
    serve();
    await user().press(again);
    expect(await screen.findByTestId('goal-progress')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Try again' })).not.toBeOnTheScreen();
  });

  it('its history', async () => {
    serve({ [`GET /goals/${PHONE.id}/deposits`]: FAILED });
    await open(`/goals/${PHONE.id}`);
    const again = await screen.findByRole('button', { name: 'Try again' });
    serve();
    await user().press(again);
    await waitFor(() => expect(again).not.toBeOnTheScreen());
  });
});
