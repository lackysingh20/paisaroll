import * as Sentry from '@sentry/react-native';

import { scrubBreadcrumb, scrubEvent } from './scrub';

let started = false;

/**
 * With no user on an event, the SDK's DeviceContext integration copies the native SDK's: a random id
 * per install. Before sign-in an event carries no user id at all (conflict-log 77), so this runs
 * first and takes the place with an empty user, which `scrubEvent` drops.
 */
const noInstallId = {
  name: 'NoInstallId',
  processEvent: (event: Sentry.Event): Sentry.Event => {
    event.user ??= {};
    return event;
  },
};

/**
 * Crash reporting from launch (owner, 2026-12-10, Q1; observability.md §5): errors only, every
 * event scrubbed (`scrub.ts`), no user before sign-in. Off when no DSN is set (local builds, tests).
 * The DSN and environment are public build values per EAS profile (environments.md §7).
 */
export function startCrashReporting(dsn = process.env.EXPO_PUBLIC_SENTRY_DSN): boolean {
  if (started || !dsn) return started;
  const release = !__DEV__;
  Sentry.init({
    dsn,
    environment: process.env.EXPO_PUBLIC_APP_ENV ?? 'local',
    sendDefaultPii: false,
    integrations: (defaults) => [noInstallId, ...defaults],
    beforeSend: (event) => scrubEvent(event),
    beforeBreadcrumb: (crumb) => scrubBreadcrumb(crumb, { release }),
    // Errors only: no tracing, profiling, replay, screenshots, view hierarchy or HTTP payloads.
    enableAutoPerformanceTracing: false,
    enableUserInteractionTracing: false,
    enableCaptureFailedRequests: false,
    attachScreenshot: false,
    attachViewHierarchy: false,
    replaysSessionSampleRate: 0,
    replaysOnErrorSampleRate: 0,
  });
  setCrashReportingUser(null);
  started = true;
  return true;
}

/**
 * The internal user id after sign-in. Before it and after sign-out, an empty user rather than none:
 * with no user, the native SDKs put their per-install id on crash reports (sentry-android
 * `mergeUser`, sentry-cocoa `setUserIdIfNoUserSet`). Sessions keep that id, which they read
 * separately, for the crash-free rate (conflict-log 107, M4).
 */
export function setCrashReportingUser(userId: string | null): void {
  Sentry.setUser({ id: userId ?? '' });
}

/** An outbox event set aside as stuck (offline-sync §11): the code only, never the event. */
export function reportSyncStuck(code: string): void {
  Sentry.captureMessage('sync_stuck', { level: 'warning', tags: { code } });
}
