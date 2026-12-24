/**
 * Everything the app writes on the phone, and what is left of it after a member logs out, after the
 * server ends the session, and after they delete the account (retention.md §10; offline-sync.md §12).
 * A new store or secure item fails the first tests until it has a row here.
 */
import { act, render, screen, waitFor } from '@testing-library/react-native';
import * as ExpoSQLite from 'expo-sqlite';
import * as SecureStore from 'expo-secure-store';
import { useEffect } from 'react';
import { Text } from 'react-native';
import { createMMKV } from 'react-native-mmkv';

import type { SqliteMock } from '../../__mocks__/expo-sqlite';

import { createSecureTokenStore } from '@/core/api';
import { platformFetch } from '@/core/api/platform-fetch';
import { savePendingReferral } from '@/core/auth/referral';
import { ConfigProvider } from '@/core/config';
import { OutboxProvider, useOutbox } from '@/core/outbox';
import { setHapticsEnabled } from '@/core/prefs';
import { SessionProvider, useSession, type Session } from '@/core/session/SessionProvider';
import { TelemetryProvider } from '@/core/telemetry';

import { useForgetUser } from './forget-user';
import { markPromptDue } from './home/model/prompts';
import { saveVisit } from './home/model/what-changed';
import { markIntroSeen } from './intro/model/introSeen';
import { resetDraftStoreForTests, saveDraft } from './quiz/model/draft-store';
import { PARITY } from './quiz/model/fixtures';
import { memoryCache } from './spends/data/remote';
import { keepPreview, previewOf, type StatementPreview } from './statements/data/preview';
import { rememberExport } from './you/data/account';

const { testing } = ExpoSQLite as unknown as SqliteMock;

jest.mock('@/core/api/platform-fetch', () => ({ platformFetch: jest.fn() }));
jest.mock('posthog-react-native', () => ({
  __esModule: true,
  // Like the real one, it queues events in the storage it is given.
  default: jest.fn().mockImplementation(function (this: object, _key: string, options) {
    options.customStorage.setItem('queue', '[]');
    Object.assign(this, {
      capture: jest.fn(),
      optOut: jest.fn(),
      reset: jest.fn(),
      flush: jest.fn(async () => undefined),
    });
  }),
}));
/** The document picker's copies: `<cache>/DocumentPicker/…` on Android and iOS. */
const mockCopies = new Set<string>();
jest.mock('expo-file-system', () => ({
  Paths: { cache: 'file:///cache' },
  File: jest.fn(),
  Directory: jest.fn().mockImplementation((...parts: string[]) => {
    const path = `${parts.join('/')}/`;
    const inside = () => [...mockCopies].filter((f) => f.startsWith(path));
    return {
      get exists() {
        return inside().length > 0;
      },
      delete: () => inside().forEach((f) => mockCopies.delete(f)),
    };
  }),
}));

const USER = '0193a1b2-7c1a-7b3e-9f00-2a5b6c7d8e9f';
const OTHER = '0193a1b2-7c1a-7b3e-9f00-2a5b6c7d8e00';
const STATEMENT = '0193a1b2-0000-7000-8000-0000000000aa';
const COPY = 'file:///cache/DocumentPicker/statement.pdf';
const CONFIG = {
  configVersion: 1,
  flags: { plusEnabled: false, partnerProductsEnabled: false },
  minSupportedAppVersion: { android: '0.0.0', ios: '0.0.0' },
  values: {},
};

type Left = 'kept' | 'gone';
interface Row {
  /** The MMKV id, or the item's name in secure storage. */
  store: string;
  key: string;
  holds: string;
  logOut: Left;
  sessionEnded: Left;
  accountDeleted: Left;
}
const row = (
  store: string,
  key: string,
  holds: string,
  [logOut, sessionEnded, accountDeleted]: [Left, Left, Left],
): Row => ({ store, key, holds, logOut, sessionEnded, accountDeleted });
const GONE: [Left, Left, Left] = ['gone', 'gone', 'gone'];
/** Belongs to the phone or the install, not to a member. */
const KEPT: [Left, Left, Left] = ['kept', 'kept', 'kept'];
/** "Shown once" and the like: the same member may come back, unless they deleted the account. */
const UNTIL_DELETED: [Left, Left, Left] = ['kept', 'kept', 'gone'];

const SECURE = 'secure storage';
const TABLE: Row[] = [
  row(SECURE, 'paisaroll.session.v1', 'access and refresh tokens, member id', GONE),
  row(SECURE, 'paisaroll.device.v1', 'random install id', KEPT),
  row(SECURE, 'paisaroll.dbkey.v1', 'database key', KEPT),
  row(SECURE, 'paisaroll.quizDraftKey', 'quiz draft key', KEPT),
  // Written only by account deletion, for P-Welcome's banner, which removes it once shown.
  row(SECURE, 'paisaroll.signedOutNotice.v1', 'the erase date', ['gone', 'gone', 'kept']),

  row('paisaroll.quiz', 'draft', 'quiz answers (encrypted)', GONE),
  row('paisaroll.home', 'lastVisit', 'member id, coins, streak, ids still syncing', GONE),
  row('paisaroll.analytics', 'queue', 'events waiting to be sent', GONE),
  // A forced sign-out keeps the encrypted database, so it must still know whose it is.
  row('paisaroll.db', 'owner', 'member id', ['gone', 'kept', 'gone']),

  row('paisaroll.home', `prompt.analyticsCard.${USER}`, 'shown or not', UNTIL_DELETED),
  row('paisaroll.you', `export.${USER}`, 'id of the last export', UNTIL_DELETED),
  row('paisaroll.telemetry', 'consent.analytics', 'member id, analytics yes or no', UNTIL_DELETED),
  row('paisaroll.push', 'lastAccount', 'member id', UNTIL_DELETED),

  row('paisaroll.home', `prompt.analyticsCard.${OTHER}`, "another member's flags", KEPT),
  row('paisaroll.config', 'appConfig.v1', 'public settings', KEPT),
  row('paisaroll.install', 'installed', 'a flag', KEPT),
  row('paisaroll.onboarding', 'introSeen', 'a flag', KEPT),
  row('paisaroll.prefs', 'haptics.enabled', 'a switch', KEPT),
  row('paisaroll.referral', 'pending', 'invite code for the next sign-up', KEPT),
];

const mmkv = (id: string) => {
  const s = createMMKV({ id });
  return (key: string) => s.getString(key) ?? s.getBoolean(key);
};
async function has(r: Row): Promise<boolean> {
  if (r.store === SECURE) return (await SecureStore.getItemAsync(r.key)) !== null;
  return mmkv(r.store)(r.key) !== undefined;
}
async function left(rows: Row[]): Promise<Record<string, Left>> {
  const out: Record<string, Left> = {};
  for (const r of rows) out[`${r.store} ${r.key}`] = (await has(r)) ? 'kept' : 'gone';
  return out;
}
const expected = (end: 'logOut' | 'sessionEnded' | 'accountDeleted') =>
  Object.fromEntries(TABLE.map((r) => [`${r.store} ${r.key}`, r[end]]));

let session: Session;
function App() {
  useForgetUser();
  const current = useSession();
  const outbox = useOutbox();
  useEffect(() => {
    session = current;
  }, [current]);
  return <Text>{`${current.status}:${outbox ? 'db' : 'no-db'}`}</Text>;
}

let ended = false;
const realKey = process.env.EXPO_PUBLIC_POSTHOG_KEY;

beforeEach(async () => {
  testing.reset();
  resetDraftStoreForTests();
  mockCopies.clear();
  ended = false;
  process.env.EXPO_PUBLIC_POSTHOG_KEY = 'phc_test';
  // Made once per run of the app, so only the first test would write it.
  await SecureStore.setItemAsync('paisaroll.device.v1', 'device-1');
  (platformFetch as jest.Mock).mockImplementation(async (req: Request) => {
    const path = new URL(req.url).pathname;
    if (path === '/config') return Response.json(CONFIG);
    if (ended) {
      return Response.json(
        { error: { code: 'session_revoked', message: 'Please sign in again.' } },
        { status: 401 },
      );
    }
    if (path === '/consents') {
      return Response.json({ consents: [{ type: 'analytics', status: 'granted' }] });
    }
    if (path === '/auth/logout') return new Response(null, { status: 204 });
    if (path === '/entries') {
      return Response.json({ changes: [], nextCursor: 'c1:0', hasMore: false, syncEpoch: 1 });
    }
    return new Response(null, { status: 404 });
  });
  await createSecureTokenStore().save({
    accessToken: 'a',
    accessExpiresAt: Date.now() + 3_600_000,
    refreshToken: 'r',
    userId: USER,
  });
});
afterEach(() => {
  process.env.EXPO_PUBLIC_POSTHOG_KEY = realKey;
  (platformFetch as jest.Mock).mockReset();
});

/** Signed in, having used every feature that writes something. */
async function usedPhone() {
  await render(
    <SessionProvider>
      <ConfigProvider>
        <TelemetryProvider>
          <OutboxProvider>
            <App />
          </OutboxProvider>
        </TelemetryProvider>
      </ConfigProvider>
    </SessionProvider>,
  );
  await waitFor(() => expect(screen.getByText('signedIn:db')).toBeOnTheScreen());
  await saveDraft({ answers: PARITY, step: 1, finished: false });
  saveVisit({ userId: USER, day: '2026-12-20', coins: 120, streak: 6, pendingIds: ['e1'] });
  markPromptDue(USER, 'analyticsCard');
  markPromptDue(OTHER, 'analyticsCard');
  rememberExport(USER, 'x1');
  createMMKV({ id: 'paisaroll.push' }).set('lastAccount', USER); // useNotificationTaps
  markIntroSeen();
  setHapticsEnabled(false);
  savePendingReferral('ASHA2345');
  keepPreview({ statementId: STATEMENT } as StatementPreview);
  memoryCache('you.me').save({ name: 'Asha' });
  mockCopies.add(COPY);
  const before = TABLE.filter((r) => !r.key.includes('signedOutNotice'));
  await waitFor(async () => expect(Object.values(await left(before))).not.toContain('gone'));
  expect(testing.exists(`user-${USER}.db`)).toBe(true);
}

describe('the table', () => {
  // The app's tsconfig has no Node types.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { readdirSync, readFileSync } = require('node:fs') as {
    readdirSync(path: string, options: { recursive: true }): string[];
    readFileSync(path: string, encoding: 'utf8'): string;
  };
  const sources = readdirSync('src', { recursive: true })
    .filter((f) => /\.tsx?$/.test(f) && !/\.test\.tsx?$/.test(f))
    .map((f) => readFileSync(`src/${f}`, 'utf8'));
  const found = (pattern: RegExp) => [
    ...new Set(sources.flatMap((s) => [...s.matchAll(pattern)].map((m) => m[1]!))),
  ];

  it('has every MMKV store the app opens', () => {
    const opened = [...found(/createMMKV\(\{ id: '([^']+)'/g), ...found(/STORE_ID = '([^']+)'/g)];
    const listed = new Set(TABLE.map((r) => r.store).filter((s) => s !== SECURE));
    expect(opened.sort()).toEqual([...listed].sort());
  });

  it('has every item the app puts in secure storage', () => {
    const files = sources.filter((s) => s.includes('SecureStore.setItemAsync('));
    const names = files.map((s) => /KEY(?:_NAME)? = '([^']+)'/.exec(s));
    const listed = TABLE.filter((r) => r.store === SECURE).map((r) => r.key);
    expect(names.map((m) => m?.[1]).sort()).toEqual(listed.sort());
  });
});

describe('what is left on the phone', () => {
  const memoryIsEmpty = () => {
    expect(memoryCache('you.me').read()).toBeUndefined();
    expect(previewOf(STATEMENT)).toBeUndefined();
    expect([...mockCopies]).toEqual([]);
  };

  it('after Log out', async () => {
    await usedPhone();
    await act(() => session.signOut());
    await waitFor(async () => expect(await left(TABLE)).toEqual(expected('logOut')));
    expect(testing.exists(`user-${USER}.db`)).toBe(false);
    memoryIsEmpty();
  });

  it('after the server ends the session: the encrypted database stays for the same member', async () => {
    await usedPhone();
    ended = true;
    await act(async () => void (await session.api.GET('/me').catch(() => undefined)));
    await waitFor(async () => expect(await left(TABLE)).toEqual(expected('sessionEnded')));
    expect(testing.exists(`user-${USER}.db`)).toBe(true);
    memoryIsEmpty();
  });

  it('after the account is deleted', async () => {
    await usedPhone();
    await act(() => session.signOutDeletedAccount('2027-01-19T00:00:00+05:30'));
    await waitFor(async () => expect(await left(TABLE)).toEqual(expected('accountDeleted')));
    expect(testing.exists(`user-${USER}.db`)).toBe(false);
    memoryIsEmpty();
  });
});

it('a statement copied by a run that was closed part-way goes at the next launch', async () => {
  mockCopies.add(COPY);
  await render(
    <SessionProvider>
      <ConfigProvider>
        <App />
      </ConfigProvider>
    </SessionProvider>,
  );
  await waitFor(() => expect([...mockCopies]).toEqual([]));
});
