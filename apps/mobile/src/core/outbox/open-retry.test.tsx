/** The phone's database that couldn't be opened at launch (storage full) opens when the app is back. */
import { act, render, screen, waitFor } from '@testing-library/react-native';
import * as ExpoSQLite from 'expo-sqlite';
import { useEffect } from 'react';
import { AppState, Text, type AppStateStatus } from 'react-native';

import type { SqliteMock } from '../../../__mocks__/expo-sqlite';

import { createSecureTokenStore } from '@/core/api';
import { loadDeviceId } from '@/core/api/device';
import { platformFetch } from '@/core/api/platform-fetch';
import { openUserDatabase } from '@/core/db';
import { SessionProvider, useSession, type Session } from '@/core/session/SessionProvider';

import { OutboxProvider, useOutbox } from './OutboxProvider';
import { createOutboxStore } from './store';
import { spend } from './testing/sync-harness';

const { testing } = ExpoSQLite as unknown as SqliteMock;
jest.mock('@/core/api/platform-fetch', () => ({ platformFetch: jest.fn() }));

const USER = '0193a1b2-7c1a-7b3e-9f00-2a5b6c7d8e9f';
let session: Session;
const listeners = new Set<(state: AppStateStatus) => void>();
const comeBack = () => act(async () => listeners.forEach((l) => l('active')));

function App() {
  const outbox = useOutbox();
  const current = useSession();
  useEffect(() => {
    session = current;
  });
  return <Text>{outbox ? `${outbox.status().pending} waiting` : `${current.status}: closed`}</Text>;
}

beforeAll(() => loadDeviceId());
beforeEach(async () => {
  testing.reset();
  listeners.clear();
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_type, listener) => {
    listeners.add(listener);
    return { remove: () => void listeners.delete(listener) } as never;
  });
  (platformFetch as jest.Mock).mockRejectedValue(new Error('offline'));
  // One entry saved before the storage filled up.
  const opened = await openUserDatabase(USER);
  createOutboxStore(opened.db, { now: Date.now }).createEntry(spend(10_000));
  opened.close();
  await createSecureTokenStore().save({
    accessToken: 'a',
    accessExpiresAt: Date.now() + 3_600_000,
    refreshToken: 'r',
    userId: USER,
  });
});
afterEach(() => jest.restoreAllMocks());

/** The database opens, then its first write fails, as on a full phone. */
async function launchFull() {
  const real = ExpoSQLite.openDatabaseSync;
  const open = jest.spyOn(ExpoSQLite, 'openDatabaseSync').mockImplementation((name) => {
    const client = real(name);
    const prepare = client.prepareSync.bind(client);
    client.prepareSync = (source: string) => {
      if (/^\s*insert/i.test(source)) throw new Error('database or disk is full');
      return prepare(source);
    };
    return client;
  });
  await render(
    <SessionProvider>
      <OutboxProvider>
        <App />
      </OutboxProvider>
    </SessionProvider>,
  );
  await waitFor(() => expect(open).toHaveBeenCalled());
  await act(async () => void (await new Promise((done) => setTimeout(done, 0))));
  expect(screen.getByText('signedIn: closed')).toBeOnTheScreen();
  return open;
}

it('with its unsent changes, without closing the app', async () => {
  const open = await launchFull();
  await comeBack(); // still full
  expect(screen.getByText('signedIn: closed')).toBeOnTheScreen();

  open.mockRestore();
  await comeBack();
  expect(await screen.findByText('1 waiting')).toBeOnTheScreen();
});

it('signing out while it is closed still removes it from the phone', async () => {
  await launchFull();
  await act(() => session.signOut());
  await waitFor(() => expect(testing.exists(`user-${USER}.db`)).toBe(false));
});
