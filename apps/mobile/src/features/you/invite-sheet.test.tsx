import { Button } from '@paisaroll/ui';
import { act, screen, userEvent, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';
import { renderRouter } from 'expo-router/testing-library';
import { createMMKV } from 'react-native-mmkv';

import { createSecureTokenStore } from '@/core/api';
import { TransportError } from '@/core/api/errors';
import { platformFetch } from '@/core/api/platform-fetch';
import * as analytics from '@/core/telemetry/analytics';
import { clearDraft } from '@/features/quiz/model/draft-store';
import { resetMemoryCacheForTests } from '@/features/spends/data/remote';
import type { TrackerSummary } from '@/features/spends/model/summary';
import {
  createMemoryOutbox,
  resetEntriesOutboxForTests,
} from '@/features/spends/testing/memory-outbox';
import { resetToastForTests } from '@/features/spends/ui/Toast';

import { useInviteSheet } from './InviteSheet';

jest.mock('@/core/api/platform-fetch', () => ({ platformFetch: jest.fn() }));
jest.mock('@/core/outbox/OutboxProvider', () =>
  jest
    .requireActual<typeof import('@/features/spends/testing/memory-outbox')>(
      '@/features/spends/testing/memory-outbox',
    )
    .mockOutboxProvider(),
);

/** A peak screen (P-LevelUp, P-MonthlyRead): its Done offers the sheet, then goes Home. */
function Peak() {
  const invite = useInviteSheet('level_up');
  return (
    <>
      <Button label="Done" onPress={() => invite.offer(() => router.replace('/'))} testID="done" />
      {invite.sheet}
    </>
  );
}
const APP = { appDir: './src/app', overrides: { peak: Peak } };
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

type Reply = { status: number; body?: unknown } | 'network';

let puts: string[];

/** Serves the routes and keeps the account's moments, as the server does. */
function serve(routes: Record<string, Reply>, seen: string[]) {
  (platformFetch as jest.Mock).mockImplementation(async (req: Request) => {
    const path = new URL(req.url).pathname;
    if (req.method === 'PUT' && path.startsWith('/me/moments/')) {
      const moment = path.slice('/me/moments/'.length);
      puts.push(moment);
      seen.push(moment);
      return new Response(null, { status: 204 });
    }
    const reply =
      routes[`${req.method} ${path}`] ??
      (path === '/me/moments' ? { status: 200, body: { seen } } : undefined);
    if (reply === 'network') throw new TransportError('network');
    if (!reply) return new Response(null, { status: 404 });
    return new Response(reply.body === undefined ? null : JSON.stringify(reply.body), {
      status: reply.status,
      headers: { 'content-type': 'application/json' },
    });
  });
}

/** Every one-time moment but I09's, so no other sheet opens. */
const OTHERS = [
  'analytics_card',
  'reminders_prompt',
  'reminders_prompt_retry',
  'parser_prompt',
  'money_type_reveal',
  'first_checkin',
  'freeze_intro',
];
const HOME: Record<string, Reply> = {
  'GET /tracker/summary': { status: 200, body: SUMMARY },
  'GET /profile/financial': { status: 200, body: PROFILE },
  'GET /goals': { status: 200, body: { goals: [] } },
};

let track: jest.SpyInstance;

const user = () => userEvent.setup({ advanceTimers: jest.advanceTimersByTime });

beforeEach(async () => {
  puts = [];
  jest.useFakeTimers({ now: NOW, advanceTimers: true });
  track = jest.spyOn(analytics, 'track').mockImplementation(() => undefined);
  resetEntriesOutboxForTests(createMemoryOutbox({ now: () => Date.now() }));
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
  track.mockRestore();
  jest.useRealTimers();
  await createSecureTokenStore().clear();
});

const shown = () => track.mock.calls.filter(([name]) => name === 'referral_prompt_shown');

/** Opens the peak with its moments loaded, then taps Done. */
async function finishPeak() {
  await renderRouter(APP, { initialUrl: '/peak' });
  const done = await screen.findByTestId('done');
  await act(async () => {
    await jest.advanceTimersByTimeAsync(50);
  });
  await user().press(done);
}

describe('I09 invite sheet (notifications.md I09; journeys J7 step 9)', () => {
  it('after the first peak: shows the sheet, records the moment and sends the event', async () => {
    serve(HOME, [...OTHERS]);
    await finishPeak();
    const sheet = await screen.findByTestId('invite-sheet');
    expect(sheet).toHaveTextContent(/Know someone whose salary disappears by the 20th\?/);
    expect(sheet).toHaveTextContent(/Invite them and earn 100 coins when they set up\./);
    expect(sheet).toHaveTextContent(/Coins have no cash value\./);
    expect(screen).toHavePathname('/peak');
    expect(puts).toEqual(['invite_prompt']);
    expect(shown()).toEqual([['referral_prompt_shown', { trigger: 'level_up' }]]);
  });

  it('Not now carries on to Home, where the invite card now shows', async () => {
    serve(HOME, [...OTHERS]);
    await finishPeak();
    await user().press(await screen.findByTestId('invite-sheet-not-now'));
    await waitFor(() => expect(screen).toHavePathname('/'));
    expect(screen.queryByTestId('invite-sheet')).toBeNull();
    expect(await screen.findByTestId('home-context-invite')).toBeOnTheScreen();
  });

  it('Invite friends opens P-Referral, and Home doesn’t ask again', async () => {
    serve(HOME, [...OTHERS]);
    await finishPeak();
    await user().press(await screen.findByTestId('invite-sheet-invite'));
    await waitFor(() => expect(screen).toHavePathname('/invite'));
    expect(screen).toHaveSearchParams({ from: 'level_up' });
    await act(async () => router.replace('/'));
    await screen.findByTestId('home-greeting');
    await act(async () => {
      await jest.advanceTimersByTimeAsync(50);
    });
    expect(screen.queryByTestId('home-context-invite')).toBeNull();
  });

  it('already seen on this account: carries on with no sheet', async () => {
    serve(HOME, [...OTHERS, 'invite_prompt']);
    await finishPeak();
    await waitFor(() => expect(screen).toHavePathname('/'));
    expect(puts).toEqual([]);
    expect(shown()).toEqual([]);
  });

  it('moments unknown (offline): carries on with no sheet, so a later peak can show it', async () => {
    serve({ ...HOME, 'GET /me/moments': 'network' }, [...OTHERS]);
    await finishPeak();
    await waitFor(() => expect(screen).toHavePathname('/'));
    expect(puts).toEqual([]);
    expect(shown()).toEqual([]);
  });
});
