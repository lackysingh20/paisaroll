import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { createMMKV, type MMKV } from 'react-native-mmkv';

import { unwrap, type components } from '@/core/api';
import { consentVersion, useAppConfig } from '@/core/config';
import { useSession } from '@/core/session/SessionProvider';

import {
  dropHeldEvents,
  forgetAnalytics,
  holdEvents,
  startAnalytics,
  stopAnalytics,
} from './analytics';
import { useAppOpened } from './useAppOpened';
import { setCrashReportingUser } from './sentry';

type FunnelStep = components['schemas']['FunnelStep'];

export interface Telemetry {
  /** Whether this user allowed product analytics (consents.md §4.3). Off until they do. */
  analyticsAllowed: boolean;
  /**
   * Records the user's answer on the analytics card or in P-Privacy (online only, consents.md §8),
   * then starts PostHog or opts out at once. Rejects with the API error when it can't be saved.
   */
  setAnalyticsAllowed: (allowed: boolean) => Promise<void>;
  /**
   * Counts a pre-sign-up step anonymously: the step and the IST date, nothing else (events.md
   * §3.5). Does nothing once signed in, so retakes don't count (events.md §5).
   */
  countStep: (step: FunnelStep) => void;
}

const TelemetryContext = createContext<Telemetry | null>(null);

export function useTelemetry(): Telemetry {
  const value = useContext(TelemetryContext);
  if (!value) throw new Error('useTelemetry() must be used inside <TelemetryProvider>');
  return value;
}

/** The last analytics answer this phone saw, so analytics works offline at launch. */
let storage: MMKV | undefined;
const store = () => (storage ??= createMMKV({ id: 'paisaroll.telemetry' }));
const CONSENT_KEY = 'consent.analytics';
const savedConsent = (userId: string) => store().getString(CONSENT_KEY) === `${userId}:granted`;
const saveConsent = (userId: string, allowed: boolean) =>
  store().set(CONSENT_KEY, `${userId}:${allowed ? 'granted' : 'withdrawn'}`);

/** The calendar date in India (offline-sync §9: days are IST). */
const istDay = (now = Date.now()) => new Date(now + 330 * 60_000).toISOString().slice(0, 10);

/**
 * Ties crash reporting and analytics to the session and the user's consent (observability.md §5–6,
 * events.md §3): crash reports carry the internal user id only after sign-in; PostHog runs only for
 * a signed-in user who allowed analytics, and stops on withdrawal or sign-out.
 */
export function TelemetryProvider({ children }: { children: ReactNode }) {
  const { status, userId, api } = useSession();
  const { config } = useAppConfig();
  // Before any screen's own effects, so the first screen's events wait for the answer below.
  useState(holdEvents);
  useAppOpened();
  const user = status === 'signedIn' ? userId : null;
  /** The answer heard this session; until then, the one saved on this phone. */
  const [answer, setAnswer] = useState<{ user: string; allowed: boolean } | null>(null);
  const allowed = !!user && (answer?.user === user ? answer.allowed : savedConsent(user));
  /** Set when analytics stops because the user withdrew, not because they signed out. */
  const withdrawing = useRef(false);

  useEffect(() => setCrashReportingUser(user), [user]);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    api.GET('/consents').then(
      ({ data }) => {
        if (cancelled || !data) return;
        const granted = data.consents.some((c) => c.type === 'analytics' && c.status === 'granted');
        saveConsent(user, granted);
        if (!granted) withdrawing.current = true;
        setAnswer({ user, allowed: granted });
      },
      () => undefined, // offline: the saved answer stands
    );
    return () => {
      cancelled = true;
    };
  }, [user, api]);

  useEffect(() => {
    if (!user || !allowed) {
      if (status !== 'loading') dropHeldEvents();
      return;
    }
    withdrawing.current = false;
    startAnalytics(user);
    return () => {
      void stopAnalytics({ withdrawn: withdrawing.current });
    };
  }, [status, user, allowed]);

  // After the effect above, whose clean-up sends what was waiting. Also at a signed-out launch, for
  // what an earlier version, or a sign-out cut short, left on the phone.
  useEffect(() => {
    if (status === 'signedOut') forgetAnalytics();
  }, [status]);

  const setAnalyticsAllowed = useCallback(
    async (next: boolean) => {
      if (!user) throw new Error('setAnalyticsAllowed() needs a signed-in user');
      const documentVersion = consentVersion(config, 'analytics');
      if (!documentVersion) throw new Error('No analytics notice version in /config');
      await unwrap(
        api.PUT('/consents/{type}', {
          params: { path: { type: 'analytics' } },
          body: { status: next ? 'granted' : 'withdrawn', documentVersion },
        }),
      );
      saveConsent(user, next);
      if (!next) withdrawing.current = true;
      setAnswer({ user, allowed: next });
    },
    [user, api, config],
  );

  const countStep = useCallback(
    (step: FunnelStep) => {
      if (status === 'signedIn') return;
      void api.POST('/metrics/funnel', { body: { step, day: istDay() } }).catch(() => undefined);
    },
    [status, api],
  );

  const value = useMemo(
    () => ({ analyticsAllowed: allowed, setAnalyticsAllowed, countStep }),
    [allowed, setAnalyticsAllowed, countStep],
  );
  return <TelemetryContext value={value}>{children}</TelemetryContext>;
}
