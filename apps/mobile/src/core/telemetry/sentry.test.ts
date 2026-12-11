import * as Sentry from '@sentry/react-native';

import { reportSyncStuck, setCrashReportingUser, startCrashReporting } from './sentry';

jest.mock('@sentry/react-native', () => ({
  init: jest.fn(),
  setUser: jest.fn(),
  captureMessage: jest.fn(),
}));

const USER = '0193a1b2-7c1a-7b3e-9f00-2a5b6c7d8e9f';

beforeEach(() => jest.clearAllMocks());

describe('crash reporting (observability.md §5; owner, 2026-12-10)', () => {
  it('stays off without a DSN (local builds), then starts once, errors only, with no personal data', () => {
    expect(startCrashReporting(undefined)).toBe(false);
    expect(Sentry.init).not.toHaveBeenCalled();
    expect(startCrashReporting('https://key@o1.ingest.de.sentry.io/1')).toBe(true);
    expect(startCrashReporting('https://key@o1.ingest.de.sentry.io/1')).toBe(true);
    expect(Sentry.init).toHaveBeenCalledTimes(1);
    const options = (Sentry.init as jest.Mock).mock.calls[0][0];
    expect(options).toMatchObject({
      dsn: 'https://key@o1.ingest.de.sentry.io/1',
      environment: 'local',
      sendDefaultPii: false,
      attachScreenshot: false,
      attachViewHierarchy: false,
      enableAutoPerformanceTracing: false,
      enableUserInteractionTracing: false,
      enableCaptureFailedRequests: false,
      replaysSessionSampleRate: 0,
      replaysOnErrorSampleRate: 0,
    });
    expect(options.tracesSampleRate).toBeUndefined();
    expect(options.profilesSampleRate).toBeUndefined();
    // The scrubbers are wired in.
    expect(options.beforeSend({ user: { id: USER, email: 'a@b.co' } })).toEqual({
      user: { id: USER },
    });
    expect(options.beforeBreadcrumb({ category: 'fetch', data: { url: '/goals?x=1' } })).toEqual({
      category: 'fetch',
      data: { url: '/goals' },
    });
  });

  it('names the user by internal id only after sign-in, and forgets it on sign-out', () => {
    setCrashReportingUser(USER);
    expect(Sentry.setUser).toHaveBeenLastCalledWith({ id: USER });
    setCrashReportingUser(null);
    expect(Sentry.setUser).toHaveBeenLastCalledWith(null);
  });

  it('reports a stuck sync event by its code only (offline-sync §11)', () => {
    reportSyncStuck('http_500');
    expect(Sentry.captureMessage).toHaveBeenCalledWith('sync_stuck', {
      level: 'warning',
      tags: { code: 'http_500' },
    });
  });
});
