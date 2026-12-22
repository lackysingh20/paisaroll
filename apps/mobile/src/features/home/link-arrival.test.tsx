/**
 * A link that arrives while Home is showing "Since your last visit" and recording its one-time moments
 * (iOS nightly 50833591918, J15 plan inputs: `paisaroll://plan` left the app on Home).
 */
import { act, screen, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';
import { renderRouter } from 'expo-router/testing-library';
import { createMMKV } from 'react-native-mmkv';

import { createSecureTokenStore } from '@/core/api';
import { platformFetch } from '@/core/api/platform-fetch';
import { clearDraft, saveDraft } from '@/features/quiz/model/draft-store';
import { PARITY } from '@/features/quiz/model/fixtures';
import { resetMemoryCacheForTests } from '@/features/spends/data/remote';
import {
  createMemoryOutbox,
  resetEntriesOutboxForTests,
} from '@/features/spends/testing/memory-outbox';

import { markPromptDue } from './model/prompts';
import { saveVisit } from './model/what-changed';

jest.mock('@/core/api/platform-fetch', () => ({ platformFetch: jest.fn() }));
jest.mock('@/core/outbox/OutboxProvider', () =>
  jest
    .requireActual<typeof import('@/features/spends/testing/memory-outbox')>(
      '@/features/spends/testing/memory-outbox',
    )
    .mockOutboxProvider(),
);

const APP = './src/app';
const USER = '0193a1b2-7c1a-7b3e-9f00-2a5b6c7d8e9f';
/** 10 Dec 2026, 11:30 am IST. */
const NOW = Date.UTC(2026, 11, 10, 6, 0);

/** Answers held until the test lets them go, by `METHOD /path`. */
let held: Map<string, () => void>;

type LinkListener = (event: { url: string }) => void;
const listeners = new Set<LinkListener>();
// The testing library stubs expo-linking's listener with a no-op, so links would go nowhere. Expo
// Router reads the function once, so it's replaced before the first render, on the mock itself.
jest.requireMock<{ addEventListener: unknown }>('expo-linking').addEventListener = (
  _type: 'url',
  listener: LinkListener,
) => {
  listeners.add(listener);
  return { remove: () => void listeners.delete(listener) };
};

const BODIES: Record<string, unknown> = {
  'GET /profile/financial': {
    version: 4,
    answers: { salary: { status: 'known', value: 5_000_000 } },
    updatedAt: new Date(NOW).toISOString(),
  },
  'GET /coins': { balance: 120, pendingCoins: 0, nextExpiry: null, tasks: [] },
  'GET /streak': { current: 7, best: 7, freezesHeld: 0, todayLogged: true, lastLoggedDay: null },
  'GET /me/moments': { seen: [] },
  'PUT /me/moments/freeze_intro': {},
};

function serve(hold: string[]) {
  (platformFetch as jest.Mock).mockImplementation(async (req: Request) => {
    const key = `${req.method} ${new URL(req.url).pathname}`;
    if (hold.includes(key)) await new Promise<void>((go) => held.set(key, go));
    if (!(key in BODIES)) return new Response(null, { status: 404 });
    return new Response(JSON.stringify(BODIES[key]), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    });
  });
}

const openLink = (url: string) => act(async () => listeners.forEach((l) => l({ url })));
const release = (key: string) => act(async () => held.get(key)?.());

beforeEach(async () => {
  jest.useFakeTimers({ now: NOW, advanceTimers: true });
  held = new Map();
  resetEntriesOutboxForTests(createMemoryOutbox({ now: () => Date.now() }));
  resetMemoryCacheForTests();
  await clearDraft();
  createMMKV({ id: 'paisaroll.home' }).clearAll();
  saveVisit({ userId: USER, day: '2026-12-08', coins: 100, streak: 5, pendingIds: [] });
  await createSecureTokenStore().save({
    accessToken: 'test-access',
    accessExpiresAt: NOW + 3_600_000,
    refreshToken: 'test-refresh',
    userId: USER,
  });
});

afterEach(async () => {
  jest.useRealTimers();
  await createSecureTokenStore().clear();
});

describe('a link that arrives while Home is settling', () => {
  it('once Home is idle (control): opens P-Plan', async () => {
    serve([]);
    await renderRouter(APP, { initialUrl: '/' });
    await screen.findByTestId('home-context-freezeIntro');
    await openLink('paisaroll://plan');
    await waitFor(() => expect(screen).toHavePathname('/plan'));
  });

  it('while a moment is being recorded: opens P-Plan and stays there', async () => {
    serve(['PUT /me/moments/freeze_intro']);
    await renderRouter(APP, { initialUrl: '/' });
    expect(await screen.findByTestId('home-what-changed')).toBeOnTheScreen();
    await screen.findByTestId('home-context-freezeIntro');
    await waitFor(() => expect(held.has('PUT /me/moments/freeze_intro')).toBe(true));
    await openLink('paisaroll://plan');
    await waitFor(() => expect(screen).toHavePathname('/plan'));
    await release('PUT /me/moments/freeze_intro');
    expect(screen).toHavePathname('/plan');
  });

  it.each(['GET /me/moments', 'GET /coins', 'GET /streak'])(
    'before %s has answered: opens P-Plan and stays there',
    async (key) => {
      serve([key]);
      await renderRouter(APP, { initialUrl: '/' });
      await screen.findByTestId('home-greeting');
      await waitFor(() => expect(held.has(key)).toBe(true));
      await openLink('paisaroll://plan');
      await waitFor(() => expect(screen).toHavePathname('/plan'));
      await release(key);
      expect(screen).toHavePathname('/plan');
    },
  );

  it.each([
    ['analyticsCard', 'home-analytics-sheet'],
    ['notifPrime', 'home-reminders-sheet'],
  ] as const)('while the %s sheet is open: P-Plan opens uncovered', async (prompt, sheet) => {
    markPromptDue(USER, prompt);
    serve([]);
    await renderRouter(APP, { initialUrl: '/' });
    await screen.findByTestId(sheet);
    await openLink('paisaroll://plan');
    await waitFor(() => expect(screen).toHavePathname('/plan'));
    expect(screen.queryByTestId(sheet, { includeHiddenElements: true })).toBeNull();
    // Unanswered, so it's there again back on Home.
    await act(async () => router.back());
    expect(await screen.findByTestId(sheet)).toBeOnTheScreen();
  });

  it('while Home asks about replacing the saved plan: P-Plan opens uncovered', async () => {
    await saveDraft({ answers: PARITY, step: 5, finished: true });
    serve([]);
    await renderRouter(APP, { initialUrl: '/' });
    await screen.findByTestId('home-replace-plan-confirm');
    await openLink('paisaroll://plan');
    await waitFor(() => expect(screen).toHavePathname('/plan'));
    expect(
      screen.queryByTestId('home-replace-plan-confirm', { includeHiddenElements: true }),
    ).toBeNull();
  });
});
