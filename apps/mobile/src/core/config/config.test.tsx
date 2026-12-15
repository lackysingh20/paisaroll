import { act, render, screen, waitFor } from '@testing-library/react-native';
import { AppState, Text, type AppStateStatus } from 'react-native';

import type { components } from '@/core/api';
import { platformFetch } from '@/core/api/platform-fetch';
import { SessionProvider } from '@/core/session/SessionProvider';

import { cachedConfig, ConfigProvider, consentVersion, useAppConfig } from '.';

jest.mock('@/core/api/platform-fetch', () => ({ platformFetch: jest.fn() }));

type AppConfig = components['schemas']['AppConfig'];

const config = (version: number, values: AppConfig['values'] = {}): AppConfig => ({
  configVersion: version,
  flags: { plusEnabled: false, partnerProductsEnabled: false },
  minSupportedAppVersion: { android: '0.0.0', ios: '0.0.0' },
  values: { 'consent.terms_privacy.version': '1.0', ...values },
});

function serve(next: () => AppConfig) {
  const requests: Request[] = [];
  (platformFetch as jest.Mock).mockImplementation(async (req: Request) => {
    requests.push(req);
    return Response.json(next());
  });
  return requests;
}

function Probe() {
  const { config: current } = useAppConfig();
  return <Text>{current ? `v${current.configVersion}` : 'none'}</Text>;
}

const noSession = {
  load: async () => null,
  save: async () => undefined,
  clear: async () => undefined,
};

async function renderProvider() {
  await render(
    <SessionProvider store={noSession}>
      <ConfigProvider>
        <Probe />
      </ConfigProvider>
    </SessionProvider>,
  );
}

describe('consentVersion', () => {
  it('reads values["consent.<type>.version"] (consents.md §5)', () => {
    expect(consentVersion(config(1, { 'consent.marketing.version': '1.2' }), 'marketing')).toBe(
      '1.2',
    );
  });

  it('has no version when the config has none, or none as text', () => {
    expect(consentVersion(null, 'terms_privacy')).toBeNull();
    expect(consentVersion(config(1), 'marketing')).toBeNull();
    expect(consentVersion(config(1, { 'consent.marketing.version': 1 }), 'marketing')).toBeNull();
  });
});

describe('ConfigProvider', () => {
  let listener: ((state: AppStateStatus) => void) | undefined;
  beforeEach(() => {
    jest.spyOn(AppState, 'addEventListener').mockImplementation((_event, handler) => {
      listener = handler;
      return { remove: jest.fn() } as never;
    });
  });
  afterEach(() => jest.restoreAllMocks());

  it('fetches /config at launch without a token and keeps it for the next launch', async () => {
    const requests = serve(() => config(4));
    await renderProvider();
    await waitFor(() => expect(screen.getByText('v4')).toBeOnTheScreen());
    expect(new URL(requests[0]!.url).pathname).toBe('/config');
    expect(requests[0]!.headers.get('Authorization')).toBeNull();
    expect(cachedConfig()?.configVersion).toBe(4);
  });

  it('fetches again when the app comes back to the foreground', async () => {
    let version = 5;
    serve(() => config(version));
    await renderProvider();
    await waitFor(() => expect(screen.getByText('v5')).toBeOnTheScreen());
    version = 6;
    await act(async () => listener?.('active'));
    await waitFor(() => expect(screen.getByText('v6')).toBeOnTheScreen());
  });

  it('keeps the last good config when the fetch fails', async () => {
    serve(() => config(7));
    await renderProvider();
    await waitFor(() => expect(screen.getByText('v7')).toBeOnTheScreen());
    (platformFetch as jest.Mock).mockRejectedValue(new Error('offline'));
    await act(async () => listener?.('active'));
    expect(screen.getByText('v7')).toBeOnTheScreen();
  });
});
