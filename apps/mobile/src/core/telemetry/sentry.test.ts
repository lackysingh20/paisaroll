import * as Sentry from '@sentry/react-native';

import { reportSyncStuck, setCrashReportingUser, startCrashReporting } from './sentry';

jest.mock('@sentry/react-native', () => ({
  init: jest.fn(),
  setUser: jest.fn(),
  captureMessage: jest.fn(),
}));

const USER = '0193a1b2-7c1a-7b3e-9f00-2a5b6c7d8e9f';

beforeEach(() => jest.clearAllMocks());

/** The integrations as the SDK sets them up: ours are given the defaults and return the full list. */
type Processor = { name: string; processEvent?: (event: object) => object };

/**
 * What `@sentry/react-native`'s DeviceContext integration does: with no user on the event, it copies
 * the native SDK's, which is a random per-install id (RNSentry.mm `fetchNativeDeviceContexts`;
 * sentry-android `InternalSentrySdk.serializeScope`).
 */
const deviceContext: Processor = {
  name: 'DeviceContext',
  processEvent: (event: { user?: object }) => {
    if (!event.user) event.user = { id: 'c0ffee00c0ffee00c0ffee00c0ffee00' };
    return event;
  },
};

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
    expect(Sentry.setUser).toHaveBeenLastCalledWith({ id: '' });
  });

  it('reports a stuck sync event by its code only (offline-sync §11)', () => {
    reportSyncStuck('http_500');
    expect(Sentry.captureMessage).toHaveBeenCalledWith('sync_stuck', {
      level: 'warning',
      tags: { code: 'http_500' },
    });
  });

  it('sends no install id as the user before sign-in (conflict-log 77)', () => {
    // A fresh copy of the module, because crash reporting starts only once per launch.
    jest.isolateModules(() => {
      const sentry = jest.requireMock<typeof Sentry>('@sentry/react-native');
      const { startCrashReporting: start } =
        jest.requireActual<typeof import('./sentry')>('./sentry');
      start('https://key@o1.ingest.de.sentry.io/1');
      const options = (sentry.init as jest.Mock).mock.calls.at(-1)![0];
      // A native crash gets the install id only when no user is set (conflict-log 107, M4).
      expect(sentry.setUser).toHaveBeenLastCalledWith({ id: '' });
      const integrations: Processor[] = options.integrations([deviceContext]);
      expect(integrations).toContain(deviceContext);
      const sent = (event: object) =>
        options.beforeSend(integrations.reduce((e, i) => i.processEvent?.(e) ?? e, event));
      expect(sent({ message: 'boom' })).toEqual({ message: 'boom' });
      expect(sent({ message: 'boom', user: { id: '' } })).toEqual({ message: 'boom' });
      expect(sent({ message: 'boom', user: { id: USER } })).toEqual({
        message: 'boom',
        user: { id: USER },
      });
    });
  });
});
