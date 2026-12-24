/**
 * PRD §4.3 rule 9, conflict-log 107 F2 (B17): a signed-in user's known answers are pre-filled from
 * the server and marked with a small grey caption, "From your setup" or "From your quiz", gone once
 * that field is edited. Answers already in the phone's draft are the user's own and are kept.
 */
import { screen, userEvent, waitFor } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';

import { createSecureTokenStore } from '@/core/api';
import { platformFetch } from '@/core/api/platform-fetch';

import { toEngineAnswers } from './model/answers';
import { resetDraftStoreForTests, saveDraft } from './model/draft-store';
import { PARITY } from './model/fixtures';

jest.mock('@/core/api/platform-fetch', () => ({ platformFetch: jest.fn() }));

const APP = './src/app';
const NOW = Date.UTC(2026, 11, 10, 6, 0);
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const NOT_TAKEN = () =>
  json(404, { error: { code: 'quiz_not_taken', message: 'Take the quiz first.' } });
const TRACKER = {
  salaryDay: 1,
  nextSalaryDay: null,
  balance: { amountPaise: 2_000_000, updatedAt: new Date(NOW).toISOString() },
  trackingSince: '2026-12-01',
  setUpAt: new Date(NOW).toISOString(),
  salaryPaise: 4_500_000,
};

function serve(routes: Record<string, () => Response>) {
  (platformFetch as jest.Mock).mockImplementation(async (req: Request) => {
    const handler = routes[`${req.method} ${new URL(req.url).pathname}`];
    return handler ? handler() : new Response(null, { status: 204 });
  });
}

const signIn = () =>
  createSecureTokenStore().save({
    accessToken: 'a',
    accessExpiresAt: NOW + 3_600_000,
    refreshToken: 'r',
    userId: '0193a1b2-7c1a-7b3e-9f00-2a5b6c7d8e9f',
  });

beforeEach(() => {
  jest.useFakeTimers({ now: NOW, advanceTimers: true });
  resetDraftStoreForTests();
});

afterEach(async () => {
  jest.useRealTimers();
  (platformFetch as jest.Mock).mockReset();
  await createSecureTokenStore().clear();
});

describe('P-Quiz pre-fill (PRD §4.3 rule 9; conflict-log 107 F2)', () => {
  it('on the skip path, the salary from setup is pre-filled, marked, and unmarked once edited', async () => {
    await signIn();
    serve({
      'GET /profile/financial': NOT_TAKEN,
      'GET /tracker/profile': () => json(200, TRACKER),
    });
    const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
    await renderRouter(APP, { initialUrl: '/quiz' });
    expect(await screen.findByText('From your setup')).toBeOnTheScreen();
    expect(screen.getByTestId('quiz-salary-box')).toHaveDisplayValue('45,000');
    expect(screen.queryByText('From your quiz')).toBeNull();
    expect(screen.getByTestId('quiz-age')).toHaveDisplayValue('');
    await user.type(screen.getByTestId('quiz-salary-box'), '0');
    expect(screen.queryByText('From your setup')).toBeNull();
  });

  it('on a retake, the saved answers are pre-filled and marked "From your quiz"', async () => {
    await signIn();
    serve({
      'GET /profile/financial': () =>
        json(200, {
          version: 3,
          answers: toEngineAnswers(PARITY)!,
          updatedAt: new Date(NOW).toISOString(),
        }),
    });
    const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
    await renderRouter(APP, { initialUrl: '/quiz' });
    await waitFor(() => expect(screen.getByTestId('quiz-age')).toHaveDisplayValue('25'));
    expect(screen.getByTestId('quiz-salary-box')).toHaveDisplayValue('50,000');
    // Age, city and salary; the extra income was not answered.
    expect(screen.getAllByText('From your quiz')).toHaveLength(3);
    expect(screen.getByRole('button', { name: 'Next' })).toBeEnabled();
    await user.press(screen.getByText('Pune'));
    expect(screen.getAllByText('From your quiz')).toHaveLength(2);
  });

  it('keeps an answer already in the draft, unmarked', async () => {
    await signIn();
    await saveDraft({
      answers: { salary: { kind: 'amount', paise: 3_000_000 } },
      step: 1,
      finished: false,
    });
    serve({
      'GET /profile/financial': NOT_TAKEN,
      'GET /tracker/profile': () => json(200, TRACKER),
    });
    await renderRouter(APP, { initialUrl: '/quiz' });
    await waitFor(() =>
      expect(
        (platformFetch as jest.Mock).mock.calls.map(
          ([req]: [Request]) => new URL(req.url).pathname,
        ),
      ).toContain('/tracker/profile'),
    );
    expect(screen.getByTestId('quiz-salary-box')).toHaveDisplayValue('30,000');
    expect(screen.queryByText('From your setup')).toBeNull();
  });

  it('signed out, nothing is fetched or marked', async () => {
    serve({
      'GET /profile/financial': NOT_TAKEN,
      'GET /tracker/profile': () => json(200, TRACKER),
    });
    await renderRouter(APP, { initialUrl: '/quiz' });
    expect(await screen.findByRole('header', { name: /^Step 1 of 5\./ })).toBeOnTheScreen();
    expect(screen.getByTestId('quiz-salary-box')).toHaveDisplayValue('');
    expect(screen.queryByText('From your setup')).toBeNull();
    const paths = (platformFetch as jest.Mock).mock.calls.map(
      ([req]: [Request]) => new URL(req.url).pathname,
    );
    expect(paths).not.toContain('/profile/financial');
  });
});
