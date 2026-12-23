import { act, screen, userEvent, waitFor, within } from '@testing-library/react-native';
import * as Network from 'expo-network';
import { renderRouter } from 'expo-router/testing-library';

import { createSecureTokenStore } from '@/core/api';
import { TransportError } from '@/core/api/errors';
import { platformFetch } from '@/core/api/platform-fetch';
import { toEngineAnswers, type QuizDraftAnswers } from '@/features/quiz/model/answers';
import { PARITY } from '@/features/quiz/model/fixtures';
import { resetMemoryCacheForTests } from '@/features/spends/data/remote';

import { resetPlanEditForTests } from './plan-edit';
import { apiAssessmentFor } from './testing/api-assessment';
import { allWords, FORBIDDEN } from './testing/words';

jest.mock('@/core/api/platform-fetch', () => ({ platformFetch: jest.fn() }));

const APP = './src/app';
const NOW = Date.UTC(2026, 11, 10, 6, 0);
const amount = (inr: number) => ({ kind: 'amount' as const, paise: inr * 100 });
const BEFORE = apiAssessmentFor(PARITY);
/** PRD §4.13 AC7: ₹50,000 in the emergency fund takes the parity profile to The Strategist. */
const WITH_FUND: QuizDraftAnswers = { ...PARITY, emergencyFund: amount(50_000) };
const ROSE = apiAssessmentFor(WITH_FUND, {
  previousIdentity: 'grinder',
  trigger: 'plan_inputs_saved',
});
const profile = (d: QuizDraftAnswers, version = 3) => ({
  version,
  answers: toEngineAnswers(d)!,
  updatedAt: new Date(NOW).toISOString(),
});

type Reply = { status: number; body: unknown } | 'network';
interface Routes {
  profile?: QuizDraftAnswers;
  save?: Reply;
  /** What GET /assessment returns (before the save, then whatever the test sets). */
  assessment?: () => unknown;
}
const puts: unknown[] = [];

function serve(routes: Routes = {}) {
  (platformFetch as jest.Mock).mockImplementation(async (req: Request) => {
    const path = new URL(req.url).pathname;
    const key = `${req.method} ${path}`;
    if (key === 'GET /profile/financial') return Response.json(profile(routes.profile ?? PARITY));
    if (key === 'GET /assessment') return Response.json(routes.assessment?.() ?? BEFORE);
    if (key === 'GET /plan/current') return new Response(null, { status: 404 });
    if (key === 'PUT /profile/financial') {
      puts.push(JSON.parse(await req.text()));
      const reply = routes.save ?? {
        status: 200,
        body: { profile: profile(WITH_FUND, 4), assessment: ROSE },
      };
      if (reply === 'network') throw new TransportError('network');
      return Response.json(reply.body, { status: reply.status });
    }
    return new Response(null, { status: 404 });
  });
}

const user = () => userEvent.setup({ advanceTimers: jest.advanceTimersByTime });

beforeEach(async () => {
  jest.useFakeTimers({ now: NOW, advanceTimers: true });
  resetMemoryCacheForTests();
  resetPlanEditForTests();
  puts.length = 0;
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

/** Opens step 4 from the list and sets the emergency fund to ₹50,000. */
async function setFund() {
  await user().press(await screen.findByTestId('plan-inputs-step-4'));
  const box = await screen.findByTestId('quiz-emergencyFund-box');
  await user().clear(box);
  await user().type(box, '50000');
  await user().press(screen.getByTestId('plan-step-done'));
  await screen.findByTestId('plan-inputs');
}

describe('P-PlanInputs (PRD §4.7)', () => {
  it('lists the five steps with a summary of the saved answers; Save waits for a change', async () => {
    serve();
    await renderRouter(APP, { initialUrl: '/plan/inputs' });
    expect(await screen.findByTestId('plan-inputs-step-1')).toHaveTextContent(
      "Let's get to know youAge 25 · Mumbai · Salary: ₹50,000",
    );
    expect(screen.getByTestId('plan-inputs-step-1')).toHaveProp(
      'accessibilityLabel',
      "Let's get to know you. Age 25 · Mumbai · Salary: fifty thousand rupees",
    );
    expect(screen.getByTestId('plan-inputs-step-2')).toHaveTextContent(/Spends: ₹28,500 a month/);
    expect(screen.getByTestId('plan-inputs-step-3')).toHaveTextContent(
      /Health: Yes · Family: No family to cover · Term: No one depends on my income/,
    );
    expect(screen.getByTestId('plan-inputs-step-4')).toHaveTextContent(
      /Emergency fund today: None/,
    );
    expect(screen.queryByText('Add')).toBeNull();
    expect(screen.getByTestId('plan-inputs-save')).toBeDisabled();
    for (const w of allWords('plan-inputs')) expect(w).not.toMatch(FORBIDDEN);
  });

  it('a step with a Not sure answer shows the Add chip', async () => {
    serve({ profile: { ...PARITY, family: { kind: 'unknown' } } });
    await renderRouter(APP, { initialUrl: '/plan/inputs' });
    const row = await screen.findByTestId('plan-inputs-step-2');
    expect(within(row).getByText('Add')).toBeOnTheScreen();
    expect(row.props.accessibilityLabel).toMatch(/Has answers marked Not sure$/);
    expect(within(screen.getByTestId('plan-inputs-step-1')).queryByText('Add')).toBeNull();
  });

  // journeys J3 step 5: the Provisional chip opens P-PlanInputs at the step with the unknown.
  it('?open=unknown with one Not sure step opens that step, with the list behind it', async () => {
    serve({ profile: { ...PARITY, family: { kind: 'unknown' } } });
    const router = await renderRouter(APP, { initialUrl: '/plan/inputs?open=unknown' });
    await waitFor(() => expect(router).toHavePathname('/plan/inputs/2'));
  });

  it('?open=unknown with several Not sure steps stays on the list (owner question OQ-B2)', async () => {
    serve({
      profile: { ...PARITY, family: { kind: 'unknown' }, emergencyFund: { kind: 'unknown' } },
    });
    const router = await renderRouter(APP, { initialUrl: '/plan/inputs?open=unknown' });
    expect(await screen.findByTestId('plan-inputs-step-4')).toBeOnTheScreen();
    expect(router).toHavePathname('/plan/inputs');
  });

  it('a step opens pre-filled; Back drops the change, Done keeps it for Save', async () => {
    serve();
    await renderRouter(APP, { initialUrl: '/plan/inputs' });
    await user().press(await screen.findByTestId('plan-inputs-step-1'));
    expect(await screen.findByTestId('quiz-age')).toHaveDisplayValue('25');
    await user().clear(screen.getByTestId('quiz-age'));
    await user().type(screen.getByTestId('quiz-age'), '31');
    await user().press(screen.getByTestId('plan-step-back'));
    expect(await screen.findByTestId('plan-inputs-step-1')).toHaveTextContent(/Age 25/);
    expect(screen.getByTestId('plan-inputs-save')).toBeDisabled();

    await setFund();
    expect(screen.getByTestId('plan-inputs-step-4')).toHaveTextContent(
      /Emergency fund today: ₹50,000/,
    );
    expect(screen.getByTestId('plan-inputs-save')).toBeEnabled();
  });

  it('offline: Save is disabled with "Needs internet" up front (PRD §3.2; conflict-log 107 L2)', async () => {
    (Network.getNetworkStateAsync as jest.Mock).mockResolvedValueOnce({
      isConnected: false,
      isInternetReachable: false,
    });
    serve();
    await renderRouter(APP, { initialUrl: '/plan/inputs' });
    await setFund();
    expect(await screen.findByText('Needs internet')).toBeOnTheScreen();
    expect(screen.getByTestId('plan-inputs-save')).toBeDisabled();
    // The connection comes back: every listener hears it (the screen's and the outbox's).
    const listeners = (Network.addNetworkStateListener as jest.Mock).mock.calls.map(
      (c) => c[0] as (s: object) => void,
    );
    await act(async () =>
      listeners.forEach((l) => l({ isConnected: true, isInternetReachable: true })),
    );
    expect(screen.queryByText('Needs internet')).toBeNull();
    expect(screen.getByTestId('plan-inputs-save')).toBeEnabled();
  });

  it('Save sends the edit, shows what changed, then P-LevelUp when the level rose', async () => {
    let saved = false;
    serve({ assessment: () => (saved ? ROSE : BEFORE) });
    await renderRouter(APP, { initialUrl: '/plan/inputs' });
    await setFund();
    saved = true;
    await user().press(screen.getByTestId('plan-inputs-save'));

    expect(puts).toEqual([
      { answers: toEngineAnswers(WITH_FUND), source: 'plan_inputs', baseVersion: 3 },
    ]);
    const sheet = await screen.findByTestId('plan-inputs-changed');
    expect(within(sheet).getByText("Here's what changed")).toBeOnTheScreen();
    expect(within(sheet).getByTestId('plan-inputs-identity')).toHaveTextContent(
      'You are now The Strategist',
    );
    for (const w of allWords('plan-inputs-changed')) expect(w).not.toMatch(FORBIDDEN);
    await user().press(within(sheet).getByTestId('plan-inputs-done'));

    await waitFor(() => expect(screen).toHavePathname('/level-up'));
    expect(await screen.findByTestId('level-up-title')).toHaveTextContent(
      "You're now The Strategist",
    );
    // Grinder → Strategist: the planks between the two stages build; no count is shown.
    expect(screen.getAllByTestId('plank-new').length).toBeGreaterThan(0);
    expect(screen.getByTestId('level-up-scene')).toHaveProp(
      'accessibilityLabel',
      "You're now The Strategist",
    );
    for (const w of allWords('level-up')) expect(w).not.toMatch(FORBIDDEN);
    await user().press(screen.getByText("See what's next"));
    await waitFor(() => expect(screen).toHavePathname('/level'));
  });

  it('no rise: Done goes to P-Plan, never P-LevelUp', async () => {
    const same = apiAssessmentFor(PARITY, { previousIdentity: 'grinder' });
    serve({ save: { status: 200, body: { profile: profile(WITH_FUND, 4), assessment: same } } });
    await renderRouter(APP, { initialUrl: '/plan/inputs' });
    await setFund();
    await user().press(screen.getByTestId('plan-inputs-save'));
    const sheet = await screen.findByTestId('plan-inputs-changed');
    expect(within(sheet).getByTestId('plan-inputs-identity')).toHaveTextContent(
      'You are still The Grinder',
    );
    expect(within(sheet).getByText('Your plan lines stay the same.')).toBeOnTheScreen();
    await user().press(within(sheet).getByTestId('plan-inputs-done'));
    await waitFor(() => expect(screen).toHavePathname('/plan'));
  });

  it('saving needs internet; a stale version asks to reopen', async () => {
    serve({ save: 'network' });
    await renderRouter(APP, { initialUrl: '/plan/inputs' });
    await setFund();
    await user().press(screen.getByTestId('plan-inputs-save'));
    expect(await screen.findByTestId('plan-inputs-error')).toHaveTextContent(
      "Saving needs internet. Try again when you're online.",
    );

    serve({
      save: { status: 409, body: { error: { code: 'stale_version', message: 'Stale.' } } },
    });
    await user().press(screen.getByTestId('plan-inputs-save'));
    await waitFor(() =>
      expect(screen.getByTestId('plan-inputs-error')).toHaveTextContent(
        /Your answers changed on another device/,
      ),
    );
  });
});

describe('P-LevelUp (PRD §4.9)', () => {
  it('plays once per change: a second visit for the same assessment goes home', async () => {
    serve({ assessment: () => ROSE });
    await renderRouter(APP, { initialUrl: '/level-up' });
    expect(await screen.findByTestId('level-up-title')).toHaveTextContent(
      "You're now The Strategist",
    );
    await screen.unmount();
    resetMemoryCacheForTests();
    await renderRouter(APP, { initialUrl: '/level-up' });
    await waitFor(() => expect(screen).toHavePathname('/'));
    expect(screen.queryByTestId('level-up')).toBeNull();
  });

  it('never shows for a level-down', async () => {
    const down = apiAssessmentFor(PARITY, { previousIdentity: 'strategist' });
    serve({ assessment: () => down });
    await renderRouter(APP, { initialUrl: '/level-up' });
    await waitFor(() => expect(screen).toHavePathname('/'));
    expect(screen.queryByTestId('level-up')).toBeNull();
  });
});
