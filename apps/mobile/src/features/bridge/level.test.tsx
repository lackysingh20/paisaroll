import { screen, userEvent, waitFor, within } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';

import { createSecureTokenStore } from '@/core/api';
import { TransportError } from '@/core/api/errors';
import { platformFetch } from '@/core/api/platform-fetch';
import { PARITY } from '@/features/quiz/model/fixtures';
import { resetMemoryCacheForTests } from '@/features/spends/data/remote';

import { apiAssessmentFor } from './testing/api-assessment';

jest.mock('@/core/api/platform-fetch', () => ({ platformFetch: jest.fn() }));

const APP = './src/app';
const NOW = Date.UTC(2026, 11, 10, 6, 0);
const NO_QUIZ = { error: { code: 'quiz_not_taken', message: 'Find your money level first.' } };
/** What the API sends for the parity quiz. */
const ASSESSMENT = apiAssessmentFor(PARITY);

function serve(assessment: { status: number; body: unknown } | 'network') {
  (platformFetch as jest.Mock).mockImplementation(async (req: Request) => {
    const path = new URL(req.url).pathname;
    if (path === '/assessment') {
      if (assessment === 'network') throw new TransportError('network');
      return Response.json(assessment.body, { status: assessment.status });
    }
    return new Response(null, { status: 404 });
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

/** Every text and label on screen. */
function allWords() {
  const words: string[] = [];
  const walk = (node: ReturnType<typeof screen.getByTestId>) => {
    const p = node.props as { accessibilityLabel?: string; children?: unknown };
    if (p.accessibilityLabel) words.push(p.accessibilityLabel);
    if (typeof p.children === 'string') words.push(p.children);
    for (const c of node.children) if (typeof c !== 'string') walk(c);
  };
  walk(screen.getByTestId('level'));
  return words;
}

describe('P-Level (PRD §4.8)', () => {
  it('the bridge, identity, ladder, what’s stopping you, the milestone and the next steps', async () => {
    serve({ status: 200, body: ASSESSMENT });
    await renderRouter(APP, { initialUrl: '/level' });
    expect(await screen.findByTestId('level-identity')).toHaveTextContent('You are The Grinder');
    expect(screen.getByTestId('level-scene')).toHaveProp(
      'accessibilityLabel',
      'You are The Grinder. Next: emergency fund fifty thousand rupees, to reach The Strategist, in about 7 months',
    );
    expect(screen.getAllByTestId('plank-built')).toHaveLength(8);
    expect(screen.getAllByTestId('plank-next')).toHaveLength(1);
    expect(screen.getByText("What's stopping you")).toBeOnTheScreen();
    expect(screen.getByText('Unexpected expenses could undo your progress.')).toBeOnTheScreen();
    expect(
      screen.getByText('Next: emergency fund ₹50,000 → The Strategist · about 7 months'),
    ).toBeOnTheScreen();
    expect(screen.getByTestId('level-step-1')).toBeOnTheScreen();
    expect(screen.getByTestId('level-dis-1')).toBeOnTheScreen();
    // Plan §3 rule 1: no score, plank count or "of 20" anywhere.
    for (const w of allWords()) expect(w).not.toMatch(/\bof 20\b|\/\s?20\b|plank|score|points/i);
  });

  it('How we calculated this opens P-HowCalc (screens.md P-HowCalc entries)', async () => {
    serve({ status: 200, body: ASSESSMENT });
    await renderRouter(APP, { initialUrl: '/level' });
    await user().press(await screen.findByTestId('level-how'));
    const sheet = await screen.findByTestId('how-calc');
    expect(
      within(sheet).getByText(
        'Plans, levels and ₹ a day are estimates based on what you enter. Your real numbers may differ.',
      ),
    ).toBeOnTheScreen();
  });

  it('the emergency-fund step suggests the goal', async () => {
    serve({ status: 200, body: ASSESSMENT });
    await renderRouter(APP, { initialUrl: '/level' });
    await user().press(await screen.findByRole('button', { name: 'Start your emergency fund' }));
    await waitFor(() => expect(screen).toHavePathname('/goals/new'));
  });

  it('skip path: the no-quiz bridge, its obstacle and Find my money level', async () => {
    serve({ status: 404, body: NO_QUIZ });
    await renderRouter(APP, { initialUrl: '/level' });
    expect(await screen.findByText('Spends money without a clear monthly plan.')).toBeOnTheScreen();
    expect(screen.queryAllByTestId('plank-built')).toHaveLength(0);
    expect(screen.queryByTestId('level-identity')).toBeNull();
    await user().press(screen.getByRole('button', { name: 'Find my money level' }));
    await waitFor(() => expect(screen).toHavePathname('/quiz'));
  });

  it('can’t load: says so, and Try again loads it', async () => {
    serve('network');
    await renderRouter(APP, { initialUrl: '/level' });
    expect(
      await screen.findByText("We couldn't load your level. Please try again."),
    ).toBeOnTheScreen();
    serve({ status: 200, body: ASSESSMENT });
    await user().press(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByTestId('level-identity')).toBeOnTheScreen();
  });
});
