import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { AppState } from 'react-native';
import { createMMKV, type MMKV } from 'react-native-mmkv';

import { unwrap, type ApiClient, type components } from '@/core/api';
import { useSession } from '@/core/session/SessionProvider';

export type AppConfig = components['schemas']['AppConfig'];
type ConsentType = components['schemas']['ConsentType'];

const KEY = 'appConfig.v1';

let storage: MMKV | undefined;
const store = () => (storage ??= createMMKV({ id: 'paisaroll.config' }));

/** The last config fetched, kept on the phone so flags and values work offline and at launch. */
export function cachedConfig(): AppConfig | null {
  const raw = store().getString(KEY);
  return raw ? (JSON.parse(raw) as AppConfig) : null;
}

/** GET /config (public, no token) and keep it for the next launch. */
export async function fetchConfig(api: ApiClient): Promise<AppConfig> {
  const config = await unwrap(api.GET('/config'));
  store().set(KEY, JSON.stringify(config));
  return config;
}

/** The published notice version for a consent type: `values["consent.<type>.version"]`. */
export function consentVersion(config: AppConfig | null, type: ConsentType): string | null {
  const value = config?.values[`consent.${type}.version`];
  return typeof value === 'string' ? value : null;
}

interface ConfigContextValue {
  /** The last good config: fetched this launch, or kept from an earlier one. */
  config: AppConfig | null;
  /** Fetches now. Rejects when it can't, and keeps the last good config. */
  refresh: () => Promise<AppConfig>;
}

const ConfigContext = createContext<ConfigContextValue | null>(null);

/** Keeps the remote config current: fetched at launch and whenever the app returns to the foreground. */
export function ConfigProvider({ children }: { children: ReactNode }) {
  const { api } = useSession();
  const [config, setConfig] = useState(cachedConfig);

  const refresh = useCallback(async () => {
    const next = await fetchConfig(api);
    setConfig(next);
    return next;
  }, [api]);

  useEffect(() => {
    // Offline or unavailable: the cached config stands until the next try.
    const update = () => fetchConfig(api).then(setConfig, () => undefined);
    void update();
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') void update();
    });
    return () => sub.remove();
  }, [api]);

  const value = useMemo(() => ({ config, refresh }), [config, refresh]);
  return <ConfigContext value={value}>{children}</ConfigContext>;
}

export function useAppConfig(): ConfigContextValue {
  const value = useContext(ConfigContext);
  if (!value) throw new Error('useAppConfig() must be used inside <ConfigProvider>');
  return value;
}
