import { haptic } from '@paisaroll/ui';
import { screen, userEvent, waitFor, within } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';

import { platformFetch } from '@/core/api/platform-fetch';
import { artIn } from '@/features/art/testing/art-in';
import type { QuizDraftAnswers } from '@/features/quiz/model/answers';
import { loadDraft, resetDraftStoreForTests, saveDraft } from '@/features/quiz/model/draft-store';
import { PARITY } from '@/features/quiz/model/fixtures';

jest.mock('@/core/api/platform-fetch', () => ({ platformFetch: jest.fn() }));
jest.mock('@paisaroll/ui', () => ({ ...jest.requireActual('@paisaroll/ui'), haptic: jest.fn() }));

const APP = './src/app';
const NOT_SURE = { kind: 'unknown' as const };
const amount = (inr: number) => ({ kind: 'amount' as const, paise: inr * 100 });

function recordCounters() {
  const steps: string[] = [];
  (platformFetch as jest.Mock).mockImplementation(async (req: Request) => {
    if (new URL(req.url).pathname === '/metrics/funnel') {
      steps.push(((await req.json()) as { step: string }).step);
    }
    return new Response(null, { status: 204 });
  });
  return steps;
}

async function openReveal(answers: QuizDraftAnswers, fresh = false) {
  await saveDraft({ answers, step: 5, finished: true });
  await renderRouter(APP, { initialUrl: fresh ? '/reveal?fresh=1' : '/reveal' });
}

const identity = (name: string, timeout?: number) =>
  screen.findByRole('header', { name: `You are ${name}` }, { timeout });

interface JsonNode {
  props: Record<string, unknown>;
  children: (JsonNode | string)[] | null;
}

/** Every visible string and accessibility label in the tree. */
function allWords(): string[] {
  const out: string[] = [];
  const walk = (node: JsonNode | string | null) => {
    if (node === null) return;
    if (typeof node === 'string') {
      out.push(node);
      return;
    }
    const label = node.props.accessibilityLabel as unknown;
    if (typeof label === 'string') out.push(label);
    node.children?.forEach(walk);
  };
  const json = screen.toJSON() as JsonNode | JsonNode[] | null;
  (Array.isArray(json) ? json : [json]).forEach(walk);
  return out;
}

beforeEach(() => {
  resetDraftStoreForTests();
  (haptic as jest.Mock).mockClear();
});
afterEach(() => (platformFetch as jest.Mock).mockReset());

describe('P-Reveal', () => {
  it('fresh: staged checks, then The Grinder within 2 s, with exactly one success haptic', async () => {
    const steps = recordCounters();
    await openReveal(PARITY, true);
    expect(screen.getByTestId('reveal-checklist')).toBeOnTheScreen();
    expect(haptic).not.toHaveBeenCalled();

    expect(await identity('The Grinder', 2000)).toBeOnTheScreen();
    expect(haptic).toHaveBeenCalledTimes(1);
    expect(haptic).toHaveBeenCalledWith('celebrate');
    await waitFor(() => expect(steps).toEqual(['reveal_viewed']));
  });

  it('Skip jumps straight to the identity; still one haptic', async () => {
    recordCounters();
    await openReveal(PARITY, true);
    await userEvent.setup().press(screen.getByRole('button', { name: 'Skip' }));
    expect(await identity('The Grinder')).toBeOnTheScreen();
    expect(haptic).toHaveBeenCalledTimes(1);
  });

  it('shows the plan §11 parity result in the fixed order', async () => {
    recordCounters();
    await openReveal(PARITY);
    await identity('The Grinder');
    expect(screen.getByText('Building your financial foundation.')).toBeOnTheScreen();
    expect(
      screen.getByLabelText(/^Money levels: The Rookie, The Grinder, you're here, The Strategist/),
    ).toBeOnTheScreen();
    expect(screen.getByTestId('reveal-reason')).toHaveTextContent(
      "Your emergency fund is below one month's salary.",
    );
    expect(within(screen.getByTestId('plan-essentials')).getByText('₹23,500')).toBeOnTheScreen();
    expect(within(screen.getByTestId('plan-emergency')).getByText('₹7,500')).toBeOnTheScreen();
    expect(within(screen.getByTestId('plan-lifestyle')).getByText('₹5,000')).toBeOnTheScreen();
    expect(within(screen.getByTestId('plan-roll')).getByText('₹2,500')).toBeOnTheScreen();
    expect(within(screen.getByTestId('plan-investment')).getByText('₹11,500')).toBeOnTheScreen();
    expect(
      screen.getByLabelText('Emergency, seven thousand five hundred rupees a month'),
    ).toBeOnTheScreen();
    expect(screen.getByText('Unexpected expenses could undo your progress.')).toBeOnTheScreen();
    expect(
      within(screen.getByTestId('reveal-step-1')).getByText('Build your emergency fund'),
    ).toBeOnTheScreen();
    expect(
      screen.getByText('Next: emergency fund ₹50,000 → The Strategist · about 7 months'),
    ).toBeOnTheScreen();
    expect(screen.getByTestId('dis-1')).toHaveTextContent(/not a bank, NBFC or SEBI-registered/);
    expect(screen.queryByTestId('reveal-provisional')).not.toBeOnTheScreen();
  });

  it('reopened (not fresh): no checks and no haptic', async () => {
    recordCounters();
    await openReveal(PARITY);
    expect(await identity('The Grinder')).toBeOnTheScreen();
    expect(screen.queryByTestId('reveal-checklist')).not.toBeOnTheScreen();
    expect(haptic).not.toHaveBeenCalled();
  });

  it('"Not sure" emergency fund: provisional chip, DIS-5 and a confirm step (PRD §4.13 AC3)', async () => {
    recordCounters();
    await openReveal({ ...PARITY, emergencyFund: NOT_SURE });
    await screen.findByTestId('reveal-identity');
    expect(screen.getByTestId('reveal-provisional')).toHaveTextContent('Provisional');
    expect(screen.getByText(/this result is provisional/)).toBeOnTheScreen();
    expect(screen.getByText('Confirm your emergency fund')).toBeOnTheScreen();
  });

  it('unknown salary: no plan bars, never ₹0 bars', async () => {
    recordCounters();
    await openReveal({ ...PARITY, salary: NOT_SURE });
    await screen.findByTestId('reveal-identity');
    expect(screen.getByTestId('plan-no-salary')).toHaveTextContent(
      'Add your monthly in-hand salary to see your plan.',
    );
    expect(screen.queryByTestId('plan-emergency')).not.toBeOnTheScreen();
  });

  it('"Save my plan" counts the tap and opens the phone screen', async () => {
    const steps = recordCounters();
    await openReveal(PARITY);
    await userEvent.setup().press(await screen.findByRole('button', { name: 'Save my plan' }));
    await waitFor(() => expect(screen).toHavePathname('/phone'));
    await waitFor(() => expect(steps).toContain('reveal_cta_tapped_save_plan'));
  });

  it('"Change my numbers" reopens step 1 with the answers kept', async () => {
    recordCounters();
    await openReveal(PARITY);
    await userEvent.setup().press(await screen.findByRole('button', { name: 'Change my numbers' }));
    expect(await screen.findByTestId('quiz-step-1')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Next' })).toBeEnabled();
    expect((await loadDraft())?.finished).toBe(false);
  });

  it('"Start again" asks first; confirming clears the draft and starts the quiz empty', async () => {
    recordCounters();
    const user = userEvent.setup();
    await openReveal(PARITY);
    await user.press(await screen.findByRole('button', { name: 'Start again' }));
    expect(await screen.findByRole('header', { name: 'Start again?' })).toBeOnTheScreen();
    await user.press(screen.getByRole('button', { name: 'Keep my answers' }));
    await waitFor(() => expect(screen.queryByTestId('start-again-sheet')).not.toBeOnTheScreen());
    expect(await loadDraft()).not.toBeNull();

    await user.press(screen.getByRole('button', { name: 'Start again' }));
    await user.press(await screen.findByTestId('start-again-confirm'));
    expect(await screen.findByTestId('quiz-step-1')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Next' })).toBeDisabled();
  });

  it('"How we calculated this" opens the words-only sheet with DIS-2 and DIS-3', async () => {
    recordCounters();
    const user = userEvent.setup();
    await openReveal(PARITY);
    await user.press(await screen.findByRole('button', { name: 'How we calculated this' }));
    const sheet = await screen.findByTestId('how-calc');
    expect(
      within(sheet).getByText(/We don't suggest any particular fund, stock or product/),
    ).toBeOnTheScreen();
    expect(within(sheet).getAllByText(/estimates based on what you enter/).length).toBeGreaterThan(
      0,
    );
    await user.press(within(sheet).getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(screen.queryByTestId('how-calc')).not.toBeOnTheScreen());
  });

  it('with no saved answers, offers the quiz instead of a result', async () => {
    recordCounters();
    await renderRouter(APP, { initialUrl: '/reveal' });
    expect(
      await screen.findByRole('header', { name: 'Your answers are no longer on this phone' }),
    ).toBeOnTheScreen();
    await userEvent.setup().press(screen.getByRole('button', { name: 'Find my money level' }));
    expect(await screen.findByTestId('quiz-step-1')).toBeOnTheScreen();
  });

  it.each<[string, QuizDraftAnswers]>([
    ['parity', PARITY],
    ['provisional', { ...PARITY, emergencyFund: NOT_SURE, term: 'unknown' }],
    [
      'deficit',
      { ...PARITY, salary: amount(30_000), homeBills: amount(25_000), dailyNeeds: amount(10_000) },
    ],
    ['other city', { ...PARITY, city: { kind: 'other' } }],
  ])('never shows a score, rank, level number or count (%s)', async (_, answers) => {
    recordCounters();
    await openReveal(answers);
    await screen.findByTestId('reveal-identity');
    await userEvent.setup().press(screen.getByRole('button', { name: 'How we calculated this' }));
    await screen.findByTestId('how-calc');
    const words = allWords().join('\n');
    expect(words).not.toMatch(/score|points?\b|rank|plank|weight|threshold/i);
    expect(words).not.toMatch(/\blevel\s*\d/i);
    expect(words).not.toMatch(/\b\d+\s*(\/|out of)\s*\d+\b/);
    expect(words).not.toMatch(/\b\d+\s+of\s+\d+\b/);
  });
});

it('shows the identity’s own art under the heading, once the checks are done', async () => {
  recordCounters();
  await openReveal(PARITY, true);
  // The tabs stay mounted behind this screen, with art of their own.
  expect(artIn()).not.toContain('brick');
  await identity('The Grinder', 2000);
  await waitFor(() => expect(artIn(screen.getByTestId('reveal'))).toEqual(['brick']));
});
