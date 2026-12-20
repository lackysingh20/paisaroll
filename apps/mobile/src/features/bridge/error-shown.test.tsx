/** `error_shown` where P-Plan, P-Level, P-PlanInputs and P-Reveal draw an error. */
import { screen, userEvent, waitFor } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';

import { createSecureTokenStore } from '@/core/api';
import { TransportError } from '@/core/api/errors';
import { platformFetch } from '@/core/api/platform-fetch';
import * as analytics from '@/core/telemetry/analytics';
import { toEngineAnswers } from '@/features/quiz/model/answers';
import { clearDraft } from '@/features/quiz/model/draft-store';
import { PARITY } from '@/features/quiz/model/fixtures';
import { resetMemoryCacheForTests } from '@/features/spends/data/remote';

import { resetPlanEditForTests } from './plan-edit';
import { apiAssessmentFor } from './testing/api-assessment';

jest.mock('@/core/api/platform-fetch', () => ({ platformFetch: jest.fn() }));

const APP = './src/app';
const NOW = Date.UTC(2026, 11, 10, 6, 0);

type Reply = { status: number; body?: unknown } | 'network';
const FAULT: Reply = {
  status: 500,
  body: { error: { code: 'internal_error', message: 'Something went wrong.' } },
};
const PROFILE: Reply = {
  status: 200,
  body: { version: 3, answers: toEngineAnswers(PARITY)!, updatedAt: new Date(NOW).toISOString() },
};
const ASSESSMENT: Reply = { status: 200, body: apiAssessmentFor(PARITY) };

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
  resetMemoryCacheForTests();
  resetPlanEditForTests();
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
  await createSecureTokenStore().clear();
});

describe('error_shown on P-Plan and P-Level (load errors)', () => {
  it.each([
    ['/plan', 'GET /plan/current', 'plan-load-error'],
    ['/level', 'GET /assessment', 'level-load-error'],
  ])('%s: offline, then a server fault', async (url, key, testID) => {
    serve({
      'GET /profile/financial': PROFILE,
      'GET /assessment': ASSESSMENT,
      [key]: 'network',
    });
    await renderRouter(APP, { initialUrl: url });
    await screen.findByTestId(testID);
    await waitFor(() => expect(shown()).toEqual([{ error_code: 'network', retryable: true }]));

    serve({ 'GET /profile/financial': PROFILE, 'GET /assessment': ASSESSMENT, [key]: FAULT });
    await user().press(screen.getByRole('button', { name: 'Try again' }));
    await waitFor(() =>
      expect(shown()).toEqual([
        { error_code: 'network', retryable: true },
        { error_code: 'internal_error', retryable: true },
      ]),
    );
  });
});

describe('error_shown on P-PlanInputs', () => {
  it('loading the saved answers fails', async () => {
    serve({ 'GET /profile/financial': FAULT, 'GET /assessment': ASSESSMENT });
    await renderRouter(APP, { initialUrl: '/plan/inputs' });
    await screen.findByTestId('plan-inputs-load-error');
    await waitFor(() =>
      expect(shown()).toEqual([{ error_code: 'internal_error', retryable: true }]),
    );
  });

  it('saving fails: offline, then a stale version', async () => {
    serve({
      'GET /profile/financial': PROFILE,
      'GET /assessment': ASSESSMENT,
      'PUT /profile/financial': 'network',
    });
    await renderRouter(APP, { initialUrl: '/plan/inputs' });
    await user().press(await screen.findByTestId('plan-inputs-step-4'));
    const box = await screen.findByTestId('quiz-emergencyFund-box');
    await user().clear(box);
    await user().type(box, '50000');
    await user().press(screen.getByTestId('plan-step-done'));
    await user().press(await screen.findByTestId('plan-inputs-save'));
    await screen.findByTestId('plan-inputs-error');
    await waitFor(() => expect(shown()).toEqual([{ error_code: 'network', retryable: true }]));

    serve({
      'GET /profile/financial': PROFILE,
      'GET /assessment': ASSESSMENT,
      'PUT /profile/financial': {
        status: 409,
        body: { error: { code: 'stale_version', message: 'Stale.' } },
      },
    });
    await user().press(screen.getByTestId('plan-inputs-save'));
    await waitFor(() =>
      expect(shown()).toEqual([
        { error_code: 'network', retryable: true },
        { error_code: 'stale_version', retryable: false },
      ]),
    );
  });
});

describe('error_shown on P-Reveal', () => {
  it('no answers on the phone: quiz_incomplete, not retryable', async () => {
    serve({});
    await renderRouter(APP, { initialUrl: '/reveal' });
    await screen.findByTestId('reveal-error');
    await waitFor(() =>
      expect(shown()).toEqual([{ error_code: 'quiz_incomplete', retryable: false }]),
    );
  });
});
