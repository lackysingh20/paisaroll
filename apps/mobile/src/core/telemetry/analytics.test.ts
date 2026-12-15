import PostHog from 'posthog-react-native';

import { setCommonProperties, startAnalytics, stopAnalytics, track } from './analytics';

jest.mock('posthog-react-native', () => {
  const instances: unknown[] = [];
  const PostHogFake = jest.fn().mockImplementation(function (this: object, apiKey, options) {
    Object.assign(this, {
      apiKey,
      options,
      capture: jest.fn(),
      optOut: jest.fn(),
      reset: jest.fn(),
      flush: jest.fn(async () => undefined),
    });
    instances.push(this);
  });
  return { __esModule: true, default: PostHogFake, instances };
});

const USER = '0193a1b2-7c1a-7b3e-9f00-2a5b6c7d8e9f';
const KEY = 'phc_test';

interface Fake {
  apiKey: string;
  options: Record<string, unknown> & {
    customStorage: { getItem(k: string): string | null; setItem(k: string, v: string): void };
  };
  capture: jest.Mock;
  optOut: jest.Mock;
  reset: jest.Mock;
  flush: jest.Mock;
}
const instances = (jest.requireMock('posthog-react-native') as { instances: Fake[] }).instances;

beforeEach(() => {
  instances.length = 0;
  jest.clearAllMocks();
});
// Each test starts with analytics off.
afterEach(() => stopAnalytics({ withdrawn: false }));

describe('analytics (events.md §3; observability.md §6)', () => {
  it('sends nothing until analytics is started for a signed-in user who allowed it', async () => {
    track('screen_viewed', { screen_id: 'P-Home' });
    expect(PostHog).not.toHaveBeenCalled();
  });

  it('stays off without a project key', async () => {
    expect(startAnalytics(USER, undefined)).toBe(false);
    expect(PostHog).not.toHaveBeenCalled();
  });

  it('starts in the EU with the user UUID as the only identity, and no autocapture or replay', async () => {
    expect(startAnalytics(USER, KEY)).toBe(true);
    const [client] = instances;
    expect(client!.apiKey).toBe(KEY);
    expect(client!.options).toMatchObject({
      host: 'https://eu.i.posthog.com',
      bootstrap: { distinctId: USER, isIdentifiedId: true },
      personProfiles: 'identified_only',
      captureAppLifecycleEvents: false,
      enableSessionReplay: false,
      disableGeoip: true,
      preloadFeatureFlags: false,
      disableRemoteFeatureFlags: true,
      disableRemoteConfig: true,
      disableSurveys: true,
      setDefaultPersonProperties: false,
      errorTracking: { autocapture: false },
    });
  });

  it('keeps its queue in its own MMKV store', async () => {
    startAnalytics(USER, KEY);
    const storage = instances[0]!.options.customStorage;
    storage.setItem('k', 'v');
    expect(storage.getItem('k')).toBe('v');
    expect(storage.getItem('missing')).toBeNull();
  });

  it('sends catalogue events with the common properties', async () => {
    startAnalytics(USER, KEY);
    setCommonProperties({ theme: 'dark', identity: 'grinder', provisional: false });
    track('entry_added', { type: 'spend', category: 'food', amount_band: '1k_4k', offline: true });
    const [event, properties] = instances[0]!.capture.mock.calls[0]!;
    expect(event).toBe('entry_added');
    expect(properties).toMatchObject({
      type: 'spend',
      category: 'food',
      amount_band: '1k_4k',
      offline: true,
      platform: 'ios',
      app_version: '1.0.0',
      build_channel: 'development',
      locale: 'en-IN',
      theme: 'dark',
      identity: 'grinder',
      provisional: false,
      event_version: 1,
    });
    expect(properties.client_ts).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}\+05:30$/);
  });

  it.each([
    ['an exact amount', 'entry_added', { amount_band: 125000 }],
    ['a phone number', 'otp_requested', { channel: '9876543210' }],
    ['free text', 'entry_edited', { fields: ['amount', 'Dinner with Asha'] }],
    ['an email', 'profile_completed', { referral_source: 'a@b.co' }],
    ['a property not in the catalogue', 'entry_added', { note: 'rent' }],
    ['an event not in the catalogue', 'phone_number_added', {}],
  ])('refuses %s (events.md §3 rule 1)', async (_, event, properties) => {
    startAnalytics(USER, KEY);
    expect(() => (track as (e: string, p: object) => void)(event, properties)).toThrow(/analytics/);
    expect(instances[0]!.capture).not.toHaveBeenCalled();
  });

  it('accepts codes, bands, lists of codes, counts and booleans', async () => {
    startAnalytics(USER, KEY);
    track('quiz_step_completed', {
      step: 1,
      unknown_count: 0,
      input_methods: ['slider', 'box'],
      duration_band: '30_59',
      salary_band: '50k_1l',
      extra_income_given: false,
    });
    track('screen_viewed', { screen_id: 'P-Home', entry: 'deep_link' });
    expect(instances[0]!.capture).toHaveBeenCalledTimes(2);
  });

  it('withdrawing opts out at once and forgets the identity (consents.md §7)', async () => {
    startAnalytics(USER, KEY);
    const client = instances[0]!;
    await stopAnalytics({ withdrawn: true });
    expect(client.optOut).toHaveBeenCalled();
    expect(client.flush).not.toHaveBeenCalled();
    expect(client.reset).toHaveBeenCalled();
    expect(client.options.customStorage.getItem('posthog.distinctId')).toBeNull();
    track('screen_viewed', { screen_id: 'P-Home' });
    expect(client.capture).not.toHaveBeenCalled();
  });

  it('signing out sends what is queued, then forgets the identity', async () => {
    startAnalytics(USER, KEY);
    const client = instances[0]!;
    client.options.customStorage.setItem('posthog.distinctId', USER);
    await stopAnalytics({ withdrawn: false });
    expect(client.optOut).not.toHaveBeenCalled();
    expect(client.flush).toHaveBeenCalled();
    expect(client.reset).toHaveBeenCalled();
    expect(client.options.customStorage.getItem('posthog.distinctId')).toBeNull();
  });
});
