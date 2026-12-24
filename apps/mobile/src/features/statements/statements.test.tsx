import { screen, userEvent, waitFor, within } from '@testing-library/react-native';
import { getDocumentAsync } from 'expo-document-picker';
import { renderRouter } from 'expo-router/testing-library';

import { createSecureTokenStore } from '@/core/api';
import { platformFetch } from '@/core/api/platform-fetch';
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

const formOf = (init: RequestInit) =>
  Object.fromEntries((init.body as unknown as NativeFormData)._parts) as Record<string, unknown>;

describe('P-StmtUpload (PRD §6.13)', () => {
  it('needs a PDF and the tick, sends the file, password and tick version once, then shows the pattern', async () => {
    pick({ name: 'hdfc-dec.pdf', size: 2_200_000, mimeType: 'application/pdf' });
    const app = await renderRouter(APP, { initialUrl: '/statement/upload' });
    const submit = await screen.findByRole('button', { name: 'Show my pattern' });
    expect(submit).toBeDisabled();
    expect(
      screen.getByText(/We read your statement once to find patterns, then delete the file\./),
    ).toBeOnTheScreen();

    await user().press(screen.getByRole('button', { name: 'Choose PDF' }));
    expect(getDocumentAsync).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'application/pdf', multiple: false }),
    );
    expect(await screen.findByText('hdfc-dec.pdf')).toBeOnTheScreen();
    expect(screen.getByText('2.1 MB')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Change file' })).toBeOnTheScreen();
    expect(submit).toBeDisabled();

    await user().type(screen.getByTestId('statement-password'), 'CUST1234');
    await user().press(
      screen.getByRole('checkbox', { name: /I allow PaisaRoll to read this statement once/ }),
    );
    await user().press(screen.getByRole('button', { name: 'Show my pattern' }));

    await waitFor(() => expect(app.getPathname()).toBe(`/statement/${ID}/pattern`));
    expect(uploads).toHaveLength(1);
    expect(uploads[0]!.url).toMatch(/\/statements$/);
    expect(uploads[0]!.init.method).toBe('POST');
    expect((uploads[0]!.init.headers as Record<string, string>).Authorization).toBe('Bearer a');
    const form = formOf(uploads[0]!.init);
    expect(form.password).toBe('CUST1234');
    expect(form.consentDocumentVersion).toBe(CONSENT_VERSION);
    expect(form.file).toMatchObject({ name: 'hdfc-dec.pdf', type: 'application/pdf' });
    expect(mockDeleteFile).toHaveBeenCalledTimes(1);
    expect(await screen.findByText('Your spending pattern')).toBeOnTheScreen();
  });

  it('refuses a file that isn’t a PDF or is over 10 MB before uploading', async () => {
    pick({ name: 'photo.jpg', size: 100_000, mimeType: 'image/jpeg' });
    await renderRouter(APP, { initialUrl: '/statement/upload' });
    await user().press(await screen.findByRole('button', { name: 'Choose PDF' }));
    expect(await screen.findByText('Please upload your statement as a PDF.')).toBeOnTheScreen();
    pick({ name: 'big.pdf', size: 11 * 1024 * 1024, mimeType: 'application/pdf' });
    await user().press(screen.getByRole('button', { name: 'Choose PDF' }));
    expect(
      await screen.findByText('This file is too big. Upload a PDF under 10 MB.'),
    ).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Show my pattern' })).toBeDisabled();
    expect(uploads).toEqual([]);
  });

  it('shows the parser’s message as given, and keeps the user on the upload screen', async () => {
    uploadAnswer = () =>
      problem(422, 'statement_password_incorrect', 'That password didn’t work. Try again.');
    pick({ name: 'sbi.pdf', size: 1_000_000, mimeType: 'application/pdf' });
    const app = await renderRouter(APP, { initialUrl: '/statement/upload' });
    await user().press(await screen.findByRole('button', { name: 'Choose PDF' }));
    await user().press(await screen.findByRole('checkbox', { name: /I allow PaisaRoll/ }));
    await user().press(screen.getByRole('button', { name: 'Show my pattern' }));
    expect(await screen.findByText('That password didn’t work. Try again.')).toBeOnTheScreen();
    expect(app.getPathname()).toBe('/statement/upload');
  });

  it('a statement we couldn’t read offers "Add your spends by hand" (PRD §6.19)', async () => {
    uploadAnswer = () => problem(422, 'statement_unreadable', 'We couldn’t read this statement.');
    pick({ name: 'sbi.pdf', size: 1_000_000, mimeType: 'application/pdf' });
    const app = await renderRouter(APP, { initialUrl: '/statement/upload' });
    await user().press(await screen.findByRole('button', { name: 'Choose PDF' }));
    await user().press(await screen.findByRole('checkbox', { name: /I allow PaisaRoll/ }));
    await user().press(screen.getByRole('button', { name: 'Show my pattern' }));
    expect(await screen.findByText('We couldn’t read this statement.')).toBeOnTheScreen();
    await user().press(screen.getByRole('button', { name: 'Add your spends by hand' }));
    await waitFor(() => expect(app.getPathname()).toBe('/entry/new'));
  });

  it.each(['statement_unsupported_layout', 'statement_no_transactions'])(
    'a %s statement offers "Add your spends by hand" too: retrying won’t help',
    async (code) => {
      uploadAnswer = () => problem(422, code, 'We couldn’t read the spends in this statement.');
      pick({ name: 'sbi.pdf', size: 1_000_000, mimeType: 'application/pdf' });
      await renderRouter(APP, { initialUrl: '/statement/upload' });
      await user().press(await screen.findByRole('button', { name: 'Choose PDF' }));
      await user().press(await screen.findByRole('checkbox', { name: /I allow PaisaRoll/ }));
      await user().press(screen.getByRole('button', { name: 'Show my pattern' }));
      expect(
        await screen.findByText('We couldn’t read the spends in this statement.'),
      ).toBeOnTheScreen();
      expect(screen.getByRole('button', { name: 'Add your spends by hand' })).toBeOnTheScreen();
    },
  );

  it('no by-hand link for a wrong password, which is also a 422: retyping fixes it', async () => {
    uploadAnswer = () =>
      problem(422, 'statement_password_incorrect', 'That password didn’t work. Try again.');
    pick({ name: 'sbi.pdf', size: 1_000_000, mimeType: 'application/pdf' });
    await renderRouter(APP, { initialUrl: '/statement/upload' });
    await user().press(await screen.findByRole('button', { name: 'Choose PDF' }));
    await user().press(await screen.findByRole('checkbox', { name: /I allow PaisaRoll/ }));
    await user().press(screen.getByRole('button', { name: 'Show my pattern' }));
    expect(await screen.findByText('That password didn’t work. Try again.')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Add your spends by hand' })).toBeNull();
  });

  it('no by-hand link for a file refused before reading (413)', async () => {
    uploadAnswer = () => problem(413, 'statement_too_large', 'This file is too big.');
    pick({ name: 'sbi.pdf', size: 1_000_000, mimeType: 'application/pdf' });
    await renderRouter(APP, { initialUrl: '/statement/upload' });
    await user().press(await screen.findByRole('button', { name: 'Choose PDF' }));
    await user().press(await screen.findByRole('checkbox', { name: /I allow PaisaRoll/ }));
    await user().press(screen.getByRole('button', { name: 'Show my pattern' }));
    expect(await screen.findByText('This file is too big.')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Add your spends by hand' })).toBeNull();
  });
});

describe('P-StmtPattern (PRD §6.14)', () => {
  it('shows the average, 6 bars with the highest and the part month, where it goes, the usual spend and what we found', async () => {
    keepPreview(PREVIEW);
    await renderRouter(APP, { initialUrl: `/statement/${ID}/pattern` });
    expect(await screen.findByText('₹32,000')).toBeOnTheScreen();
    expect(
      screen.getByText('Some rows didn’t add up. Check what we found before using it.'),
    ).toBeOnTheScreen();
    const bars = within(screen.getByTestId('pattern-bars'));
    expect(bars.getByText('Highest in Oct: ₹41,000')).toBeOnTheScreen();
    expect(bars.getByText('Highest')).toBeOnTheScreen();
    expect(bars.getByText('Part month')).toBeOnTheScreen();
    expect(screen.getByText('₹15,000 · 47%')).toBeOnTheScreen();
    expect(
      screen.getByText('A monthly average from your statement. It’s a pattern, not a budget.'),
    ).toBeOnTheScreen();
    expect(screen.getByText('₹50,000, paid on day 1')).toBeOnTheScreen();
    expect(screen.getByText('₹599, around day 12')).toBeOnTheScreen();
  });

  it('asks for a new upload when the findings are no longer on the phone', async () => {
    await renderRouter(APP, { initialUrl: `/statement/${ID}/pattern` });
    expect(
      await screen.findByText(
        'We no longer have what this statement showed. Upload it again to see it.',
      ),
    ).toBeOnTheScreen();
  });
});

describe('P-StmtReview (PRD §6.15)', () => {
  /** A complete money card, so P-Spends can show it after Apply. */
  const summary = {
    asOf: new Date(NOW - 60_000).toISOString(),
    cycle: {
      start: '2026-12-01',
      end: '2026-12-31',
      nextSalaryDate: '2027-01-01',
      status: 'open',
      lateEntriesUntil: null,
    },
    balancePaise: 2_000_000,
    balanceUpdatedAt: new Date(NOW - 2 * 3_600_000).toISOString(),
    outdated: null,
    billsDuePaise: 500_000,
    setAsidePaise: 600_000,
    leftUntilSalaryPaise: 900_000,
    perDayPaise: 40_909,
    daysToSalary: 22,
    spentPaise: 0,
    incomePaise: 0,
    lifestyleLeftPaise: 300_000,
    beyondRollPaise: 0,
  };

  it('starts with bills and balance on, spends off, salary off when it differs, and applies only what is on', async () => {
    const sent: unknown[] = [];
    serve({
      'GET /tracker/summary': () => json(200, summary),
      'GET /profile/financial': () =>
        json(200, { version: 1, answers: { salary: { status: 'known', value: 4_500_000 } } }),
      'POST /statements/0193a1b2-0000-7000-8000-0000000000aa/apply': async (req) => {
        sent.push(await req.json());
        return json(200, { salary: false, bills: 1, balance: true, spends: 1 });
      },
    });
    keepPreview(PREVIEW);
    const app = await renderRouter(APP, { initialUrl: `/statement/${ID}/review` });
    const salary = await screen.findByRole('switch', {
      name: 'Salary fifty thousand rupees, paid on day 1',
    });
    expect(salary).not.toBeChecked();
    expect(screen.getByText('Your saved salary is ₹45,000')).toBeOnTheScreen();
    expect(
      screen.getByRole('switch', { name: 'Rent, fifteen thousand rupees, day 5' }),
    ).toBeChecked();
    expect(
      screen.getByRole('switch', { name: 'Today’s balance twenty-one thousand rupees' }),
    ).toBeChecked();
    const spends = screen.getByRole('switch', { name: 'Also add this cycle’s spends' });
    expect(spends).not.toBeChecked();
    expect(screen.queryByText('Looks like you already added this')).toBeNull();

    await user().press(
      screen.getByRole('switch', { name: 'Phone, five hundred ninety-nine rupees, day 12' }),
    );
    await user().press(spends);
    expect(screen.getByText('Looks like you already added this')).toBeOnTheScreen();
    expect(
      screen.getByRole('switch', { name: 'UBER XXXX, eighty rupees on 3 December' }),
    ).not.toBeChecked();
    expect(
      screen.getByRole('switch', { name: 'SWIGGY XXXX, two hundred fifty rupees on 2 December' }),
    ).toBeChecked();
    await user().press(screen.getByRole('button', { name: 'Apply' }));

    await waitFor(() => expect(app.getPathname()).toBe('/spends'));
    expect(sent).toEqual([
      {
        bills: [PREVIEW.found.bills[0]],
        balancePaise: 2_100_000,
        spends: [
          { date: '2026-12-02', amountPaise: 25_000, category: 'food', note: 'SWIGGY XXXX' },
        ],
      },
    ]);
  });

  it('turning on a different salary asks first with the salary-change sheet (PRD §6.19 AC6)', async () => {
    const sent: Record<string, unknown>[] = [];
    serve({
      'GET /tracker/summary': () => json(200, summary),
      'GET /profile/financial': () =>
        json(200, { version: 1, answers: { salary: { status: 'known', value: 4_500_000 } } }),
      'POST /statements/0193a1b2-0000-7000-8000-0000000000aa/apply': async (req) => {
        sent.push((await req.json()) as Record<string, unknown>);
        return json(200, { salary: true, bills: 1, balance: true, spends: 0 });
      },
    });
    keepPreview(PREVIEW);
    const app = await renderRouter(APP, { initialUrl: `/statement/${ID}/review` });
    const salary = await screen.findByRole('switch', {
      name: 'Salary fifty thousand rupees, paid on day 1',
    });

    await user().press(salary);
    expect(await screen.findByText('Change your salary?')).toBeOnTheScreen();
    expect(salary).not.toBeChecked();
    await user().press(screen.getByRole('button', { name: 'Keep my salary' }));
    await waitFor(() => expect(screen.queryByText('Change your salary?')).toBeNull());
    expect(salary).not.toBeChecked();

    await user().press(salary);
    await user().press(await screen.findByRole('button', { name: 'Change salary' }));
    await waitFor(() => expect(salary).toBeChecked());
    await user().press(screen.getByRole('button', { name: 'Apply' }));
    await waitFor(() => expect(app.getPathname()).toBe('/spends'));
    expect(sent[0]).toHaveProperty('salary');
  });

  it('names the found salary’s switch for Maestro (e2e prd-gap 08, lane B C3)', async () => {
    serve({
      'GET /tracker/summary': () => json(200, summary),
      'GET /profile/financial': () =>
        json(200, { version: 1, answers: { salary: { status: 'known', value: 4_500_000 } } }),
    });
    keepPreview(PREVIEW);
    await renderRouter(APP, { initialUrl: `/statement/${ID}/review` });
    await screen.findByRole('switch', { name: 'Salary fifty thousand rupees, paid on day 1' });
    const salary = screen.getByTestId('review-salary');
    expect(salary).toHaveProp('accessibilityRole', 'switch');
    await user().press(salary);
    expect(await screen.findByTestId('review-salary-confirm-sheet')).toBeOnTheScreen();
    expect(screen.getByTestId('review-salary-confirm-cancel')).toBeOnTheScreen();
  });

  it('sets the tracker up from the statement when there is none, and needs salary and balance for it', async () => {
    const sent: unknown[] = [];
    serve({
      'GET /tracker/summary': () => problem(404, 'tracker_not_set_up', ''),
      'GET /profile/financial': () => problem(404, 'quiz_not_taken', ''),
      'POST /statements/0193a1b2-0000-7000-8000-0000000000aa/apply': async (req) => {
        sent.push(await req.json());
        return json(200, { salary: true, bills: 2, balance: true, spends: 0 });
      },
    });
    keepPreview(PREVIEW);
    const app = await renderRouter(APP, { initialUrl: `/statement/${ID}/review` });
    const salary = await screen.findByRole('switch', {
      name: 'Salary fifty thousand rupees, paid on day 1',
    });
    expect(salary).toBeChecked();
    await user().press(salary);
    await user().press(screen.getByRole('button', { name: 'Apply' }));
    expect(
      screen.getByText('To set up your tracker, keep your salary on and add your balance today.'),
    ).toBeOnTheScreen();
    expect(sent).toEqual([]);

    await user().press(salary);
    await user().press(screen.getByRole('button', { name: 'Apply' }));
    await waitFor(() => expect(app.getPathname()).toBe('/spends'));
    expect(sent[0]).toMatchObject({
      salary: { amountPaise: 5_000_000, dayOfMonth: 1 },
      balancePaise: 2_100_000,
    });
  });
});

describe('Statement test IDs (ADR 0900, J10 flow)', () => {
  it('names the choose, submit, use and apply buttons for Maestro', async () => {
    await renderRouter(APP, { initialUrl: '/statement/upload' });
    expect(await screen.findByTestId('statement-choose')).toBeOnTheScreen();
    expect(screen.getByTestId('statement-submit')).toBeOnTheScreen();
    screen.unmount();

    keepPreview(PREVIEW);
    await renderRouter(APP, { initialUrl: `/statement/${ID}/pattern` });
    expect(await screen.findByTestId('pattern-use')).toBeOnTheScreen();
    screen.unmount();

    serve({
      'GET /tracker/summary': () => problem(404, 'tracker_not_set_up', ''),
      'GET /profile/financial': () => problem(404, 'quiz_not_taken', ''),
    });
    keepPreview(PREVIEW);
    await renderRouter(APP, { initialUrl: `/statement/${ID}/review` });
    expect(await screen.findByTestId('review-apply')).toBeOnTheScreen();
  });
});
