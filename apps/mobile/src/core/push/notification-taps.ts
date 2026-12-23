import { useRouter, useSegments, type Href } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { createMMKV, type MMKV } from 'react-native-mmkv';

import { pathForLink } from '@/core/links/incoming';
import { logWarning } from '@/core/log';
import { useSession } from '@/core/session/SessionProvider';
import { track } from '@/core/telemetry';

import {
  addNotificationResponseReceivedListener,
  clearLastNotificationResponse,
  useLastNotificationResponse,
  type NotificationResponse,
} from './notification-responses';

const SCHEME = 'paisaroll://';
/** Needs no account: N03 reaches a phone that was just signed out (conflict-log 99). */
const HELP = '/you/help';

const text = (value: unknown) => (typeof value === 'string' ? value : null);

/** The account last signed in on this phone (its id only): whose notifications these are. */
let storage: MMKV | undefined;
const store = () => (storage ??= createMMKV({ id: 'paisaroll.push' }));
const LAST_ACCOUNT = 'lastAccount';

/**
 * Opens the link of a tapped notification (notifications.md; the push carries `data.url`), whether
 * the tap launched the app or came while it was open. Mount once, in the root layout.
 *
 * Only `paisaroll://` links to a route a link may open (core/links/incoming), through the router, so
 * the same routes serve them as a typed link.
 * A tap while signed out waits for sign-in and its screens to finish, and is dropped unless the
 * account last signed in on this phone comes back (PROPOSED: also when there was none). Help opens
 * signed out too.
 */
export function useNotificationTaps(): void {
  const { status, userId } = useSession();
  const router = useRouter();
  const signingIn = useSegments()[0] === '(auth)';
  const launchTap = useLastNotificationResponse();
  const [warmTap, setWarmTap] = useState<NotificationResponse | null>(null);
  const handled = useRef<string | null>(null);
  const waitedForSignIn = useRef<string | null>(null);
  const tap = warmTap ?? launchTap;

  useEffect(() => {
    const subscription = addNotificationResponseReceivedListener(setWarmTap);
    return () => subscription.remove();
  }, []);

  useEffect(() => {
    if (!tap) return;
    const { identifier, content } = tap.notification.request;
    if (handled.current === identifier) return;
    const finish = () => {
      handled.current = identifier;
      clearLastNotificationResponse();
    };

    const { url, kind, variant } = content.data ?? {};
    const ignore = () => {
      logWarning('notification_link_ignored', typeof kind === 'string' ? kind : 'unknown');
      finish();
    };
    if (typeof url !== 'string' || !url.startsWith(SCHEME)) return ignore();
    const path = pathForLink(url);
    if (status === 'signedOut' && path === HELP) {
      finish();
      router.navigate(HELP);
      return;
    }
    if (status === 'signedOut') waitedForSignIn.current = identifier;
    if (status !== 'signedIn' || signingIn) return;
    if (path === null) return ignore();
    finish();
    const anotherAccount =
      waitedForSignIn.current === identifier && store().getString(LAST_ACCOUNT) !== userId;
    if (anotherAccount) return;
    // At launch this effect runs before TelemetryProvider's, which starts analytics: send after it.
    queueMicrotask(() =>
      track('notification_opened', { notification_id: text(kind), variant: text(variant) }),
    );
    router.navigate(path as Href);
  }, [tap, status, userId, signingIn, router]);

  // After the check above, which needs the account before this sign-in.
  useEffect(() => {
    if (status === 'signedIn' && userId && !signingIn) store().set(LAST_ACCOUNT, userId);
  }, [status, userId, signingIn]);
}
