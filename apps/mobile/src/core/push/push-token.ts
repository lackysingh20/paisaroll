import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';

import { unwrap, type ApiClient } from '@/core/api';
import { logWarning } from '@/core/log';
import { useSession } from '@/core/session/SessionProvider';

import {
  addPushTokenListener,
  getExpoPushTokenAsync,
  getPermissionsAsync,
  setAutoServerRegistrationEnabledAsync,
  unregisterForNotificationsAsync,
} from './expo-push';

type DevicePushToken = Parameters<Parameters<typeof addPushTokenListener>[0]>[0];

/** Sends this phone's Expo push token to the API, which keeps one per device. */
export async function registerPushToken(api: ApiClient, expoPushToken: string): Promise<void> {
  await unwrap(api.PUT('/devices/push-token', { body: { expoPushToken } }));
}

/** The phone allows notifications and the user has the `reminders` consent (consents.md §4.2). */
async function mayRegister(api: ApiClient): Promise<boolean> {
  if (!(await getPermissionsAsync()).granted) return false;
  const { consents } = await unwrap(api.GET('/consents'));
  return consents.some((c) => c.type === 'reminders' && c.status === 'granted');
}

/** This phone takes no more pushes, and the library stops telling Expo about it at each launch. */
async function unregisterPhone(): Promise<void> {
  await setAutoServerRegistrationEnabledAsync(false);
  await unregisterForNotificationsAsync();
}

/** The code only: an error's text can hold the token. */
const failed = (e: unknown) => {
  const code = (e as { code?: unknown } | null)?.code;
  logWarning('push_token_failed', typeof code === 'string' ? code : 'unknown');
};

/**
 * Keeps this phone's push token with the API while someone is signed in. Mount once, in the root
 * layout.
 *
 * - Sent after sign-in and at launch, when the `reminders` consent is given, when the app comes back
 *   (the phone's own dialog and settings are outside the app), and when Expo gives a new token.
 * - Neither Expo nor the API gets it without that consent and the phone's permission.
 * - Withdrawing the consent leaves it with the API, for service messages (consents.md §7).
 * - Signing out here or deleting the account unregisters the phone, which works offline too; the API
 *   clears its own copy. A session ended by another phone keeps it, for the alert about that
 *   sign-in (N03).
 */
export function usePushToken(): void {
  const { status, userId, signedOutReason, api } = useSession();
  const wasSignedIn = useRef(false);
  /** One step at a time, so an older token is never sent after a newer one. */
  const steps = useRef(Promise.resolve());

  useEffect(() => {
    const then = (step: () => Promise<void>) => {
      steps.current = steps.current.then(step).catch(failed);
    };
    if (status === 'signedOut' && wasSignedIn.current) {
      wasSignedIn.current = false;
      if (signedOutReason === 'user' || signedOutReason === 'account_deleted')
        then(unregisterPhone);
    }
    if (status !== 'signedIn') return;
    wasSignedIn.current = true;

    let ended = false;
    let sent: string | null = null;
    // Counted, not a flag: a token can change while the one before it is being sent.
    let changes = 1;
    let handled = 0;
    const update = (devicePushToken?: DevicePushToken) =>
      then(async () => {
        if (ended || handled === changes || !(await mayRegister(api)) || ended) return;
        const upTo = changes;
        const { data } = await getExpoPushTokenAsync(devicePushToken ? { devicePushToken } : {});
        if (ended) return;
        if (data !== sent) await registerPushToken(api, data);
        sent = data;
        handled = upTo;
      });

    update();
    const consentGiven = {
      onResponse: ({ request, response }: { request: Request; response: Response }) => {
        const { pathname } = new URL(request.url);
        if (request.method === 'PUT' && pathname.endsWith('/consents/reminders') && response.ok)
          update();
      },
    };
    api.use(consentGiven);
    const appState = AppState.addEventListener('change', (state) => {
      if (state === 'active') update();
    });
    const newToken = addPushTokenListener((devicePushToken) => {
      changes++;
      update(devicePushToken);
    });
    return () => {
      ended = true;
      api.eject(consentGiven);
      appState.remove();
      newToken.remove();
    };
  }, [status, userId, signedOutReason, api]);
}
