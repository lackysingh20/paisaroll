/**
 * Home's invite-friends card (journeys §4 row 6; PROPOSED trigger and copy): after a peak, once the
 * I09 invite sheet was dismissed (the account's `invite_prompt` moment), shown once.
 */
import { screen, userEvent, waitFor } from '@testing-library/react-native';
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

import { inviteCardSeen, markInviteCardSeen } from './model/prompts';

jest.mock('@/core/api/platform-fetch', () => ({ platformFetch: jest.fn() }));
jest.mock('@/core/outbox/OutboxProvider', () =>
  jest
    .requireActual<typeof import('@/features/spends/testing/memory-outbox')>(
      '@/features/spends/testing/memory-outbox',
    )
    .mockOutboxProvider(),
);

const APP = './src/app';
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

/** Every one-time moment but the ones given as not seen, so no other sheet opens. */
const ALL_MOMENTS = [
  'analytics_card',
  'reminders_prompt',
  'reminders_prompt_retry',
  'parser_prompt',
  'money_type_reveal',
  'first_checkin',
  'freeze_intro',
  'invite_prompt',
];
const home = (unseen: string[] = []): Record<string, Reply> => ({
  'GET /tracker/summary': { status: 200, body: SUMMARY },
  'GET /profile/financial': { status: 200, body: PROFILE },
  'GET /goals': { status: 200, body: { goals: [] } },
  'GET /me/moments': {
    status: 200,
    body: { seen: ALL_MOMENTS.filter((m) => !unseen.includes(m)) },
  },
});

let track: jest.SpyInstance;

const user = () => userEvent.setup({ advanceTimers: jest.advanceTimersByTime });

beforeEach(async () => {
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

const INVITE =
  'Know someone whose salary disappears by the 20th? Invite them and earn 100 coins when they set up.';

describe('P-Home invite card (journeys §4 row 6)', () => {
  it('after the I09 sheet was dismissed: shows the card, and Invite friends opens P-Referral', async () => {
    serve(home());
    await renderRouter(APP, { initialUrl: '/' });
    const card = await screen.findByTestId('home-context-invite');
    expect(card).toHaveTextContent(INVITE, { exact: false });
    await user().press(screen.getByTestId('home-invite'));
    await waitFor(() => expect(screen).toHavePathname('/invite'));
  });

  it('is seen once: showing it records it, and a later visit shows no invite card', async () => {
    serve(home());
    await renderRouter(APP, { initialUrl: '/' });
    await screen.findByTestId('home-context-invite');
    expect(inviteCardSeen(USER)).toBe(true);
  });

  it('already shown on this phone: no card', async () => {
    markInviteCardSeen(USER);
    serve(home());
    await renderRouter(APP, { initialUrl: '/' });
    await screen.findByTestId('home-greeting');
    await waitFor(() => expect(screen.queryByTestId('home-context-invite')).toBeNull());
  });

  it('before the I09 sheet (invite_prompt not seen): no card', async () => {
    serve(home(['invite_prompt']));
    await renderRouter(APP, { initialUrl: '/' });
    await screen.findByTestId('home-greeting');
    await waitFor(() => expect(screen.queryByTestId('home-context-invite')).toBeNull());
  });
});
