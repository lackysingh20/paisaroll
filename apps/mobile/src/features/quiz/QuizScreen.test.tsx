import { screen, userEvent, waitFor, within } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';

import { platformFetch } from '@/core/api/platform-fetch';

import { loadDraft, resetDraftStoreForTests, saveDraft } from './model/draft-store';
import { PARITY } from './model/fixtures';

jest.mock('@/core/api/platform-fetch', () => ({ platformFetch: jest.fn() }));

const APP = './src/app';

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

type User = ReturnType<typeof userEvent.setup>;

async function fillStep1(user: User, age = '25') {
  await user.type(await screen.findByTestId('quiz-age'), age);
  await user.press(screen.getByText('Mumbai'));
  await user.type(screen.getByTestId('quiz-salary-box'), '125000');
}

beforeEach(() => resetDraftStoreForTests());
afterEach(() => (platformFetch as jest.Mock).mockReset());

describe('P-Quiz', () => {
  it('starts empty with Next disabled and says why (PRD §4.13 AC1)', async () => {
    const steps = recordCounters();
    await renderRouter(APP, { initialUrl: '/quiz' });
    expect(await screen.findByRole('header', { name: /^Step 1 of 5\./ })).toBeOnTheScreen();
    expect(screen.getByTestId('quiz-age')).toHaveDisplayValue('');
    expect(screen.getByTestId('quiz-salary-box')).toHaveDisplayValue('');
    expect(screen.getByRole('button', { name: 'Next' })).toBeDisabled();
    expect(screen.getByTestId('quiz-next-reason')).toBeOnTheScreen();
    await waitFor(() => expect(steps).toEqual(['quiz_started']));
  });

  it('formats a typed salary as ₹1,25,000 and enables Next (PRD §4.13 AC2)', async () => {
    recordCounters();
    const user = userEvent.setup();
    await renderRouter(APP, { initialUrl: '/quiz' });
    await fillStep1(user);
    expect(screen.getByTestId('quiz-salary-box')).toHaveDisplayValue('1,25,000');
    expect(screen.getByRole('button', { name: 'Next' })).toBeEnabled();
    expect(screen.queryByTestId('quiz-next-reason')).not.toBeOnTheScreen();
  });

  it('"Not sure" counts as an answer and is stored as unknown, never ₹0', async () => {
    recordCounters();
    const user = userEvent.setup();
    await renderRouter(APP, { initialUrl: '/quiz' });
    await user.type(await screen.findByTestId('quiz-age'), '30');
    await user.press(screen.getByText('Pune'));
    await user.press(within(screen.getByTestId('quiz-salary')).getByText('Not sure'));
    expect(screen.getByRole('button', { name: 'Next' })).toBeEnabled();
    await waitFor(async () =>
      expect((await loadDraft())?.answers.salary).toEqual({ kind: 'unknown' }),
    );
  });

  it('Back keeps the answers', async () => {
    recordCounters();
    const user = userEvent.setup();
    await renderRouter(APP, { initialUrl: '/quiz' });
    await fillStep1(user);
    await user.press(screen.getByRole('button', { name: 'Next' }));
    expect(await screen.findByTestId('quiz-step-2')).toBeOnTheScreen();
    await user.press(screen.getByRole('button', { name: 'Back' }));
    expect(await screen.findByTestId('quiz-step-1')).toBeOnTheScreen();
    expect(screen.getByTestId('quiz-age')).toHaveDisplayValue('25');
    expect(screen.getByTestId('quiz-salary-box')).toHaveDisplayValue('1,25,000');
  });

  it('under 18: the block message, the draft cleared, no way on (PRD §4.13 AC6)', async () => {
    const steps = recordCounters();
    const user = userEvent.setup();
    await renderRouter(APP, { initialUrl: '/quiz' });
    await fillStep1(user, '17');
    await user.press(screen.getByRole('button', { name: 'Next' }));
    expect(
      await screen.findByRole('header', { name: 'PaisaRoll is for people 18 and over.' }),
    ).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Next' })).not.toBeOnTheScreen();
    expect(await loadDraft()).toBeNull();
    await waitFor(() => expect(steps).toContain('quiz_blocked_under_18'));
  });

  it('resumes a saved draft at its step without counting a new start', async () => {
    const steps = recordCounters();
    await saveDraft({ answers: PARITY, step: 3, finished: false });
    await renderRouter(APP, { initialUrl: '/quiz' });
    expect(await screen.findByTestId('quiz-step-3')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Next' })).toBeEnabled();
    expect(steps).not.toContain('quiz_started');
  });

  it('"Do it later" keeps the answers and opens the phone screen (skip path)', async () => {
    const steps = recordCounters();
    await saveDraft({ answers: PARITY, step: 2, finished: false });
    await renderRouter(APP, { initialUrl: '/quiz' });
    await userEvent.setup().press(await screen.findByRole('button', { name: 'Do it later' }));
    await waitFor(() => expect(screen).toHavePathname('/phone'));
    await waitFor(() => expect(steps).toContain('quiz_skipped'));
    expect((await loadDraft())?.answers).toEqual(PARITY);
  });

  it('the last step opens the fresh reveal and marks the draft finished', async () => {
    const steps = recordCounters();
    await saveDraft({ answers: PARITY, step: 5, finished: false });
    await renderRouter(APP, { initialUrl: '/quiz' });
    await userEvent
      .setup()
      .press(await screen.findByRole('button', { name: 'See my money identity' }));
    expect(await screen.findByTestId('reveal-checklist')).toBeOnTheScreen();
    expect(screen).toHavePathname('/reveal');
    await waitFor(async () => expect((await loadDraft())?.finished).toBe(true));
    expect(steps).toEqual(expect.arrayContaining(['quiz_step_completed_5', 'quiz_completed']));
  });
});
