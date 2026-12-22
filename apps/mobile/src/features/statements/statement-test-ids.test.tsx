/**
 * The statement screens' test IDs (ADR 0900, J10 flow), each on its own tree. RNTL's `unmount` is
 * async: without `await`, the next render starts while the last screen is still up.
 */
import { screen } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';

import { createSecureTokenStore } from '@/core/api';
import { platformFetch } from '@/core/api/platform-fetch';
import { resetMemoryCacheForTests } from '@/features/spends/data/remote';
import { resetEntriesOutboxForTests } from '@/features/spends/testing/memory-outbox';

import { keepPreview, resetPreviewsForTests, type StatementPreview } from './data/preview';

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
const ID = '0193a1b2-0000-7000-8000-0000000000aa';

const PREVIEW: StatementPreview = {
  statementId: ID,
  bank: 'HDFC',
  period: { from: '2026-06-01', to: '2026-12-06' },
  monthsCovered: 6,
  warnings: ['balance_mismatch'],
  pattern: {
    averageMonthlySpendPaise: 3_200_000,
    monthlyTotals: [
      { month: '2026-07', spentPaise: 3_000_000, partial: false },
      { month: '2026-08', spentPaise: 3_100_000, partial: false },
      { month: '2026-09', spentPaise: 2_900_000, partial: false },
      { month: '2026-10', spentPaise: 4_100_000, partial: false },
      { month: '2026-11', spentPaise: 3_300_000, partial: false },
      { month: '2026-12', spentPaise: 800_000, partial: true },
    ],
    topCategories: [
      { category: 'rent', amountPaise: 1_500_000, percent: 47 },
      { category: 'food', amountPaise: 600_000, percent: 19 },
    ],
    usualByCategory: [{ category: 'food', amountPaise: 600_000 }],
  },
  found: {
    salary: { amountPaise: 5_000_000, dayOfMonth: 1 },
    bills: [
      { key: 'b1', name: 'Rent', amountPaise: 1_500_000, dayOfMonth: 5, category: 'rent' },
      { key: 'b2', name: 'Phone', amountPaise: 59_900, dayOfMonth: 12, category: 'bills' },
    ],
    closingBalance: { amountPaise: 2_100_000, on: '2026-12-06' },
  },
  thisCycleDebits: [
    {
      date: '2026-12-02',
      amountPaise: 25_000,
      category: 'food',
      description: 'SWIGGY XXXX',
      likelyDuplicate: false,
    },
    {
      date: '2026-12-03',
      amountPaise: 8_000,
      category: 'travel',
      description: 'UBER XXXX',
      likelyDuplicate: true,
    },
  ],
};

beforeEach(async () => {
  jest.useFakeTimers({ now: NOW, advanceTimers: true });
  resetEntriesOutboxForTests();
  resetMemoryCacheForTests();
  resetPreviewsForTests();
  // No tracker and no quiz yet, as in the J10 flow.
  const missing: Record<string, string> = {
    '/tracker/summary': 'tracker_not_set_up',
    '/profile/financial': 'quiz_not_taken',
  };
  (platformFetch as jest.Mock).mockImplementation(async (req: Request) => {
    const code = missing[new URL(req.url).pathname];
    const body = code ? JSON.stringify({ error: { code, message: '', requestId: 'r' } }) : null;
    return new Response(body, { status: 404, headers: { 'content-type': 'application/json' } });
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

it('each screen renders on a clean tree, at its own path, with its own IDs only', async () => {
  const screens = [
    { path: '/statement/upload', ids: ['statement-choose', 'statement-submit'] },
    { path: `/statement/${ID}/pattern`, ids: ['pattern-use'] },
    { path: `/statement/${ID}/review`, ids: ['review-apply'] },
  ];
  for (const { path, ids } of screens) {
    keepPreview(PREVIEW);
    await renderRouter(APP, { initialUrl: path });
    expect(screen).toHavePathname(path);
    for (const id of ids) expect(await screen.findByTestId(id)).toBeOnTheScreen();
    for (const other of screens.filter((s) => s.path !== path))
      for (const id of other.ids)
        expect(screen.queryByTestId(id, { includeHiddenElements: true })).toBeNull();
    await screen.unmount();
  }
});
