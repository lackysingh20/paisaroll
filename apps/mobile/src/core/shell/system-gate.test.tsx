import { ThemeProvider } from '@paisaroll/ui';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { Linking, Text } from 'react-native';

import type { components } from '@/core/api';
import { platformFetch } from '@/core/api/platform-fetch';
import { ConfigProvider } from '@/core/config';
import { SessionProvider } from '@/core/session/SessionProvider';
import '@/core/strings';

import { SystemGate, SystemGateBoundary, type SystemGateProps } from './SystemGate';
import { isOlder, storeUrl, systemGate } from './system-gate';

jest.mock('@/core/api/platform-fetch', () => ({ platformFetch: jest.fn() }));

type AppConfig = components['schemas']['AppConfig'];

const config = (
  min: { android: string; ios: string } = { android: '0.0.0', ios: '0.0.0' },
  flags: Record<string, boolean> = {},
  values: AppConfig['values'] = {},
): AppConfig => ({
  configVersion: 1,
  flags: { plusEnabled: false, partnerProductsEnabled: false, ...flags },
  minSupportedAppVersion: min,
  values,
});

describe('isOlder', () => {
  it('compares versions number by number, not as text', () => {
    expect(isOlder('1.9.0', '1.10.0')).toBe(true);
    expect(isOlder('1.10.0', '1.9.0')).toBe(false);
    expect(isOlder('1.2.3', '1.2.3')).toBe(false);
    expect(isOlder('1.2', '1.2.1')).toBe(true);
    expect(isOlder('2.0.0', '1.99.99')).toBe(false);
  });

  it('never blocks on a version it cannot read', () => {
    expect(isOlder('1.0.0', 'soon')).toBe(false);
    expect(isOlder('dev', '1.0.0')).toBe(false);
  });
});

describe('systemGate (PRD §12.1)', () => {
  it('asks for an update when the installed version is below this platform’s minimum', () => {
    const c = config({ android: '1.2.0', ios: '1.0.0' });
    expect(systemGate(c, 'android', '1.1.9')).toBe('update');
    expect(systemGate(c, 'ios', '1.1.9')).toBeNull();
  });

  it('pauses the app while maintenance mode is on', () => {
    expect(systemGate(config(undefined, { maintenanceMode: true }), 'ios', '1.0.0')).toBe('paused');
  });

  it('puts the update first: retrying cannot help an old version', () => {
    const c = config({ android: '2.0.0', ios: '2.0.0' }, { maintenanceMode: true });
    expect(systemGate(c, 'android', '1.0.0')).toBe('update');
  });

  it('lets the app open with no config yet (first launch offline)', () => {
    expect(systemGate(null, 'android', '1.0.0')).toBeNull();
  });
});

describe('storeUrl', () => {
  it('opens the Play listing on Android', () => {
    expect(storeUrl(config(), 'android')).toBe('market://details?id=com.paisaroll.app');
  });

  it('opens the App Store page the config names on iOS', () => {
    expect(
      storeUrl(config(undefined, {}, { 'store.iosUrl': 'https://apps.apple.com/app/id1' }), 'ios'),
    ).toBe('https://apps.apple.com/app/id1');
    expect(storeUrl(config(), 'ios')).toBeNull();
  });
});

const show = async (props: SystemGateProps) => {
  await render(
    <ThemeProvider scheme="light">
      <SystemGate {...props} />
    </ThemeProvider>,
  );
};

describe('<SystemGate />', () => {
  it('update: says so and opens the store', async () => {
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    await show({
      kind: 'update',
      url: 'market://details?id=com.paisaroll.app',
      onRetry: jest.fn(),
    });
    expect(screen.getByText('Update PaisaRoll to keep going')).toBeTruthy();
    fireEvent.press(screen.getByTestId('system-gate-update'));
    expect(open).toHaveBeenCalledWith('market://details?id=com.paisaroll.app');
  });

  it('update with no store page known: no button to a dead end', async () => {
    await show({ kind: 'update', url: null, onRetry: jest.fn() });
    expect(screen.queryByTestId('system-gate-update')).toBeNull();
  });

  it('paused: reassures and retries', async () => {
    const retry = jest.fn();
    await show({ kind: 'paused', url: null, onRetry: retry });
    expect(
      screen.getByText('PaisaRoll is taking a short break. Your data is safe. Try again soon.'),
    ).toBeTruthy();
    fireEvent.press(screen.getByTestId('system-gate-retry'));
    expect(retry).toHaveBeenCalled();
  });
});

it.each(['update', 'paused'] as const)('%s shows its art, as decoration', async (kind) => {
  await show({ kind, url: null, onRetry: jest.fn() });
  expect(screen.queryByTestId('art')).toBeNull();
  const art = screen.getByTestId('art', { includeHiddenElements: true });
  expect(JSON.stringify(art.props.source)).toContain('toolbox.webp');
});

describe('<SystemGateBoundary /> (the root layout wraps every route in it)', () => {
  const noSession = {
    load: async () => null,
    save: async () => undefined,
    clear: async () => undefined,
  };

  async function launch(served: AppConfig) {
    (platformFetch as jest.Mock).mockImplementation(async () => Response.json(served));
    await render(
      <ThemeProvider scheme="light">
        <SessionProvider store={noSession}>
          <ConfigProvider>
            <SystemGateBoundary>
              <Text>the app</Text>
            </SystemGateBoundary>
          </ConfigProvider>
        </SessionProvider>
      </ThemeProvider>,
    );
  }

  it('shows the app when nothing blocks it', async () => {
    await launch(config());
    expect(await screen.findByText('the app')).toBeTruthy();
    expect(screen.queryByTestId('system-gate')).toBeNull();
  });

  it('shows only the gate once the config asks for a newer version', async () => {
    await launch(config({ android: '99.0.0', ios: '99.0.0' }));
    expect(await screen.findByTestId('system-gate')).toBeTruthy();
    expect(screen.queryByText('the app')).toBeNull();
  });

  it('Retry fetches the config again and lets the app back in when the pause ends', async () => {
    await launch(config(undefined, { maintenanceMode: true }));
    await screen.findByTestId('system-gate-retry');
    (platformFetch as jest.Mock).mockImplementation(async () => Response.json(config()));
    fireEvent.press(screen.getByTestId('system-gate-retry'));
    expect(await screen.findByText('the app')).toBeTruthy();
  });
});
