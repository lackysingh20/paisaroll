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
  platformFetch,
  sessionFromTokens,
  type ApiClient,
  type components,
  type TokenStore,
} from '@/core/api';

type TokenPair = components['schemas']['TokenPair'];
type DeviceInfo = components['schemas']['DeviceInfo'];

export type SessionStatus = 'loading' | 'signedIn' | 'signedOut';

export interface Session {
  status: SessionStatus;
  api: ApiClient;
  /** Stores the tokens from POST /auth/otp/verify. */
  signIn: (tokens: TokenPair) => Promise<void>;
  /** Signs out this device (best effort on the server) and forgets the tokens. */
  signOut: () => Promise<void>;
  device: () => DeviceInfo;
}

const SessionContext = createContext<Session | null>(null);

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

  const [api] = useState(() =>
    createApiClient({
      baseUrl,
      store,
      getDeviceId,
      fetch: platformFetch,
      now: () => Date.now(),
      onSignedOut: () => setStatus('signedOut'),
    }),
  );

  useEffect(() => {
    let active = true;
    store.load().then(
      (session) => {
        if (active) setStatus(session ? 'signedIn' : 'signedOut');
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
    async (tokens: TokenPair) => {
      await store.save(sessionFromTokens(tokens, Date.now()));
      setStatus('signedIn');
    },
    [store],
  );

  const signOut = useCallback(async () => {
    const current = await store.load();
    try {
      await api.POST('/auth/logout', { body: { refreshToken: current?.refreshToken } });
    } catch {
      // Offline: the token still gets forgotten here and expires on the server.
    }
    await store.clear();
    setStatus('signedOut');
  }, [api, store]);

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
    () => ({ status, api, signIn, signOut, device }),
    [status, api, signIn, signOut, device],
  );
  return <SessionContext value={value}>{children}</SessionContext>;
}

export function useSession(): Session {
  const session = useContext(SessionContext);
  if (!session) throw new Error('useSession() must be used inside <SessionProvider>');
  return session;
}
