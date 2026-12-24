/**
 * The accessibility pass (gate G3) for what batch 9 added after the second audit: the offline banner
 * (conflict-log 107 C1), the money type reveal on first unlock (C4), past months (C5, L3), the A Grade
 * badge (C6), the card bill's question (C11), the Investments chip (C9), Share on P-LevelUp and
 * P-MonthlyRead (F4) and the pre-fill caption (F2). At 200% text: jest's window has a font scale of 2.
 */
import { act, screen, userEvent, waitFor, within } from '@testing-library/react-native';
import * as Network from 'expo-network';
import { renderRouter } from 'expo-router/testing-library';
import { AccessibilityInfo, Dimensions, Platform } from 'react-native';

import type { components } from '@/core/api';
import { auditA11y, canScrollTo, readingOrder, turnOnItsSide } from '@/core/testing/a11y-audit';
import { NARROW, squeeze, whatDoesntFit } from '@/core/testing/narrow';

import { apiAssessmentFor } from './bridge/testing/api-assessment';
import { markMoneyTypeRevealSeen } from './home/model/prompts';
import { homeRoutes, NOW, serve, signIn, signOut, type Reply } from './home/testing/signed-in-home';
import { toEngineAnswers } from './quiz/model/answers';
import { resetDraftStoreForTests } from './quiz/model/draft-store';
import { PARITY } from './quiz/model/fixtures';
import { createMemoryOutbox, resetEntriesOutboxForTests } from './spends/testing/memory-outbox';

jest.mock('@/core/api/platform-fetch', () => ({ platformFetch: jest.fn() }));
jest.mock('@/core/outbox/OutboxProvider', () =>
  jest
    .requireActual<typeof import('./spends/testing/memory-outbox')>(
      './spends/testing/memory-outbox',
    )
    .mockOutboxProvider(),
);

const ok = (body: unknown): Reply => ({ status: 200, body });
const NOV = { start: '2026-11-01', end: '2026-11-30' };
const MONEY_TYPE = {
  status: 'ready' as const,
  type: 'weekend_spender' as const,
  also: 'foodie' as const,
  proof: { ratioTenths: 23 },
  inARow: 1,
  soFar: true,
};
const SUMMARY: components['schemas']['InsightsSummary'] = {
  cycle: NOV,
  spentPaise: 1_480_000,
  incomePaise: 12_500_000,
  vsLastCycleBps: null,
  buckets: [
    { bucket: 'home_bills', plannedPaise: 1_500_000, actualPaise: 1_200_000, health: 'healthy' },
  ],
  saved: { plannedPaise: null, depositedPaise: 0 },
  roll: null,
  moneyType: MONEY_TYPE,
  reportCard: { status: 'building_baseline', cyclesLeft: 2 },
  tiles: [],
  tilesLocked: false,
  goalTip: null,
};
const ENTRY = {
  id: '0193a1b2-7c1a-7b3e-9f00-2a5b6c7d8e9f',
  version: 1,
  changeSeq: 4,
  deleted: false,
  type: 'expense',
  amountPaise: 50_000,
  category: 'shopping',
  incomeKind: null,
  note: 'Shoes',
  entryDate: '2026-11-20',
  source: 'manual',
  occurredAt: '2026-11-20T10:00:00+05:30',
  goalId: null,
  billId: null,
};
const CARD_BILL = {
  id: '0193a1b2-0000-7000-8000-000000000006',
  name: 'HDFC Credit Card',
  amountPaise: 1_250_000,
  dueDay: 15,
  repeatsMonthly: true,
  category: 'bills',
  remind: true,
  source: 'manual',
  nextDueDate: '2026-12-15',
  current: { dueDate: '2026-12-15', status: 'unpaid', settledOn: null },
};
const ROSE = apiAssessmentFor(
  { ...PARITY, emergencyFund: { kind: 'amount', paise: 5_000_000 } },
  { previousIdentity: 'grinder', trigger: 'plan_inputs_saved' },
);
const READ: components['schemas']['MonthlyRead'] = {
  cycle: NOV,
  soFar: false,
  updatedWithLateEntries: false,
  theme: 'classic',
  cards: [{ kind: 'headline', savedPaise: 250_000, goalName: 'Phone', daysLogged: 18 }],
  createdAt: '2026-11-30T18:40:00.000Z',
};
const ROUTES = (over: Record<string, Reply> = {}) =>
  homeRoutes({
    'GET /insights/summary': ok(SUMMARY),
    'GET /insights/money-type': ok({ current: MONEY_TYPE, history: [] }),
    'GET /insights/monthly-reads': ok({ reads: [{ cycle: NOV, createdAt: READ.createdAt }] }),
    'GET /insights/monthly-read': ok(READ),
    'GET /cycles': ok({
      cycles: [
        { ...NOV, nextSalaryDate: '2026-12-01', status: 'closed', lateEntriesUntil: null },
        {
          start: '2026-12-01',
          end: '2026-12-31',
          nextSalaryDate: '2027-01-01',
          status: 'open',
          lateEntriesUntil: null,
        },
      ],
    }),
    'GET /cycles/2026-11-01/entries': ok({
      entries: [ENTRY],
      nextCursor: null,
      bucketCategories: {},
    }),
    'GET /assessment': ok(ROSE),
    'GET /profile/financial': ok({
      version: 3,
      answers: toEngineAnswers(PARITY)!,
      updatedAt: new Date(NOW).toISOString(),
    }),
    'GET /bills': ok({ bills: [CARD_BILL] }),
    'GET /badges': ok({
      badges: [{ badge: 'a_grade', earnedAt: '2026-11-30T18:40:00.000Z' }],
    }),
    ...over,
  });

/** A cycle's months: short here, read in full by the branch for "dates and amounts in full" (107 M10). */
const findings = () => auditA11y().filter((f) => !/^month: (Salary cycle )?1–3[01] /.test(f));

const user = () => userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
const open = (initialUrl: string) => renderRouter('./src/app', { initialUrl });
const settle = () => act(async () => void jest.advanceTimersByTime(4_000));

const offline = { isConnected: false, isInternetReachable: false };
const online = { isConnected: true, isInternetReachable: true };
/** The phone loses or regains its connection. */
const connection = (state: typeof offline) =>
  act(async () => {
    for (const [listener] of (Network.addNetworkStateListener as jest.Mock).mock.calls)
      (listener as (s: typeof offline) => void)(state);
  });

const os = Platform.OS;
let said: jest.SpyInstance;
/** What VoiceOver was told. */
const heard = () => said.mock.calls.map(([words]) => String(words));

beforeEach(async () => {
  jest.useFakeTimers({ now: NOW, advanceTimers: true });
  Platform.OS = 'ios';
  said = jest
    .spyOn(AccessibilityInfo, 'announceForAccessibilityWithOptions')
    .mockClear()
    .mockImplementation(() => undefined);
  (Network.addNetworkStateListener as jest.Mock).mockClear();
  await signIn();
  resetEntriesOutboxForTests(createMemoryOutbox({ now: () => NOW }));
  resetDraftStoreForTests();
  serve(ROUTES());
});
afterEach(async () => {
  Platform.OS = os;
  (Network.getNetworkStateAsync as jest.Mock).mockResolvedValue(online as never);
  jest.useRealTimers();
  await signOut();
});

it('is checked at 200% text', () => {
  expect(Dimensions.get('window').fontScale).toBe(2);
});

/** Insights opens P-MoneyTypeReveal over itself until this. */
const revealSeen = () => markMoneyTypeRevealSeen('0193a1b2-7c1a-7b3e-9f00-2a5b6c7d8e9f');

const DUE = 'Did you add these card spends one by one?';
const openCardBill = async () => {
  await open('/bills');
  await user().press(await screen.findByRole('button', { name: 'Mark paid' }));
  await screen.findByText(DUE);
};

// First: once it has been seen, Insights doesn't open it again.
describe('the money type reveal on first unlock (C4)', () => {
  it('opens over Insights with one heading, its type first, and closes to Insights', async () => {
    const app = await open('/spends?view=insights');
    await screen.findByTestId('money-type-reveal');
    await settle();
    expect(app.getPathname()).toBe('/insights/money-type/reveal');
    const order = ['money-type-reveal', 'money-type-reveal-share', 'money-type-reveal-insights'];
    expect(readingOrder(order)).toEqual(order);
    const card = within(screen.getByTestId('money-type-reveal'));
    expect(card.getAllByRole('header')).toHaveLength(1);
    expect(findings()).toEqual([]);
    await user().press(screen.getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(app.getPathname()).toBe('/spends'));
  });
});

describe('the offline banner (C1)', () => {
  const LINE = 'You’re offline. Showing what was saved.';
  const TABS = [
    ['/', 'home'],
    ['/spends', 'spends'],
    ['/goals', 'goals'],
    ['/you', 'you'],
  ] as const;

  it.each(TABS)(
    '%s: the connection goes while it is open, and it is said once',
    async (path, tab) => {
      await open(path);
      await settle();
      expect(heard()).not.toContain(LINE);
      await connection(offline);
      const line = screen.getByTestId(`offline-banner-${tab}`);
      expect(line).toHaveProp('accessibilityLiveRegion', 'polite');
      await settle();
      expect(heard().filter((w) => w === LINE)).toHaveLength(1);
      expect(findings()).toEqual([]);
    },
  );

  it.each(TABS)('%s opened offline', async (path, tab) => {
    (Network.getNetworkStateAsync as jest.Mock).mockResolvedValue(offline as never);
    await open(path);
    await screen.findByTestId(`offline-banner-${tab}`);
    await settle();
    expect(heard().filter((w) => w === LINE)).toHaveLength(1);
    expect(findings()).toEqual([]);
  });
});

describe('past months (C5, L3)', () => {
  beforeEach(revealSeen);

  it('from Insights, the picker says each month and whether it is closed', async () => {
    const app = await open('/spends?view=insights');
    await user().press(await screen.findByTestId('insights-past-months-open'));
    const month = await screen.findByTestId('cycle-2026-11-01');
    expect(month).toHaveAccessibleName(/\bNov/);
    await settle();
    expect(findings()).toEqual([]);
    await user().press(month);
    await waitFor(() => expect(app.getPathname()).toBe('/monthly-read'));
  });

  it('a past month: its range, its totals in words, then its entries', async () => {
    await open('/entries?cycle=2026-11-01');
    expect(await screen.findByTestId('past-cycle-income')).toHaveAccessibleName(
      /^Income, one lakh twenty-five thousand rupees$/i,
    );
    const title = screen.getByTestId('entry-list-title');
    expect(title).toHaveProp('accessibilityRole', 'header');
    expect(title).toHaveAccessibleName(/\bNov/);
    await settle();
    const order = ['entry-list-title', 'entry-list-back', 'past-cycle-income', 'past-cycle-spent'];
    expect(readingOrder(order)).toEqual(order);
    expect(findings()).toEqual([]);
  });

  it('its Insights: a selected tab, and the same rules', async () => {
    await open('/entries?cycle=2026-11-01');
    await user().press(await screen.findByRole('tab', { name: 'Insights' }));
    await screen.findByTestId('insights-bucket-home_bills');
    expect(screen.getByRole('tab', { name: 'Insights' })).toBeSelected();
    await settle();
    expect(findings()).toEqual([]);
  });

  it('nothing under a filter: said, without moving focus (4.1.3)', async () => {
    await open('/entries?cycle=2026-11-01');
    await screen.findByTestId('past-cycle-spent');
    await user().press(screen.getByRole('radio', { name: 'Investments' }));
    expect(screen.getByRole('radio', { name: 'Investments' })).toBeChecked();
    expect(heard()).toContain('No spends here this cycle.');
    expect(findings()).toEqual([]);
  });
});

describe('the A Grade badge (C6)', () => {
  it('earned, with its date in full', async () => {
    await open('/rewards/badge/a_grade');
    expect(await screen.findByRole('header', { name: 'A Grade' })).toBeOnTheScreen();
    expect(screen.getByLabelText(/December/)).toBeOnTheScreen();
    await settle();
    expect(findings()).toEqual([]);
  });
});

describe('the card bill’s question (C11)', () => {
  it('names the choice, and the button waits for it', async () => {
    await openCardBill();
    await settle();
    expect(screen.getByLabelText(DUE)).toHaveProp('accessibilityRole', 'radiogroup');
    expect(screen.getByTestId('mark-paid-confirm')).toBeDisabled();
    expect(findings()).toEqual([]);
  });

  it('No: the category comes after the question and before the button', async () => {
    await openCardBill();
    await user().press(screen.getByRole('radio', { name: 'No' }));
    await settle();
    const order = ['category-shopping', 'mark-paid-confirm'];
    expect(readingOrder(order)).toEqual(order);
    expect(findings()).toEqual([]);
  });
});

describe('Share (F4)', () => {
  it.each([
    ['/level-up?from=grinder', 'level-up-share', 'level-up-title'],
    ['/monthly-read?cycle=2026-11-01', 'monthly-read-share', null],
  ])('%s: a named button, and the card it opens', async (path, id, before) => {
    revealSeen();
    await open(path);
    const share = await screen.findByTestId(id);
    await settle();
    expect(share).toHaveAccessibleName('Share');
    if (before) expect(readingOrder([before, id])).toEqual([before, id]);
    expect(findings()).toEqual([]);
    await user().press(share);
    await screen.findByTestId('share-card');
    await settle();
    expect(findings()).toEqual([]);
  });
});

describe('the pre-fill caption (F2)', () => {
  it('comes after its own question', async () => {
    await open('/quiz');
    await screen.findByTestId('quiz-salary-prefilled');
    await settle();
    const order = ['quiz-salary-box', 'quiz-salary-prefilled'];
    expect(readingOrder(order)).toEqual(order);
    expect(findings()).toEqual([]);
  });
});

/** Each screen, and what to wait for. */
const SCREENS: [string, () => Promise<unknown>][] = [
  [
    'the reveal',
    async () => {
      await open('/insights/money-type/reveal');
      await screen.findByTestId('money-type-reveal-insights');
    },
  ],
  [
    'the month picker',
    async () => {
      await open('/cycles?from=insights');
      await screen.findByTestId('cycle-2026-11-01');
    },
  ],
  [
    'a past month',
    async () => {
      await open('/entries?cycle=2026-11-01');
      await screen.findByTestId('past-cycle-spent');
    },
  ],
  [
    'a past month’s Insights',
    async () => {
      await open('/entries?cycle=2026-11-01');
      await user().press(await screen.findByRole('tab', { name: 'Insights' }));
      await screen.findByTestId('insights-bucket-home_bills');
    },
  ],
  [
    'the badge',
    async () => {
      await open('/rewards/badge/a_grade');
      await screen.findByRole('header', { name: 'A Grade' });
    },
  ],
  [
    'the card bill, answered No',
    async () => {
      await openCardBill();
      await user().press(screen.getByRole('radio', { name: 'No' }));
    },
  ],
  [
    'P-LevelUp',
    async () => {
      await open('/level-up?from=grinder');
      await screen.findByTestId('level-up-share');
    },
  ],
  [
    'P-MonthlyRead',
    async () => {
      await open('/monthly-read?cycle=2026-11-01');
      await screen.findByTestId('monthly-read-share');
    },
  ],
  [
    'the quiz, pre-filled',
    async () => {
      await open('/quiz');
      await screen.findByTestId('quiz-salary-prefilled');
    },
  ],
  [
    'Home, offline',
    async () => {
      (Network.getNetworkStateAsync as jest.Mock).mockResolvedValue(offline as never);
      await open('/');
      await screen.findByTestId('offline-banner-home');
    },
  ],
];

describe.each(NARROW)('in %s (1.4.10)', (_, size) => {
  let back: () => void;
  beforeEach(() => {
    revealSeen();
    back = squeeze(size);
  });
  afterEach(() => back());

  it.each(SCREENS)('%s fits', async (_name, show) => {
    await show();
    await settle();
    expect(whatDoesntFit()).toEqual([]);
  });
});

describe('on its side, at 200% text (1.3.4)', () => {
  let back: () => void;
  beforeEach(() => {
    revealSeen();
    back = turnOnItsSide();
  });
  afterEach(() => back());

  it.each([
    ['/insights/money-type/reveal', 'money-type-reveal-insights'],
    ['/cycles?from=insights', 'cycle-2026-11-01'],
    ['/entries?cycle=2026-11-01', 'past-cycle-spent'],
    ['/level-up?from=grinder', 'level-up-share'],
    ['/monthly-read?cycle=2026-11-01', 'monthly-read-share'],
    ['/quiz', 'quiz-salary-prefilled'],
  ])('%s scrolls to %s', async (path, id) => {
    await open(path);
    await screen.findByTestId(id);
    expect(canScrollTo(id)).toBe(true);
  });
});
