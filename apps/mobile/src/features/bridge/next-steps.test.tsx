/**
 * LV1 + RE1 (interaction-pass.md §2.12–§2.13): next steps that open one at a time and act from
 * inside their card, on P-Level and the reveal; Essentials and Investing open on the reveal.
 * No advice, named products or scores (product rules 1 and 6); DIS-1 stays visible.
 */
import { screen, userEvent, waitFor, within } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';

import { platformFetch } from '@/core/api/platform-fetch';
import {
  homeRoutes,
  NOW,
  serve,
  signIn,
  signOut,
  type Reply,
} from '@/features/home/testing/signed-in-home';
import { toEngineAnswers, type QuizDraftAnswers } from '@/features/quiz/model/answers';
import { loadDraft, resetDraftStoreForTests, saveDraft } from '@/features/quiz/model/draft-store';
import { PARITY } from '@/features/quiz/model/fixtures';
import {
  createMemoryOutbox,
  resetEntriesOutboxForTests,
} from '@/features/spends/testing/memory-outbox';

import { resetPlanEditForTests } from './plan-edit';
import { apiAssessmentFor } from './testing/api-assessment';
import { allWords, FORBIDDEN } from './testing/words';

jest.mock('@/core/api/platform-fetch', () => ({ platformFetch: jest.fn() }));
jest.mock('@/core/outbox/OutboxProvider', () =>
  jest
    .requireActual<typeof import('@/features/spends/testing/memory-outbox')>(
      '@/features/spends/testing/memory-outbox',
    )
    .mockOutboxProvider(),
);

const APP = './src/app';
const user = () => userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
const NOT_SURE = { kind: 'unknown' as const };
const NO_HEALTH: QuizDraftAnswers = { ...PARITY, selfHealth: 'no' };
const UNSURE: QuizDraftAnswers = {
  ...PARITY,
  selfHealth: 'unknown',
  term: 'unknown',
  emergencyFund: NOT_SURE,
};
const FUND = {
  id: '0193a1b2-0000-7000-8000-0000000000ef',
  kind: 'emergency',
  tile: 'emergency_fund',
  name: null,
  status: 'active',
  targetPaise: 30_000_000,
  savedPaise: 1_000_000,
  monthlyPaise: 750_000,
  targetDate: null,
};

const routes = (answers: QuizDraftAnswers, over: Record<string, Reply> = {}) =>
  homeRoutes({
    'GET /assessment': { status: 200, body: apiAssessmentFor(answers) },
    'GET /profile/financial': {
      status: 200,
      body: { version: 3, answers: toEngineAnswers(answers), updatedAt: '2026-12-01T00:00:00Z' },
    },
    ...over,
  });
const goals = (...list: object[]): Record<string, Reply> => ({
  'GET /goals': { status: 200, body: { goals: list } },
});

async function openLevel(answers: QuizDraftAnswers, over?: Record<string, Reply>) {
  serve(routes(answers, over));
  await renderRouter(APP, { initialUrl: '/level' });
  await screen.findByTestId('level-step-1');
}
async function openReveal(answers: QuizDraftAnswers, over?: Record<string, Reply>) {
  serve(routes(answers, over));
  await saveDraft({ answers, step: 5, finished: true });
  await renderRouter(APP, { initialUrl: '/reveal' });
  await screen.findByTestId('reveal-step-1');
}
const header = (where: 'level' | 'reveal', n: number) =>
  screen.getByTestId(`${where}-step-${n}-header`);
const writes = () =>
  (platformFetch as jest.Mock).mock.calls
    .map(([req]: [Request]) => `${req.method} ${new URL(req.url).pathname}`)
    .filter((key) => key === 'PUT /profile/financial');

beforeEach(async () => {
  jest.useFakeTimers({ now: NOW, advanceTimers: true });
  (platformFetch as jest.Mock).mockClear();
  resetEntriesOutboxForTests(createMemoryOutbox({ now: () => Date.now() }));
  resetDraftStoreForTests();
  resetPlanEditForTests();
  await signIn();
});
afterEach(async () => {
  jest.useRealTimers();
  await signOut();
});

describe('next steps on P-Level (LV1)', () => {
  it('the first is open; a tap opens another, and every title and amount stays', async () => {
    await openLevel(NO_HEALTH);
    expect(header('level', 1)).toBeExpanded();
    expect(header('level', 2)).toBeCollapsed();
    expect(screen.getByText(/You don't have your own health insurance yet/)).toBeOnTheScreen();
    expect(screen.queryByText(/Your emergency fund covers/)).toBeNull();
    expect(within(header('level', 2)).getByText('₹3,00,000')).toBeOnTheScreen();

    await user().press(header('level', 2));
    expect(header('level', 2)).toBeExpanded();
    expect(header('level', 1)).toBeCollapsed();
    expect(screen.getByText(/Your emergency fund covers/)).toBeOnTheScreen();
    expect(within(header('level', 1)).getByText('Protect your health')).toBeOnTheScreen();
  });

  it('no emergency fund goal yet: starts one, from inside the card', async () => {
    await openLevel(PARITY);
    const start = await within(screen.getByTestId('level-step-1')).findByRole('button', {
      name: 'Start your emergency fund',
    });
    await user().press(start);
    await waitFor(() => expect(screen).toHavePathname('/goals/new'));
    expect(screen).toHaveSearchParams({ suggested: 'emergency' });
  });

  it('the goal exists: Add money to it', async () => {
    await openLevel(PARITY, goals(FUND));
    await user().press(await screen.findByRole('button', { name: 'Add money' }));
    await waitFor(() => expect(screen).toHavePathname(`/goals/${FUND.id}/deposit`));
  });

  it('a finished emergency fund goal has no button', async () => {
    await openLevel(PARITY, goals({ ...FUND, status: 'achieved' }));
    await screen.findByText(/Your emergency fund covers/);
    expect(screen.queryByTestId('level-step-1-action')).toBeNull();
  });

  it.each([
    [1, 3],
    [2, 3],
    [3, 4],
  ])('confirm step %i: Add my answer opens that question (step %i)', async (n, step) => {
    await openLevel(UNSURE);
    if (n > 1) await user().press(header('level', n));
    await user().press(screen.getByRole('button', { name: 'Add my answer' }));
    expect(await screen.findByTestId(`plan-step-${step}`)).toBeOnTheScreen();
    // Back is the list, once: it doesn't open the question again.
    await user().press(screen.getByTestId('plan-step-back'));
    expect(await screen.findByTestId('plan-inputs')).toBeOnTheScreen();
    expect(screen.queryByTestId(`plan-step-${step}`)).toBeNull();
  });

  it('cover: "I have cover now" only opens the user’s own answer', async () => {
    await openLevel(NO_HEALTH);
    await user().press(screen.getByRole('button', { name: 'I have cover now' }));
    expect(await screen.findByTestId('plan-step-3')).toBeOnTheScreen();
    expect(writes()).toEqual([]);
  });

  it('investing has no button, and DIS-3 shows when it opens', async () => {
    await openLevel(PARITY);
    expect(screen.queryByText(/We don't suggest any particular fund/)).toBeNull();
    await user().press(header('level', 2));
    const card = within(screen.getByTestId('level-step-2'));
    expect(card.getByText(/We don't suggest any particular fund/)).toBeOnTheScreen();
    expect(screen.queryByTestId('level-step-2-action')).toBeNull();
  });

  it('no score or number for the level, and no urgency', async () => {
    await openLevel(NO_HEALTH);
    for (const w of allWords('level')) {
      expect(w).not.toMatch(FORBIDDEN);
      expect(w).not.toMatch(/hurry|last chance|\bmust\b|before it.s too late/i);
    }
  });
});

describe('the plan and next steps on the reveal (RE1)', () => {
  it('Essentials opens what is in it, from the answers on this phone', async () => {
    await signOut();
    await openReveal(PARITY);
    await user().press(screen.getByTestId('plan-essentials'));
    const sheet = await screen.findByTestId('plan-essentials-sheet');
    expect(within(sheet).getByTestId('plan-bucket-homeBills')).toHaveTextContent(/₹15,000/);
  });

  it('Investing opens DIS-3', async () => {
    await signOut();
    await openReveal(PARITY);
    await user().press(screen.getByTestId('plan-investment'));
    const sheet = await screen.findByTestId('plan-investing-sheet');
    expect(within(sheet).getByText(/We don't suggest any particular fund/)).toBeOnTheScreen();
  });

  it('signed out: steps open, but Save my plan stays the one main action', async () => {
    await signOut();
    await openReveal(NO_HEALTH);
    expect(header('reveal', 1)).toBeExpanded();
    for (const n of [1, 2, 3]) {
      if (n > 1) await user().press(header('reveal', n));
      expect(screen.queryByTestId(`reveal-step-${n}-action`)).toBeNull();
    }
    expect(screen.getByRole('button', { name: 'Save my plan' })).toBeOnTheScreen();
  });

  it('numbers the steps in order, for the eye only', async () => {
    await openReveal(NO_HEALTH);
    for (const n of [1, 2, 3])
      expect(within(header('reveal', n)).getByText(String(n))).toBeOnTheScreen();
    expect(header('reveal', 1)).toHaveAccessibleName('Protect your health');
  });

  it('the order holds, and DIS-1 is visible without opening anything', async () => {
    await openReveal(PARITY);
    const tree = JSON.stringify(screen.toJSON());
    const at = ['reveal-identity', 'reveal-reason', 'plan-essentials', 'reveal-missing'].concat(
      'reveal-step-1',
      'reveal-milestone',
      'reveal-save',
      'dis-1',
    );
    const places = at.map((id) => tree.indexOf(`"testID":"${id}"`));
    expect(places).toEqual([...places].sort((a, b) => a - b));
    expect(places).not.toContain(-1);
    for (const w of allWords('reveal')) expect(w).not.toMatch(FORBIDDEN);
  });

  it('signed in: saves the plan first, then opens the step, with Home behind it', async () => {
    await openReveal(PARITY, {
      'GET /profile/financial': {
        status: 404,
        body: { error: { code: 'quiz_not_taken', message: '' } },
      },
      'PUT /profile/financial': { status: 200, body: {} },
    });
    await user().press(await screen.findByTestId('reveal-step-1-action'));
    await waitFor(() => expect(screen).toHavePathname('/goals/new'));
    expect(writes()).toHaveLength(1);
    expect(await loadDraft()).toBeNull();
  });

  it('answers already saved: Home asks which to keep; nothing is replaced', async () => {
    await openReveal(PARITY);
    await user().press(await screen.findByTestId('reveal-step-1-action'));
    await waitFor(() => expect(screen).toHavePathname('/'));
    expect(writes()).toEqual([]);
    expect(await loadDraft()).not.toBeNull();
  });
});
