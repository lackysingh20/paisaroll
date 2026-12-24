/** P-Plan offline (screens.md, O "cached"): the last plan, but never one the user has just changed. */
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';
import * as ExpoSQLite from 'expo-sqlite';

import type { SqliteMock } from '../../../__mocks__/expo-sqlite';

import { createSecureTokenStore } from '@/core/api';
import { TransportError } from '@/core/api/errors';
import { platformFetch } from '@/core/api/platform-fetch';
import { toEngineAnswers, type QuizDraftAnswers } from '@/features/quiz/model/answers';
import { PARITY } from '@/features/quiz/model/fixtures';
import { forgetMemory } from '@/features/spends/data/remote';

import { planEdit, resetPlanEditForTests } from './plan-edit';
import { apiAssessmentFor } from './testing/api-assessment';

jest.mock('@/core/api/platform-fetch', () => ({ platformFetch: jest.fn() }));

const { testing } = ExpoSQLite as unknown as SqliteMock;
const APP = './src/app';
const NOW = Date.UTC(2026, 11, 10, 6, 0);
const CHANGED: QuizDraftAnswers = {
  ...PARITY,
  emergencyFund: { kind: 'amount', paise: 5_000_000 },
};
const profile = (answers: QuizDraftAnswers, version: number) => ({
  version,
  answers: toEngineAnswers(answers)!,
  updatedAt: new Date(NOW).toISOString(),
});

let online: boolean;
beforeEach(async () => {
  jest.useFakeTimers({ now: NOW, advanceTimers: true });
  testing.reset();
  forgetMemory();
  resetPlanEditForTests();
  online = true;
  (platformFetch as jest.Mock).mockImplementation(async (req: Request) => {
    if (!online) throw new TransportError('network');
    const key = `${req.method} ${new URL(req.url).pathname}`;
    if (key === 'GET /assessment') return Response.json(apiAssessmentFor(PARITY));
    if (key === 'GET /profile/financial') return Response.json(profile(PARITY, 1));
    if (key === 'PUT /profile/financial')
      return Response.json({ profile: profile(CHANGED, 2), assessment: apiAssessmentFor(PARITY) });
    if (key === 'GET /plan/current')
      return Response.json(
        { error: { code: 'tracker_not_set_up', message: 'x' } },
        { status: 404 },
      );
    return new Response(null, { status: 404 });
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

async function planSeenOnline() {
  await renderRouter(APP, { initialUrl: '/plan' });
  expect(await screen.findByTestId('plan-essentials')).toBeOnTheScreen();
}
async function restartOffline() {
  await screen.unmount();
  forgetMemory();
  online = false;
  await renderRouter(APP, { initialUrl: '/plan' });
}

it('after a restart offline, the plan is drawn from the copy on the phone', async () => {
  await planSeenOnline();
  await restartOffline();
  expect(await screen.findByTestId('plan-essentials')).toHaveProp(
    'accessibilityLabel',
    'Essentials, twenty-three thousand five hundred rupees a month',
  );
});

it('someone who has not taken the quiz sees that offline too', async () => {
  const answered = (platformFetch as jest.Mock).getMockImplementation()!;
  (platformFetch as jest.Mock).mockImplementation(async (req: Request) =>
    online && new URL(req.url).pathname === '/assessment'
      ? Response.json({ error: { code: 'quiz_not_taken', message: 'x' } }, { status: 404 })
      : answered(req),
  );
  await renderRouter(APP, { initialUrl: '/plan' });
  expect(await screen.findByText('Find your money level to see your plan')).toBeOnTheScreen();
  await restartOffline();
  expect(await screen.findByText('Find your money level to see your plan')).toBeOnTheScreen();
});

it('after the answers changed, the old plan is not shown offline', async () => {
  await planSeenOnline();
  await screen.unmount();
  await renderRouter(APP, { initialUrl: '/plan/inputs' });
  await waitFor(() => expect(planEdit.get()).not.toBeNull());
  await act(async () => planEdit.setAnswers(CHANGED));
  await act(async () => void fireEvent.press(screen.getByTestId('plan-inputs-save')));
  await restartOffline();
  expect(await screen.findByTestId('plan-load-error')).toBeOnTheScreen();
});

it('every screen that saves the answers or the tracker drops the copy', () => {
  // The app's tsconfig has no Node types.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { readdirSync, readFileSync } = require('node:fs') as {
    readdirSync(path: string, options: { recursive: true }): string[];
    readFileSync(path: string, encoding: 'utf8'): string;
  };
  const saves = readdirSync('src', { recursive: true })
    .filter((f) => /\.tsx$/.test(f) && !/\.test\.tsx$/.test(f))
    .map((f) => ({ f, source: readFileSync(`src/${f}`, 'utf8') }))
    .filter(({ source }) =>
      /PUT\('\/(profile\/financial|tracker\/profile)'|savePendingPlan\(/.test(source),
    );
  expect(saves.length).toBeGreaterThanOrEqual(5);
  expect(saves.filter(({ source }) => !/forgetPlanCopy\(\)/.test(source)).map((s) => s.f)).toEqual(
    [],
  );
});
