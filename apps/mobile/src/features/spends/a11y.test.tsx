/** The accessibility pass (gate G3) for P-Spends, entries, bills, P-VoiceText and the statement screens. */
import { act, screen, userEvent, waitFor, within } from '@testing-library/react-native';
import { getDocumentAsync } from 'expo-document-picker';
import { renderRouter } from 'expo-router/testing-library';
import { AccessibilityInfo, Platform, StyleSheet } from 'react-native';

import { createSecureTokenStore } from '@/core/api';
import { platformFetch } from '@/core/api/platform-fetch';
import { auditA11y, canScrollTo, readingOrder, turnOnItsSide } from '@/core/testing/a11y-audit';
import { NARROW, squeeze, whatDoesntFit } from '@/core/testing/narrow';
import { keepPreview, resetPreviewsForTests } from '@/features/statements/data/preview';

import { resetMemoryCacheForTests } from './data/remote';
import {
  createMemoryOutbox,
  resetEntriesOutboxForTests,
  type Outbox,
} from './testing/memory-outbox';
import { resetToastForTests } from './ui/Toast';

jest.mock('@/core/api/platform-fetch', () => ({ platformFetch: jest.fn() }));
jest.mock('@/core/outbox/OutboxProvider', () =>
  jest
    .requireActual<typeof import('@/features/spends/testing/memory-outbox')>(
      '@/features/spends/testing/memory-outbox',
    )
    .mockOutboxProvider(),
);
jest.mock('expo-document-picker', () => ({ getDocumentAsync: jest.fn() }));

const APP = './src/app';
const NOW = Date.UTC(2026, 11, 10, 6, 0);
const STATEMENT = '0193a1b2-0000-7000-8000-0000000000aa';
const CYCLE = {
  start: '2026-12-01',
  end: '2026-12-31',
  nextSalaryDate: '2027-01-01',
  status: 'open',
  lateEntriesUntil: null,
};
const LAST_CYCLE = {
  start: '2026-10-28',
  end: '2026-11-27',
  nextSalaryDate: '2026-11-28',
  status: 'closed',
  lateEntriesUntil: null,
};
const SUMMARY = {
  asOf: new Date(NOW - 60_000).toISOString(),
  cycle: CYCLE,
  balancePaise: 2_000_000,
  balanceUpdatedAt: new Date(NOW).toISOString(),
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
const bill = (id: string, name: string, dueDate: string, settledOn: string | null = null) => ({
  id: `0193a1b2-0000-7000-8000-00000000000${id}`,
  name,
  amountPaise: 1_200_000,
  dueDay: +dueDate.slice(8, 10),
  repeatsMonthly: true,
  category: 'rent',
  remind: true,
  source: 'manual',
  nextDueDate: dueDate,
  current: { dueDate, status: settledOn ? 'paid' : 'unpaid', settledOn },
});
const RENT = bill('1', 'Rent', '2026-12-20');
const GAS = bill('5', 'Gas', '2026-12-02', '2026-12-03');
const PREVIEW = {
  statementId: STATEMENT,
  bank: 'HDFC',
  period: { from: '2026-10-01', to: '2026-12-06' },
  monthsCovered: 2,
  warnings: ['balance_mismatch'],
  pattern: {
    averageMonthlySpendPaise: 3_200_000,
    monthlyTotals: [
      { month: '2026-11', spentPaise: 3_300_000, partial: false },
      { month: '2026-12', spentPaise: 800_000, partial: true },
    ],
    topCategories: [{ category: 'rent', amountPaise: 1_500_000, percent: 47 }],
    usualByCategory: [{ category: 'food', amountPaise: 600_000 }],
  },
  found: {
    salary: { amountPaise: 5_000_000, dayOfMonth: 1 },
    bills: [{ key: 'b1', name: 'Rent', amountPaise: 1_500_000, dayOfMonth: 5, category: 'rent' }],
    closingBalance: { amountPaise: 2_100_000, on: '2026-12-06' },
  },
  thisCycleDebits: [],
} as Parameters<typeof keepPreview>[0];

type Reply = { status: number; body: unknown };
const ok = (body: unknown): Reply => ({ status: 200, body });
const FAILED: Reply = {
  status: 500,
  body: { error: { code: 'internal', message: '', requestId: 'r1' } },
};
const ROUTES: Record<string, Reply> = {
  'GET /tracker/summary': ok(SUMMARY),
  'GET /cycles': ok({ cycles: [LAST_CYCLE, CYCLE] }),
  'GET /cycles/2026-10-28/entries': ok({
    entries: [
      {
        id: '0193a1b2-0000-7000-8000-0000000000e1',
        type: 'expense',
        amountPaise: 25_000,
        category: 'food',
        incomeKind: null,
        entryDate: '2026-10-31',
        occurredAt: '2026-10-31T08:00:00.000Z',
        note: 'Lunch',
        source: 'manual',
        createdAt: '2026-10-31T08:00:00.000Z',
        updatedAt: '2026-10-31T08:00:00.000Z',
      },
    ],
    nextCursor: null,
  }),
  'GET /bills': ok({ bills: [RENT, GAS] }),
  'GET /goals': ok({ goals: [] }),
};
function serve(over: Record<string, Reply> = {}) {
  const routes = { ...ROUTES, ...over };
  (platformFetch as jest.Mock).mockImplementation(async (req: Request) => {
    const reply = routes[`${req.method} ${new URL(req.url).pathname}`];
    return reply
      ? new Response(JSON.stringify(reply.body), {
          status: reply.status,
          headers: { 'content-type': 'application/json' },
        })
      : new Response(null, { status: 404 });
  });
}

const os = Platform.OS;
let outbox: Outbox;
let said: jest.SpyInstance;
const user = () => userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
const open = (initialUrl: string) => renderRouter(APP, { initialUrl });
/** What VoiceOver was told. */
const heard = () => said.mock.calls.map(([words]) => String(words));
const flat = (id: string) => StyleSheet.flatten(screen.getByTestId(id).props.style);

beforeEach(async () => {
  jest.useFakeTimers({ now: NOW, advanceTimers: true });
  Platform.OS = 'ios';
  said = jest
    .spyOn(AccessibilityInfo, 'announceForAccessibilityWithOptions')
    .mockClear()
    .mockImplementation(() => undefined);
  outbox = createMemoryOutbox({ now: () => Date.now() });
  resetEntriesOutboxForTests(outbox);
  resetMemoryCacheForTests();
  resetPreviewsForTests();
  resetToastForTests();
  serve();
  await createSecureTokenStore().save({
    accessToken: 'a',
    accessExpiresAt: NOW + 3_600_000,
    refreshToken: 'r',
    userId: '0193a1b2-7c1a-7b3e-9f00-2a5b6c7d8e9f',
  });
});
afterEach(async () => {
  Platform.OS = os;
  jest.useRealTimers();
  await createSecureTokenStore().clear();
});

/**
 * Labels that an existing test expects with a short month or ₹ digits, so they stay until the owner
 * agrees to change those tests (docs/qa/accessibility-audit.md, owner questions).
 */
const PINNED = [
  /^month: Salary cycle 1–31 Dec\. Change cycle$/,
  /^month: \d+–\d+ [A-Z][a-z]{2}, (This cycle|Closed)$/,
  /^month: \d+ [A-Z][a-z]{2} – \d+ [A-Z][a-z]{2}, (This cycle|Closed)$/,
  /^money: (Rent, ₹15,000, day 5|Salary ₹50,000, paid on day 1|Today’s balance ₹21,000)$/,
];

const findings = () => auditA11y().filter((f) => !PINNED.some((p) => p.test(f)));

describe('every control named and big enough, amounts and dates in words, nothing cut', () => {
  it.each([
    ['/spends', 'cycle-chip'],
    ['/cycles', 'cycle-2026-12-01'],
    ['/entries', 'entry-e1'],
    ['/entries?cycle=2026-10-28', /^entry-0193/],
    ['/entry/new?type=expense', 'entry-amount'],
    ['/entry/new?type=income', 'entry-source-freelance'],
    ['/balance', 'balance-amount'],
    ['/bills', `bill-row-${RENT.id}`],
    ['/bills/new', 'bill-save'],
    [`/bills/${RENT.id}`, 'bill-save'],
    ['/voice?text=Lunch%20250%2C%20xyz%2080', 'voice-save'],
    ['/voice', 'voice-text'],
    ['/statement/upload', 'statement-submit'],
    [`/statement/${STATEMENT}/pattern`, 'pattern-use'],
    [`/statement/${STATEMENT}/review`, 'review-apply'],
  ])('%s', async (path, id) => {
    keepPreview(PREVIEW);
    const e = outbox.createEntry({
      type: 'expense',
      amountPaise: 25_000,
      category: 'food',
      entryDate: '2026-12-05',
      source: 'manual',
      note: 'Lunch',
    });
    await open(path);
    await screen.findByTestId(id === 'entry-e1' ? `entry-${e.id}` : id);
    await act(async () => void jest.advanceTimersByTime(4_000));
    expect(findings()).toEqual([]);
  });
});

describe('dates are read in full (§4)', () => {
  it('the chosen entry day', async () => {
    const e = outbox.createEntry({
      type: 'expense',
      amountPaise: 25_000,
      category: 'food',
      entryDate: '2026-12-05',
      source: 'manual',
    });
    await open(`/entry/${e.id}`);
    expect(await screen.findByTestId('entry-date')).toHaveAccessibleName(
      'Date, Saturday 5 December',
    );
  });

  it('day headings in the list', async () => {
    await open('/entries?cycle=2026-10-28');
    expect(await screen.findByRole('header', { name: 'Saturday 31 October' })).toHaveTextContent(
      'Sat 31 Oct',
    );
  });

  it('when a bill is due or was paid', async () => {
    await open('/bills');
    expect(await screen.findByTestId(`bill-row-${RENT.id}`)).toHaveAccessibleName(
      'Rent, twelve thousand rupees, Due 20 December, Rent',
    );
    expect(screen.getByTestId(`bill-row-${GAS.id}`)).toHaveAccessibleName(
      'Gas, twelve thousand rupees, Paid 3 December, Rent',
    );
  });

  it('the months of the statement chart', async () => {
    keepPreview(PREVIEW);
    await open(`/statement/${STATEMENT}/pattern`);
    const bars = within(await screen.findByTestId('pattern-bars'));
    expect(bars.getByLabelText('November: thirty-three thousand rupees')).toBeOnTheScreen();
    expect(
      bars.getByLabelText('Highest in November: thirty-three thousand rupees'),
    ).toHaveTextContent('Highest in Nov: ₹33,000');
  });
});

describe('what changes is said (4.1.3)', () => {
  const error = 'Something went wrong on our side. Try again in a moment.';

  it.each(['/cycles', '/entries?cycle=2026-10-28', '/bills', '/spends'])(
    '%s says that it did not load',
    async (path) => {
      serve({
        'GET /cycles': FAILED,
        'GET /cycles/2026-10-28/entries': FAILED,
        'GET /bills': FAILED,
        'GET /tracker/summary': FAILED,
      });
      await open(path);
      await waitFor(() => expect(heard()).toContain(error));
    },
  );

  it('a missing amount and category on an entry', async () => {
    await open('/entry/new?type=expense');
    await user().press(await screen.findByTestId('entry-save'));
    await waitFor(() => expect(heard()).toContain('Pick a category'));
  });

  it('a balance that did not save, with an icon beside the words (1.4.1)', async () => {
    serve({ 'PUT /tracker/balance': FAILED });
    await open('/balance');
    await user().type(await screen.findByTestId('balance-amount'), '500');
    await user().press(screen.getByTestId('balance-save'));
    const line = await screen.findByTestId('balance-error');
    expect(heard()).toContain(String(line.children[0]));
    expect(
      screen.getByTestId('balance-error-icon', { includeHiddenElements: true }),
    ).toBeOnTheScreen();
  });

  it('a bill with no due day', async () => {
    await open('/bills/new');
    await user().press(await screen.findByTestId('bill-save'));
    await waitFor(() => expect(heard()).toContain('Pick a due day'));
    // The helper it replaces is not news.
    expect(heard()).not.toContain('31 means the last day of the month');
  });

  it('a skipped bill that did not go through', async () => {
    serve({ [`POST /bills/${RENT.id}/skip`]: FAILED });
    await open('/bills');
    await user().press(await screen.findByRole('button', { name: /^Skip this month/ }));
    await waitFor(() => expect(heard()).toContain(error));
  });

  it('a message with no amount in it, once typing pauses', async () => {
    await open('/voice');
    await user().type(await screen.findByTestId('voice-text'), ',');
    const nothing = 'We couldn’t find an amount. Try ‘Lunch 250’.';
    expect(screen.getByText(nothing)).toBeOnTheScreen();
    expect(heard()).not.toContain(nothing);
    await act(async () => void jest.advanceTimersByTime(1_000));
    expect(heard()).toContain(nothing);
  });

  it('a statement setup that still needs something', async () => {
    serve({
      'GET /tracker/summary': {
        status: 404,
        body: { error: { code: 'tracker_not_set_up', message: '', requestId: 'r1' } },
      },
    });
    keepPreview({ ...PREVIEW, found: { ...PREVIEW.found, closingBalance: null } });
    await open(`/statement/${STATEMENT}/review`);
    await user().press(await screen.findByTestId('review-apply'));
    await waitFor(() =>
      expect(heard()).toContain(
        'To set up your tracker, keep your salary on and add your balance today.',
      ),
    );
  });
});

describe('controls say what they act on and where they are', () => {
  it('the category button gives the category it would change', async () => {
    await open('/voice?text=Lunch%20250');
    expect(await screen.findByTestId('item-1-category')).toHaveAccessibilityValue({ text: 'Food' });
  });

  it('Mark paid and Skip give their bill when there are several', async () => {
    serve({ 'GET /bills': ok({ bills: [RENT, bill('2', 'Wifi', '2026-12-15')] }) });
    await open('/bills');
    const [first, second] = await screen.findAllByTestId('bill-mark-paid');
    expect(first).toHaveAccessibilityValue({ text: 'Wifi' });
    expect(second).toHaveAccessibilityValue({ text: 'Rent' });
    for (const [i, skip] of screen.getAllByRole('button', { name: 'Skip this month' }).entries())
      expect(skip).toHaveAccessibilityValue({ text: i === 0 ? 'Wifi' : 'Rent' });
  });
});

describe('text at 200% (§7): what sits side by side goes underneath', () => {
  it.each([
    ['/spends', 'spends-header'],
    ['/cycles', 'cycle-2026-12-01'],
    ['/bills', `bill-row-${RENT.id}`],
    ['/voice?text=Lunch%20250', 'voice-left'],
  ])('%s', async (path, id) => {
    await open(path);
    await screen.findByTestId(id);
    expect(flat(id).flexWrap).toBe('wrap');
  });

  it('a long file name is shown whole', async () => {
    const name = 'statement-of-account-for-october-to-december-2026-final-copy.pdf';
    (getDocumentAsync as jest.Mock).mockResolvedValue({
      canceled: false,
      assets: [{ uri: 'file:///cache/s.pdf', lastModified: NOW, name, size: 1_000_000 }],
    });
    await open('/statement/upload');
    await user().press(await screen.findByTestId('statement-choose'));
    expect((await screen.findByText(name)).props.numberOfLines).toBeUndefined();
  });

  it('a pattern row', async () => {
    keepPreview(PREVIEW);
    await open(`/statement/${STATEMENT}/pattern`);
    const row = await screen.findByLabelText('Rent, fifteen thousand rupees, 47%');
    expect(StyleSheet.flatten(row.props.style).flexWrap).toBe('wrap');
  });
});

it('reading order (§6): the amount, what it was, its category, the date, then Save', async () => {
  await open('/entry/new?type=expense');
  await screen.findByTestId('entry-save');
  const order = ['entry-amount', 'entry-note', 'category-food', 'entry-date', 'entry-save'];
  expect(readingOrder(order)).toEqual(order);
});

describe('on its side, at 200% text (1.3.4)', () => {
  let turnBack: () => void;
  beforeEach(() => {
    turnBack = turnOnItsSide();
  });
  afterEach(() => turnBack());

  it.each([
    ['/spends', 'cycle-chip'],
    ['/cycles', 'cycle-2026-12-01'],
    ['/entry/new?type=expense', 'entry-save'],
    ['/balance', 'balance-amount'],
    ['/bills', `bill-row-${RENT.id}`],
    ['/bills/new', 'bill-save'],
    ['/voice', 'voice-text'],
    ['/statement/upload', 'statement-submit'],
  ])('%s scrolls to its last control', async (path, id) => {
    await open(path);
    await screen.findByTestId(id);
    expect(canScrollTo(id)).toBe(true);
    expect(findings()).toEqual([]);
  });
});

describe.each(NARROW)('on %s, nothing runs off the screen (1.4.10)', (_, size) => {
  let putBack: () => void;
  beforeEach(() => {
    putBack = squeeze(size);
  });
  afterEach(() => putBack());

  it.each([
    ['/spends', 'cycle-chip'],
    ['/cycles', 'cycle-2026-12-01'],
    ['/entries?cycle=2026-10-28', /^entry-0193/],
    ['/entry/new?type=expense', 'entry-save'],
    ['/entry/new?type=income', 'entry-source-freelance'],
    ['/balance', 'balance-amount'],
    ['/bills', `bill-row-${RENT.id}`],
    ['/bills/new', 'bill-save'],
    [`/bills/${RENT.id}`, 'bill-save'],
    ['/voice?text=Lunch%20250%2C%20xyz%2080', 'voice-save'],
    ['/statement/upload', 'statement-submit'],
    [`/statement/${STATEMENT}/pattern`, 'pattern-use'],
    [`/statement/${STATEMENT}/review`, 'review-apply'],
  ])('%s', async (path, id) => {
    keepPreview(PREVIEW);
    await open(path);
    await screen.findByTestId(id);
    expect(whatDoesntFit()).toEqual([]);
  });
});
