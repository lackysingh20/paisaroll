/** The accessibility pass (gate G3) for the Insights screens, P-MonthlyRead and P-Share. */
import { act, screen, userEvent, waitFor, within } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';
import { AccessibilityInfo, Dimensions, Platform, StyleSheet } from 'react-native';

import { createSecureTokenStore, type components } from '@/core/api';
import { platformFetch } from '@/core/api/platform-fetch';
import { auditA11y, canScrollTo, readingOrder, turnOnItsSide } from '@/core/testing/a11y-audit';
import { NARROW, squeeze, whatDoesntFit } from '@/core/testing/narrow';
import { markMoneyTypeRevealSeen } from '@/features/home/model/prompts';
import { resetMemoryCacheForTests } from '@/features/spends/data/remote';
import {
  createMemoryOutbox,
  resetEntriesOutboxForTests,
} from '@/features/spends/testing/memory-outbox';

import type { TrackerSummary } from '../spends/model/summary';
import { resetToastForTests } from '../spends/ui/Toast';

jest.mock('@/core/api/platform-fetch', () => ({ platformFetch: jest.fn() }));
jest.mock('@/core/outbox/OutboxProvider', () =>
  jest
    .requireActual<typeof import('@/features/spends/testing/memory-outbox')>(
      '@/features/spends/testing/memory-outbox',
    )
    .mockOutboxProvider(),
);

type Read = components['schemas']['MonthlyRead'];
type Card = Read['cards'][number];
type Summary = components['schemas']['InsightsSummary'];
type DayMap = components['schemas']['DayMap'];

const APP = './src/app';
/** 10 Dec 2026, 11:30 am IST. */
const NOW = Date.UTC(2026, 11, 10, 6, 0);
const CYCLE = { start: '2026-12-01', end: '2026-12-31' };

const TRACKER: TrackerSummary = {
  asOf: new Date(NOW - 60_000).toISOString(),
  cycle: { ...CYCLE, nextSalaryDate: '2027-01-01', status: 'open', lateEntriesUntil: null },
  balancePaise: 2_000_000,
  balanceUpdatedAt: new Date(NOW).toISOString(),
  outdated: null,
  billsDuePaise: 0,
  setAsidePaise: 0,
  leftUntilSalaryPaise: 2_000_000,
  perDayPaise: 90_909,
  daysToSalary: 22,
  spentPaise: 0,
  incomePaise: 0,
  lifestyleLeftPaise: null,
  beyondRollPaise: 0,
};

// PRD §8.12 AC2: Lifestyle plan ₹5,000, Roll ₹2,500, Lifestyle spent ₹6,000.
const SUMMARY: Summary = {
  cycle: CYCLE,
  spentPaise: 1_480_000,
  incomePaise: 0,
  vsLastCycleBps: -800,
  buckets: [
    { bucket: 'home_bills', plannedPaise: 1_500_000, actualPaise: 1_200_000, health: 'healthy' },
    { bucket: 'daily_needs', plannedPaise: 600_000, actualPaise: 720_000, health: 'low' },
    { bucket: 'family', plannedPaise: null, actualPaise: 0, health: 'unavailable' },
    { bucket: 'loans_emis', plannedPaise: 300_000, actualPaise: 300_000, health: 'healthy' },
    { bucket: 'lifestyle', plannedPaise: 500_000, actualPaise: 600_000, health: 'okay' },
  ],
  saved: { plannedPaise: 500_000, depositedPaise: 200_000 },
  roll: { availablePaise: 250_000, usedPaise: 100_000, leftPaise: 150_000, beyondRollPaise: 0 },
  moneyType: {
    status: 'ready',
    type: 'weekend_spender',
    also: 'foodie',
    proof: { ratioTenths: 23 },
    inARow: 1,
    soFar: true,
  },
  reportCard: {
    status: 'ready',
    soFar: true,
    overall: 'B+',
    categories: [
      { category: 'eating_out', grade: 'C', spentPaise: 400_000 },
      { category: 'food', grade: 'A', spentPaise: 500_000 },
    ],
    fixOne: 'eating_out',
  },
  tilesLocked: false,
  tiles: [
    {
      key: 'days_of_work',
      values: { category: 'eating_out', tenths: 40 },
      filter: { category: 'eating_out' },
    },
    { key: 'biggest_day', values: { date: '2026-12-06', spentPaise: 142_000 }, filter: null },
  ],
  goalTip: null,
};

const DAYMAP: DayMap = {
  cycle: CYCLE,
  days: [
    { date: '2026-12-01', band: 'no_spend', spentPaise: 0 },
    { date: '2026-12-02', band: 'nothing_logged', spentPaise: 0 },
    { date: '2026-12-03', band: 'light', spentPaise: 12_000 },
    { date: '2026-12-04', band: 'medium', spentPaise: 45_000 },
    { date: '2026-12-05', band: 'dark', spentPaise: 142_000 },
    { date: '2026-12-10', band: 'light', spentPaise: 5_000 },
    { date: '2026-12-11', band: 'future', spentPaise: 0 },
  ],
  weekdayAverages: [0, 1, 2, 3, 4, 5, 6].map((weekday) => ({
    weekday,
    averagePaise: weekday === 6 ? 115_000 : 20_000,
  })),
  noSpendDays: 1,
  noSpendDaysLastCycle: 3,
  biggestDay: { date: '2026-12-05', spentPaise: 142_000 },
};

const HEADLINE: Card = {
  kind: 'headline',
  savedPaise: 250_000,
  goalName: 'Phone',
  daysLogged: 18,
};
const NUMBERS: Card = {
  kind: 'numbers',
  spentPaise: 1_480_000,
  biggestDay: { date: '2026-11-07', spentPaise: 142_000 },
  topCategory: 'eating_out',
  noSpendDays: 3,
  bucketsWithinPlan: 3,
  bucketsPlanned: 5,
  rollCarriedPaise: 150_000,
};
const GRADE: Card = {
  kind: 'report_card',
  reportCard: {
    status: 'ready',
    soFar: false,
    overall: 'B+',
    categories: [{ category: 'eating_out', grade: 'C', spentPaise: 400_000 }],
    fixOne: 'eating_out',
  },
  previousOverall: 'A-',
};
const MONEY_TYPE: Card = {
  kind: 'money_type',
  moneyType: {
    status: 'ready',
    type: 'weekend_spender',
    also: 'foodie',
    proof: { ratioTenths: 23 },
    inARow: 1,
    soFar: false,
  },
};
const NEXT: Card = {
  kind: 'next_month',
  next: {
    next: 'strategist',
    kind: 'clear_caps',
    actions: [
      { cap: 'ef1', confirm: false, amountPaise: 5_000_000, monthlyPaise: 750_000, etaMonths: 7 },
    ],
    step: null,
    keepInvestingPaise: null,
  },
  levelChange: null,
};
const READ: Read = {
  cycle: { start: '2026-11-01', end: '2026-11-30' },
  soFar: false,
  updatedWithLateEntries: false,
  theme: 'classic',
  cards: [HEADLINE, NUMBERS, GRADE, MONEY_TYPE, NEXT],
  createdAt: '2026-11-30T18:40:00.000Z',
};

const LAST = { start: '2026-11-01', end: '2026-11-30' };
const CATEGORIES = [
  'rent',
  'bills',
  'emis',
  'food',
  'travel',
  'shopping',
  'fun',
  'eating_out',
  'health',
  'family',
  'other',
];
const ERROR = 'Something went wrong on our side. Try again in a moment.';

type Reply = { status: number; body: unknown };
const ok = (body: unknown): Reply => ({ status: 200, body });
const FAILED: Reply = {
  status: 500,
  body: { error: { code: 'internal', message: '', requestId: 'r' } },
};
const ROUTES: Record<string, Reply> = {
  'GET /tracker/summary': ok(TRACKER),
  'GET /insights/summary': ok(SUMMARY),
  'GET /insights/daymap': ok(DAYMAP),
  'GET /insights/report-card': ok(SUMMARY.reportCard),
  'GET /insights/money-type': ok({
    current: SUMMARY.moneyType,
    history: [{ cycleStart: '2026-11-01', type: 'comeback_kid' }],
  }),
  'GET /insights/year': ok({
    cycles: [
      {
        cycle: LAST,
        soFar: false,
        buckets: [{ bucket: 'lifestyle', actualPaise: 900_000 }],
      },
      { cycle: CYCLE, soFar: true, buckets: [{ bucket: 'lifestyle', actualPaise: 600_000 }] },
    ],
  }),
  'GET /cycles': ok({
    cycles: [
      { ...LAST, nextSalaryDate: '2026-12-01', status: 'closed', lateEntriesUntil: null },
      TRACKER.cycle,
    ],
  }),
  'GET /categories/map': ok({
    categories: CATEGORIES.map((category) => ({
      category,
      bucket: category === 'fun' ? 'lifestyle' : 'daily_needs',
      isDefault: true,
    })),
  }),
  'GET /insights/monthly-reads': ok({ reads: [{ cycle: LAST, createdAt: READ.createdAt }] }),
  'GET /insights/monthly-read': ok(READ),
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
  resetEntriesOutboxForTests(createMemoryOutbox({ now: () => Date.now() }));
  resetMemoryCacheForTests();
  resetToastForTests();
  serve();
  await createSecureTokenStore().save({
    accessToken: 'a',
    accessExpiresAt: NOW + 3_600_000,
    refreshToken: 'r',
    userId: '0193a1b2-7c1a-7b3e-9f00-2a5b6c7d8e9f',
  });
  // Conflict-log 107 C4: the first Insights visit after the unlock opens P-MoneyTypeReveal on top.
  // These tests check Insights itself, so the reveal counts as already seen.
  markMoneyTypeRevealSeen('0193a1b2-7c1a-7b3e-9f00-2a5b6c7d8e9f');
});
afterEach(async () => {
  Platform.OS = os;
  jest.useRealTimers();
  await createSecureTokenStore().clear();
});

const findings = () => auditA11y();

describe('every control named and big enough, amounts and dates in words, nothing cut', () => {
  it.each([
    ['/spends?view=insights', 'insights-roll'],
    ['/insights/bucket/lifestyle', 'bucket-months'],
    ['/insights/daymap', 'daymap-weekdays'],
    ['/insights/grade', 'grade-overall'],
    ['/insights/money-type', 'money-type-history-2026-11-01'],
    ['/insights/money-type/reveal', 'money-type-reveal'],
    ['/categories', 'category-map-save'],
    ['/monthly-read', 'monthly-read-card-headline'],
  ])('%s', async (path, id) => {
    await open(path);
    await screen.findByTestId(id);
    await act(async () => void jest.advanceTimersByTime(4_000));
    expect(findings()).toEqual([]);
  });

  it('the day map as a list, and a year of bars', async () => {
    await open('/insights/daymap');
    await screen.findByTestId('daymap-row-2026-12-05');
    expect(findings()).toEqual([]);
    await act(async () => screen.unmount());
    await open('/insights/bucket/lifestyle');
    await user().press(await screen.findByRole('tab', { name: 'Year' }));
    await screen.findByTestId('bucket-year');
    expect(findings()).toEqual([]);
  });

  it('every card of the monthly read', async () => {
    await open('/monthly-read');
    await screen.findByTestId('monthly-read-card-headline');
    for (const kind of ['numbers', 'report_card', 'money_type', 'next_month']) {
      await user().press(screen.getByTestId('monthly-read-next'));
      await screen.findByTestId(`monthly-read-card-${kind}`);
      expect(findings()).toEqual([]);
    }
  });

  it('P-Share, whose picture keeps its own text size', async () => {
    await open('/share/money-type');
    await screen.findByTestId('share-card');
    expect(findings().filter((f) => !f.startsWith('cut:'))).toEqual([]);
  });
});

describe('dates are read in full (§4)', () => {
  it('the biggest day, on the day map and as an insight', async () => {
    await open('/insights/daymap');
    expect(
      await screen.findByLabelText(
        'Biggest day: Saturday 5 December, one thousand four hundred twenty rupees',
      ),
    ).toBeOnTheScreen();
    await act(async () => screen.unmount());
    await open('/spends?view=insights');
    expect(await screen.findByTestId('insights-tile-biggest_day')).toHaveAccessibleName(
      /Sunday 6 December/,
    );
  });

  it('the highest month', async () => {
    await open('/insights/bucket/lifestyle');
    await screen.findByTestId('bucket-months');
    expect(screen.getByLabelText(/^Highest in November: /)).toBeOnTheScreen();
  });

  it('the cycle of the monthly read', async () => {
    await open('/monthly-read');
    expect(await screen.findByLabelText('1 to 30 November')).toHaveTextContent('1–30 Nov');
  });
});

describe('what changes is said (4.1.3)', () => {
  it.each([
    ['/spends?view=insights', 'GET /insights/summary'],
    ['/insights/bucket/lifestyle', 'GET /insights/summary'],
    ['/insights/daymap', 'GET /insights/daymap'],
    ['/insights/grade', 'GET /insights/report-card'],
    ['/insights/money-type', 'GET /insights/money-type'],
    ['/insights/money-type/reveal', 'GET /insights/money-type'],
    ['/categories', 'GET /categories/map'],
    ['/monthly-read', 'GET /insights/monthly-read'],
  ])('%s says that it did not load', async (path, route) => {
    serve({ [route]: FAILED });
    await open(path);
    await waitFor(() => expect(heard()).toContain(ERROR));
  });

  it('a year that did not load', async () => {
    serve({ 'GET /insights/year': FAILED });
    await open('/insights/bucket/lifestyle');
    await user().press(await screen.findByRole('tab', { name: 'Year' }));
    await waitFor(() => expect(heard()).toContain(ERROR));
  });

  it('a category move that did not save, with an icon beside the words', async () => {
    serve({ 'PUT /categories/map': FAILED });
    await open('/categories');
    await user().press(await screen.findByTestId('category-map-food'));
    await user().press(screen.getByTestId('category-map-picker-food-family'));
    await user().press(screen.getByTestId('category-map-save'));
    await waitFor(() => expect(heard()).toContain(ERROR));
    expect(
      screen.getByTestId('category-map-error-icon', { includeHiddenElements: true }),
    ).toBeOnTheScreen();
  });
});

describe('structure and state', () => {
  it('a category row says whether its choices are open', async () => {
    await open('/categories');
    const row = await screen.findByTestId('category-map-food');
    expect(row).toBeCollapsed();
    await user().press(row);
    expect(row).toBeExpanded();
  });

  it('the waiting report card has a heading', async () => {
    serve({ 'GET /insights/report-card': ok({ status: 'building_baseline', cyclesLeft: 1 }) });
    await open('/insights/grade');
    await waitFor(() => expect(screen.getAllByRole('header').length).toBeGreaterThan(1));
  });
});

describe('text at 200% (§7): what sits side by side goes underneath', () => {
  it.each([
    ['/insights/bucket/lifestyle', 'bucket-months-entries'],
    ['/insights/grade', 'grade-category-food'],
    ['/insights/money-type', 'money-type-history-2026-11-01'],
  ])('%s', async (path, id) => {
    await open(path);
    await screen.findByTestId(id);
    expect(flat(id).flexWrap).toBe('wrap');
  });
});

it.each([
  [360, true],
  [393, false],
])(
  'the weekday chart at %i dp scrolls sideways: %s, only where ₹1,150 would be cut',
  async (width, scrolls) => {
    const before = Dimensions.get('window');
    const window = { width, height: 780, scale: 2, fontScale: 1 };
    Dimensions.set({ window, screen: window });
    await open('/insights/daymap');
    const chart = within(await screen.findByTestId('daymap-weekdays'));
    let n: ReturnType<typeof chart.getByText> | null = chart.getByText('₹1,150');
    while (n && n.type !== 'RCTScrollView') n = n.parent;
    expect(n?.props.horizontal === true).toBe(scrolls);
    Dimensions.set({ window: before, screen: before });
  },
);

// Conflict-log 107, M11: seven columns don't fit large text; the list has the same days.
describe('the day map opens as a list at large text (§7)', () => {
  const before = Dimensions.get('window');
  const at = (fontScale: number) =>
    act(async () => Dimensions.set({ window: { ...before, fontScale }, screen: before }));
  afterEach(() => at(before.fontScale));

  it.each([
    [2, 'row'],
    [1.3, 'row'],
    [1.2, 'day'],
    [1, 'day'],
  ])('text at %s times: %s', async (fontScale, kind) => {
    await at(fontScale);
    await open('/insights/daymap');
    expect(await screen.findByTestId(`daymap-${kind}-2026-12-05`)).toBeOnTheScreen();
    expect(screen.queryByTestId(`daymap-${kind === 'row' ? 'day' : 'row'}-2026-12-05`)).toBeNull();
  });

  it('follows the text size, until the user picks a view', async () => {
    await at(1);
    await open('/insights/daymap');
    await screen.findByTestId('daymap-day-2026-12-05');
    await at(2);
    expect(screen.getByTestId('daymap-row-2026-12-05')).toBeOnTheScreen();
    await user().press(screen.getByRole('button', { name: 'Calendar view' }));
    expect(screen.getByTestId('daymap-day-2026-12-05')).toBeOnTheScreen();
    expect(findings()).toEqual([]);
    await at(1);
    await at(2);
    expect(screen.getByTestId('daymap-day-2026-12-05')).toBeOnTheScreen();
  });
});

it('the story cards’ tiles go one across at 200% text (§7), so an amount stays whole', async () => {
  await open('/monthly-read');
  for (let i = 0; i < 9 && !screen.queryByTestId('monthly-read-biggest-day'); i++)
    await user().press(await screen.findByTestId('monthly-read-next'));
  expect(flat('monthly-read-biggest-day').flexBasis).toBe('100%');
});

describe('reading order (§6)', () => {
  it('P-DayMap', async () => {
    await open('/insights/daymap');
    await user().press(await screen.findByTestId('daymap-list-toggle'));
    await screen.findByTestId('daymap-day-2026-12-05');
    const order = [
      'daymap-list-toggle',
      'daymap-day-2026-12-01',
      'daymap-day-2026-12-10',
      'daymap-weekdays',
    ];
    expect(readingOrder(order)).toEqual(order);
  });
  it('P-MonthlyRead: the card, then Next, then Back', async () => {
    await open('/monthly-read');
    await user().press(await screen.findByTestId('monthly-read-next'));
    await screen.findByTestId('monthly-read-card-numbers');
    const order = ['monthly-read-card-numbers', 'monthly-read-next', 'monthly-read-back'];
    expect(readingOrder(order)).toEqual(order);
  });
});

// Conflict-log 107, M17: Close is at the top, so it is read first; focus starts on the heading.
it('P-MonthlyRead: Close comes before the card (§6)', async () => {
  await open('/monthly-read');
  const order = ['monthly-read-close', 'monthly-read-card-headline', 'monthly-read-next'];
  await screen.findByTestId('monthly-read-next');
  expect(readingOrder(order)).toEqual(order);
});

// Conflict-log 107, M16 (WCAG 2.2.1).
it('a story card never moves on by itself', async () => {
  await open('/monthly-read');
  await screen.findByTestId('monthly-read-card-headline');
  await act(async () => void jest.advanceTimersByTime(5 * 60_000));
  expect(screen.getByTestId('monthly-read-card-headline')).toBeOnTheScreen();
});

describe('on its side, at 200% text (1.3.4)', () => {
  let turnBack: () => void;
  beforeEach(() => {
    turnBack = turnOnItsSide();
  });
  afterEach(() => turnBack());

  it.each([
    ['/spends?view=insights', 'insights-roll'],
    ['/insights/bucket/lifestyle', 'bucket-months-entries'],
    ['/insights/daymap', 'daymap-weekdays'],
    ['/insights/grade', 'grade-category-food'],
    ['/insights/money-type', 'money-type-history-2026-11-01'],
    ['/insights/money-type/reveal', 'money-type-reveal'],
    ['/categories', 'category-map-save'],
    ['/monthly-read', 'monthly-read-next'],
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
    ['/spends?view=insights', 'insights-roll'],
    ['/insights/bucket/lifestyle', 'bucket-months'],
    ['/insights/grade', 'grade-overall'],
    ['/insights/money-type', 'money-type-history-2026-11-01'],
    ['/insights/money-type/reveal', 'money-type-reveal'],
    ['/categories', 'category-map-save'],
    ['/monthly-read', 'monthly-read-next'],
  ])('%s', async (path, id) => {
    await open(path);
    await screen.findByTestId(id);
    expect(whatDoesntFit()).toEqual([]);
  });

  /** The calendar's seven 48dp days need 332 (components.md §22). The list has the same days. */
  it('the day map, as a list', async () => {
    await open('/insights/daymap');
    const toggle = await screen.findByTestId('daymap-list-toggle');
    if (!screen.queryAllByTestId(/^daymap-row-/).length) await user().press(toggle);
    expect(whatDoesntFit()).toEqual([]);
  });
});
