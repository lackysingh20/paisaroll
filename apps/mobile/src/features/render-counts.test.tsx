/**
 * What each screen draws again when a spend is saved, for a user with 1,000 entries over 6 months
 * (docs/qa/load-and-performance.md). The React Compiler is what keeps the rings and charts out of
 * other rows' updates; this fails if a change makes them draw with every save.
 */
import { act, screen, userEvent, waitFor } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';

import { platformFetch } from '@/core/api/platform-fetch';
import type { Outbox } from '@/core/outbox';

import { apiAssessmentFor } from './bridge/testing/api-assessment';
import { homeRoutes, NOW, serve, signIn, signOut, SUMMARY } from './home/testing/signed-in-home';
import { PARITY } from './quiz/model/fixtures';
import { createMemoryOutbox, resetEntriesOutboxForTests } from './spends/testing/memory-outbox';

const mockDrawn: Record<string, number> = {};
jest.mock('@/core/api/platform-fetch', () => ({ platformFetch: jest.fn() }));
jest.mock('@/core/outbox/OutboxProvider', () =>
  jest
    .requireActual<typeof import('./spends/testing/memory-outbox')>(
      './spends/testing/memory-outbox',
    )
    .mockOutboxProvider(),
);
jest.mock('@paisaroll/ui', () => {
  const ui = jest.requireActual<typeof import('@paisaroll/ui')>('@paisaroll/ui');
  const counted = <P,>(name: string, draw: (props: P) => React.ReactNode) =>
    function Counted(props: P) {
      mockDrawn[name] = (mockDrawn[name] ?? 0) + 1;
      return draw(props);
    };
  return {
    ...ui,
    MoneyRings: counted('MoneyRings', ui.MoneyRings),
    EntryRow: counted('EntryRow', ui.EntryRow),
    CoinGlyph: counted('CoinGlyph', ui.CoinGlyph),
  };
});
jest.mock('@/features/statements/ui/BarChart', () => {
  const real = jest.requireActual<typeof import('./statements/ui/BarChart')>(
    '@/features/statements/ui/BarChart',
  );
  return {
    BarChart: (props: Parameters<typeof real.BarChart>[0]) => {
      mockDrawn.BarChart = (mockDrawn.BarChart ?? 0) + 1;
      return real.BarChart(props);
    },
  };
});

const DAY = 86_400_000;
let outbox: Outbox;
const save = (note: string, back = 0) =>
  outbox.createEntry({
    type: 'expense',
    amountPaise: 10_000,
    category: 'food',
    note,
    entryDate: new Date(NOW - back * DAY).toISOString().slice(0, 10),
    source: 'manual',
  });
const settle = () => act(async () => void (await jest.advanceTimersByTimeAsync(1_000)));
const reset = () => Object.keys(mockDrawn).forEach((k) => delete mockDrawn[k]);
const user = () => userEvent.setup({ advanceTimers: jest.advanceTimersByTime });

beforeEach(async () => {
  jest.useFakeTimers({ now: NOW, advanceTimers: true });
  outbox = createMemoryOutbox({ now: () => Date.now() });
  resetEntriesOutboxForTests(outbox);
  for (let i = 0; i < 1_000; i++) save(`n${i}`, i % 180);
  await signIn();
  reset();
});
afterEach(async () => {
  jest.useRealTimers();
  await signOut();
});

const ok = (body: unknown) => ({ status: 200, body });

it('Home: the rings are not drawn again by a save', async () => {
  serve(homeRoutes({ 'GET /assessment': ok(apiAssessmentFor(PARITY)) }));
  await renderRouter('./src/app', { initialUrl: '/' });
  await screen.findByTestId('home-bridge-scene');
  await settle();
  reset();
  await act(async () => void save('Chai'));
  await settle();
  expect(mockDrawn.MoneyRings ?? 0).toBe(0);
});

it('Spends: draws its few latest rows, not the cycle’s', async () => {
  serve(homeRoutes());
  await renderRouter('./src/app', { initialUrl: '/spends' });
  await screen.findByTestId('card-balance');
  await settle();
  reset();
  await act(async () => void save('Chai'));
  await settle();
  expect(screen.getByText('Chai')).toBeOnTheScreen();
  expect(mockDrawn.EntryRow).toBeLessThanOrEqual(10);
});

it('Day by day: the weekday chart is not drawn again by a save', async () => {
  serve({
    'GET /insights/daymap': ok({
      cycle: SUMMARY.cycle,
      days: [{ date: '2026-12-05', band: 'dark', spentPaise: 142_000 }],
      weekdayAverages: [0, 1, 2, 3, 4, 5, 6].map((weekday) => ({ weekday, averagePaise: 20_000 })),
      noSpendDays: 1,
      noSpendDaysLastCycle: 3,
      biggestDay: { date: '2026-12-05', spentPaise: 142_000 },
    }),
  });
  await renderRouter('./src/app', { initialUrl: '/insights/daymap' });
  await screen.findByTestId('daymap-row-2026-12-05');
  await settle();
  reset();
  await act(async () => void save('Chai'));
  await settle();
  expect(mockDrawn.BarChart ?? 0).toBe(0);
});

it('Coin history: Show more draws only the new page', async () => {
  const PAGE = 50;
  const page = (n: number) =>
    ok({
      entries: Array.from({ length: PAGE }, (_, i) => ({
        id: `${n}-${i}`,
        type: 'earn',
        reason: 'daily_log',
        coins: 5,
        on: '2026-12-01',
        expiresOn: null,
        detail: null,
      })),
      nextCursor: `after-${n}`,
    });
  serve({ 'GET /coins/history': page(0) });
  await renderRouter('./src/app', { initialUrl: '/rewards/history' });
  await screen.findByTestId('rewards-history-0-0');
  for (const n of [1, 2, 3]) {
    serve({ 'GET /coins/history': page(n) });
    reset();
    await user().press(screen.getByTestId('rewards-history-more'));
    await waitFor(() =>
      expect(
        jest
          .mocked(platformFetch)
          .mock.calls.some(([r]) => new URL(r.url).searchParams.get('cursor') === `after-${n - 1}`),
      ).toBe(true),
    );
    await settle();
    // The list is virtualised (conflict-log 109): the new page's rows are drawn as they come near
    // the screen, and no row already drawn draws again, so at most one page's coins are drawn.
    expect(mockDrawn.CoinGlyph ?? 0).toBeLessThanOrEqual(PAGE);
    expect(screen.getByTestId('rewards-history-0-0')).toBeOnTheScreen();
  }
});
