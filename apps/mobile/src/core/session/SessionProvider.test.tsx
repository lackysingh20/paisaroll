import { render, screen, waitFor } from '@testing-library/react-native';
import { Text } from 'react-native';

import type { TokenStore } from '@/core/api';

import { SessionProvider, useSession } from './SessionProvider';

function Status() {
  return <Text>{useSession().status}</Text>;
}

const store = (load: TokenStore['load']): TokenStore => ({
  load,
  save: async () => undefined,
  clear: async () => undefined,
});

describe('SessionProvider', () => {
  it('is signed in when tokens are stored', async () => {
    await render(
      <SessionProvider
        store={store(async () => ({ accessToken: 'a', accessExpiresAt: 1, refreshToken: 'r' }))}
      >
        <Status />
      </SessionProvider>,
    );
    await waitFor(() => expect(screen.getByText('signedIn')).toBeOnTheScreen());
  });

  it('is signed out when nothing is stored', async () => {
    await render(
      <SessionProvider store={store(async () => null)}>
        <Status />
      </SessionProvider>,
    );
    await waitFor(() => expect(screen.getByText('signedOut')).toBeOnTheScreen());
  });

  it('treats an unreadable Keychain/Keystore as signed out instead of loading forever', async () => {
    await render(
      <SessionProvider
        store={store(async () => {
          throw new Error('A required entitlement is not present.');
        })}
      >
        <Status />
      </SessionProvider>,
    );
    await waitFor(() => expect(screen.getByText('signedOut')).toBeOnTheScreen());
  });
});
