/**
 * A refused statement can be sent again without choosing the file again (owner, question 18): the
 * picked PDF stays until the screen closes, and goes then, or as soon as it has been read.
 * The file here behaves like a real one: once deleted, it can't be read.
 */
import { screen, userEvent, waitFor } from '@testing-library/react-native';
import { getDocumentAsync } from 'expo-document-picker';
import { renderRouter } from 'expo-router/testing-library';

import { createSecureTokenStore } from '@/core/api';
import { platformFetch } from '@/core/api/platform-fetch';

import { resetPreviewsForTests } from './data/preview';

jest.mock('@/core/api/platform-fetch', () => ({ platformFetch: jest.fn() }));
jest.mock('@/core/outbox/OutboxProvider', () =>
  jest
    .requireActual<typeof import('@/features/spends/testing/memory-outbox')>(
      '@/features/spends/testing/memory-outbox',
    )
    .mockOutboxProvider(),
);
jest.mock('expo-document-picker', () => ({ getDocumentAsync: jest.fn() }));
const mockDisk = new Map<string, Uint8Array>();
jest.mock('expo-file-system', () => ({
  Paths: { cache: 'file:///cache' },
  File: jest.fn((uri: string) => ({
    uri,
    bytes: async () => {
      const bytes = mockDisk.get(uri);
      if (!bytes) throw new Error(`No such file: ${uri}`);
      return bytes;
    },
    delete: () => {
      if (!mockDisk.delete(uri)) throw new Error(`No such file: ${uri}`);
    },
  })),
  Directory: jest.fn((...parts: string[]) => {
    const inside = () => [...mockDisk.keys()].filter((f) => f.startsWith(`${parts.join('/')}/`));
    return {
      get exists() {
        return inside().length > 0;
      },
      delete: () => inside().forEach((f) => mockDisk.delete(f)),
    };
  }),
}));

const PDF = new Uint8Array([0x25, 0x50, 0x44, 0x46]);
const COPY = 'file:///cache/DocumentPicker/hdfc.pdf';
const ID = '0193a1b2-0000-7000-8000-0000000000aa';
const refused = (status: number, code: string, message: string) => () =>
  Response.json({ error: { code, message, requestId: 'r1' } }, { status });
const read = () =>
  Response.json({
    statementId: ID,
    bank: 'HDFC',
    period: { from: '2026-06-01', to: '2026-12-06' },
    monthsCovered: 6,
    warnings: [],
    pattern: {
      averageMonthlySpendPaise: 3_200_000,
      monthlyTotals: [],
      topCategories: [],
      usualByCategory: [],
    },
    found: { salary: null, bills: [], closingBalance: null },
    thisCycleDebits: [],
  });

type Part = { bytes?: () => Promise<Uint8Array> };
/** What reached the server, per request. */
let sent: { file: Uint8Array; password: unknown }[];
let answers: (() => Response)[];
const realFetch = globalThis.fetch;
const RealFormData = globalThis.FormData;

beforeEach(async () => {
  mockDisk.clear();
  resetPreviewsForTests();
  sent = [];
  answers = [];
  globalThis.FormData = class {
    _parts: [string, unknown][] = [];
    append(name: string, value: unknown) {
      this._parts.push([name, value]);
    }
  } as unknown as typeof FormData;
  // Like Expo's fetch: the file is read while the request is sent, and a failure there is one of fetch.
  globalThis.fetch = jest.fn(async (_url: string, init: RequestInit) => {
    const parts = Object.fromEntries(
      (init.body as unknown as { _parts: [string, unknown][] })._parts,
    );
    const file = await (parts.file as Part).bytes!();
    sent.push({ file, password: parts.password });
    return answers.shift()!();
  }) as unknown as typeof fetch;
  (platformFetch as jest.Mock).mockImplementation(async (req: Request) =>
    new URL(req.url).pathname === '/config'
      ? Response.json({
          configVersion: 1,
          flags: { plusEnabled: false, partnerProductsEnabled: false },
          minSupportedAppVersion: { android: '0.0.0', ios: '0.0.0' },
          values: { 'consent.statement_processing.version': '2026-12' },
        })
      : new Response(null, { status: 404 }),
  );
  (getDocumentAsync as jest.Mock).mockImplementation(async () => {
    mockDisk.set(COPY, PDF);
    return { canceled: false, assets: [{ uri: COPY, name: 'hdfc.pdf', size: 2_200_000 }] };
  });
  await createSecureTokenStore().save({
    accessToken: 'a',
    accessExpiresAt: Date.now() + 3_600_000,
    refreshToken: 'r',
    userId: '0193a1b2-7c1a-7b3e-9f00-2a5b6c7d8e9f',
  });
});
afterEach(async () => {
  globalThis.fetch = realFetch;
  globalThis.FormData = RealFormData;
  await createSecureTokenStore().clear();
});

/** P-StmtUpload with the file picked and the tick given. */
async function ready() {
  const u = userEvent.setup();
  const app = await renderRouter('./src/app', { initialUrl: '/statement/upload' });
  await u.press(await screen.findByTestId('statement-choose'));
  await screen.findByText('hdfc.pdf');
  await u.press(screen.getByTestId('statement-consent'));
  return { u, app };
}

it('after a wrong password, the right one sends the same file, without choosing it again', async () => {
  answers = [refused(422, 'statement_password_incorrect', 'That password didn’t open it.'), read];
  const { u, app } = await ready();
  await u.type(screen.getByTestId('statement-password'), 'WRONG');
  await u.press(screen.getByTestId('statement-submit'));
  expect(await screen.findByText('That password didn’t open it.')).toBeOnTheScreen();
  expect(screen.getByText('hdfc.pdf')).toBeOnTheScreen();

  await u.clear(screen.getByTestId('statement-password'));
  await u.type(screen.getByTestId('statement-password'), 'RIGHT');
  await u.press(screen.getByTestId('statement-submit'));

  await waitFor(() => expect(app.getPathname()).toBe(`/statement/${ID}/pattern`));
  expect(sent).toEqual([
    { file: PDF, password: 'WRONG' },
    { file: PDF, password: 'RIGHT' },
  ]);
  expect(getDocumentAsync).toHaveBeenCalledTimes(1);
  expect([...mockDisk.keys()]).toEqual([]); // read once: nothing left on the phone
});

it('after the connection drops, the same file can be sent again', async () => {
  answers = [
    () => {
      throw new TypeError('Network request failed');
    },
    read,
  ];
  const { u, app } = await ready();
  await u.press(screen.getByTestId('statement-submit'));
  await waitFor(() => expect(screen.getByTestId('statement-submit')).toBeEnabled());
  await u.press(screen.getByTestId('statement-submit'));
  await waitFor(() => expect(app.getPathname()).toBe(`/statement/${ID}/pattern`));
  expect(sent).toHaveLength(2);
});

it('a refused file still goes when the screen closes', async () => {
  answers = [refused(422, 'statement_password_incorrect', 'That password didn’t open it.')];
  const { u, app } = await ready();
  await u.press(screen.getByTestId('statement-submit'));
  await screen.findByText('That password didn’t open it.');
  expect([...mockDisk.keys()]).toEqual([COPY]);

  await u.press(screen.getByRole('button', { name: 'Close' }));
  await waitFor(() => expect(app.getPathname()).not.toBe('/statement/upload'));
  await waitFor(() => expect([...mockDisk.keys()]).toEqual([]));
});
