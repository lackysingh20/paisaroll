/**
 * GL1 (interaction-pass.md §2.5; components.md §21): "Add money" on each active goal card, on
 * P-Goals and P-Spends. The rest of the card still opens the goal.
 */
import { screen, userEvent, waitFor, within } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';

import { createSecureTokenStore } from '@/core/api';
import { TransportError } from '@/core/api/errors';
import { platformFetch } from '@/core/api/platform-fetch';
import type { TrackerSummary } from '@/features/spends/model/summary';
import { resetMemoryCacheForTests } from '@/features/spends/data/remote';
import {
  createMemoryOutbox,
  resetEntriesOutboxForTests,
  type Outbox,
} from '@/features/spends/testing/memory-outbox';
import { resetToastForTests } from '@/features/spends/ui/Toast';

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
/** 10 Dec 2026, 11:30 am IST. */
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
  targetDate: null,
  etaMonths: 4,
};
const DONE: Goal = {
  ...PHONE,
  id: '0193a1b2-0000-7000-8000-0000000000d0',
  name: 'Goa trip',
  savedPaise: 1_500_000,
  status: 'achieved',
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

type Reply = 'network' | { status: number; body: unknown };
function serve(routes: Record<string, (req: Request) => Reply | Promise<Reply>>) {
  (platformFetch as jest.Mock).mockImplementation(async (req: Request) => {
    const handler = routes[`${req.method} ${new URL(req.url).pathname}`];
    const reply = handler ? await handler(req) : null;
    if (reply === 'network') throw new TransportError('network');
    return reply
      ? Response.json(reply.body, { status: reply.status })
      : new Response(null, { status: 404 });
  });
}
const ok = (body: unknown) => () => ({ status: 200, body });

let outbox: Outbox;
const user = () => userEvent.setup({ advanceTimers: jest.advanceTimersByTime });

beforeEach(async () => {
  jest.useFakeTimers({ now: NOW, advanceTimers: true });
  outbox = createMemoryOutbox({ now: () => Date.now() });
  resetEntriesOutboxForTests(outbox);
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
  jest.useRealTimers();
  await createSecureTokenStore().clear();
});

describe('P-Goals: Add money on the card (GL1)', () => {
  it('every active goal has it, the emergency fund included; a finished one does not', async () => {
    serve({ 'GET /goals': ok({ goals: [EF, PHONE, DONE] }) });
    await renderRouter(APP, { initialUrl: '/goals' });
    expect(await screen.findByTestId(`goal-add-${EF.id}`)).toBeEnabled();
    expect(screen.getByTestId(`goal-add-${PHONE.id}`)).toBeEnabled();
    await user().press(screen.getByRole('button', { name: /Achieved/ }));
    expect(screen.getByTestId(`goal-${DONE.id}`)).toBeOnTheScreen();
    expect(screen.queryByTestId(`goal-add-${DONE.id}`)).toBeNull();
  });

  it('says which goal it is for, starting with the words on the button', async () => {
    serve({ 'GET /goals': ok({ goals: [EF, PHONE] }) });
    await renderRouter(APP, { initialUrl: '/goals' });
    const add = await screen.findByTestId(`goal-add-${PHONE.id}`);
    expect(add).toHaveAccessibleName('Add money, New phone');
    expect(within(add).getByText('Add money')).toBeOnTheScreen();
  });

  it('opens P-Deposit; after Save, back on P-Goals with the bar at the new amount', async () => {
    let saved = PHONE.savedPaise;
    const sent: unknown[] = [];
    serve({
      'GET /goals': () => ({ status: 200, body: { goals: [EF, { ...PHONE, savedPaise: saved }] } }),
      [`POST /goals/${PHONE.id}/deposits`]: async (req) => {
        sent.push(await req.json());
        saved += 150_000;
        return {
          status: 201,
          body: {
            deposit: { id: 'd', amountPaise: 150_000, depositDate: '2026-12-10', createdAt: '' },
            goal: { ...PHONE, savedPaise: saved },
            milestonesCrossed: [],
            coinsAwarded: 0,
            levelChange: null,
          },
        };
      },
    });
    await renderRouter(APP, { initialUrl: '/goals' });
    const card = () => screen.getByTestId(`goal-${PHONE.id}`);
    await user().press(await screen.findByTestId(`goal-add-${PHONE.id}`));
    await waitFor(() => expect(screen).toHavePathname(`/goals/${PHONE.id}/deposit`));
    await user().type(await screen.findByTestId('deposit-amount'), '1500');
    await user().press(screen.getByTestId('deposit-save'));
    await waitFor(() => expect(screen).toHavePathname('/goals'));
    // Money goes to the server as whole paise.
    expect(sent).toEqual([
      {
        direction: 'deposit',
        amountPaise: 150_000,
        depositDate: '2026-12-10',
        recordedAt: expect.stringMatching(/^\d{4}-\d\d-\d\dT[\d:.]+Z$/),
        clientTime: expect.stringMatching(/^\d{4}-\d\d-\d\dT[\d:.]+Z$/),
      },
    ]);
    expect(await within(card()).findByText('50%')).toBeOnTheScreen();
    expect(within(card()).getByTestId('progress-fill')).toHaveStyle({ width: '50%' });
  });

  it('the rest of the card still opens the goal, beside the button too', async () => {
    serve({ 'GET /goals': ok({ goals: [EF, PHONE] }) });
    await renderRouter(APP, { initialUrl: '/goals' });
    await user().press(
      await screen.findByTestId(`goal-${PHONE.id}-rest`, { includeHiddenElements: true }),
    );
    await waitFor(() => expect(screen).toHavePathname(`/goals/${PHONE.id}`));
  });

  it('offline: still works (conflict-log 103)', async () => {
    outbox.saveSnapshot('goals', [EF, PHONE]);
    serve({ 'GET /goals': () => 'network' });
    await renderRouter(APP, { initialUrl: '/goals' });
    await screen.findByText('You’re offline. Showing what we had saved.');
    const add = screen.getByTestId(`goal-add-${PHONE.id}`);
    expect(add).toBeEnabled();
    expect(add).toHaveTextContent('Add money');
    expect(add).toHaveAccessibleName('Add money, New phone');
    // Opening the goal still works offline.
    expect(screen.getByTestId(`goal-${PHONE.id}`)).toBeEnabled();
  });
});

describe('P-Spends goal card: Add money (GL1)', () => {
  const spends = (goals: () => Reply) => ({
    'GET /tracker/summary': ok(SUMMARY),
    'GET /goals': goals,
    'GET /bills': ok({ bills: [] }),
  });

  it('opens P-Deposit for the goal on the card', async () => {
    serve(spends(ok({ goals: [EF, PHONE] })));
    await renderRouter(APP, { initialUrl: '/spends' });
    await user().press(await screen.findByTestId('spends-goal-add'));
    await waitFor(() => expect(screen).toHavePathname(`/goals/${EF.id}/deposit`));
  });

  it('offline: still works (conflict-log 103)', async () => {
    outbox.saveSnapshot('goals', [PHONE]);
    serve(spends(() => 'network'));
    await renderRouter(APP, { initialUrl: '/spends' });
    const add = await screen.findByTestId('spends-goal-add');
    expect(add).toBeEnabled();
    expect(add).toHaveTextContent('Add money');
    await user().press(add);
    await waitFor(() => expect(screen).toHavePathname(`/goals/${PHONE.id}/deposit`));
  });
});
