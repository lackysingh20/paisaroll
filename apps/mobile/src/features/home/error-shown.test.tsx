/** `error_shown` where P-Home (saving the quiz) and P-Setup (set up and edit) draw an error. */
import { act, screen, userEvent, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';
import { renderRouter } from 'expo-router/testing-library';

import { createSecureTokenStore } from '@/core/api';
import { TransportError } from '@/core/api/errors';
import { platformFetch } from '@/core/api/platform-fetch';
import * as analytics from '@/core/telemetry/analytics';
import { clearDraft, saveDraft } from '@/features/quiz/model/draft-store';
import { PARITY } from '@/features/quiz/model/fixtures';
import { resetMemoryCacheForTests } from '@/features/spends/data/remote';
import type { TrackerSummary } from '@/features/spends/model/summary';
import {
  createMemoryOutbox,
  resetEntriesOutboxForTests,
} from '@/features/spends/testing/memory-outbox';
import { resetToastForTests } from '@/features/spends/ui/Toast';

jest.mock('@/core/api/platform-fetch', () => ({ platformFetch: jest.fn() }));
jest.mock('@/core/outbox/OutboxProvider', () =>
  jest
    .requireActual<typeof import('@/features/spends/testing/memory-outbox')>(
      '@/features/spends/testing/memory-outbox',
    )
    .mockOutboxProvider(),
);

const APP = './src/app';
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
const FAULT: Reply = {
  status: 500,
  body: { error: { code: 'internal_error', message: 'Something went wrong.' } },
};
const NO_QUIZ = { error: { code: 'quiz_not_taken', message: 'Find your money level first.' } };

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

let track: jest.SpyInstance;
const shown = () =>
  track.mock.calls
    .filter(([name]) => name === 'error_shown')
    .map(([, props]) => {
      const { error_code, retryable } = props as { error_code: string; retryable: boolean };
      return { error_code, retryable };
    });

const user = () => userEvent.setup({ advanceTimers: jest.advanceTimersByTime });

beforeEach(async () => {
  jest.useFakeTimers({ now: NOW, advanceTimers: true });
  track = jest.spyOn(analytics, 'track').mockImplementation(() => undefined);
  resetEntriesOutboxForTests(createMemoryOutbox({ now: () => Date.now() }));
  resetMemoryCacheForTests();
  resetToastForTests();
  await clearDraft();
  await createSecureTokenStore().save({
    accessToken: 'test-access',
    accessExpiresAt: NOW + 3_600_000,
    refreshToken: 'test-refresh',
    userId: '0193a1b2-7c1a-7b3e-9f00-2a5b6c7d8e9f',
  });
});

afterEach(async () => {
  track.mockRestore();
  jest.useRealTimers();
  await clearDraft();
  await createSecureTokenStore().clear();
});

describe('error_shown on P-Home: saving the quiz after sign-in', () => {
  it.each([
    ['offline', 'network' as Reply, { error_code: 'network', retryable: true }],
    ['a server fault', FAULT, { error_code: 'internal_error', retryable: true }],
  ])('%s: sent once with the code', async (_, reply, event) => {
    serve({
      'GET /tracker/summary': { status: 200, body: SUMMARY },
      'GET /profile/financial': { status: 404, body: NO_QUIZ },
      'PUT /profile/financial': reply,
    });
    await saveDraft({ answers: PARITY, step: 5, finished: true });
    await renderRouter(APP, { initialUrl: '/' });
    await screen.findByTestId('home-plan-failed');
    await waitFor(() => expect(shown()).toEqual([event]));
  });

  it('nothing is sent when the plan saves', async () => {
    serve({
      'GET /tracker/summary': { status: 200, body: SUMMARY },
      'GET /profile/financial': { status: 200, body: PROFILE },
    });
    await renderRouter(APP, { initialUrl: '/' });
    await screen.findByTestId('home-greeting');
    expect(shown()).toEqual([]);
  });
});

describe('error_shown on P-Setup', () => {
  it.each([
    ['offline', 'network' as Reply, { error_code: 'network', retryable: true }],
    ['a server fault', FAULT, { error_code: 'internal_error', retryable: true }],
  ])('setting up fails (%s)', async (_, reply, event) => {
    serve({
      'GET /profile/financial': { status: 200, body: PROFILE },
      'PUT /tracker/profile': reply,
    });
    await renderRouter(APP, { initialUrl: '/setup' });
    await user().type(await screen.findByTestId('setup-balance'), '20000');
    await user().press(screen.getByTestId('setup-save'));
    await screen.findByTestId('setup-error');
    await waitFor(() => expect(shown()).toEqual([event]));
  });

  it('a form check (no balance) sends nothing', async () => {
    serve({ 'GET /profile/financial': { status: 200, body: PROFILE } });
    await renderRouter(APP, { initialUrl: '/setup' });
    await user().press(await screen.findByTestId('setup-save'));
    expect(await screen.findByText('Enter the money in your bank today.')).toBeOnTheScreen();
    expect(shown()).toEqual([]);
  });

  it('edit mode: saving a new salary date fails', async () => {
    serve({
      'GET /tracker/summary': { status: 200, body: SUMMARY },
      'GET /profile/financial': { status: 200, body: PROFILE },
      'GET /tracker/profile': {
        status: 200,
        body: {
          salaryDay: 1,
          nextSalaryDay: null,
          balance: { amountPaise: 2_000_000, updatedAt: new Date(NOW).toISOString() },
          trackingSince: '2026-12-01',
          setUpAt: new Date(NOW).toISOString(),
        },
      },
      'PUT /tracker/profile': FAULT,
    });
    await renderRouter(APP, { initialUrl: '/' });
    await screen.findByTestId('home-greeting');
    await act(async () => router.push('/you/salary'));
    await screen.findByTestId('salary-edit-salary');
    await user().press(screen.getByTestId('salary-edit-day-change'));
    await user().press(screen.getByRole('radio', { name: '15' }));
    await user().press(screen.getByTestId('salary-edit-save'));
    await screen.findByTestId('salary-edit-error');
    await waitFor(() =>
      expect(shown()).toEqual([{ error_code: 'internal_error', retryable: true }]),
    );
  });
});
