/**
 * Every deep link in notifications.md opens its screen (screens.md), from a cold start and while the
 * app is open.
 */
import { act, screen, userEvent, waitFor } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';
import { createMMKV } from 'react-native-mmkv';

import { createSecureTokenStore } from '@/core/api';
import { platformFetch } from '@/core/api/platform-fetch';
import { currentScreenId } from '@/core/telemetry/screens';
import { apiAssessmentFor } from '@/features/bridge/testing/api-assessment';
import { resetLaunchForTests } from '@/features/home/launch';
import { markIntroSeen } from '@/features/intro/model/introSeen';
import { PARITY } from '@/features/quiz/model/fixtures';
import { resetMemoryCacheForTests } from '@/features/spends/data/remote';
import {
  createMemoryOutbox,
  resetEntriesOutboxForTests,
  type Outbox,
} from '@/features/spends/testing/memory-outbox';

// The app's tsconfig has no Node types; Jest runs on Node, so these few are declared here.
declare function require(id: 'node:fs'): { readFileSync(path: string, encoding: 'utf8'): string };
declare function require(id: 'node:path'): { join(...parts: string[]): string };
declare const __dirname: string;
const { readFileSync } = require('node:fs');
const { join } = require('node:path');

jest.mock('@/core/api/platform-fetch', () => ({ platformFetch: jest.fn() }));
jest.mock('@/core/outbox/OutboxProvider', () =>
  jest
    .requireActual<typeof import('@/features/spends/testing/memory-outbox')>(
      '@/features/spends/testing/memory-outbox',
    )
    .mockOutboxProvider(),
);

type LinkListener = (event: { url: string }) => void;
const listeners = new Set<LinkListener>();
// As in home/link-arrival.test.tsx: the testing library stubs the listener with a no-op.
jest.requireMock<{ addEventListener: unknown }>('expo-linking').addEventListener = (
  _type: 'url',
  listener: LinkListener,
) => {
  listeners.add(listener);
  return { remove: () => void listeners.delete(listener) };
};
const openLink = (url: string) => act(async () => listeners.forEach((l) => l({ url })));

const APP = './src/app';
const ID = '0193a8f2-7c3d-7000-8000-000000000001';
/** 10 Dec 2026, 11:30 am IST. */
const NOW = Date.UTC(2026, 11, 10, 6, 0);
const TODAY = '2026-12-10';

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
const ROSE = apiAssessmentFor(
  { ...PARITY, emergencyFund: { kind: 'amount', paise: 5_000_000 } },
  { previousIdentity: 'grinder', trigger: 'plan_inputs_saved' },
);

/** The link as notifications.md writes it, what the server fills in, the path it ends on, its screen. */
const LINKS: [link: string, filled: string, path: string, screenId: string][] = [
  ['add', 'add', '/add', 'P-AddSheet'],
  ['balance', 'balance', '/balance', 'P-Balance'],
  ['bills/{id}', `bills/${ID}`, `/bills/${ID}`, 'P-BillEdit'],
  ['check-in/{weekId}', `check-in/${ID}`, '/check-in', 'P-CheckIn'],
  ['goals/{id}', `goals/${ID}`, `/goals/${ID}`, 'P-GoalDetail'],
  ['home', 'home', '/', 'P-Home'],
  [
    'insights/money-type/reveal',
    'insights/money-type/reveal',
    '/insights/money-type/reveal',
    'P-MoneyTypeReveal',
  ],
  ['invite', 'invite', '/invite', 'P-Referral'],
  ['level-up', 'level-up', '/level-up', 'P-LevelUp'],
  ['monthly-read/{cycleId}', 'monthly-read/2026-11-01', '/monthly-read', 'P-MonthlyRead'],
  ['rewards', 'rewards', '/rewards', 'P-Rewards'],
  ['rewards/streak', 'rewards/streak', '/rewards/streak', 'P-StreakSheet'],
  ['you/help', 'you/help', '/you/help', 'P-Help'],
  ['you/privacy/export', 'you/privacy/export', '/you/privacy/export', 'P-Export'],
];

let outbox: Outbox;
let bodies: Record<string, unknown>;
let requests: URL[];

beforeEach(async () => {
  jest.useFakeTimers({ now: NOW, advanceTimers: true });
  createMMKV({ id: 'paisaroll.home' }).clearAll();
  resetLaunchForTests();
  markIntroSeen();
  resetMemoryCacheForTests();
  outbox = createMemoryOutbox({ now: () => Date.now() });
  resetEntriesOutboxForTests(outbox);
  requests = [];
  bodies = {
    '/tracker/summary': SUMMARY,
    // P-LevelUp shows the latest move up; without one it goes Home.
    '/assessment': ROSE,
  };
  (platformFetch as jest.Mock).mockImplementation(async (req: Request) => {
    const url = new URL(req.url);
    requests.push(url);
    const body = bodies[url.pathname];
    return new Response(JSON.stringify(body ?? { error: { code: 'not_found', message: '' } }), {
      status: body ? 200 : 404,
      headers: { 'content-type': 'application/json' },
    });
  });
  await createSecureTokenStore().save({
    accessToken: 'test-access',
    accessExpiresAt: NOW + 3_600_000,
    refreshToken: 'test-refresh',
    userId: '0193a1b2-7c1a-7b3e-9f00-2a5b6c7d8e9f',
  });
});

afterEach(async () => {
  jest.useRealTimers();
  await createSecureTokenStore().clear();
});

it('covers every link in notifications.md', () => {
  const doc = readFileSync(join(__dirname, '../../../../../docs/product/notifications.md'), 'utf8');
  const inDoc = new Set([...doc.matchAll(/`paisaroll:\/\/([^`]+)`/g)].map((m) => m[1]));
  expect([...inDoc].sort()).toEqual(LINKS.map(([link]) => link).sort());
});

describe.each(LINKS)('paisaroll://%s', (_, filled, path, screenId) => {
  it(`opens ${screenId} from a cold start`, async () => {
    await renderRouter(APP, { initialUrl: `/${filled}` });
    await waitFor(() => expect(screen).toHavePathname(path));
    await waitFor(() => expect(currentScreenId()).toBe(screenId));
  });

  it(`opens ${screenId} while another screen is open`, async () => {
    await renderRouter(APP, { initialUrl: '/plan' });
    await waitFor(() => expect(currentScreenId()).toBe('P-Plan'));
    await openLink(`paisaroll://${filled}`);
    await waitFor(() => expect(screen).toHavePathname(path));
    await waitFor(() => expect(currentScreenId()).toBe(screenId));
  });
});

const rootRoutes = (r: { getRouterState: () => unknown }) => {
  type State = { routes: { name: string; state?: State }[] };
  const names = (s: State): string[] => s.routes.map((x) => x.name);
  const root = r.getRouterState() as State;
  return names(root.routes[0]!.state ?? root);
};

it('home goes back to the Home already open, not to a second one', async () => {
  const app = await renderRouter(APP, { initialUrl: '/plan' });
  await openLink('paisaroll://home');
  await waitFor(() => expect(screen).toHavePathname('/'));
  expect(rootRoutes(app)).toEqual(['(tabs)']);
});

it('monthly-read opens the cycle in the link, as opened from a push', async () => {
  const app = await renderRouter(APP, { initialUrl: '/monthly-read/2026-11-01' });
  await waitFor(() => expect(screen).toHavePathname('/monthly-read'));
  expect(app.getSearchParams()).toMatchObject({ cycle: '2026-11-01', from: 'push' });
  await waitFor(() =>
    expect(
      requests.find((u) => u.pathname === '/insights/monthly-read')?.searchParams.get('cycle'),
    ).toBe('2026-11-01'),
  );
});

it("check-in opens the current week's check-in, as opened from a push", async () => {
  const app = await renderRouter(APP, { initialUrl: `/check-in/${ID}` });
  await waitFor(() => expect(screen).toHavePathname('/check-in'));
  expect(app.getSearchParams()).toMatchObject({ from: 'push' });
  await waitFor(() => expect(requests.map((u) => u.pathname)).toContain('/checkins/current'));
});

describe('/add (P-AddSheet)', () => {
  it.each([
    ['add-spend', '/entry/new', { type: 'expense' }],
    ['add-many', '/voice', {}],
    ['add-income', '/entry/new', { type: 'income' }],
    ['add-investment', '/entry/new', { type: 'investment' }],
    ['add-balance', '/balance', {}],
    ['add-statement', '/statement/upload', { from: 'add_sheet' }],
  ])('%s opens its screen in place of the sheet', async (row, path, params) => {
    const app = await renderRouter(APP, { initialUrl: '/add' });
    await userEvent
      .setup({ advanceTimers: jest.advanceTimersByTime })
      .press(await screen.findByTestId(row));
    await waitFor(() => expect(screen).toHavePathname(path));
    expect(screen).toHaveSearchParams(params);
    expect(rootRoutes(app)).toHaveLength(2);
    expect(rootRoutes(app)).not.toContain('add');
  });

  it('No spend today marks the day and closes the sheet', async () => {
    await renderRouter(APP, { initialUrl: '/add' });
    await userEvent
      .setup({ advanceTimers: jest.advanceTimersByTime })
      .press(await screen.findByTestId('add-noSpend'));
    expect(outbox.isNoSpendMarked(TODAY)).toBe(true);
    await waitFor(() => expect(screen).toHavePathname('/'));
  });

  it('No spend today is not offered once today has an entry', async () => {
    outbox.createEntry({
      type: 'expense',
      amountPaise: 24000,
      category: 'eating_out',
      entryDate: TODAY,
      source: 'manual',
    });
    await renderRouter(APP, { initialUrl: '/add' });
    await screen.findByTestId('add-spend');
    expect(screen.queryByTestId('add-noSpend')).toBeNull();
  });

  it('goes Home when the tracker is not set up: setup comes first (PRD §6.19)', async () => {
    (platformFetch as jest.Mock).mockImplementation(async (req: Request) => {
      const code = new URL(req.url).pathname === '/tracker/summary' ? 'tracker_not_set_up' : 'x';
      return new Response(JSON.stringify({ error: { code, message: '' } }), {
        status: 404,
        headers: { 'content-type': 'application/json' },
      });
    });
    await renderRouter(APP, { initialUrl: '/add' });
    expect(await screen.findByTestId('home-not-set-up')).toBeOnTheScreen();
    expect(screen.queryByTestId('add-sheet')).toBeNull();
    expect(screen).toHavePathname('/');
  });

  it('signed out: goes to the start', async () => {
    await createSecureTokenStore().clear();
    await renderRouter(APP, { initialUrl: '/add' });
    await waitFor(() => expect(screen).toHavePathname('/welcome'));
  });
});
