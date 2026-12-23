import { screen, userEvent, waitFor, within } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';

import { createSecureTokenStore } from '@/core/api';
import { platformFetch } from '@/core/api/platform-fetch';
import { toEngineAnswers } from '@/features/quiz/model/answers';
import { PARITY } from '@/features/quiz/model/fixtures';
import { resetMemoryCacheForTests } from '@/features/spends/data/remote';

import { apiAssessmentFor } from './testing/api-assessment';
import { allWords, FORBIDDEN } from './testing/words';

jest.mock('@/core/api/platform-fetch', () => ({ platformFetch: jest.fn() }));

const APP = './src/app';
const NOW = Date.UTC(2026, 11, 10, 6, 0);
const NO_QUIZ = { error: { code: 'quiz_not_taken', message: 'Find your money level first.' } };
const NOT_SET_UP = { error: { code: 'tracker_not_set_up', message: 'Set up your tracker first.' } };
const ASSESSMENT = apiAssessmentFor(PARITY);
const PROFILE = {
  version: 1,
  answers: toEngineAnswers(PARITY)!,
  updatedAt: new Date(NOW).toISOString(),
};

/** This cycle's plan as the API sends it: ₹2,500 of Roll added on top of ₹1,000 carried in. */
function monthlyPlan(over: { roll?: object; planned?: object; status?: string } = {}) {
  return {
    cycle: { start: '2026-12-01', end: '2026-12-31' },
    status: over.status ?? 'open',
    provisional: false,
    assessmentId: '0193a1b2-7c1a-7b3e-9f00-000000000001',
    planned: { ...ASSESSMENT.plan, ...over.planned },
    roll: {
      openingPaise: 100_000,
      contributionPaise: 250_000,
      spentPaise: 50_000,
      closingPaise: null,
      excessPaise: 0,
      ...over.roll,
    },
    emergency: { openingPaise: 0, contributionPaise: 750_000 },
  };
}

type Reply = { status: number; body: unknown };
function serve(routes: { assessment?: Reply; plan?: Reply; profile?: Reply }) {
  (platformFetch as jest.Mock).mockImplementation(async (req: Request) => {
    const path = new URL(req.url).pathname;
    const reply =
      path === '/assessment'
        ? (routes.assessment ?? { status: 200, body: ASSESSMENT })
        : path === '/plan/current'
          ? (routes.plan ?? { status: 200, body: monthlyPlan() })
          : path === '/profile/financial'
            ? (routes.profile ?? { status: 200, body: PROFILE })
            : null;
    return reply
      ? Response.json(reply.body, { status: reply.status })
      : new Response(null, { status: 404 });
  });
}

const user = () => userEvent.setup({ advanceTimers: jest.advanceTimersByTime });

beforeEach(async () => {
  jest.useFakeTimers({ now: NOW, advanceTimers: true });
  resetMemoryCacheForTests();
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

describe('P-Plan (PRD §4.6)', () => {
  it('the header, cycle, five bars, the Monthly Roll card and DIS-1/DIS-2', async () => {
    serve({});
    await renderRouter(APP, { initialUrl: '/plan' });
    expect(await screen.findByTestId('plan-roll-card')).toBeOnTheScreen();
    expect(screen.getByText('Your monthly plan')).toBeOnTheScreen();
    expect(screen.getByTestId('plan-cycle')).toHaveTextContent('This cycle: 1–31 Dec');
    expect(screen.getByTestId('plan-essentials')).toHaveProp(
      'accessibilityLabel',
      'Essentials, twenty-three thousand five hundred rupees a month',
    );
    for (const key of ['emergency', 'lifestyle', 'roll', 'investment'])
      expect(screen.getByTestId(`plan-${key}`)).toBeOnTheScreen();

    // Roll: ₹1,000 + ₹2,500 − ₹500 = ₹3,000 left (engine closeRoll), read as words.
    // PL2: At the start and Added are one tap down (owner approval, 2026-12-23).
    await user().press(screen.getByTestId('plan-roll-toggle'));
    expect(screen.getByTestId('plan-roll-opening')).toHaveProp(
      'accessibilityLabel',
      'At the start, one thousand rupees',
    );
    expect(screen.getByTestId('plan-roll-added')).toHaveProp(
      'accessibilityLabel',
      'Added this month, two thousand five hundred rupees',
    );
    expect(screen.getByTestId('plan-roll-used')).toHaveProp(
      'accessibilityLabel',
      'Used, five hundred rupees',
    );
    expect(screen.getByTestId('plan-roll-left')).toHaveProp(
      'accessibilityLabel',
      'Left now, three thousand rupees',
    );
    expect(
      screen.getByText(
        'Roll is for unplanned lifestyle spends this month. Unused Roll carries forward.',
      ),
    ).toBeOnTheScreen();
    expect(screen.queryByTestId('plan-roll-full')).toBeNull();
    expect(screen.queryByTestId('plan-deficit')).toBeNull();
    expect(screen.queryByTestId('plan-provisional')).toBeNull();
    expect(screen.getByTestId('plan-dis-1')).toBeOnTheScreen();
    expect(screen.getByTestId('plan-dis-2')).toBeOnTheScreen();
    for (const w of allWords('plan')) expect(w).not.toMatch(FORBIDDEN);

    await user().press(screen.getByText('Update your plan'));
    await waitFor(() => expect(screen).toHavePathname('/plan/inputs'));
  });

  it('the Roll as a bar: used and left printed, the other two one tap down (interaction-pass PL2)', async () => {
    serve({});
    await renderRouter(APP, { initialUrl: '/plan' });
    const card = await screen.findByTestId('plan-roll-card');
    // ₹500 used of ₹3,500 (₹1,000 at the start + ₹2,500 added).
    expect(within(card).getByTestId('plan-roll-fill')).toHaveStyle({
      width: `${(500 / 3500) * 100}%`,
    });
    expect(within(card).getByText('₹500 used')).toBeOnTheScreen();
    expect(within(card).getByText('₹3,000 left')).toBeOnTheScreen();
    expect(within(card).getByText(/Unused Roll carries forward\./)).toBeOnTheScreen();
    expect(within(card).queryByTestId('plan-roll-opening')).toBeNull();
    expect(within(card).queryByTestId('plan-roll-added')).toBeNull();
    // Screen readers hear all four on the closed card.
    const toggle = within(card).getByTestId('plan-roll-toggle');
    expect(toggle).toHaveAccessibleName(
      'Monthly Roll. At the start, one thousand rupees. Added this month, two thousand five hundred rupees. Used, five hundred rupees. Left now, three thousand rupees',
    );
    expect(toggle).toBeCollapsed();
    await user().press(toggle);
    expect(toggle).toBeExpanded();
    expect(within(card).getByTestId('plan-roll-opening')).toBeOnTheScreen();
    expect(within(card).getByTestId('plan-roll-added')).toBeOnTheScreen();
  });

  it('a closed cycle shows what carried forward; a full Roll says the share goes to investing', async () => {
    serve({
      plan: {
        status: 200,
        body: monthlyPlan({
          status: 'closed',
          roll: { openingPaise: 4_900_000, contributionPaise: 100_000, closingPaise: 4_950_000 },
        }),
      },
    });
    await renderRouter(APP, { initialUrl: '/plan' });
    expect(await screen.findByTestId('plan-roll-left')).toHaveProp(
      'accessibilityLabel',
      'Carried forward, forty-nine thousand five hundred rupees',
    );
    expect(screen.getByTestId('plan-roll-full')).toHaveTextContent(
      "Your Roll is full, so this month's share goes to investing.",
    );
  });

  it('a provisional plan: the chip opens P-PlanInputs at the unknown answer (J3 step 5)', async () => {
    serve({ plan: { status: 200, body: { ...monthlyPlan(), provisional: true } } });
    const router = await renderRouter(APP, { initialUrl: '/plan' });
    await user().press(await screen.findByRole('button', { name: 'Provisional' }));
    await waitFor(() => expect(router).toHavePathname('/plan/inputs'));
    expect(router).toHaveSearchParams({ open: 'unknown' });
  });

  it('How we calculated this opens P-HowCalc (screens.md P-HowCalc entries)', async () => {
    serve({});
    await renderRouter(APP, { initialUrl: '/plan' });
    await user().press(await screen.findByTestId('plan-how'));
    const sheet = await screen.findByTestId('how-calc');
    expect(within(sheet).getByRole('header', { name: 'How we calculated this' })).toBeOnTheScreen();
    await user().press(within(sheet).getByTestId('how-calc-close'));
    await waitFor(() => expect(screen.queryByTestId('how-calc')).toBeNull());
  });

  it('the deficit banner when fixed costs are more than the salary', async () => {
    serve({ plan: { status: 200, body: monthlyPlan({ planned: { deficitPaise: 300_000 } }) } });
    await renderRouter(APP, { initialUrl: '/plan' });
    expect(await screen.findByTestId('plan-deficit')).toHaveTextContent(
      'Your fixed costs are more than your salary. Update your plan if something changed.',
    );
  });

  it('Essentials opens the quiz buckets; Investing opens DIS-3', async () => {
    serve({});
    await renderRouter(APP, { initialUrl: '/plan' });
    await user().press(await screen.findByTestId('plan-essentials'));
    const sheet = await screen.findByTestId('plan-essentials-sheet');
    expect(within(sheet).getByTestId('plan-bucket-homeBills')).toHaveProp(
      'accessibilityLabel',
      'Home & bills, fifteen thousand rupees',
    );
    expect(within(sheet).getByTestId('plan-bucket-dailyNeeds')).toBeOnTheScreen();
    expect(within(sheet).getByTestId('plan-bucket-family')).toBeOnTheScreen();
    expect(within(sheet).getByTestId('plan-bucket-emis')).toHaveProp(
      'accessibilityLabel',
      'Loans & EMIs, zero rupees',
    );
    await user().press(within(sheet).getByText('Close'));
    await waitFor(() => expect(screen.queryByTestId('plan-essentials-sheet')).toBeNull());

    await user().press(screen.getByTestId('plan-investment'));
    const dis3 = await screen.findByTestId('plan-investing-sheet');
    expect(
      within(dis3).getByText(
        "This is how much you could afford to put away each month. We don't suggest any particular fund, stock or product.",
      ),
    ).toBeOnTheScreen();
  });

  it('before tracker setup: the assessment plan and a setup prompt instead of the Roll', async () => {
    serve({ plan: { status: 404, body: NOT_SET_UP } });
    await renderRouter(APP, { initialUrl: '/plan' });
    expect(await screen.findByTestId('plan-no-tracker')).toBeOnTheScreen();
    expect(screen.getByTestId('plan-essentials')).toBeOnTheScreen();
    expect(screen.queryByTestId('plan-roll-card')).toBeNull();
  });

  it('skip path: Find your money level to see your plan', async () => {
    serve({ assessment: { status: 404, body: NO_QUIZ } });
    await renderRouter(APP, { initialUrl: '/plan' });
    expect(await screen.findByText('Find your money level to see your plan')).toBeOnTheScreen();
    expect(screen.queryByTestId('plan-essentials')).toBeNull();
    await user().press(screen.getByText('Find my money level'));
    await waitFor(() => expect(screen).toHavePathname('/quiz'));
  });

  it('Update your plan has a test ID for the J15 and J7 flows (ADR 0900)', async () => {
    serve({});
    await renderRouter(APP, { initialUrl: '/plan' });
    await user().press(await screen.findByTestId('plan-update'));
    await waitFor(() => expect(screen).toHavePathname('/plan/inputs'));
  });
});
