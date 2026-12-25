/**
 * Offline-sync §11: only sync tries again by itself (its table is `retry-policy.test.ts`). Every
 * other request is sent once when a screen opens, the app comes back or the user asks, and a
 * failure stays on screen until one of those happens again.
 */
import { act } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';
import { AppState } from 'react-native';

import { TransportError } from '@/core/api/errors';
import { platformFetch } from '@/core/api/platform-fetch';
import { resetEntriesOutboxForTests } from '@/features/spends/testing/memory-outbox';

import { NOW, signIn, signOut } from './home/testing/signed-in-home';

jest.mock('@/core/api/platform-fetch', () => ({ platformFetch: jest.fn() }));
jest.mock('expo-notifications', () => ({
  ...jest.requireActual('expo-notifications'),
  getPermissionsAsync: jest.fn(async () => ({ granted: false })),
}));
jest.mock('@/core/outbox/OutboxProvider', () =>
  jest
    .requireActual<typeof import('@/features/spends/testing/memory-outbox')>(
      '@/features/spends/testing/memory-outbox',
    )
    .mockOutboxProvider(),
);

const APP = './src/app';
const ID = '0193a1b2-0000-7000-8000-000000000001';
const TEN_MINUTES = 10 * 60_000;

/** Every screen a signed-in user can open that reads from the api. */
const SCREENS = [
  '/',
  '/goals',
  '/spends',
  '/you',
  '/entry/new',
  `/entry/${ID}`,
  '/entries',
  '/cycles',
  '/categories',
  '/balance',
  '/setup',
  '/voice',
  `/goals/${ID}`,
  `/goals/${ID}/deposit`,
  `/goals/${ID}/edit`,
  '/goals/new',
  '/bills',
  `/bills/${ID}`,
  '/plan',
  '/plan/inputs',
  '/level',
  '/insights/bucket/needs',
  '/insights/daymap',
  '/insights/grade',
  '/insights/money-type',
  '/rewards',
  '/rewards/history',
  '/rewards/streak',
  '/rewards/themes',
  '/invite',
  '/check-in',
  '/monthly-read',
  '/statement/upload',
  `/statement/${ID}/review`,
  `/statement/${ID}/pattern`,
  '/you/profile',
  '/you/salary',
  '/you/reminders',
  '/you/phone',
  '/you/privacy',
  '/you/privacy/export',
  '/you/privacy/delete',
  '/you/help',
];

const failing = (status: number, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify({ error: { code: 'internal', message: 'No', requestId: 'r' } }), {
    status,
    headers: { 'Content-Type': 'application/json', ...headers },
  });
const FAILURES: [string, () => Response][] = [
  [
    'no connection',
    () => {
      throw new TransportError('network');
    },
  ],
  ['500', () => failing(500)],
  ['429, Retry-After: 0', () => failing(429, { 'Retry-After': '0' })],
  ['401, and the token refresh fails too', () => failing(401)],
];

const sent = () =>
  (platformFetch as jest.Mock).mock.calls.map(
    ([r]: [Request]) => `${r.method} ${new URL(r.url).pathname}`,
  );
const pass = (ms: number) => act(() => jest.advanceTimersByTimeAsync(ms));

beforeEach(async () => {
  jest.useFakeTimers({ now: NOW, advanceTimers: true });
  resetEntriesOutboxForTests();
  await signIn();
});
afterEach(async () => {
  jest.useRealTimers();
  await signOut();
});

describe.each(FAILURES)('every request fails: %s', (name, fail) => {
  it.each(SCREENS)('%s sends nothing more on its own', async (url) => {
    (platformFetch as jest.Mock).mockReset().mockImplementation(async (r: Request) => {
      if (name.startsWith('401') && r.url.endsWith('/auth/refresh')) return failing(503);
      return fail();
    });
    await renderRouter(APP, { initialUrl: url });
    await pass(5_000);
    const opened = sent();
    expect(opened.length).toBeGreaterThan(0);
    await pass(TEN_MINUTES);
    expect(sent().slice(opened.length)).toEqual([]);
  });

  it('coming back to the app sends each request once', async () => {
    (platformFetch as jest.Mock).mockReset().mockImplementation(async () => fail());
    const listen = (AppState.addEventListener as jest.Mock).mockClear();
    await renderRouter(APP, { initialUrl: '/' });
    await pass(5_000);
    const before = sent().length;
    const listeners = listen.mock.calls.filter(([type]) => type === 'change');
    await act(async () => listeners.forEach(([, listener]) => listener('active')));
    await pass(TEN_MINUTES);
    const again = sent().slice(before);
    // A 401 is answered with one token refresh and no more, so nothing is there twice.
    expect(again).toContain('GET /config');
    expect(new Set(again).size).toBe(again.length);
  });
});
