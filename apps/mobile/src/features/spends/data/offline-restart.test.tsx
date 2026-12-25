/**
 * What screens.md marks O (offline: cached content) and a restart must not lose (offline-sync.md §1).
 * The app's own session, database and sync providers run here on the test phone's files: the copy has
 * to be in the encrypted database, and to leave the phone with it.
 */
import { act, render, screen, waitFor } from '@testing-library/react-native';
import * as ExpoSQLite from 'expo-sqlite';
import { useEffect } from 'react';
import { Text } from 'react-native';
import { createMMKV } from 'react-native-mmkv';

import type { SqliteMock } from '../../../../__mocks__/expo-sqlite';

import { createSecureTokenStore } from '@/core/api';
import { TransportError } from '@/core/api/errors';
import { platformFetch } from '@/core/api/platform-fetch';
import { OutboxProvider, useOutbox } from '@/core/outbox';
import { SessionProvider, useSession, type Session } from '@/core/session/SessionProvider';
import { usePlan } from '@/features/bridge/plan-data';
import { useGoalDeposits } from '@/features/goals/data/goals';
import { useCoinHistory } from '@/features/rewards/data/rewards';

import { forgetMemory } from './remote';

const { testing } = ExpoSQLite as unknown as SqliteMock;

jest.mock('@/core/api/platform-fetch', () => ({ platformFetch: jest.fn() }));
jest.mock('expo-router', () => ({
  useFocusEffect: (effect: () => void) => {
    const { useEffect: run } = jest.requireActual<typeof import('react')>('react');
    run(effect, [effect]);
  },
}));

const ASHA = '0193a1b2-7c1a-7b3e-9f00-2a5b6c7d8e9f';
const RAVI = '0193a1b2-7c1a-7b3e-9f00-2a5b6c7d8eaa';

type Shown = { kind: string; offline?: boolean };
const READS: [screen: string, use: () => Shown][] = [
  ['P-Plan', () => usePlan().state],
  ['P-CoinHistory', () => useCoinHistory().state],
  ['P-GoalDetail, the deposits', () => useGoalDeposits('goal').state],
];

let online: boolean;
/** One answer that fits every read, with whose it is in each part. */
const answer = (whose: string) => ({
  of: whose,
  answers: { of: whose },
  entries: [{ id: 'c1', of: whose }],
  deposits: [{ id: 'd1', of: whose }],
  nextCursor: null,
});

let session: Session;
function App({ use }: { use: () => Shown }) {
  const current = useSession();
  const outbox = useOutbox();
  const shown = use();
  useEffect(() => {
    session = current;
  });
  return (
    <>
      <Text>{`${current.status}:${outbox ? 'db' : 'no-db'}`}</Text>
      <Text testID="shown">{JSON.stringify(shown)}</Text>
    </>
  );
}
const open = (use: () => Shown) =>
  render(
    <SessionProvider>
      <OutboxProvider>
        <App use={use} />
      </OutboxProvider>
    </SessionProvider>,
  );
const shown = () => JSON.parse(screen.getByTestId('shown').props.children as string) as Shown;
const signedInAs = (userId: string) =>
  createSecureTokenStore().save({
    accessToken: userId,
    accessExpiresAt: Date.now() + 3_600_000,
    refreshToken: 'r',
    userId,
  });
/** The app was closed: only what is on the phone is left. */
async function restart(use: () => Shown) {
  await screen.unmount();
  forgetMemory();
  await open(use);
  await waitFor(() => expect(screen.getByText('signedIn:db')).toBeOnTheScreen());
}
async function seenOnlineBy(userId: string, use: () => Shown) {
  await signedInAs(userId);
  await open(use);
  await waitFor(() => expect(screen.getByText('signedIn:db')).toBeOnTheScreen());
  await waitFor(() => expect(shown()).toMatchObject({ kind: 'ready', offline: false }));
}
/** Every value in every unencrypted store. */
const inPlainStorage = () =>
  ['home', 'you', 'telemetry', 'config', 'prefs', 'push', 'db', 'quiz', 'referral']
    .map((id) => createMMKV({ id: `paisaroll.${id}` }))
    .flatMap((store) => store.getAllKeys().map((key) => store.getString(key)))
    .join();

beforeEach(() => {
  testing.reset();
  forgetMemory();
  online = true;
  (platformFetch as jest.Mock).mockImplementation(async (req: Request) => {
    if (!online) throw new TransportError('network');
    const { pathname } = new URL(req.url);
    if (pathname === '/entries')
      return Response.json({ changes: [], nextCursor: 'c', hasMore: false, syncEpoch: 1 });
    if (pathname === '/auth/logout') return new Response(null, { status: 204 });
    const whose = req.headers.get('Authorization') === `Bearer ${ASHA}` ? 'asha' : 'ravi';
    return Response.json(answer(whose));
  });
});

describe.each(READS)('%s', (_, use) => {
  it('offline after a restart, shows the last copy, marked as saved', async () => {
    await seenOnlineBy(ASHA, use);
    online = false;
    await restart(use);
    await waitFor(() => expect(shown()).toMatchObject({ kind: 'ready', offline: true }));
    expect(JSON.stringify(shown())).toContain('asha');
  });

  it('keeps its copy in the encrypted database only', async () => {
    await seenOnlineBy(ASHA, use);
    expect(inPlainStorage()).not.toContain('asha');
  });

  it.each<[string, () => Promise<void>]>([
    ['signing out', () => session.signOut()],
    ['deleting the account', () => session.signOutDeletedAccount('2027-01-19T00:00:00+05:30')],
  ])('%s removes the copy, for the same person too', async (_how, leave) => {
    await seenOnlineBy(ASHA, use);
    online = false;
    await restart(use);
    await waitFor(() => expect(JSON.stringify(shown())).toContain('asha'));
    await act(leave);
    await waitFor(() => expect(testing.exists(`user-${ASHA}.db`)).toBe(false));

    await signedInAs(ASHA);
    await restart(use);
    await waitFor(() => expect(shown().kind).toBe('offline'));
  });

  it('the next person sees nothing of it, even when the server ended the session', async () => {
    await seenOnlineBy(ASHA, use);
    online = false;
    await signedInAs(RAVI);
    await restart(use);
    await waitFor(() => expect(shown().kind).toBe('offline'));
    expect(testing.exists(`user-${ASHA}.db`)).toBe(false);
  });
});
