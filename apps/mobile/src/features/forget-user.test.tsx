/**
 * What the phone keeps after a session ends (offline-sync.md §12; retention.md §10). The next person
 * to use this phone must not see the last one's answers or figures: P-Quiz opens without signing in,
 * and the copies behind P-You, Insights and past months are shown before the server answers.
 */
import { act, screen, userEvent, waitFor } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';

import { createSecureTokenStore } from '@/core/api';
import { platformFetch } from '@/core/api/platform-fetch';
import { loadDraft, resetDraftStoreForTests, saveDraft } from '@/features/quiz/model/draft-store';
import { PARITY } from '@/features/quiz/model/fixtures';
import { memoryCache, resetMemoryCacheForTests } from '@/features/spends/data/remote';
import {
  createMemoryOutbox,
  resetEntriesOutboxForTests,
} from '@/features/spends/testing/memory-outbox';

jest.mock('@/core/api/platform-fetch', () => ({ platformFetch: jest.fn() }));
jest.mock('@/core/outbox/OutboxProvider', () =>
  jest
    .requireActual<typeof import('@/features/spends/testing/memory-outbox')>(
      '@/features/spends/testing/memory-outbox',
    )
    .mockOutboxProvider(),
);

const APP = './src/app';
const NOW = Date.UTC(2026, 11, 20, 6, 30);
const USER = '0193a1b2-7c1a-7b3e-9f00-2a5b6c7d8e9f';
const ME = {
  id: USER,
  phoneMasked: '+91 ••••• ••210',
  name: 'Priya Sharma',
  email: null,
  referralCode: 'AB12CD34',
  createdAt: '2026-12-01T10:00:00+05:30',
  onboarding: { quizCompleted: true, trackerSetUp: true },
};
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const REVOKED = () =>
  json(401, { error: { code: 'session_revoked', message: 'Please sign in again.' } });

type Answer = () => Response | Promise<Response>;
let routes: Record<string, Answer>;

beforeEach(async () => {
  jest.useFakeTimers({ now: NOW, advanceTimers: true });
  resetEntriesOutboxForTests(createMemoryOutbox({ now: () => Date.now() }));
  resetMemoryCacheForTests();
  resetDraftStoreForTests();
  routes = {
    'GET /me': () => json(200, ME),
    'POST /auth/logout': () => new Response(null, { status: 204 }),
  };
  (platformFetch as jest.Mock).mockImplementation(async (req: Request) => {
    const path = new URL(req.url).pathname;
    // As the api does: nothing personal without a token.
    if (path === '/me' && !req.headers.get('Authorization')) return REVOKED();
    const answer = routes[`${req.method} ${path}`];
    return answer ? answer() : new Response(null, { status: 404 });
  });
  await createSecureTokenStore().save({
    accessToken: 'a',
    accessExpiresAt: NOW + 3_600_000,
    refreshToken: 'r',
    userId: USER,
  });
});

afterEach(async () => {
  jest.useRealTimers();
  (platformFetch as jest.Mock).mockReset();
  await createSecureTokenStore().clear();
  resetMemoryCacheForTests();
});

const user = () => userEvent.setup({ advanceTimers: jest.advanceTimersByTime });

async function logOut() {
  const u = user();
  await u.press(await screen.findByTestId('you-log-out'));
  await u.press(await screen.findByTestId('you-log-out-confirm'));
  await waitFor(async () => expect(await createSecureTokenStore().load()).toBeNull());
}

const DRAFT = { answers: PARITY, step: 1, finished: false } as const;

it('a quiz started before sign-up stays on the phone (PRD §4.3 rule 8)', async () => {
  await createSecureTokenStore().clear();
  await saveDraft(DRAFT);
  await renderRouter(APP, { initialUrl: '/quiz' });
  await waitFor(() => expect(screen.getByTestId('quiz-salary-box')).toHaveDisplayValue('50,000'));
  expect(await loadDraft(NOW)).not.toBeNull();
});

describe('when a signed-in session ends', () => {
  it('Log out clears the quiz answers and the copies of server data', async () => {
    await saveDraft(DRAFT);
    await renderRouter(APP, { initialUrl: '/you' });
    expect(await screen.findByText('Priya Sharma')).toBeOnTheScreen();
    expect(memoryCache('you.me').read()).toEqual(ME);
    await logOut();
    await waitFor(async () => expect(await loadDraft(NOW)).toBeNull());
    expect(memoryCache('you.me').read()).toBeUndefined();
  });

  it('an answer still on its way at Log out is not kept', async () => {
    let answerLate!: (r: Response) => void;
    routes['GET /me'] = () => new Promise<Response>((resolve) => (answerLate = resolve));
    await renderRouter(APP, { initialUrl: '/you' });
    await waitFor(() => expect(answerLate).toBeDefined());
    await logOut();
    answerLate(json(200, ME));
    await act(() => jest.advanceTimersByTimeAsync(100));
    expect(memoryCache('you.me').read()).toBeUndefined();
  });

  it('a session ended by the server clears the quiz answers too', async () => {
    await saveDraft(DRAFT);
    routes = { 'GET /me': REVOKED, 'POST /auth/refresh': REVOKED };
    const router = await renderRouter(APP, { initialUrl: '/you' });
    await waitFor(async () => expect(await createSecureTokenStore().load()).toBeNull());
    await waitFor(() => expect(router).not.toHavePathname('/you'));
    await waitFor(async () => expect(await loadDraft(NOW)).toBeNull());
  });
});
