/**
 * Conflict-log 107 L3 (OQ-B24): a past cycle opens P-Spends read-only. Its range is the title, Spent
 * comes from `/insights/summary?cycle=`, its entries can't be changed, there's no add bar or balance
 * card, and the Insights segment shows that cycle.
 */
import { screen, userEvent } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';

import { createSecureTokenStore, type components } from '@/core/api';
import { platformFetch } from '@/core/api/platform-fetch';
import { resetMemoryCacheForTests } from '@/features/spends/data/remote';
import {
  createMemoryOutbox,
  resetEntriesOutboxForTests,
} from '@/features/spends/testing/memory-outbox';

import type { TrackerSummary } from './model/summary';

jest.mock('@/core/api/platform-fetch', () => ({ platformFetch: jest.fn() }));
jest.mock('@/core/outbox/OutboxProvider', () =>
  jest
    .requireActual<typeof import('@/features/spends/testing/memory-outbox')>(
      '@/features/spends/testing/memory-outbox',
    )
    .mockOutboxProvider(),
);

type Summary = components['schemas']['InsightsSummary'];

const APP = './src/app';
const NOW = Date.UTC(2026, 11, 10, 6, 0);
const TRACKER: TrackerSummary = {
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
const NOV: Summary = {
  cycle: { start: '2026-11-01', end: '2026-11-30' },
  spentPaise: 1_480_000,
  incomePaise: 0,
  vsLastCycleBps: null,
  buckets: [],
  saved: { plannedPaise: null, depositedPaise: 0 },
  roll: null,
  moneyType: { status: 'locked', spendsNeeded: 10, daysNeeded: 0 },
  reportCard: { status: 'building_baseline', cyclesLeft: 2 },
  tiles: [],
  tilesLocked: false,
  goalTip: null,
};
const SHOES = {
  id: '0193a1b2-7c1a-7b3e-9f00-2a5b6c7d8e9f',
  version: 1,
  changeSeq: 4,
  deleted: false,
  type: 'expense',
  amountPaise: 50_000,
  category: 'shopping',
  incomeKind: null,
  note: 'Shoes',
  entryDate: '2026-11-20',
  source: 'manual',
  occurredAt: '2026-11-20T10:00:00+05:30',
  goalId: null,
  billId: null,
};

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const requested: string[] = [];

beforeEach(async () => {
  jest.useFakeTimers({ now: NOW, advanceTimers: true });
  resetMemoryCacheForTests();
  resetEntriesOutboxForTests(createMemoryOutbox({ now: () => Date.now() }));
  requested.length = 0;
  (platformFetch as jest.Mock).mockImplementation(async (req: Request) => {
    const url = new URL(req.url);
    requested.push(`${url.pathname}${url.search}`);
    if (url.pathname === '/tracker/summary') return json(200, TRACKER);
    if (url.pathname === '/cycles/2026-11-01/entries')
      return json(200, { entries: [SHOES], nextCursor: null });
    if (url.pathname === '/insights/summary' && url.searchParams.get('cycle') === '2026-11-01')
      return json(200, NOV);
    return new Response(null, { status: 404 });
  });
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

describe('P-Spends for a past cycle (conflict-log 107 L3)', () => {
  it('has the range as its title, the cycle’s Spent, and its entries read-only', async () => {
    await renderRouter(APP, { initialUrl: '/entries?cycle=2026-11-01' });
    expect(await screen.findByText('Shoes')).toBeOnTheScreen();
    expect(await screen.findByTestId('past-cycle-spent')).toHaveAccessibleName(
      'Spent, fourteen thousand eight hundred rupees',
    );
    expect(screen.getByTestId('entry-list-title')).toHaveTextContent('1–30 Nov');
    expect(screen.queryByRole('button', { name: /Shoes/ })).toBeNull();
    expect(screen.queryByTestId('left-until-salary')).toBeNull();
    expect(screen.queryByText('Add what you spent')).toBeNull();
  });

  it('shows the cycle’s Income beside Spent, from the same summary', async () => {
    const served = (platformFetch as jest.Mock).getMockImplementation()!;
    (platformFetch as jest.Mock).mockImplementation(async (req: Request) =>
      new URL(req.url).pathname === '/insights/summary'
        ? json(200, { ...NOV, incomePaise: 250_000 })
        : served(req),
    );
    await renderRouter(APP, { initialUrl: '/entries?cycle=2026-11-01' });
    expect(await screen.findByTestId('past-cycle-income')).toHaveAccessibleName(
      'Income, two thousand five hundred rupees',
    );
    expect(screen.getByTestId('past-cycle-spent')).toBeOnTheScreen();
  });

  it('the Insights segment shows that cycle', async () => {
    await renderRouter(APP, { initialUrl: '/entries?cycle=2026-11-01' });
    await screen.findByText('Shoes');
    await userEvent
      .setup({ advanceTimers: jest.advanceTimersByTime })
      .press(screen.getByRole('tab', { name: 'Insights' }));
    expect(await screen.findByTestId('insights')).toBeOnTheScreen();
    expect(screen.queryByText('Shoes')).toBeNull();
    expect(requested).toContain('/insights/summary?cycle=2026-11-01');
    expect(requested).not.toContain('/insights/summary');
  });

  // Owner B3: a past month's bucket list uses the categories that were in the bucket that month
  // (the server's bucketCategories), not today's map, so it matches the bar it was opened from.
  it('a past month’s bucket list follows that month’s map, not today’s', async () => {
    const served = (platformFetch as jest.Mock).getMockImplementation()!;
    const DINNER = {
      ...SHOES,
      id: '0193a1b2-7c1a-7b3e-9f00-2a5b6c7d8e90',
      category: 'eating_out',
      note: 'Dinner',
    };
    (platformFetch as jest.Mock).mockImplementation(async (req: Request) => {
      const path = new URL(req.url).pathname;
      if (path === '/cycles/2026-11-01/entries')
        return json(200, {
          entries: [SHOES, DINNER],
          nextCursor: null,
          bucketCategories: {
            home_bills: ['rent', 'bills'],
            daily_needs: ['food', 'travel', 'health', 'other'],
            family: ['family'],
            loans_emis: ['emis'],
            lifestyle: ['shopping', 'fun', 'eating_out'],
          },
        });
      // Today the user keeps Eating out in Daily needs.
      if (path === '/categories/map')
        return json(200, {
          categories: [{ category: 'eating_out', bucket: 'daily_needs', isDefault: false }],
          effectiveFrom: '2026-12-01',
        });
      return served(req);
    });
    await renderRouter(APP, { initialUrl: '/entries?cycle=2026-11-01&bucket=lifestyle' });
    expect(await screen.findByText('Shoes')).toBeOnTheScreen();
    expect(await screen.findByText('Dinner')).toBeOnTheScreen();
  });

  it('a past cycle’s bucket or category list stays a plain list', async () => {
    await renderRouter(APP, { initialUrl: '/entries?cycle=2026-11-01&category=shopping' });
    expect(await screen.findByText('Shoes')).toBeOnTheScreen();
    expect(screen.getByTestId('entry-list-title')).toHaveTextContent('Shopping');
    expect(screen.queryByRole('tab', { name: 'Insights' })).toBeNull();
    expect(screen.queryByTestId('past-cycle-spent')).toBeNull();
  });
});
