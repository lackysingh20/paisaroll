/**
 * This phone's push token through sign-in, a new token from Expo, and signing out. It is asked for
 * and sent only while the user has the `reminders` consent and the phone allows notifications.
 */
import { act, renderHook } from '@testing-library/react-native';
import createClient from 'openapi-fetch';
import { AppState, type AppStateStatus } from 'react-native';

import type { paths } from '@/core/api';

import * as ExpoPush from './expo-push';
import { usePushToken } from './push-token';

let mockSession: {
  status: string;
  userId: string | null;
  signedOutReason: string | null;
  api: ReturnType<typeof createClient<paths>>;
};
jest.mock('@/core/session/SessionProvider', () => ({ useSession: () => mockSession }));

const push = jest.mocked(ExpoPush);
const FIRST = 'ExponentPushToken[first]';
const SECOND = 'ExponentPushToken[second]';

let allowed: boolean;
let reminders: 'granted' | 'withdrawn' | 'never';
let online: boolean;
let hold: Promise<void> | null;
let sent: string[];
let token: string;
const appStates = new Set<(state: AppStateStatus) => void>();
const settle = () => act(async () => void (await new Promise((done) => setTimeout(done, 5))));

beforeEach(() => {
  jest.clearAllMocks();
  appStates.clear();
  allowed = true;
  reminders = 'granted';
  online = true;
  hold = null;
  sent = [];
  token = FIRST;
  push.getPermissionsAsync.mockImplementation(async () => ({ granted: allowed }) as never);
  push.getExpoPushTokenAsync.mockImplementation(async () => {
    const data = token;
    await hold;
    return { type: 'expo', data };
  });
  push.addPushTokenListener.mockImplementation(() => ({ remove: jest.fn() }) as never);
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_type, listener) => {
    appStates.add(listener);
    return { remove: () => void appStates.delete(listener) } as never;
  });
  const api = createClient<paths>({
    baseUrl: 'https://api.test',
    fetch: async (request: Request): Promise<Response> => {
      if (!online) throw new TypeError('offline');
      const { pathname } = new URL(request.url);
      if (pathname === '/devices/push-token') {
        sent.push(((await request.json()) as { expoPushToken: string }).expoPushToken);
        return new Response(null, { status: 204 });
      }
      if (request.method === 'PUT') {
        reminders = ((await request.json()) as { status: 'granted' }).status;
        return Response.json({ type: 'reminders', status: reminders });
      }
      return Response.json({
        consents:
          reminders === 'never'
            ? [{ type: 'analytics', status: 'granted' }]
            : [{ type: 'reminders', status: reminders }],
      });
    },
  });
  mockSession = { status: 'signedIn', userId: 'asha', signedOutReason: null, api };
});
afterEach(() => jest.restoreAllMocks());

const open = async () => {
  const hook = await renderHook(() => usePushToken());
  await settle();
  return hook;
};
const comeBack = async () => {
  await act(async () => appStates.forEach((listener) => listener('active')));
  await settle();
};
const tokenRolled = async (next: string) => {
  token = next;
  await act(async () =>
    push.addPushTokenListener.mock.calls.at(-1)![0]({ type: 'ios', data: 'native-2' }),
  );
  await settle();
};
const changeReminders = async (status: 'granted' | 'withdrawn') => {
  await mockSession.api.PUT('/consents/{type}', {
    params: { path: { type: 'reminders' } },
    body: { status, documentVersion: '1' },
  });
  await settle();
};
const end = async (hook: Awaited<ReturnType<typeof open>>, reason: string) => {
  mockSession = { ...mockSession, status: 'signedOut', userId: null, signedOutReason: reason };
  await hook.rerender(undefined);
  await settle();
};

describe('sending it', () => {
  it('at sign-in, once', async () => {
    mockSession = { ...mockSession, status: 'signedOut', userId: null };
    const hook = await open();
    expect(push.getExpoPushTokenAsync).not.toHaveBeenCalled();
    mockSession = { ...mockSession, status: 'signedIn', userId: 'asha' };
    await hook.rerender(undefined);
    await settle();
    await comeBack();
    expect(sent).toEqual([FIRST]);
  });

  it('when reminders are turned on, for a phone that already allows notifications', async () => {
    reminders = 'never';
    await open();
    expect(sent).toEqual([]);
    await changeReminders('granted');
    expect(sent).toEqual([FIRST]);
  });

  it('when the phone starts allowing them: its dialog, or its settings', async () => {
    allowed = false;
    await open();
    expect(sent).toEqual([]);
    allowed = true;
    await comeBack();
    expect(sent).toEqual([FIRST]);
  });

  it('again when the app comes back, if it couldn’t be sent', async () => {
    online = false;
    await open();
    online = true;
    await comeBack();
    expect(sent).toEqual([FIRST]);
  });
});

describe('a new token from Expo', () => {
  it('replaces the old one, using the phone’s token it came with', async () => {
    await open();
    await tokenRolled(SECOND);
    expect(sent).toEqual([FIRST, SECOND]);
    // Asking for the phone's token inside the listener would call the listener again, for ever.
    expect(push.getExpoPushTokenAsync).toHaveBeenLastCalledWith({
      devicePushToken: { type: 'ios', data: 'native-2' },
    });
  });

  it('that turns out to be the same isn’t sent twice', async () => {
    await open();
    await tokenRolled(FIRST);
    expect(sent).toEqual([FIRST]);
  });

  it('is sent last when it comes while the old one is being fetched', async () => {
    let go!: () => void;
    hold = new Promise((done) => (go = done));
    await open();
    await tokenRolled(SECOND);
    go();
    hold = null;
    await settle();
    expect(sent.at(-1)).toBe(SECOND);
  });
});

describe('without consent', () => {
  it.each(['withdrawn', 'never'] as const)(
    'reminders %s: Expo isn’t asked and nothing is sent, now or later',
    async (status) => {
      reminders = status;
      await open();
      await comeBack();
      await tokenRolled(SECOND);
      expect(push.getExpoPushTokenAsync).not.toHaveBeenCalled();
      expect(sent).toEqual([]);
    },
  );

  it('withdrawn later: a new token isn’t sent', async () => {
    await open();
    await changeReminders('withdrawn');
    await tokenRolled(SECOND);
    expect(sent).toEqual([FIRST]);
  });

  it('the phone doesn’t allow notifications: nothing is asked or sent', async () => {
    allowed = false;
    await open();
    await tokenRolled(SECOND);
    expect(push.getExpoPushTokenAsync).not.toHaveBeenCalled();
    expect(sent).toEqual([]);
  });

  it('consents can’t be read: nothing is asked or sent', async () => {
    online = false;
    await open();
    expect(push.getExpoPushTokenAsync).not.toHaveBeenCalled();
  });
});

describe('signing out', () => {
  // The api clears its copy (logout, account deletion), but not when the phone is offline.
  it.each(['user', 'account_deleted'])('%s: the phone stops taking pushes', async (reason) => {
    const hook = await open();
    await end(hook, reason);
    expect(push.unregisterForNotificationsAsync).toHaveBeenCalledTimes(1);
    // Otherwise the library tells Expo about this phone again at every launch.
    expect(push.setAutoServerRegistrationEnabledAsync).toHaveBeenLastCalledWith(false);
    await comeBack();
    await tokenRolled(SECOND);
    expect(sent).toEqual([FIRST]);
  });

  it('ended by another phone: it stays, for the alert about that sign-in (N03)', async () => {
    const hook = await open();
    await end(hook, 'session_revoked');
    expect(push.unregisterForNotificationsAsync).not.toHaveBeenCalled();
    expect(push.setAutoServerRegistrationEnabledAsync).not.toHaveBeenCalled();
  });

  it('a launch while signed out changes nothing', async () => {
    mockSession = { ...mockSession, status: 'signedOut', userId: null, signedOutReason: 'user' };
    await open();
    expect(push.unregisterForNotificationsAsync).not.toHaveBeenCalled();
  });

  it('a token still being fetched isn’t sent afterwards', async () => {
    let go!: () => void;
    hold = new Promise((done) => (go = done));
    const hook = await open();
    await end(hook, 'user');
    go();
    await settle();
    expect(sent).toEqual([]);
    // The fetch turned Expo's own updates back on: they go off after it.
    expect(push.setAutoServerRegistrationEnabledAsync).toHaveBeenLastCalledWith(false);
  });

  it('the next person’s sign-in sends it for them', async () => {
    const hook = await open();
    await end(hook, 'user');
    mockSession = {
      ...mockSession,
      status: 'signedIn',
      userId: 'ravi',
      signedOutReason: null,
    };
    await hook.rerender(undefined);
    await settle();
    expect(sent).toEqual([FIRST, FIRST]);
  });
});
