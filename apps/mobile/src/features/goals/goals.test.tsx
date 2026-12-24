import { haptic } from '@paisaroll/ui';
import { act, fireEvent, screen, userEvent, waitFor, within } from '@testing-library/react-native';
import { router } from 'expo-router';
import { renderRouter } from 'expo-router/testing-library';

import { createSecureTokenStore } from '@/core/api';
import { TransportError } from '@/core/api/errors';
import { platformFetch } from '@/core/api/platform-fetch';
import { artIn } from '@/features/art/testing/art-in';
import { apiAssessmentFor } from '@/features/bridge/testing/api-assessment';
import { PARITY } from '@/features/quiz/model/fixtures';
import { resetMemoryCacheForTests } from '@/features/spends/data/remote';

import {
  createMemoryOutbox,
  resetEntriesOutboxForTests,
  type Outbox,
} from '@/features/spends/testing/memory-outbox';
import type { TrackerSummary } from '../spends/model/summary';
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
jest.mock('@paisaroll/ui', () => ({ ...jest.requireActual('@paisaroll/ui'), haptic: jest.fn() }));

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

type Handler = (req: Request) => Response | Promise<Response> | 'network';
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const apiError = (status: number, code: string, message: string) =>
  json(status, { error: { code, message, requestId: 'r' } });

function serve(routes: Record<string, Handler>) {
  (platformFetch as jest.Mock).mockImplementation(async (req: Request) => {
    const handler = routes[`${req.method} ${new URL(req.url).pathname}`];
    const res = handler ? await handler(req) : new Response(null, { status: 404 });
    if (res === 'network') throw new TransportError('network');
    return res;
  });
}

let outbox: Outbox;
const user = () => userEvent.setup({ advanceTimers: jest.advanceTimersByTime });

beforeEach(async () => {
  jest.useFakeTimers({ now: NOW, advanceTimers: true });
  outbox = createMemoryOutbox({ now: () => Date.now() });
  resetEntriesOutboxForTests(outbox);
  resetMemoryCacheForTests();
  resetToastForTests();
  (haptic as jest.Mock).mockClear();
  await createSecureTokenStore().save({
    accessToken: 'a',
    accessExpiresAt: NOW + 3_600_000,
    refreshToken: 'r',
    userId: '0193a1b2-7c1a-7b3e-9f00-2a5b6c7d8e9f',
  });
});

afterEach(async () => {
  jest.useRealTimers();
  await createSecureTokenStore().clear();
});

describe('P-Goals (PRD §7.2)', () => {
  it('shows the emergency fund on top and custom goals with saved, target, date and pace', async () => {
    serve({ 'GET /goals': () => json(200, { goals: [PHONE, EF] }) });
    await renderRouter(APP, { initialUrl: '/goals' });
    const ef = await screen.findByTestId(`goal-${EF.id}`);
    expect(within(ef).getByText('₹7,500 a month · about 4 months')).toBeOnTheScreen();
    const phone = screen.getByTestId(`goal-${PHONE.id}`);
    expect(within(phone).getByText('₹6,000 of ₹15,000 · by Mar 2027')).toBeOnTheScreen();
    expect(within(phone).getByText('₹1,500 a month')).toBeOnTheScreen();
    expect(phone).toHaveAccessibleName(
      'New phone: 40 percent. six thousand rupees of fifteen thousand rupees, by March 2027. one thousand five hundred rupees a month',
    );
  });

  it('without an emergency fund, offers to start one', async () => {
    serve({ 'GET /goals': () => json(200, { goals: [PHONE] }) });
    await renderRouter(APP, { initialUrl: '/goals' });
    await user().press(await screen.findByRole('button', { name: /Start your emergency fund/ }));
    await waitFor(() => expect(screen).toHavePathname('/goals/new'));
    expect(screen).toHaveSearchParams({ suggested: 'emergency' });
  });

  it('the start card shows the suggested target (PRD §7.2)', async () => {
    serve({
      'GET /goals': () => json(200, { goals: [PHONE] }),
      'GET /assessment': () =>
        json(200, {
          plan: { emergencyPaise: 750_000, emergencyTargetPaise: 30_000_000 },
          next: {
            next: 'strategist',
            kind: 'clear_caps',
            actions: [
              {
                cap: 'ef1',
                confirm: false,
                amountPaise: 5_000_000,
                monthlyPaise: 750_000,
                etaMonths: 7,
              },
            ],
            step: null,
            keepInvestingPaise: null,
          },
        }),
    });
    await renderRouter(APP, { initialUrl: '/goals' });
    expect(await screen.findByText('Reach ₹50,000 → The Strategist')).toBeOnTheScreen();
  });

  it('a suggestion built on a provisional result shows the Provisional chip (PRD §7.7)', async () => {
    const assessment = (provisional: boolean) => () =>
      json(200, {
        provisional,
        plan: { emergencyPaise: 750_000, emergencyTargetPaise: 30_000_000 },
        next: {
          next: 'strategist',
          kind: 'clear_caps',
          actions: [
            {
              cap: 'ef1',
              confirm: false,
              amountPaise: 5_000_000,
              monthlyPaise: 750_000,
              etaMonths: 7,
            },
          ],
          step: null,
          keepInvestingPaise: null,
        },
      });
    serve({
      'GET /goals': () => json(200, { goals: [PHONE] }),
      'GET /assessment': assessment(true),
    });
    const list = await renderRouter(APP, { initialUrl: '/goals' });
    expect(await screen.findByTestId('goals-ef-provisional')).toHaveTextContent('Provisional');
    await list.unmount();

    resetMemoryCacheForTests();
    serve({ 'GET /goals': () => json(200, { goals: [] }), 'GET /assessment': assessment(true) });
    const edit = await renderRouter(APP, { initialUrl: '/goals/new?suggested=emergency' });
    expect(await screen.findByTestId('goal-suggested-provisional')).toHaveTextContent(
      'Provisional',
    );
    await edit.unmount();

    resetMemoryCacheForTests();
    serve({ 'GET /goals': () => json(200, { goals: [] }), 'GET /assessment': assessment(false) });
    await renderRouter(APP, { initialUrl: '/goals/new?suggested=emergency' });
    expect(await screen.findByText('Reach ₹50,000 → The Strategist')).toBeOnTheScreen();
    expect(screen.queryByTestId('goal-suggested-provisional')).toBeNull();
  });

  it('the start card shows the Provisional chip on any provisional result, with no target line too (D4)', async () => {
    serve({
      'GET /goals': () => json(200, { goals: [PHONE] }),
      'GET /assessment': () =>
        json(200, {
          provisional: true,
          plan: { emergencyPaise: 0, emergencyTargetPaise: 30_000_000 },
          next: {
            next: 'grinder',
            kind: 'improve',
            actions: [],
            step: null,
            keepInvestingPaise: null,
          },
        }),
    });
    await renderRouter(APP, { initialUrl: '/goals' });
    expect(await screen.findByTestId('goals-ef-provisional')).toHaveTextContent('Provisional');
    expect(screen.queryByText(/Reach/)).toBeNull();
  });

  it('the start card on the skip path: one month’s salary', async () => {
    serve({
      'GET /goals': () => json(200, { goals: [PHONE] }),
      'GET /assessment': () =>
        json(404, { error: { code: 'quiz_not_taken', message: 'Take the quiz first.' } }),
    });
    await renderRouter(APP, { initialUrl: '/goals' });
    expect(await screen.findByText('Target: one month’s salary')).toBeOnTheScreen();
    expect(screen.queryByText('Take the quiz first.')).toBeNull();
  });

  it('empty: says what will appear, with New goal (copy-style §9.3)', async () => {
    serve({ 'GET /goals': () => json(200, { goals: [] }) });
    await renderRouter(APP, { initialUrl: '/goals' });
    expect(await screen.findByRole('header', { name: 'Save for what matters' })).toBeOnTheScreen();
    // GL2: the tiles start a goal; "Something else" does New goal's job (owner approval,
    // 2026-12-23; owner question 14).
    expect(screen.queryByRole('button', { name: 'New goal' })).toBeNull();
    expect(screen.getByTestId('goal-start-other')).toBeOnTheScreen();
  });

  it('only the emergency fund: the empty state starts goals from its tiles, with no New goal (GL2)', async () => {
    serve({ 'GET /goals': () => json(200, { goals: [EF] }) });
    await renderRouter(APP, { initialUrl: '/goals' });
    expect(await screen.findByRole('header', { name: 'Save for what matters' })).toBeOnTheScreen();
    // Owner approval, 2026-12-23 (owner question 14): New goal goes, the picture stays.
    expect(screen.queryByTestId('new-goal')).toBeNull();
    expect(screen.getByTestId('goal-start-trip')).toBeOnTheScreen();
  });

  // interaction-pass.md GL2.
  it('no custom goals: a tile starts that goal, with the tile selected', async () => {
    serve({ 'GET /goals': () => json(200, { goals: [EF] }) });
    await renderRouter(APP, { initialUrl: '/goals' });
    expect(await screen.findByText('What are you saving for?')).toBeOnTheScreen();
    expect(screen.queryByText('Start with an emergency fund or a goal of your own.')).toBeNull();
    // The emergency fund keeps its own card, so it isn't a tile.
    expect(screen.getAllByTestId(/^goal-start-/).map((t) => t.props.accessibilityLabel)).toEqual([
      'New phone',
      'Trip',
      'Bike',
      'Wedding',
      'Education',
      'Something else',
    ]);
    await user().press(screen.getByRole('button', { name: 'Trip' }));
    await waitFor(() => expect(screen).toHavePathname('/goals/new'));
    expect(screen.getByTestId('goal-tile-trip')).toBeChecked();
    // Nothing is suggested: no amount is filled in.
    expect(screen.getByTestId('goal-target')).toHaveDisplayValue('');
  });

  it('with a custom goal, or offline, there are no tiles', async () => {
    serve({ 'GET /goals': () => json(200, { goals: [EF, PHONE] }) });
    await renderRouter(APP, { initialUrl: '/goals' });
    await screen.findByTestId(`goal-${PHONE.id}`);
    expect(screen.queryByTestId(/^goal-start-/)).toBeNull();
    await screen.unmount();
    outbox.saveSnapshot('goals', [EF]);
    serve({ 'GET /goals': () => 'network' });
    await renderRouter(APP, { initialUrl: '/goals' });
    expect(await screen.findByText('You’re offline. Showing what we had saved.')).toBeOnTheScreen();
    expect(screen.queryByTestId(/^goal-start-/)).toBeNull();
  });

  it('ignores a tile the app doesn’t know in the link', async () => {
    serve({ 'GET /goals': () => json(200, { goals: [EF] }) });
    await renderRouter(APP, { initialUrl: '/goals/new?tile=yacht' });
    expect(await screen.findByTestId('goal-tile-trip')).not.toBeChecked();
  });

  it('AC2: at 5 custom goals, New goal is disabled with the limit message', async () => {
    const five = Array.from({ length: 5 }, (_, i) => ({ ...PHONE, id: `${PHONE.id}${i}` }));
    serve({ 'GET /goals': () => json(200, { goals: [EF, ...five] }) });
    await renderRouter(APP, { initialUrl: '/goals' });
    const button = await screen.findByTestId('new-goal');
    expect(button).toBeDisabled();
    expect(
      screen.getByText('You can have 5 goals at a time. Finish or delete one to add another.'),
    ).toBeOnTheScreen();
  });

  it('finished goals sit in a collapsed Achieved group', async () => {
    const done = { ...PHONE, id: `${PHONE.id}d`, name: 'Goa trip', status: 'achieved' as const };
    serve({ 'GET /goals': () => json(200, { goals: [EF, done] }) });
    await renderRouter(APP, { initialUrl: '/goals' });
    const group = await screen.findByRole('button', { name: /Achieved/ });
    expect(screen.queryByText('Goa trip')).toBeNull();
    await user().press(group);
    expect(screen.getByText('Goa trip')).toBeOnTheScreen();
  });

  it('each finished goal in the Achieved group shows the Goal Achiever badge (PRD §7.2)', async () => {
    const done = { ...PHONE, id: `${PHONE.id}d`, name: 'Goa trip', status: 'achieved' as const };
    serve({ 'GET /goals': () => json(200, { goals: [EF, PHONE, done] }) });
    await renderRouter(APP, { initialUrl: '/goals' });
    await user().press(await screen.findByRole('button', { name: /Achieved/ }));
    expect(screen.getAllByText('Goal Achiever')).toHaveLength(1);
    expect(
      within(screen.getByTestId(`goal-achieved-${done.id}`)).getByText('Goa trip'),
    ).toBeOnTheScreen();
  });

  it('offline: shows the saved list; New goal says Needs internet', async () => {
    outbox.saveSnapshot('goals', [EF, PHONE]);
    serve({ 'GET /goals': () => 'network' });
    await renderRouter(APP, { initialUrl: '/goals' });
    expect(await screen.findByText('You’re offline. Showing what we had saved.')).toBeOnTheScreen();
    expect(screen.getByTestId(`goal-${PHONE.id}`)).toBeOnTheScreen();
    expect(screen.getByTestId('new-goal')).toBeDisabled();
    expect(screen.getByText('Needs internet')).toBeOnTheScreen();
  });

  it('offline with nothing saved: says so, with Try again', async () => {
    serve({ 'GET /goals': () => 'network' });
    await renderRouter(APP, { initialUrl: '/goals' });
    expect(
      await screen.findByText('You’re offline. Connect to the internet to see your goals.'),
    ).toBeOnTheScreen();
    serve({ 'GET /goals': () => json(200, { goals: [PHONE] }) });
    await user().press(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByTestId(`goal-${PHONE.id}`)).toBeOnTheScreen();
  });
});

describe('P-GoalEdit (PRD §7.4)', () => {
  it('works out the monthly and daily amounts, then starts the goal', async () => {
    const sent: unknown[] = [];
    serve({
      'GET /goals': () => json(200, { goals: [] }),
      'POST /goals': async (req) => {
        sent.push(await req.json());
        return json(201, { ...PHONE, id: `${PHONE.id}n`, tile: 'trip', name: 'Trip' });
      },
      'GET /goals/0193a1b2-0000-7000-8000-000000000001n/deposits': () =>
        json(200, { deposits: [] }),
    });
    await renderRouter(APP, { initialUrl: '/goals/new' });
    await user().press(await screen.findByRole('radio', { name: 'Trip' }));
    await user().type(screen.getByTestId('goal-target'), '15000');
    // 6 months is the default: ₹15,000 ÷ 6.
    expect(screen.getByText('₹2,500')).toBeOnTheScreen();
    expect(screen.getByText('That’s about ₹83 a day')).toBeOnTheScreen();
    await user().press(screen.getByRole('radio', { name: '3 months' }));
    expect(screen.getByText('₹5,000')).toBeOnTheScreen();
    await user().press(screen.getByRole('button', { name: 'Start my goal' }));
    await waitFor(() =>
      expect(sent).toEqual([
        {
          kind: 'custom',
          tile: 'trip',
          name: 'Trip',
          targetPaise: 1_500_000,
          targetDate: '2027-03-10',
        },
      ]),
    );
    await waitFor(() => expect(screen).toHavePathname(`/goals/${PHONE.id}n`));
  });

  it('Something else needs a name of 2–30 characters; the target is ₹500 or more', async () => {
    const sent: unknown[] = [];
    serve({
      'GET /goals': () => json(200, { goals: [] }),
      'POST /goals': async (req) => {
        sent.push(await req.json());
        return json(201, PHONE);
      },
    });
    await renderRouter(APP, { initialUrl: '/goals/new' });
    await user().press(await screen.findByRole('radio', { name: 'Something else' }));
    await user().type(screen.getByTestId('goal-target'), '400');
    await user().press(screen.getByRole('button', { name: 'Start my goal' }));
    expect(screen.getByText('Enter a name for your goal')).toBeOnTheScreen();
    expect(screen.getByText('Enter at least ₹500')).toBeOnTheScreen();
    expect(sent).toEqual([]);
  });

  it('offline: keeps what was typed and says it needs internet', async () => {
    serve({ 'GET /goals': () => json(200, { goals: [] }), 'POST /goals': () => 'network' });
    await renderRouter(APP, { initialUrl: '/goals/new' });
    await user().press(await screen.findByRole('radio', { name: 'Bike' }));
    await user().type(screen.getByTestId('goal-target'), '60000');
    await user().press(screen.getByRole('button', { name: 'Start my goal' }));
    expect(
      await screen.findByText('You’re offline. Connect to the internet to save your goal.'),
    ).toBeOnTheScreen();
    expect(screen.getByTestId('goal-target')).toHaveDisplayValue('60,000');
  });

  it('suggested: the emergency fund from the next milestone, with the plan’s monthly amount', async () => {
    const sent: unknown[] = [];
    serve({
      'GET /goals': () => json(200, { goals: [] }),
      'GET /assessment': () =>
        json(200, {
          plan: { emergencyPaise: 750_000 },
          next: {
            next: 'strategist',
            kind: 'clear_caps',
            actions: [
              {
                cap: 'ef1',
                confirm: false,
                amountPaise: 5_000_000,
                monthlyPaise: 750_000,
                etaMonths: 7,
              },
            ],
            step: null,
            keepInvestingPaise: null,
          },
        }),
      'POST /goals': async (req) => {
        sent.push(await req.json());
        return json(201, EF);
      },
      [`GET /goals/${EF.id}/deposits`]: () => json(200, { deposits: [] }),
    });
    await renderRouter(APP, { initialUrl: '/goals/new?suggested=emergency' });
    expect(await screen.findByText('Reach ₹50,000 → The Strategist')).toBeOnTheScreen();
    expect(screen.getByText('₹7,500')).toBeOnTheScreen();
    expect(screen.getByText('About 7 months')).toBeOnTheScreen();
    expect(screen.queryByTestId('goal-target')).toBeNull();
    await user().press(screen.getByRole('button', { name: 'Start my goal' }));
    await waitFor(() => expect(sent).toEqual([{ kind: 'emergency' }]));
  });

  it('suggested on the skip path: one month’s salary, no milestone line (journeys J2 step 4)', async () => {
    const sent: unknown[] = [];
    serve({
      'GET /goals': () => json(200, { goals: [] }),
      'GET /assessment': () =>
        json(404, { error: { code: 'quiz_not_taken', message: 'Take the quiz first.' } }),
      'POST /goals': async (req) => {
        sent.push(await req.json());
        return json(201, { ...EF, openingPaise: 0, savedPaise: 0, etaMonths: null });
      },
      [`GET /goals/${EF.id}/deposits`]: () => json(200, { deposits: [] }),
    });
    await renderRouter(APP, { initialUrl: '/goals/new?suggested=emergency' });
    expect(await screen.findByText('Target: one month’s salary')).toBeOnTheScreen();
    expect(screen.queryByText(/Reach/)).toBeNull();
    expect(screen.queryByText('Take the quiz first.')).toBeNull();
    expect(screen.getByTestId('goal-suggested-later')).toBeOnTheScreen();
    await user().press(screen.getByRole('button', { name: 'Start my goal' }));
    await waitFor(() => expect(sent).toEqual([{ kind: 'emergency' }]));
  });

  it('edit: sends only what changed', async () => {
    const sent: unknown[] = [];
    serve({
      'GET /goals': () => json(200, { goals: [PHONE] }),
      [`PATCH /goals/${PHONE.id}`]: async (req) => {
        sent.push(await req.json());
        return json(200, { ...PHONE, targetPaise: 2_000_000 });
      },
      [`GET /goals/${PHONE.id}/deposits`]: () => json(200, { deposits: [] }),
    });
    await renderRouter(APP, { initialUrl: `/goals/${PHONE.id}/edit` });
    const target = await screen.findByTestId('goal-target');
    expect(target).toHaveDisplayValue('15,000');
    // copy-style §8: the year shows because it isn't this year.
    // AC1: ₹15,000 target, ₹6,000 saved, 6 months from today → ₹1,500 a month, about ₹50 a day.
    await user().press(screen.getByRole('radio', { name: '6 months' }));
    expect(screen.getByText('₹1,500')).toBeOnTheScreen();
    expect(screen.getByText('That’s about ₹50 a day')).toBeOnTheScreen();
    await user().press(screen.getByRole('radio', { name: 'By March 2027' }));
    await user().clear(target);
    await user().type(target, '20000');
    await user().press(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(sent).toEqual([{ targetPaise: 2_000_000 }]));
  });
});

// Maestro selectors (ADR 0900; WS-9 coverage batch 2).
describe('P-GoalDetail test IDs', () => {
  it('Close has an ID and goes back', async () => {
    serve({
      'GET /goals': () => json(200, { goals: [PHONE] }),
      [`GET /goals/${PHONE.id}/deposits`]: () => json(200, { deposits: [] }),
    });
    const tree = await renderRouter(APP, { initialUrl: '/goals' });
    await act(async () => router.push(`/goals/${PHONE.id}`));
    await user().press(await screen.findByTestId('goal-detail-close'));
    await waitFor(() => expect(tree).toHavePathname('/goals'));
  });
});

describe('P-GoalDetail (PRD §7.3)', () => {
  it('shows the pace and money in and out; Add money opens P-Deposit', async () => {
    serve({
      'GET /goals': () => json(200, { goals: [PHONE] }),
      [`GET /goals/${PHONE.id}/deposits`]: () =>
        json(200, {
          deposits: [
            {
              id: 'd2',
              amountPaise: -50_000,
              depositDate: '2026-12-08',
              createdAt: '2026-12-08T10:00:00+05:30',
            },
            {
              id: 'd1',
              amountPaise: 200_000,
              depositDate: '2026-12-02',
              createdAt: '2026-12-02T10:00:00+05:30',
            },
          ],
        }),
    });
    await renderRouter(APP, { initialUrl: `/goals/${PHONE.id}` });
    expect(await screen.findByText('Save ₹1,500 a month (about ₹50 a day)')).toBeOnTheScreen();
    expect(await screen.findByText('+₹2,000')).toBeOnTheScreen();
    expect(screen.getByText('−₹500')).toBeOnTheScreen();
    expect(
      screen.getByLabelText('Added two thousand rupees, Wednesday 2 December'),
    ).toBeOnTheScreen();
    await user().press(screen.getByRole('button', { name: 'Add money' }));
    await waitFor(() => expect(screen).toHavePathname(`/goals/${PHONE.id}/deposit`));
  });

  it('delete asks first, mentions coins, and goes back to the list', async () => {
    let deleted = false;
    serve({
      'GET /goals': () => json(200, { goals: deleted ? [] : [PHONE] }),
      [`GET /goals/${PHONE.id}/deposits`]: () => json(200, { deposits: [] }),
      [`DELETE /goals/${PHONE.id}`]: () => {
        deleted = true;
        return new Response(null, { status: 204 });
      },
    });
    await renderRouter(APP, { initialUrl: `/goals/${PHONE.id}` });
    await user().press(await screen.findByRole('button', { name: 'Delete' }));
    expect(
      await screen.findByText(
        'The money you saved goes back to your spending balance. Coins from this goal that you haven’t spent will be taken back.',
      ),
    ).toBeOnTheScreen();
    await user().press(screen.getByTestId('delete-goal-confirm'));
    await waitFor(() => expect(deleted).toBe(true));
    await waitFor(() => expect(screen).toHavePathname('/goals'));
  });

  it('achieved: the badge, "You did it" and Start a new goal', async () => {
    const done = { ...PHONE, savedPaise: 1_500_000, status: 'achieved' as const };
    serve({
      'GET /goals': () => json(200, { goals: [done] }),
      [`GET /goals/${PHONE.id}/deposits`]: () => json(200, { deposits: [] }),
    });
    await renderRouter(APP, { initialUrl: `/goals/${PHONE.id}` });
    expect(await screen.findByText('You did it')).toBeOnTheScreen();
    expect(screen.getByText('Goal Achiever')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Start a new goal' })).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Add money' })).toBeNull();
  });
});

describe('P-GoalDetail: deposits come 50 at a time (contract listGoalDeposits)', () => {
  const PATH = `GET /goals/${PHONE.id}/deposits`;
  const row = (n: number) => ({
    id: `d${n}`,
    amountPaise: n * 100,
    depositDate: '2026-12-02',
    createdAt: '2026-12-02T10:00:00+05:30',
  });
  /** Rows `from` down to `to`: newest first. */
  const rows = (from: number, to: number) =>
    Array.from({ length: from - to + 1 }, (_, i) => row(from - i));
  const scrollTo = (y: number) =>
    fireEvent.scroll(screen.getByText('Money in and out'), {
      nativeEvent: {
        contentOffset: { x: 0, y },
        contentSize: { width: 400, height: 4000 },
        layoutMeasurement: { width: 400, height: 800 },
      },
    });
  const shown = () => screen.getAllByTestId(/^deposit-d\d+$/).map((r) => r.props.testID);
  const ids = (from: number, to: number) => rows(from, to).map((d) => `deposit-${d.id}`);
  let asked: (string | null)[];
  let answers: Record<string, Handler>;

  beforeEach(() => {
    asked = [];
    answers = {
      first: () => json(200, { deposits: rows(120, 71), nextCursor: 'c71' }),
      c71: () => json(200, { deposits: rows(70, 21), nextCursor: 'c21' }),
      c21: () => json(200, { deposits: rows(20, 1), nextCursor: null }),
    };
    serve({
      'GET /goals': () => json(200, { goals: [PHONE] }),
      [PATH]: (req) => {
        const cursor = new URL(req.url).searchParams.get('cursor');
        asked.push(cursor);
        return answers[cursor ?? 'first']!(req);
      },
    });
  });
  const open = async () => {
    await renderRouter(APP, { initialUrl: `/goals/${PHONE.id}` });
    await screen.findByTestId('deposit-d120');
  };

  it('asks for the next page near the end, not before, and stops after the last', async () => {
    await open();
    await scrollTo(1000);
    expect(asked).toEqual([null]);
    await scrollTo(3100);
    await screen.findByTestId('deposit-d21');
    expect(shown()).toEqual(ids(120, 21));
    await scrollTo(3100);
    await screen.findByTestId('deposit-d1');
    expect(shown()).toEqual(ids(120, 1));
    await scrollTo(3200);
    expect(asked).toEqual([null, 'c71', 'c21']);
  });

  it('shows the skeleton while a page loads, and asks for it once', async () => {
    let answer!: (r: Response) => void;
    answers.c71 = () => new Promise((resolve) => (answer = resolve));
    await open();
    await scrollTo(3100);
    await scrollTo(3150);
    expect(await screen.findByTestId('deposits-more-loading')).toBeOnTheScreen();
    expect(asked).toEqual([null, 'c71']);
    await act(async () => answer(json(200, { deposits: rows(70, 21), nextCursor: null })));
    await screen.findByTestId('deposit-d21');
    await waitFor(() => expect(screen.queryByTestId('deposits-more-loading')).toBeNull());
  });

  it.each([
    [
      'offline',
      () => 'network' as const,
      'You’re offline. Connect to the internet to see money in and out.',
    ],
    [
      'a server error',
      () => apiError(500, 'internal', 'x'),
      'Something went wrong on our side. Try again in a moment.',
    ],
  ])('%s: keeps the rows, says so, and only Try again asks again', async (_, fail, words) => {
    const good = answers.c71!;
    answers.c71 = fail;
    await open();
    await scrollTo(3100);
    expect(await screen.findByText(words)).toBeOnTheScreen();
    expect(shown()).toEqual(ids(120, 71));
    await scrollTo(3200);
    expect(asked).toEqual([null, 'c71']);
    answers.c71 = good;
    await user().press(screen.getByRole('button', { name: 'Try again' }));
    await screen.findByTestId('deposit-d21');
    expect(screen.queryByText(words)).toBeNull();
  });

  it('a new deposit joins the pages already read, with no row lost or shown twice', async () => {
    await open();
    await scrollTo(3100);
    await screen.findByTestId('deposit-d21');
    await act(async () => router.push(`/goals/${PHONE.id}/deposit?mode=deposit`));
    // Saved meanwhile: the first page now starts one later and ends one earlier.
    answers.first = () => json(200, { deposits: rows(121, 72), nextCursor: 'c72' });
    await act(async () => router.back());
    await screen.findByTestId('deposit-d121');
    expect(shown()).toEqual(ids(121, 21));
    await scrollTo(3100);
    await screen.findByTestId('deposit-d1');
    expect(shown()).toEqual(ids(121, 1));
  });
});

describe('P-GoalDetail: slide the goal date (interaction-pass.md GD1)', () => {
  const open = async (goal: Goal, more: Record<string, Handler> = {}) => {
    serve({
      'GET /goals': () => json(200, { goals: [goal] }),
      [`GET /goals/${goal.id}/deposits`]: () => json(200, { deposits: [] }),
      ...more,
    });
    await renderRouter(APP, { initialUrl: `/goals/${goal.id}` });
    await screen.findByTestId('goal-progress');
  };
  const later = () => screen.getByRole('button', { name: 'One month later' });
  const earlier = () => screen.getByRole('button', { name: 'One month earlier' });

  it('Pick a date opens the goal form, where any date can be chosen', async () => {
    await open(PHONE);
    await user().press(screen.getByRole('button', { name: 'Pick a date' }));
    await waitFor(() => expect(screen).toHavePathname(`/goals/${PHONE.id}/edit`));
  });

  it('− and + move a month, the amounts follow, and only Use this date saves', async () => {
    let goal = PHONE;
    const sent: unknown[] = [];
    await open(PHONE, {
      'GET /goals': () => json(200, { goals: [goal] }),
      [`PATCH /goals/${PHONE.id}`]: async (req) => {
        const body = (await req.json()) as { targetDate: string };
        sent.push(body);
        goal = { ...PHONE, ...body, monthlyTargetPaise: 225_000, dailyTargetPaise: 7_500 };
        return json(200, goal);
      },
    });
    expect(screen.queryByTestId('goal-date-use')).toBeNull();
    await user().press(later());
    expect(screen.getByText('Apr 2027')).toBeOnTheScreen();
    expect(screen.getByText('Save ₹2,250 a month (about ₹75 a day)')).toBeOnTheScreen();
    await user().press(earlier());
    await user().press(earlier());
    expect(screen.getByText('Feb 2027')).toBeOnTheScreen();
    expect(screen.getByText('Save ₹4,500 a month (about ₹150 a day)')).toBeOnTheScreen();
    await user().press(later());
    // Back on the saved date there is nothing to use.
    expect(screen.queryByTestId('goal-date-use')).toBeNull();
    await user().press(later());
    expect(sent).toEqual([]);
    await user().press(screen.getByRole('button', { name: 'Use this date' }));
    await waitFor(() => expect(sent).toEqual([{ targetDate: '2027-04-10' }]));
    expect(await screen.findByText('Save ₹2,250 a month (about ₹75 a day)')).toBeOnTheScreen();
    await waitFor(() => expect(screen.queryByTestId('goal-date-use')).toBeNull());
    expect(screen.getByText('Apr 2027')).toBeOnTheScreen();
  });

  it('the slider steps by month, says the date and amount in words, and stops at 24 months', async () => {
    await open(PHONE);
    const slider = () => screen.getByTestId('goal-date-slider');
    const step = (actionName: string) =>
      fireEvent(slider(), 'accessibilityAction', { nativeEvent: { actionName } });
    expect(slider()).toHaveAccessibilityValue({ text: 'March 2027' });
    await step('increment');
    expect(slider()).toHaveAccessibilityValue({
      text: 'April 2027. Save two thousand two hundred fifty rupees a month (about seventy-five rupees a day)',
    });
    for (let i = 0; i < 25; i++) await step('increment');
    expect(screen.getByText('Dec 2028')).toBeOnTheScreen();
    expect(later()).toBeDisabled();
  });

  it('a date past 24 months keeps its place until moved, and never jumps nearer on a step later', async () => {
    await open({ ...PHONE, targetDate: '2030-03-10' });
    expect(screen.getByText('Mar 2030')).toBeOnTheScreen();
    expect(later()).toBeDisabled();
    await fireEvent(screen.getByTestId('goal-date-slider'), 'accessibilityAction', {
      nativeEvent: { actionName: 'increment' },
    });
    expect(screen.getByText('Mar 2030')).toBeOnTheScreen();
    await user().press(earlier());
    expect(screen.getByText('Dec 2028')).toBeOnTheScreen();
  });

  it('a save that fails keeps the chosen date and says so', async () => {
    await open(PHONE, { [`PATCH /goals/${PHONE.id}`]: () => 'network' });
    await user().press(later());
    await user().press(screen.getByRole('button', { name: 'Use this date' }));
    expect(
      await screen.findByText('You’re offline. Connect to the internet to save your goal.'),
    ).toBeOnTheScreen();
    expect(screen.getByText('Apr 2027')).toBeOnTheScreen();
  });

  it('not for the emergency fund or a finished goal', async () => {
    await open(EF);
    expect(screen.queryByTestId('goal-date-slider')).toBeNull();
    await screen.unmount();
    await open({ ...PHONE, status: 'achieved', savedPaise: 1_500_000 });
    expect(screen.queryByTestId('goal-date-slider')).toBeNull();
  });
});

describe('P-Deposit (PRD §7.5)', () => {
  it('adds money with an idempotency key; a milestone shows the sheet without the success haptic', async () => {
    const sent: { key: string | null; body: unknown }[] = [];
    outbox.saveSnapshot('tracker', SUMMARY);
    serve({
      'GET /goals': () => json(200, { goals: [PHONE] }),
      [`POST /goals/${PHONE.id}/deposits`]: async (req) => {
        sent.push({ key: req.headers.get('idempotency-key'), body: await req.json() });
        return json(201, {
          deposit: { id: 'd', amountPaise: 200_000, depositDate: '2026-12-10', createdAt: '' },
          goal: { ...PHONE, savedPaise: 800_000, milestonesReached: [25, 50] },
          milestonesCrossed: [50],
          coinsAwarded: 25,
          levelChange: null,
        });
      },
    });
    await renderRouter(APP, { initialUrl: `/goals/${PHONE.id}/deposit?mode=deposit` });
    await user().type(await screen.findByTestId('deposit-amount'), '2000');
    await user().press(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByRole('header', { name: '50% done' })).toBeOnTheScreen();
    expect(screen.getByText('+25 coins')).toBeOnTheScreen();
    expect(sent).toHaveLength(1);
    expect(sent[0]!.key).toMatch(/^[0-9a-f-]{36}$/);
    expect(sent[0]!.body).toEqual({
      direction: 'deposit',
      amountPaise: 200_000,
      depositDate: '2026-12-10',
      recordedAt: expect.stringMatching(/^\d{4}-\d\d-\d\dT[\d:.]+Z$/),
      clientTime: expect.stringMatching(/^\d{4}-\d\d-\d\dT[\d:.]+Z$/),
    });
    expect(haptic).not.toHaveBeenCalledWith('celebrate');
  });

  // PRD §7.5: toast, or the milestone sheet, then P-LevelUp if the deposit raised the level.
  describe('a deposit that changes the level', () => {
    const answer = (levelChange: unknown, milestonesCrossed: number[] = []) => ({
      deposit: { id: 'd', amountPaise: 200_000, depositDate: '2026-12-10', createdAt: '' },
      goal: { ...EF, savedPaise: 2_000_000 },
      milestonesCrossed,
      coinsAwarded: milestonesCrossed.length ? 25 : 0,
      levelChange,
    });
    // What P-LevelUp reads: the new assessment, risen from The Grinder.
    const RISEN = {
      ...apiAssessmentFor(PARITY),
      id: '0193a1b2-0000-7000-8000-00000000a5e5',
      identity: 'strategist',
      previousIdentity: 'grinder',
    };
    const deposit = async (reply: unknown) => {
      outbox.saveSnapshot('tracker', SUMMARY);
      serve({
        'GET /goals': () => json(200, { goals: [EF] }),
        [`POST /goals/${EF.id}/deposits`]: () => json(201, reply),
        'GET /assessment': () => json(200, RISEN),
      });
      await renderRouter(APP, { initialUrl: `/goals/${EF.id}/deposit?mode=deposit` });
      await user().type(await screen.findByTestId('deposit-amount'), '2000');
      await user().press(screen.getByRole('button', { name: 'Save' }));
    };

    it('rose: opens P-LevelUp from the old level', async () => {
      await deposit(answer({ from: 'grinder', to: 'strategist' }));
      await waitFor(() => expect(screen).toHavePathname('/level-up'));
      expect(screen).toHaveSearchParams({ from: 'grinder' });
    });

    it('rose with a milestone: the sheet first, then P-LevelUp', async () => {
      await deposit(answer({ from: 'grinder', to: 'strategist' }, [50]));
      expect(await screen.findByRole('header', { name: '50% done' })).toBeOnTheScreen();
      expect(screen).not.toHavePathname('/level-up');
      await user().press(screen.getByTestId('milestone-ok'));
      await waitFor(() => expect(screen).toHavePathname('/level-up'));
    });

    it('a level-down never opens P-LevelUp (§4.9)', async () => {
      await deposit(answer({ from: 'strategist', to: 'grinder' }));
      await waitFor(() => expect(screen).not.toHavePathname(`/goals/${EF.id}/deposit`));
      expect(screen).not.toHavePathname('/level-up');
    });
  });

  // interaction-pass.md GD2.
  describe('one-tap amounts', () => {
    const past = (id: string, amountPaise: number) => ({
      id,
      amountPaise,
      depositDate: '2026-12-02',
      createdAt: '2026-12-02T10:00:00+05:30',
    });
    const open = async (deposits: unknown[], mode = 'deposit') => {
      const bodies: unknown[] = [];
      serve({
        'GET /goals': () => json(200, { goals: [PHONE] }),
        [`GET /goals/${PHONE.id}/deposits`]: () => json(200, { deposits }),
        [`POST /goals/${PHONE.id}/deposits`]: async (req) => {
          bodies.push(await req.json());
          return json(500, {});
        },
      });
      await renderRouter(APP, { initialUrl: `/goals/${PHONE.id}/deposit?mode=${mode}` });
      await screen.findByTestId('deposit-amount');
      return bodies;
    };

    it('this month’s pace and the last deposit fill the box, which starts empty; nothing is saved', async () => {
      // Newest first: the money taken out isn't a deposit.
      const bodies = await open([past('d3', -20_000), past('d2', 50_000), past('d1', 70_000)]);
      expect(screen.getByTestId('deposit-amount')).toHaveDisplayValue('');
      const same = await screen.findByRole('button', {
        name: 'Same as last time, five hundred rupees',
      });
      expect(same).toHaveTextContent('Same as last time ₹500');
      await user().press(same);
      expect(screen.getByTestId('deposit-amount')).toHaveDisplayValue('500');
      await user().press(
        screen.getByRole('button', { name: 'This month’s, one thousand five hundred rupees' }),
      );
      expect(screen.getByTestId('deposit-amount')).toHaveDisplayValue('1,500');
      expect(bodies).toEqual([]);
    });

    it('only the user’s own numbers: no last deposit, or the same amount, leaves one chip', async () => {
      await open([past('d1', PHONE.monthlyTargetPaise)]);
      const asked = (platformFetch as jest.Mock).mock.calls.map(([req]) => (req as Request).url);
      expect(asked.some((url) => url.endsWith('/deposits'))).toBe(true);
      await act(async () => void (await jest.advanceTimersByTimeAsync(100)));
      expect(screen.getAllByTestId(/^deposit-chip-/)).toHaveLength(1);
      await screen.unmount();
      await open([]);
      expect(screen.getAllByTestId(/^deposit-chip-/)).toHaveLength(1);
    });

    it('offline, a deposit waiting on the phone is the last one', async () => {
      outbox.queueDeposit({
        id: '0193a1b2-0000-7000-8000-0000000000d9',
        goalId: PHONE.id,
        amountPaise: 30_000,
        depositDate: '2026-12-09',
        recordedAt: NOW - 60_000,
      });
      await open([past('d1', 50_000)]);
      expect(await screen.findByText('Same as last time ₹300')).toBeOnTheScreen();
    });

    it('taking money out offers none', async () => {
      await open([past('d1', 50_000)], 'withdrawal');
      expect(screen.queryByTestId(/^deposit-chip-/)).toBeNull();
    });
  });

  it('take money out: up to the saved amount, in neutral words', async () => {
    const sent: unknown[] = [];
    serve({
      'GET /goals': () => json(200, { goals: [PHONE] }),
      [`POST /goals/${PHONE.id}/deposits`]: async (req) => {
        sent.push(await req.json());
        return json(201, {
          deposit: { id: 'd', amountPaise: -100_000, depositDate: '2026-12-10', createdAt: '' },
          goal: { ...PHONE, savedPaise: 500_000 },
          milestonesCrossed: [],
          coinsAwarded: 0,
          levelChange: null,
        });
      },
    });
    await renderRouter(APP, { initialUrl: `/goals/${PHONE.id}/deposit?mode=withdrawal` });
    expect(await screen.findByRole('header', { name: 'Take money out' })).toBeOnTheScreen();
    await user().type(screen.getByTestId('deposit-amount'), '7000');
    await user().press(screen.getByRole('button', { name: 'Save' }));
    expect(screen.getByText('Enter up to ₹6,000')).toBeOnTheScreen();
    expect(sent).toEqual([]);
    await user().clear(screen.getByTestId('deposit-amount'));
    await user().type(screen.getByTestId('deposit-amount'), '1000');
    await user().press(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() =>
      expect(sent).toEqual([
        { direction: 'withdrawal', amountPaise: 100_000, depositDate: '2026-12-10' },
      ]),
    );
  });

  it('add money offline: saved on the phone with the key it was sent with (conflict-log 103)', async () => {
    const keys: (string | null)[] = [];
    serve({
      'GET /goals': () => json(200, { goals: [PHONE] }),
      [`POST /goals/${PHONE.id}/deposits`]: (req) => {
        keys.push(req.headers.get('idempotency-key'));
        return 'network';
      },
    });
    await renderRouter(APP, { initialUrl: `/goals/${PHONE.id}/deposit?mode=deposit` });
    await user().type(await screen.findByTestId('deposit-amount'), '500');
    await user().press(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('Saved. Waiting to sync')).toBeOnTheScreen();
    expect(keys).toHaveLength(1);
    expect(outbox.queuedDeposits()).toMatchObject([
      { id: keys[0], goalId: PHONE.id, amountPaise: 50_000, depositDate: '2026-12-10' },
    ]);
  });

  it('take money out offline: keeps the amount, says it needs internet, and retries with the same key', async () => {
    const keys: (string | null)[] = [];
    let online = false;
    serve({
      'GET /goals': () => json(200, { goals: [PHONE] }),
      [`POST /goals/${PHONE.id}/deposits`]: (req) => {
        keys.push(req.headers.get('idempotency-key'));
        if (!online) return 'network';
        return apiError(409, 'goal_not_active', 'This goal is finished.');
      },
    });
    await renderRouter(APP, { initialUrl: `/goals/${PHONE.id}/deposit?mode=withdrawal` });
    await user().type(await screen.findByTestId('deposit-amount'), '500');
    await user().press(screen.getByRole('button', { name: 'Save' }));
    expect(
      await screen.findByText('You’re offline. Connect to the internet to take money out.'),
    ).toBeOnTheScreen();
    expect(outbox.queuedDeposits()).toEqual([]);
    expect(screen.getByTestId('deposit-amount')).toHaveDisplayValue('500');
    online = true;
    await user().press(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('This goal is finished.')).toBeOnTheScreen();
    expect(keys).toHaveLength(2);
    expect(keys[0]).toBe(keys[1]);
  });
});

it('each goal card shows its type’s art, and the card still reads as one button', async () => {
  serve({ 'GET /goals': () => json(200, { goals: [EF, PHONE] }) });
  await renderRouter(APP, { initialUrl: '/goals' });
  const ef = await screen.findByTestId(`goal-${EF.id}`);
  await waitFor(() => expect(artIn(ef)).toEqual(['ring-buoy']));
  const phone = screen.getByTestId(`goal-${PHONE.id}`);
  expect(artIn(phone)).toEqual(['mobile-phone']);
  expect(phone).toHaveAccessibleName(/^New phone/);
});
