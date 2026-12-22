import { fireEvent, screen, userEvent, waitFor } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';

import { artIn } from '@/features/art/testing/art-in';
import { platformFetch } from '@/core/api/platform-fetch';
import { resetLaunchForTests } from '@/features/home/launch';
import { resetDraftStoreForTests, saveDraft } from '@/features/quiz/model/draft-store';
import { PARITY } from '@/features/quiz/model/fixtures';

import { clearIntroSeenForTests, hasSeenIntro, markIntroSeen } from './model/introSeen';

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

const header = (name: string) => screen.findByRole('header', { name });

beforeEach(() => {
  resetLaunchForTests();
  resetDraftStoreForTests();
  clearIntroSeenForTests();
});
afterEach(() => (platformFetch as jest.Mock).mockReset());

describe('launch while signed out', () => {
  it('first launch opens the intro', async () => {
    recordCounters();
    await renderRouter(APP, { initialUrl: '/' });
    await waitFor(() => expect(screen).toHavePathname('/intro'));
    expect(await header('Card 1 of 3. Salary aayi.')).toBeOnTheScreen();
  });

  it('after the intro, with no draft, opens P-Welcome', async () => {
    markIntroSeen();
    await renderRouter(APP, { initialUrl: '/' });
    await waitFor(() => expect(screen).toHavePathname('/welcome'));
    expect(await header('Your salary, planned. Every month.')).toBeOnTheScreen();
  });

  it('resumes an unfinished quiz where it left off', async () => {
    markIntroSeen();
    await saveDraft({ answers: PARITY, step: 3, finished: false });
    await renderRouter(APP, { initialUrl: '/' });
    await waitFor(() => expect(screen).toHavePathname('/quiz'));
    expect(await screen.findByTestId('quiz-step-3')).toBeOnTheScreen();
  });

  it('a finished quiz reopens on the reveal', async () => {
    markIntroSeen();
    await saveDraft({ answers: PARITY, step: 5, finished: true });
    await renderRouter(APP, { initialUrl: '/' });
    await waitFor(() => expect(screen).toHavePathname('/reveal'));
  });

  it('closing a resumed quiz goes to P-Welcome, not back into the quiz', async () => {
    markIntroSeen();
    await saveDraft({ answers: { age: { kind: 'years', years: 25 } }, step: 1, finished: false });
    await renderRouter(APP, { initialUrl: '/' });
    await screen.findByTestId('quiz-step-1');
    await userEvent.setup().press(screen.getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(screen).toHavePathname('/welcome'));
  });

  it('a flow opened directly leaves Home alone underneath', async () => {
    await renderRouter(APP, { initialUrl: '/quiz' });
    await screen.findByTestId('quiz-step-1');
    expect(screen).toHavePathname('/quiz');
  });
});

describe('P-Intro', () => {
  it('Next, Back and Skip move between the cards; Skip lands on the last card', async () => {
    recordCounters();
    const user = userEvent.setup();
    await renderRouter(APP, { initialUrl: '/intro' });
    await header('Card 1 of 3. Salary aayi.');
    expect(screen.queryByRole('button', { name: 'Back' })).not.toBeOnTheScreen();

    await user.press(screen.getByRole('button', { name: 'Next' }));
    expect(await header('Card 2 of 3. Salary gayi.')).toBeOnTheScreen();
    await user.press(screen.getByRole('button', { name: 'Back' }));
    expect(await header('Card 1 of 3. Salary aayi.')).toBeOnTheScreen();

    await user.press(screen.getByRole('button', { name: 'Skip' }));
    expect(await header("Card 3 of 3. Let's roll.")).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Skip' })).not.toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Next' })).not.toBeOnTheScreen();
  });

  it('swipe left goes forward, swipe right goes back, a tap on the right half goes forward', async () => {
    await renderRouter(APP, { initialUrl: '/intro' });
    await header('Card 1 of 3. Salary aayi.');
    const swipe = async (from: number, to: number) => {
      const card = screen.getByTestId(/^intro-card-/);
      await fireEvent(card, 'layout', { nativeEvent: { layout: { width: 360, height: 400 } } });
      await fireEvent(card, 'responderGrant', { nativeEvent: { pageX: from } });
      await fireEvent(card, 'responderRelease', { nativeEvent: { pageX: to, locationX: to } });
    };
    await swipe(300, 100);
    expect(await header('Card 2 of 3. Salary gayi.')).toBeOnTheScreen();
    await swipe(100, 300);
    expect(await header('Card 1 of 3. Salary aayi.')).toBeOnTheScreen();
    await swipe(300, 300);
    expect(await header('Card 2 of 3. Salary gayi.')).toBeOnTheScreen();
    await swipe(50, 50);
    expect(await header('Card 1 of 3. Salary aayi.')).toBeOnTheScreen();
  });

  it('"Find my money level" opens the quiz and marks the intro seen', async () => {
    const steps = recordCounters();
    const user = userEvent.setup();
    await renderRouter(APP, { initialUrl: '/intro' });
    await header('Card 1 of 3. Salary aayi.');
    await user.press(screen.getByRole('button', { name: 'Next' }));
    await user.press(screen.getByRole('button', { name: 'Next' }));
    await user.press(screen.getByRole('button', { name: 'Find my money level' }));

    await waitFor(() => expect(screen).toHavePathname('/quiz'));
    expect(hasSeenIntro()).toBe(true);
    await waitFor(() => expect(steps).toContain('quiz_started'));
    expect(steps.filter((s) => s === 'intro_viewed')).toHaveLength(3);
    expect(steps).toContain('intro_completed');
    expect(steps).not.toContain('quiz_skipped');
  });

  it('"Do it later" starts the skip path at the phone screen', async () => {
    const steps = recordCounters();
    const user = userEvent.setup();
    await renderRouter(APP, { initialUrl: '/intro' });
    await user.press(await screen.findByRole('button', { name: 'Skip' }));
    await user.press(screen.getByRole('button', { name: 'Do it later' }));
    await waitFor(() => expect(screen).toHavePathname('/phone'));
    await waitFor(() =>
      expect(steps).toEqual(expect.arrayContaining(['intro_completed', 'quiz_skipped'])),
    );
    expect(hasSeenIntro()).toBe(true);
  });

  it('"I already have an account" goes to the phone screen without counting a skip', async () => {
    const steps = recordCounters();
    const user = userEvent.setup();
    await renderRouter(APP, { initialUrl: '/intro' });
    await user.press(await screen.findByRole('button', { name: 'Skip' }));
    await user.press(screen.getByRole('button', { name: 'I already have an account' }));
    await waitFor(() => expect(screen).toHavePathname('/phone'));
    await waitFor(() => expect(steps).toContain('intro_completed'));
    expect(steps).not.toContain('quiz_skipped');
  });
});

describe('P-Welcome', () => {
  beforeEach(() => markIntroSeen());

  it.each([
    ['Find my money level', '/quiz'],
    ['I already have an account', '/phone'],
    ['Do it later', '/phone'],
  ])('"%s" goes to %s', async (label, path) => {
    const steps = recordCounters();
    await renderRouter(APP, { initialUrl: '/welcome' });
    await userEvent.setup().press(await screen.findByRole('button', { name: label }));
    await waitFor(() => expect(screen).toHavePathname(path));
    if (label === 'Do it later') await waitFor(() => expect(steps).toContain('quiz_skipped'));
    else expect(steps).not.toContain('quiz_skipped');
  });
});

it('P-Welcome shows the town, as decoration', async () => {
  await renderRouter(APP, { initialUrl: '/welcome' });
  const welcome = await screen.findByTestId('welcome');
  await waitFor(() => expect(artIn(welcome)).toEqual(['welcome-town']));
  expect(screen.queryByTestId('art')).toBeNull();
});
