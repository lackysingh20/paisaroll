import { render, screen, waitFor } from '@testing-library/react-native';
import { Text } from 'react-native';

import type { TokenStore } from '@/core/api';

import { SessionProvider, useSession } from './SessionProvider';

function Status() {
  const { status, userId } = useSession();
  return <Text>{`${status} ${userId ?? 'none'}`}</Text>;
}

const USER = '0193a1b2-7c1a-7b3e-9f00-2a5b6c7d8e9f';

const store = (load: TokenStore['load']): TokenStore => ({
  load,
  save: async () => undefined,
  clear: async () => undefined,
});

describe('SessionProvider', () => {
  it('is signed in, with the user id, when tokens are stored', async () => {
    await render(
      <SessionProvider
        store={store(async () => ({
          accessToken: 'a',
          accessExpiresAt: 1,
          refreshToken: 'r',
          userId: USER,
        }))}
      >
        <Status />
      </SessionProvider>,
    );
    await waitFor(() => expect(screen.getByText(`signedIn ${USER}`)).toBeOnTheScreen());
  });

  it('asks for sign-in again when the stored session has no user id (saved by an older build)', async () => {
    await render(
      <SessionProvider
        store={store(
          async () =>
            ({ accessToken: 'a', accessExpiresAt: 1, refreshToken: 'r' }) as unknown as Awaited<
              ReturnType<TokenStore['load']>
            >,
        )}
      >
        <Status />
      </SessionProvider>,
    );
    await waitFor(() => expect(screen.getByText('signedOut none')).toBeOnTheScreen());
  });

  it('is signed out when nothing is stored', async () => {
    await render(
      <SessionProvider store={store(async () => null)}>
        <Status />
      </SessionProvider>,
    );
    await waitFor(() => expect(screen.getByText('signedOut none')).toBeOnTheScreen());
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
    await waitFor(() => expect(screen.getByText('signedOut none')).toBeOnTheScreen());
  });
});
