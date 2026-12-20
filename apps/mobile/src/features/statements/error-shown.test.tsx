/** `error_shown` where P-StmtUpload and P-StmtReview draw an error (events.md §4.1). */
import { screen, userEvent, waitFor } from '@testing-library/react-native';
import { getDocumentAsync } from 'expo-document-picker';
import { renderRouter } from 'expo-router/testing-library';

import { createSecureTokenStore } from '@/core/api';
import { platformFetch } from '@/core/api/platform-fetch';
import * as analytics from '@/core/telemetry/analytics';
import { resetEntriesOutboxForTests } from '@/features/spends/testing/memory-outbox';

import { resetMemoryCacheForTests } from '../spends/data/remote';
import { resetToastForTests } from '../spends/ui/Toast';
import { keepPreview, resetPreviewsForTests, type StatementPreview } from './data/preview';

jest.mock('@/core/api/platform-fetch', () => ({ platformFetch: jest.fn() }));
jest.mock('@/core/outbox/OutboxProvider', () =>
  jest
    .requireActual<typeof import('@/features/spends/testing/memory-outbox')>(
      '@/features/spends/testing/memory-outbox',
    )
    .mockOutboxProvider(),
);
jest.mock('expo-document-picker', () => ({ getDocumentAsync: jest.fn() }));
const mockDeleteFile = jest.fn();
jest.mock('expo-file-system', () => ({
  File: jest.fn().mockImplementation((uri: string) => ({
    uri,
    bytes: async () => new Uint8Array([0x25, 0x50, 0x44, 0x46]),
    delete: mockDeleteFile,
  })),
}));

const APP = './src/app';
const NOW = Date.UTC(2026, 11, 10, 6, 0);
const ID = '0193a1b2-0000-7000-8000-0000000000aa';
const CONSENT_VERSION = '2026-12';

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const problem = (status: number, code: string, message: string) =>
  json(status, { error: { code, message, requestId: 'r1' } });

type Handler = (req: Request) => Response | Promise<Response>;
function serve(routes: Record<string, Handler>) {
  const all: Record<string, Handler> = {
    'GET /config': () =>
      json(200, {
        configVersion: 1,
        flags: { plusEnabled: false, partnerProductsEnabled: false },
        minSupportedAppVersion: { android: '0.0.0', ios: '0.0.0' },
        values: { 'consent.statement_processing.version': CONSENT_VERSION },
      }),
    ...routes,
  };
  (platformFetch as jest.Mock).mockImplementation(async (req: Request) => {
    const handler = all[`${req.method} ${new URL(req.url).pathname}`];
    return handler ? handler(req) : new Response(null, { status: 404 });
  });
}

const PREVIEW: StatementPreview = {
  statementId: ID,
  bank: 'HDFC',
  period: { from: '2026-06-01', to: '2026-12-06' },
  monthsCovered: 6,
  warnings: ['balance_mismatch'],
  pattern: {
    averageMonthlySpendPaise: 3_200_000,
    monthlyTotals: [
      { month: '2026-07', spentPaise: 3_000_000, partial: false },
      { month: '2026-08', spentPaise: 3_100_000, partial: false },
      { month: '2026-09', spentPaise: 2_900_000, partial: false },
      { month: '2026-10', spentPaise: 4_100_000, partial: false },
      { month: '2026-11', spentPaise: 3_300_000, partial: false },
      { month: '2026-12', spentPaise: 800_000, partial: true },
    ],
    topCategories: [
      { category: 'rent', amountPaise: 1_500_000, percent: 47 },
      { category: 'food', amountPaise: 600_000, percent: 19 },
    ],
    usualByCategory: [{ category: 'food', amountPaise: 600_000 }],
  },
  found: {
    salary: { amountPaise: 5_000_000, dayOfMonth: 1 },
    bills: [
      { key: 'b1', name: 'Rent', amountPaise: 1_500_000, dayOfMonth: 5, category: 'rent' },
      { key: 'b2', name: 'Phone', amountPaise: 59_900, dayOfMonth: 12, category: 'bills' },
    ],
    closingBalance: { amountPaise: 2_100_000, on: '2026-12-06' },
  },
  thisCycleDebits: [
    {
      date: '2026-12-02',
      amountPaise: 25_000,
      category: 'food',
      description: 'SWIGGY XXXX',
      likelyDuplicate: false,
    },
    {
      date: '2026-12-03',
      amountPaise: 8_000,
      category: 'travel',
      description: 'UBER XXXX',
      likelyDuplicate: true,
    },
  ],
};

const pick = (asset: { name: string; size?: number; mimeType?: string }) =>
  (getDocumentAsync as jest.Mock).mockResolvedValue({
    canceled: false,
    assets: [{ uri: 'file:///cache/statement.pdf', lastModified: NOW, ...asset }],
  });

const user = () => userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
let uploads: { url: string; init: RequestInit }[];
let uploadAnswer: () => Response;
const realFetch = globalThis.fetch;
const RealFormData = globalThis.FormData;
/** React Native's FormData keeps its parts in `_parts`; Expo's runtime patches append for that. */
class NativeFormData {
  _parts: [string, unknown][] = [];
  append(name: string, value: unknown) {
    this._parts.push([name, value]);
  }
}

beforeEach(async () => {
  jest.useFakeTimers({ now: NOW, advanceTimers: true });
  resetEntriesOutboxForTests();
  resetMemoryCacheForTests();
  resetPreviewsForTests();
  resetToastForTests();
  mockDeleteFile.mockClear();
  uploads = [];
  uploadAnswer = () => json(200, PREVIEW);
  globalThis.FormData = NativeFormData as unknown as typeof FormData;
  globalThis.fetch = jest.fn(async (url: string, init: RequestInit) => {
    uploads.push({ url, init });
    return uploadAnswer();
  }) as unknown as typeof fetch;
  serve({});
  await createSecureTokenStore().save({
    accessToken: 'a',
    accessExpiresAt: NOW + 3_600_000,
    refreshToken: 'r',
    userId: '0193a1b2-7c1a-7b3e-9f00-2a5b6c7d8e9f',
  });
});

afterEach(async () => {
  globalThis.fetch = realFetch;
  globalThis.FormData = RealFormData;
  jest.useRealTimers();
  await createSecureTokenStore().clear();
});

describe('error_shown (events.md §4.1)', () => {
  let track: jest.SpyInstance;
  const shown = () =>
    track.mock.calls
      .filter(([name]) => name === 'error_shown')
      .map(([, props]) => props as unknown);
  beforeEach(() => {
    track = jest.spyOn(analytics, 'track').mockImplementation(() => undefined);
  });
  afterEach(() => track.mockRestore());

  it('P-StmtUpload: a file refused before upload, by the parser’s codes', async () => {
    pick({ name: 'photo.jpg', size: 100_000, mimeType: 'image/jpeg' });
    await renderRouter(APP, { initialUrl: '/statement/upload' });
    await user().press(await screen.findByRole('button', { name: 'Choose PDF' }));
    await screen.findByText('Please upload your statement as a PDF.');
    pick({ name: 'big.pdf', size: 11 * 1024 * 1024, mimeType: 'application/pdf' });
    await user().press(screen.getByRole('button', { name: 'Choose PDF' }));
    await screen.findByText('This file is too big. Upload a PDF under 10 MB.');
    expect(shown()).toEqual([
      { screen_id: 'P-StmtUpload', error_code: 'not_pdf', retryable: true },
      { screen_id: 'P-StmtUpload', error_code: 'too_large', retryable: true },
    ]);
  });

  it('P-StmtUpload: the parser’s error code, never its message', async () => {
    uploadAnswer = () =>
      problem(422, 'statement_password_incorrect', 'That password didn’t work. Try again.');
    pick({ name: 'sbi.pdf', size: 1_000_000, mimeType: 'application/pdf' });
    await renderRouter(APP, { initialUrl: '/statement/upload' });
    await user().press(await screen.findByRole('button', { name: 'Choose PDF' }));
    await user().press(await screen.findByRole('checkbox', { name: /I allow PaisaRoll/ }));
    await user().press(screen.getByRole('button', { name: 'Show my pattern' }));
    await screen.findByText('That password didn’t work. Try again.');
    expect(shown()).toEqual([
      {
        screen_id: 'P-StmtUpload',
        error_code: 'statement_password_incorrect',
        retryable: false,
      },
    ]);
  });

  it('P-StmtReview: Apply fails', async () => {
    serve({
      'GET /tracker/summary': () => problem(404, 'tracker_not_set_up', ''),
      'GET /profile/financial': () => problem(404, 'quiz_not_taken', ''),
      [`POST /statements/${ID}/apply`]: () => problem(500, 'internal_error', ''),
    });
    keepPreview(PREVIEW);
    await renderRouter(APP, { initialUrl: `/statement/${ID}/review` });
    await user().press(await screen.findByTestId('review-apply'));
    await waitFor(() =>
      expect(shown()).toEqual([
        { screen_id: 'P-StmtReview', error_code: 'internal_error', retryable: true },
      ]),
    );
  });
});
