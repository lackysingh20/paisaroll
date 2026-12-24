/**
 * Every read behind a screen that screens.md marks O (offline: cached content): it shows the last
 * copy offline, asks again when the screen comes into view, and never shows it to the next person
 * who signs in on the phone, online or offline.
 */
import { act, renderHook } from '@testing-library/react-native';
import createClient from 'openapi-fetch';

import type { paths } from '@/core/api';
import { TransportError } from '@/core/api/errors';
import type { Outbox } from '@/core/outbox';
import { useBills } from '@/features/bills/data/bills';
import { useGoalDeposits, useGoals } from '@/features/goals/data/goals';
import * as insights from '@/features/insights/data/insights';
import { useCoinHistory, useRewards, useThemes } from '@/features/rewards/data/rewards';
import * as you from '@/features/you/data/account';

import { createMemoryOutbox } from '../testing/memory-outbox';
import { useTrackerSummary } from './hooks';
import { forgetMemory } from './remote';

let mockSession: { status: string; userId: string | null; api: unknown };
let mockOutbox: Outbox | null;
let mockFocus: () => void;
jest.mock('@/core/session/SessionProvider', () => ({ useSession: () => mockSession }));
jest.mock('@/core/outbox', () => ({ useOutbox: () => mockOutbox }));
jest.mock('expo-router', () => ({
  useFocusEffect: (effect: () => void) => {
    const { useEffect } = jest.requireActual<typeof import('react')>('react');
    mockFocus = effect;
    useEffect(effect, [effect]);
  },
}));

type Shown = { kind: string; offline?: boolean };
const READS: [screen: string, use: () => Shown][] = [
  ['P-Home and P-Spends, the money card', () => useTrackerSummary(mockOutbox).state],
  ['P-Goals and P-GoalDetail', () => useGoals().state],
  ['P-Bills', () => useBills().state],
  ['P-Insights', () => insights.useInsightsSummary().state],
  ['P-Bucket, the last cycles', () => insights.useLastCycles().state],
  ['P-Bucket, the year', () => insights.useBucketYear().state],
  ['P-DayMap', () => insights.useDayMap().state],
  ['P-MoneyType', () => insights.useMoneyType().state],
  ['P-Grade', () => insights.useReportCard().state],
  ['P-CategoryMap', () => insights.useCategoryMap().state],
  ['P-MonthlyRead', () => insights.useMonthlyRead(mockSession.userId, 'latest').state],
  ['P-Rewards', () => useRewards().state],
  ['P-Themes', () => useThemes().state],
  ['P-Referral', () => you.useReferrals().state],
  ['P-You', () => you.useMe().state],
  ['P-Privacy', () => you.useConsents().state],
  ['P-Privacy, the statements', () => you.useStatements().state],
  ['P-Reminders', () => you.useNotificationPrefs().state],
];

let online: boolean;
let whose: string;
let requests: number;
/** One answer that fits every read, with whose it is in each part. */
const answer = () => {
  const of = [{ of: whose }];
  const cycles = [{ start: `2026-11-01`, of: whose }];
  return {
    of: whose,
    ...{ goals: of, bills: of, badges: of, themes: of, consents: of, statements: of, cycles },
    ...{ entries: of, deposits: of, items: of, nextCursor: null },
    reads: [{ cycle: { start: '2026-11-01' } }],
  };
};
const signIn = (userId: string) => {
  whose = userId;
  mockSession = { ...mockSession, status: 'signedIn', userId };
  mockOutbox = createMemoryOutbox({ now: Date.now });
};
const signOut = () => {
  mockSession = { ...mockSession, status: 'signedOut', userId: null };
  mockOutbox = null;
  forgetMemory(); // useForgetUser; OutboxProvider closes the database
};
const settle = () => act(async () => void (await new Promise((done) => setTimeout(done, 0))));

beforeEach(() => {
  forgetMemory();
  online = true;
  requests = 0;
  const api = createClient<paths>({
    baseUrl: 'https://api.test',
    fetch: async (): Promise<Response> => {
      requests++;
      if (!online) throw new TransportError('network');
      return Response.json(answer());
    },
  });
  mockSession = { status: 'signedIn', userId: null, api };
  signIn('asha');
});

describe.each(READS)('%s', (_, use) => {
  it('offline, shows the last copy, marked as saved', async () => {
    const first = await renderHook(use);
    await settle();
    expect(first.result.current).toMatchObject({ kind: 'ready', offline: false });
    await first.unmount();

    online = false;
    const { result } = await renderHook(use);
    await settle();
    expect(result.current).toMatchObject({ kind: 'ready', offline: true });
    expect(JSON.stringify(result.current)).toContain('asha');
  });

  it('asks again when it comes into view', async () => {
    const { result } = await renderHook(use);
    await settle();
    const before = requests;
    whose = 'asha, later';
    await act(async () => mockFocus());
    await settle();
    expect(requests).toBeGreaterThan(before);
    expect(JSON.stringify(result.current)).toContain('asha, later');
  });

  it('shows the next person nothing of the last one, mounted throughout or opened again', async () => {
    // Every render, not only the last: a flash of someone else's money is a leak too.
    const seen: string[] = [];
    const { result, rerender } = await renderHook(() => {
      const shown = use();
      seen.push(JSON.stringify(shown));
      return shown;
    });
    await settle();
    expect(seen.join()).toContain('asha');
    seen.length = 0;
    signOut();
    await rerender(undefined);
    online = false;
    signIn('ravi');
    await rerender(undefined);
    await settle();
    expect(seen.join()).not.toContain('asha');
    expect(result.current.kind).toBe('offline');
    const again = await renderHook(use);
    await settle();
    expect(again.result.current.kind).toBe('offline');
  });
});

// screens.md also marks these O. Nothing keeps a copy of them yet (reported to the owner).
it.each<[string, () => Shown]>([
  ['P-CoinHistory', () => useCoinHistory().state],
  ['P-GoalDetail, the deposits', () => useGoalDeposits('goal').state],
])('%s has no copy: offline, it says so', async (_, use) => {
  const first = await renderHook(use);
  await settle();
  await first.unmount();
  online = false;
  const { result } = await renderHook(use);
  await settle();
  expect(result.current.kind).toBe('offline');
});
