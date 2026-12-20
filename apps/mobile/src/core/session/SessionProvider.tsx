import { nativeApplicationVersion } from 'expo-application';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { Platform } from 'react-native';

import {
  API_BASE_URL,
  createApiClient,
  createSecureTokenStore,
  getDeviceId,
  loadDeviceId,
  platformFetch,
  sessionFromTokens,
  type ApiClient,
  type components,
  type StoredSession,
  type TokenStore,
} from '@/core/api';
import { forgetPreviousInstall } from '@/core/install';

type TokenPair = components['schemas']['TokenPair'];
type DeviceInfo = components['schemas']['DeviceInfo'];

export type SessionStatus = 'loading' | 'signedIn' | 'signedOut';

export interface Session {
  status: SessionStatus;
  /**
   * Why the last session ended: `user` (signed out here) or the server's code when it ended the
   * session, e.g. `session_revoked` after a sign-in on another phone (auth-sessions.md §10), or
   * `account_deleted` after the user deleted their account here.
   */
  signedOutReason: string | null;
  /**
   * The server's `reason` with that code, when it sent one (auth-sessions.md §10), e.g.
   * `signed_in_elsewhere`. Null for `user` and `account_deleted`. See `endedOnAnotherPhone`.
   */
  signedOutDetail: string | null;
  /** When the deleted account is erased (`DeletionRequest.scheduledFor`); set with `account_deleted`. */
  deletionScheduledFor: string | null;
  /** The signed-in user's id (`Me.id`); null unless signed in. */
  userId: string | null;
  api: ApiClient;
  /** Stores the tokens and the user's id from POST /auth/otp/verify. */
  signIn: (tokens: TokenPair, userId: string) => Promise<void>;
  /** Signs out this device (best effort on the server) and forgets the tokens. */
  signOut: () => Promise<void>;
  /**
   * After POST /privacy/delete succeeds: forgets the tokens without calling the server (the deletion
   * already revoked every session) and ends with reason `account_deleted` (PRD §10.7).
   */
  signOutDeletedAccount: (scheduledFor: string) => Promise<void>;
  device: () => DeviceInfo;
  /**
   * The stored tokens, refreshed first if the access token is about to expire. For the one request
   * the typed client can't send: a statement PDF upload (ADR 0800).
   */
  ensureFresh: () => Promise<StoredSession | null>;
}

const SessionContext = createContext<Session | null>(null);

/** The session ended because this account signed in on another phone (PRD §4.2, §5.10 AC7). */
export function endedOnAnotherPhone(
  s: Pick<Session, 'signedOutReason' | 'signedOutDetail'>,
): boolean {
  return s.signedOutReason === 'session_revoked' && s.signedOutDetail === 'signed_in_elsewhere';
}

export interface SessionProviderProps {
  children: ReactNode;
  /** For tests. */
  store?: TokenStore;
  baseUrl?: string;
}

export function SessionProvider({
  children,
  store: injected,
  baseUrl = API_BASE_URL,
}: SessionProviderProps) {
  const [store] = useState(() => injected ?? createSecureTokenStore());
  const [status, setStatus] = useState<SessionStatus>('loading');
  const [signedOutReason, setSignedOutReason] = useState<string | null>(null);
  const [signedOutDetail, setSignedOutDetail] = useState<string | null>(null);
  const [deletionScheduledFor, setDeletionScheduledFor] = useState<string | null>(null);
  const [userId, setUserId] = useState<string | null>(null);

  const [{ api, ensureFresh }] = useState(() =>
    createApiClient({
      baseUrl,
      store,
      getDeviceId,
      fetch: platformFetch,
      now: () => Date.now(),
      onSignedOut: (reason, detail) => {
        setSignedOutReason(reason);
        setSignedOutDetail(detail ?? null);
        setDeletionScheduledFor(null);
        setUserId(null);
        setStatus('signedOut');
      },
    }),
  );

  useEffect(() => {
    let active = true;
    const launch = async () => {
      await forgetPreviousInstall();
      await loadDeviceId();
      return store.load();
    };
    launch().then(
      (session) => {
        if (!active) return;
        // A session saved without a user id predates the local database: sign in again.
        setUserId(session?.userId ?? null);
        setStatus(session?.userId ? 'signedIn' : 'signedOut');
      },
      // An unreadable Keychain/Keystore (e.g. before first unlock) means: sign in again.
      () => {
        if (active) setStatus('signedOut');
      },
    );
    return () => {
      active = false;
    };
  }, [store]);

  const signIn = useCallback(
    async (tokens: TokenPair, id: string) => {
      await store.save(sessionFromTokens(tokens, id, Date.now()));
      setSignedOutReason(null);
      setSignedOutDetail(null);
      setDeletionScheduledFor(null);
      setUserId(id);
      setStatus('signedIn');
    },
    [store],
  );

  const signOut = useCallback(async () => {
    try {
      // Refresh first if needed, then read the token: a refresh rotates it (auth-sessions §6).
      const current = await ensureFresh();
      if (current) {
        await api.POST('/auth/logout', { body: { refreshToken: current.refreshToken } });
      }
    } catch {
      // Offline or a server error: the tokens are still forgotten here and expire on the server.
    }
    await store.clear();
    setSignedOutReason('user');
    setSignedOutDetail(null);
    setDeletionScheduledFor(null);
    setUserId(null);
    setStatus('signedOut');
  }, [api, ensureFresh, store]);

  const signOutDeletedAccount = useCallback(
    async (scheduledFor: string) => {
      await store.clear();
      setSignedOutReason('account_deleted');
      setSignedOutDetail(null);
      setDeletionScheduledFor(scheduledFor);
      setUserId(null);
      setStatus('signedOut');
    },
    [store],
  );

  const device = useCallback(
    (): DeviceInfo => ({
      deviceId: getDeviceId(),
      platform: Platform.OS === 'ios' ? 'ios' : 'android',
      appVersion: nativeApplicationVersion ?? '0.0.0',
      osVersion: String(Platform.Version),
    }),
    [],
  );

  const value = useMemo(
    () => ({
      status,
      signedOutReason,
      signedOutDetail,
      deletionScheduledFor,
      userId,
      api,
      signIn,
      signOut,
      signOutDeletedAccount,
      device,
      ensureFresh,
    }),
    [
      status,
      signedOutReason,
      signedOutDetail,
      deletionScheduledFor,
      userId,
      api,
      signIn,
      signOut,
      signOutDeletedAccount,
      device,
      ensureFresh,
    ],
  );
  return <SessionContext value={value}>{children}</SessionContext>;
}

export function useSession(): Session {
  const session = useContext(SessionContext);
  if (!session) throw new Error('useSession() must be used inside <SessionProvider>');
  return session;
}
