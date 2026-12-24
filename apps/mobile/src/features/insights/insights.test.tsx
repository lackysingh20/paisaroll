import { screen, userEvent, waitFor, within } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';
import { Share } from 'react-native';

import { createSecureTokenStore, type components } from '@/core/api';
import { TransportError } from '@/core/api/errors';
import { platformFetch } from '@/core/api/platform-fetch';
import * as analytics from '@/core/telemetry/analytics';
import { allWords, FORBIDDEN } from '@/features/bridge/testing/words';
import { artIn } from '@/features/art/testing/art-in';
import { resetMemoryCacheForTests } from '@/features/spends/data/remote';
import {
  createMemoryOutbox,
  resetEntriesOutboxForTests,
  type Outbox,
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
jest.mock('@paisaroll/ui', () => ({ ...jest.requireActual('@paisaroll/ui'), haptic: jest.fn() }));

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

type Handler = (req: Request) => Response | Promise<Response> | 'network';
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

function serve(routes: Record<string, Handler>) {
  (platformFetch as jest.Mock).mockImplementation(async (req: Request) => {
    const handler = routes[`${req.method} ${new URL(req.url).pathname}`];
    const res = handler ? await handler(req) : new Response(null, { status: 404 });
    if (res === 'network') throw new TransportError('network');
    return res;
  });
}

let outbox: Outbox;
const user = () => userEvent.setup({ advanceTimers: jest.advanceTimersByTime });

beforeEach(async () => {
  jest.useFakeTimers({ now: NOW, advanceTimers: true });
  outbox = createMemoryOutbox({ now: () => Date.now() });
  resetEntriesOutboxForTests(outbox);
  resetMemoryCacheForTests();
  resetToastForTests();
  await createSecureTokenStore().save({
    accessToken: 'a',
    accessExpiresAt: NOW + 3_600_000,
    refreshToken: 'r',
    userId: '0193a1b2-7c1a-7b3e-9f00-2a5b6c7d8e9f',
  });
});

afterEach(async () => {
  jest.useRealTimers();
  await createSecureTokenStore().clear();
});

const BASE: Record<string, Handler> = {
  'GET /tracker/summary': () => json(200, TRACKER),
  'GET /insights/summary': () => json(200, SUMMARY),
};

async function openInsights(summary: Summary = SUMMARY) {
  serve({ ...BASE, 'GET /insights/summary': () => json(200, summary) });
  await renderRouter(APP, { initialUrl: '/spends' });
  await user().press(await screen.findByRole('tab', { name: 'Insights' }));
  return screen.findByTestId('insights');
}

describe('P-Insights (PRD §8.2)', () => {
  it('is a segment on Spends: Activity · Insights', async () => {
    serve(BASE);
    await renderRouter(APP, { initialUrl: '/spends' });
    const activity = await screen.findByRole('tab', { name: 'Activity' });
    expect(activity).toBeSelected();
    expect(screen.getByTestId('card-balance')).toBeOnTheScreen();
    await user().press(screen.getByTestId('spends-segment-insights'));
    expect(await screen.findByTestId('insights')).toBeOnTheScreen();
    expect(screen.queryByTestId('card-balance')).toBeNull();
  });

  it('opens on Insights from a link (Home insight card)', async () => {
    serve(BASE);
    await renderRouter(APP, { initialUrl: '/spends?view=insights' });
    expect(await screen.findByTestId('insights')).toBeOnTheScreen();
  });

  it('header: spent so far and the change against last month, in plain words', async () => {
    const view = await openInsights();
    expect(within(view).getByText('₹14,800 spent so far')).toBeOnTheScreen();
    expect(within(view).getByText('8% less than last month')).toBeOnTheScreen();
  });

  it('plan vs actual: status in words per bucket, AC2 Roll lines', async () => {
    const view = await openInsights();
    const lifestyle = within(view).getByTestId('insights-bucket-lifestyle');
    expect(within(lifestyle).getByText('Roll covered ₹1,000')).toBeOnTheScreen();
    expect(within(lifestyle).getByText('Planned ₹5,000 · Spent ₹6,000')).toBeOnTheScreen();
    expect(lifestyle).toHaveAccessibleName(
      'Lifestyle. Spent six thousand rupees. Planned five thousand rupees. Roll covered one thousand rupees',
    );
    const daily = within(view).getByTestId('insights-bucket-daily_needs');
    expect(within(daily).getByText('₹1,200 over plan')).toBeOnTheScreen();
    expect(within(view).getByTestId('insights-bucket-home_bills')).toHaveAccessibleName(
      /Within plan$/,
    );
    expect(
      within(within(view).getByTestId('insights-bucket-family')).getByText('No plan amount yet'),
    ).toBeOnTheScreen();
    // categories §6.3: essentials over plan → "Update your plan".
    expect(within(view).getByTestId('insights-update-plan-daily_needs')).toBeOnTheScreen();
    const roll = within(view).getByTestId('insights-roll');
    expect(within(roll).getByText('₹1,500')).toBeOnTheScreen();
  });

  // interaction-pass.md IN3.
  it('prints each bucket’s amount once and gives the status an icon', async () => {
    const view = await openInsights();
    const daily = within(view).getByTestId('insights-bucket-daily_needs');
    expect(within(daily).getAllByText(/₹7,200/)).toHaveLength(1);
    const icon = (bucket: string) =>
      within(view).getByTestId(`insights-status-icon-${bucket}`, { includeHiddenElements: true });
    expect(icon('home_bills')).toHaveTextContent(String.fromCodePoint(0xf0be)); // check_circle
    expect(icon('daily_needs')).toHaveTextContent(String.fromCodePoint(0xe88e)); // info
  });

  const withFamily = (plannedPaise: number | null, actualPaise = 0): Summary => ({
    ...SUMMARY,
    buckets: SUMMARY.buckets.map((b) =>
      b.bucket === 'family' ? { ...b, plannedPaise, actualPaise } : b,
    ),
  });

  it('folds buckets with nothing planned and nothing spent into one row that opens', async () => {
    const view = await openInsights(withFamily(0));
    expect(within(view).queryByTestId('insights-bucket-family')).toBeNull();
    const fold = within(view).getByRole('button', { name: 'Nothing planned or spent: Family' });
    expect(fold).toBeCollapsed();
    await user().press(fold);
    expect(fold).toBeExpanded();
    expect(within(view).getByTestId('insights-bucket-family')).toHaveAccessibleName(/Within plan$/);
  });

  it('never folds an unknown plan or a bucket with a spend', async () => {
    const unknown = await openInsights(withFamily(null));
    expect(within(unknown).getByTestId('insights-bucket-family')).toBeOnTheScreen();
    expect(within(unknown).queryByTestId('insights-fold')).toBeNull();
    await screen.unmount();
    resetMemoryCacheForTests();
    const spent = await openInsights(withFamily(0, 5_000));
    expect(within(spent).getByTestId('insights-bucket-family')).toBeOnTheScreen();
    expect(within(spent).queryByTestId('insights-fold')).toBeNull();
  });

  it('opens a bucket', async () => {
    serve({
      ...BASE,
      'GET /categories/map': () => json(200, { categories: [], effectiveFrom: '2026-12-01' }),
      'GET /cycles': () => json(200, { cycles: [] }),
    });
    await renderRouter(APP, { initialUrl: '/spends?view=insights' });
    await user().press(await screen.findByTestId('insights-bucket-lifestyle'));
    expect(await screen.findByTestId('bucket-screen')).toBeOnTheScreen();
  });

  it('money type card, grade chip and tiles; no score anywhere', async () => {
    const view = await openInsights();
    const card = within(view).getByTestId('insights-money-type-open');
    expect(within(card).getByText('Weekend Spender')).toBeOnTheScreen();
    expect(within(card).getByText('Weekends cost 2.3× weekdays')).toBeOnTheScreen();
    expect(within(card).getByText('So far this month')).toBeOnTheScreen();
    expect(within(card).getByText('Grade B+')).toBeOnTheScreen();
    expect(within(view).getByTestId('insights-tile-days_of_work')).toHaveAccessibleName(
      'Eating out so far: about 4.0 days of your salary.',
    );
    for (const w of allWords('insights')) expect(w).not.toMatch(FORBIDDEN);
  });

  it('too little data: tiles say so and the money type is locked (AC1)', async () => {
    const view = await openInsights({
      ...SUMMARY,
      tiles: [],
      tilesLocked: true,
      moneyType: { status: 'locked', spendsNeeded: 1, daysNeeded: 0 },
    });
    expect(
      within(view).getByText('Add a few more spends to unlock your insights'),
    ).toBeOnTheScreen();
    expect(within(view).getByText('Your money type unlocks after 10 spends')).toBeOnTheScreen();
  });

  // Conflict-log 107 (orchestrator I1): with 10 or more spends and no insight that applies, the
  // tiles are empty but not locked, so "Add a few more spends" would not be true.
  it('no tiles but not locked: no "Add a few more spends" line', async () => {
    const view = await openInsights({ ...SUMMARY, tiles: [], tilesLocked: false });
    expect(within(view).queryByText('Add a few more spends to unlock your insights')).toBeNull();
  });

  it('skip path: actuals only, the find-your-level prompt and no Roll card', async () => {
    const view = await openInsights({
      ...SUMMARY,
      buckets: SUMMARY.buckets.map((b) => ({ ...b, plannedPaise: null, health: 'unavailable' })),
      roll: null,
      saved: { plannedPaise: null, depositedPaise: 0 },
    });
    expect(within(view).getByText('Find your money level to see your plan')).toBeOnTheScreen();
    expect(within(view).queryByTestId('insights-roll')).toBeNull();
  });

  it('links to day by day, the report card and your month', async () => {
    const view = await openInsights();
    expect(within(view).getByTestId('insights-daymap-open')).toBeOnTheScreen();
    expect(within(view).getByTestId('insights-grade-open')).toBeOnTheScreen();
    expect(within(view).getByTestId('insights-monthly-read-open')).toBeOnTheScreen();
    expect(within(view).getByText(/not a bank, NBFC or SEBI-registered/)).toBeOnTheScreen();
  });

  it('offline with nothing saved says so', async () => {
    serve({ ...BASE, 'GET /insights/summary': () => 'network' });
    await renderRouter(APP, { initialUrl: '/spends?view=insights' });
    expect(
      await screen.findByText('You’re offline. Connect to the internet to see your insights.'),
    ).toBeOnTheScreen();
  });
});

describe('P-Bucket (PRD §8.3)', () => {
  const MAP = {
    categories: [
      { category: 'eating_out', bucket: 'lifestyle', isDefault: true },
      { category: 'shopping', bucket: 'lifestyle', isDefault: true },
      { category: 'fun', bucket: 'lifestyle', isDefault: true },
      { category: 'other', bucket: 'lifestyle', isDefault: true },
      { category: 'food', bucket: 'daily_needs', isDefault: true },
    ],
    effectiveFrom: '2026-12-01',
  };

  beforeEach(() => {
    outbox.createEntry({
      type: 'expense',
      amountPaise: 40_000,
      category: 'eating_out',
      entryDate: '2026-12-09',
      source: 'manual',
    });
    outbox.createEntry({
      type: 'expense',
      amountPaise: 20_000,
      category: 'eating_out',
      entryDate: '2026-12-02',
      source: 'manual',
    });
    outbox.createEntry({
      type: 'expense',
      amountPaise: 30_000,
      category: 'food',
      entryDate: '2026-12-09',
      source: 'manual',
    });
    serve({
      ...BASE,
      'GET /categories/map': () => json(200, MAP),
      'GET /cycles': () =>
        json(200, {
          cycles: [
            { start: '2026-10-01', end: '2026-10-31', status: 'closed' },
            { start: '2026-11-01', end: '2026-11-30', status: 'closed' },
            { start: '2026-12-01', end: '2026-12-31', status: 'open' },
          ].map((c) => ({ ...c, nextSalaryDate: c.end, lateEntriesUntil: null })),
        }),
      'GET /insights/summary': (req) => {
        const cycle = new URL(req.url).searchParams.get('cycle');
        const actual = cycle === '2026-10-01' ? 300_000 : cycle === '2026-11-01' ? 450_000 : null;
        if (actual === null) return json(200, SUMMARY);
        return json(200, {
          ...SUMMARY,
          cycle: { start: cycle, end: cycle },
          buckets: SUMMARY.buckets.map((b) =>
            b.bucket === 'lifestyle' ? { ...b, actualPaise: actual } : b,
          ),
        });
      },
    });
  });

  it('month: total, planned and status, what’s inside, last 3 months', async () => {
    await renderRouter(APP, { initialUrl: '/insights/bucket/lifestyle' });
    const card = await screen.findByTestId('bucket-card');
    expect(within(card).getByText('₹6,000')).toBeOnTheScreen();
    expect(within(card).getByText('Planned ₹5,000')).toBeOnTheScreen();
    expect(within(card).getByText('Roll covered ₹1,000')).toBeOnTheScreen();
    const row = screen.getByTestId('bucket-category-eating_out');
    expect(row).toHaveAccessibleName('Eating out, six hundred rupees, 2 spends. See entries');
    expect(screen.queryByTestId('bucket-category-food')).toBeNull();
    const chart = await screen.findByTestId('bucket-months');
    expect(within(chart).getByLabelText('October, three thousand rupees')).toBeOnTheScreen();
    expect(
      within(chart).getByLabelText('November, four thousand five hundred rupees'),
    ).toBeOnTheScreen();
    expect(within(chart).getByLabelText('December, six thousand rupees')).toBeOnTheScreen();
  });

  it('week: only the last 7 days', async () => {
    await renderRouter(APP, { initialUrl: '/insights/bucket/lifestyle' });
    await user().press(await screen.findByRole('tab', { name: 'Week' }));
    const card = screen.getByTestId('bucket-card');
    expect(within(card).getByText('₹400')).toBeOnTheScreen();
    expect(screen.getByTestId('bucket-category-eating_out')).toHaveAccessibleName(
      'Eating out, four hundred rupees, 1 spend. See entries',
    );
  });

  it('an investment is not counted in any bucket (categories §8.4)', async () => {
    outbox.createEntry({
      type: 'investment',
      amountPaise: 100_000,
      note: 'SIP',
      entryDate: '2026-12-09',
      source: 'manual',
    });
    await renderRouter(APP, { initialUrl: '/insights/bucket/lifestyle' });
    await user().press(await screen.findByRole('tab', { name: 'Week' }));
    expect(within(screen.getByTestId('bucket-card')).getByText('₹400')).toBeOnTheScreen();
    expect(screen.getAllByTestId(/^bucket-category-/).map((r) => r.props.testID)).toEqual([
      'bucket-category-eating_out',
    ]);
  });

  it('wrong bucket? the move button opens the category map, where a category can move', async () => {
    await renderRouter(APP, { initialUrl: '/insights/bucket/lifestyle' });
    await user().press(await screen.findByTestId('bucket-move'));
    expect(await screen.findByTestId('category-map')).toBeOnTheScreen();
    await user().press(screen.getByTestId('category-map-eating_out'));
    expect(screen.getByTestId('category-map-picker-eating_out')).toBeOnTheScreen();
  });

  // interaction-pass.md IN1; CL 98, Q34.
  it('a category opens its entries for this cycle, and only those', async () => {
    await renderRouter(APP, { initialUrl: '/insights/bucket/lifestyle' });
    await user().press(await screen.findByRole('button', { name: /^Eating out, .*See entries$/ }));
    expect(screen).toHavePathname('/entries');
    expect(screen).toHaveSearchParams({ category: 'eating_out' });
    expect(await screen.findByRole('header', { name: 'Eating out' })).toBeOnTheScreen();
    expect(screen.getAllByTestId(/^entry-[0-9a-f-]{36}$/)).toHaveLength(2);
    expect(screen.getByText('₹400')).toBeOnTheScreen();
    expect(screen.getByText('₹200')).toBeOnTheScreen();
  });

  it('"Move a category to another bucket" opens the category map', async () => {
    await renderRouter(APP, { initialUrl: '/insights/bucket/lifestyle' });
    await user().press(
      await screen.findByRole('button', { name: 'Move a category to another bucket' }),
    );
    expect(await screen.findByTestId('category-map')).toBeOnTheScreen();
    expect(screen.queryByText(/Tap any category to move it/)).toBeNull();
  });

  /** Adds or replaces routes on top of this block's server. */
  function alsoServe(extra: Record<string, Handler>) {
    const base = (platformFetch as jest.Mock).getMockImplementation()!;
    (platformFetch as jest.Mock).mockImplementation(async (req: Request) => {
      const url = new URL(req.url);
      const handler = extra[`${req.method} ${url.pathname}`];
      if (!handler || url.searchParams.has('cycle')) return base(req);
      const res = await handler(req);
      if (res === 'network') throw new TransportError('network');
      return res;
    });
  }

  it('month: each category against its usual (3-cycle average), with its spends', async () => {
    outbox.createEntry({
      type: 'expense',
      amountPaise: 10_000,
      category: 'shopping',
      entryDate: '2026-12-05',
      source: 'manual',
    });
    outbox.createEntry({
      type: 'expense',
      amountPaise: 5_000,
      category: 'fun',
      entryDate: '2026-12-05',
      source: 'manual',
    });
    alsoServe({
      'GET /insights/summary': () =>
        json(200, {
          ...SUMMARY,
          usual: [
            { category: 'eating_out', usualPaise: 50_000 },
            { category: 'shopping', usualPaise: 20_000 },
            { category: 'food', usualPaise: 10_000 },
          ],
        }),
    });
    await renderRouter(APP, { initialUrl: '/insights/bucket/lifestyle' });
    const eatingOut = await screen.findByTestId('bucket-category-eating_out');
    expect(within(eatingOut).getByText('20% more than usual · 2 spends')).toBeOnTheScreen();
    expect(eatingOut).toHaveAccessibleName(
      'Eating out, six hundred rupees, 20% more than usual, 2 spends. See entries',
    );
    expect(
      within(screen.getByTestId('bucket-category-shopping')).getByText(
        '50% less than usual · 1 spend',
      ),
    ).toBeOnTheScreen();
    // No usual for Fun: only its spends, never "0" or a made-up usual.
    const fun = screen.getByTestId('bucket-category-fun');
    expect(within(fun).getByText('1 spend')).toBeOnTheScreen();
    expect(within(fun).queryByText(/usual/)).toBeNull();
  });

  it('usual not ready yet (null): says nothing about usual', async () => {
    alsoServe({ 'GET /insights/summary': () => json(200, { ...SUMMARY, usual: null }) });
    await renderRouter(APP, { initialUrl: '/insights/bucket/lifestyle' });
    const row = await screen.findByTestId('bucket-category-eating_out');
    expect(within(row).getByText('2 spends')).toBeOnTheScreen();
    expect(screen.queryByText(/usual/)).toBeNull();
  });

  it('week: no usual line (usual is per cycle)', async () => {
    alsoServe({
      'GET /insights/summary': () =>
        json(200, { ...SUMMARY, usual: [{ category: 'eating_out', usualPaise: 50_000 }] }),
    });
    await renderRouter(APP, { initialUrl: '/insights/bucket/lifestyle' });
    expect(await screen.findByText('20% more than usual · 2 spends')).toBeOnTheScreen();
    await user().press(screen.getByRole('tab', { name: 'Week' }));
    expect(within(screen.getByTestId('bucket-category-eating_out')).getByText('1 spend'));
    expect(screen.queryByText(/usual/)).toBeNull();
  });

  it('year: the last 12 cycles as bars, the open one so far; opening is counted', async () => {
    const track = jest.spyOn(analytics, 'track').mockImplementation(() => undefined);
    const cycle = (start: string, end: string, lifestyle: number, soFar = false) => ({
      cycle: { start, end },
      soFar,
      buckets: [
        { bucket: 'home_bills', actualPaise: 1_000_000 },
        { bucket: 'lifestyle', actualPaise: lifestyle },
      ],
    });
    alsoServe({
      'GET /insights/year': () =>
        json(200, {
          cycles: [
            cycle('2026-10-01', '2026-10-31', 300_000),
            cycle('2026-11-01', '2026-11-30', 600_000),
            cycle('2026-12-01', '2026-12-31', 450_000, true),
          ],
        }),
    });
    await renderRouter(APP, { initialUrl: '/insights/bucket/lifestyle' });
    await user().press(await screen.findByRole('tab', { name: 'Year' }));
    const chart = await screen.findByTestId('bucket-year');
    expect(within(chart).getByText('Month by month')).toBeOnTheScreen();
    expect(within(chart).getByLabelText('October, three thousand rupees')).toBeOnTheScreen();
    expect(within(chart).getByLabelText('November, six thousand rupees')).toBeOnTheScreen();
    expect(
      within(chart).getByLabelText('December, four thousand five hundred rupees'),
    ).toBeOnTheScreen();
    expect(within(chart).getByText('So far')).toBeOnTheScreen();
    const card = screen.getByTestId('bucket-card');
    expect(within(card).getByText('₹13,500')).toBeOnTheScreen();
    expect(within(card).getByText('Over the last 3 months')).toBeOnTheScreen();
    // A year of entries isn't kept on the phone, so What's inside and the 3-month bars give way.
    expect(screen.queryByTestId('bucket-category-eating_out')).toBeNull();
    expect(screen.queryByTestId('bucket-months')).toBeNull();
    expect(track).toHaveBeenCalledWith('bucket_opened', { bucket: 'lifestyle', period: 'month' });
    expect(track).toHaveBeenCalledWith('bucket_opened', { bucket: 'lifestyle', period: 'year' });
    track.mockRestore();
  });

  it('year offline: says so', async () => {
    alsoServe({ 'GET /insights/year': () => 'network' });
    await renderRouter(APP, { initialUrl: '/insights/bucket/lifestyle' });
    await user().press(await screen.findByRole('tab', { name: 'Year' }));
    expect(
      await screen.findByText('You’re offline. Connect to the internet to see your insights.'),
    ).toBeOnTheScreen();
  });

  // interaction-pass.md IN2; conflict-log 105.
  describe('bars you can tap', () => {
    const cycle = (start: string, lifestyle: number, soFar = false) => ({
      cycle: { start, end: start },
      soFar,
      buckets: [{ bucket: 'lifestyle', actualPaise: lifestyle }],
    });

    it('3 months: this month starts selected; another column prints its amount and opens its entries', async () => {
      await renderRouter(APP, { initialUrl: '/insights/bucket/lifestyle' });
      const chart = await screen.findByTestId('bucket-months');
      const bar = (name: string) => within(chart).getByRole('button', { name });
      expect(bar('December, six thousand rupees')).toBeSelected();
      expect(within(chart).getByText('Dec: ₹6,000 so far')).toBeOnTheScreen();
      await user().press(bar('November, four thousand five hundred rupees'));
      expect(bar('November, four thousand five hundred rupees')).toBeSelected();
      expect(bar('December, six thousand rupees')).not.toBeSelected();
      expect(within(chart).getByText('Nov: ₹4,500')).toBeOnTheScreen();
      await user().press(
        within(chart).getByRole('button', {
          name: 'November: four thousand five hundred rupees. See entries',
        }),
      );
      expect(screen).toHavePathname('/entries');
      // Only this bucket's entries (owner approval, 2026-12-23; owner question 18).
      expect(screen).toHaveSearchParams({ cycle: '2026-11-01', bucket: 'lifestyle' });
    });

    it('this month opens the entries on the phone', async () => {
      await renderRouter(APP, { initialUrl: '/insights/bucket/lifestyle' });
      const chart = await screen.findByTestId('bucket-months');
      await user().press(
        within(chart).getByRole('button', {
          name: 'December: six thousand rupees so far. See entries',
        }),
      );
      expect(screen).toHavePathname('/entries');
      expect(screen).toHaveSearchParams({ bucket: 'lifestyle' });
    });

    it('year: large amounts are compact above the bars and full below', async () => {
      alsoServe({
        'GET /insights/year': () =>
          json(200, {
            cycles: [cycle('2026-11-01', 12_345_600), cycle('2026-12-01', 450_000, true)],
          }),
      });
      await renderRouter(APP, { initialUrl: '/insights/bucket/lifestyle' });
      await user().press(await screen.findByRole('tab', { name: 'Year' }));
      const chart = await screen.findByTestId('bucket-year');
      expect(within(chart).getByText('₹1.2L')).toBeOnTheScreen();
      await user().press(within(chart).getByRole('button', { name: /^November, / }));
      expect(within(chart).getByText('Nov: ₹1,23,456')).toBeOnTheScreen();
    });
  });
});

describe('P-CategoryMap (PRD §8.4; categories §5)', () => {
  const DEFAULT_MAP = {
    categories: [
      ['food', 'daily_needs'],
      ['eating_out', 'lifestyle'],
      ['travel', 'daily_needs'],
      ['shopping', 'lifestyle'],
      ['bills', 'home_bills'],
      ['rent', 'home_bills'],
      ['family', 'family'],
      ['emis', 'loans_emis'],
      ['health', 'daily_needs'],
      ['fun', 'lifestyle'],
      ['other', 'lifestyle'],
    ].map(([category, bucket]) => ({ category, bucket, isDefault: true })),
    effectiveFrom: '2026-12-01',
  };

  it('a `category` in the link opens no picker', async () => {
    serve({ 'GET /categories/map': () => json(200, DEFAULT_MAP) });
    await renderRouter(APP, { initialUrl: '/categories?category=food' });
    expect(await screen.findByTestId('category-map-food')).toBeOnTheScreen();
    expect(screen.queryByTestId('category-map-picker-food')).toBeNull();
  });

  it('lists every category with its bucket; moving Fun out of Lifestyle confirms in words', async () => {
    const puts: unknown[] = [];
    serve({
      'GET /categories/map': () => json(200, DEFAULT_MAP),
      'PUT /categories/map': async (req) => {
        puts.push(await req.json());
        return json(200, DEFAULT_MAP);
      },
    });
    await renderRouter(APP, { initialUrl: '/categories' });
    const fun = await screen.findByTestId('category-map-fun');
    expect(fun).toHaveAccessibleName('Fun, in Lifestyle. Change bucket');
    await user().press(fun);
    await user().press(screen.getByTestId('category-map-picker-fun-daily_needs'));
    await user().press(screen.getByTestId('category-map-save'));
    const sheet = await screen.findByTestId('category-map-confirm-sheet');
    expect(
      within(sheet).getByText(
        'Moving Fun to Daily needs means extra Fun spends won’t use your Roll this month.',
      ),
    ).toBeOnTheScreen();
    await user().press(screen.getByTestId('category-map-confirm-confirm'));
    await waitFor(() =>
      expect(puts).toEqual([{ remaps: [{ category: 'fun', bucket: 'daily_needs' }] }]),
    );
  });

  it('reset to default sends no remaps', async () => {
    const puts: unknown[] = [];
    serve({
      'GET /categories/map': () =>
        json(200, {
          ...DEFAULT_MAP,
          categories: DEFAULT_MAP.categories.map((c) =>
            c.category === 'food' ? { ...c, bucket: 'lifestyle', isDefault: false } : c,
          ),
        }),
      'PUT /categories/map': async (req) => {
        puts.push(await req.json());
        return json(200, DEFAULT_MAP);
      },
    });
    await renderRouter(APP, { initialUrl: '/categories' });
    await user().press(await screen.findByTestId('category-map-reset'));
    await user().press(await screen.findByTestId('category-map-reset-sheet-confirm'));
    await waitFor(() => expect(puts).toEqual([{ remaps: [] }]));
  });

  it('changing the map needs internet', async () => {
    serve({
      'GET /categories/map': () => json(200, DEFAULT_MAP),
      'PUT /categories/map': () => 'network',
    });
    await renderRouter(APP, { initialUrl: '/categories' });
    await user().press(await screen.findByTestId('category-map-food'));
    await user().press(screen.getByTestId('category-map-picker-food-family'));
    await user().press(screen.getByTestId('category-map-save'));
    expect(
      await screen.findByText('You’re offline. Connect to the internet to move categories.'),
    ).toBeOnTheScreen();
  });
});

describe('P-DayMap (PRD §8.5)', () => {
  beforeEach(() => serve({ 'GET /insights/daymap': () => json(200, DAYMAP) }));

  it('cells read their day, band and amount in words; no-spend and nothing-logged differ', async () => {
    await renderRouter(APP, { initialUrl: '/insights/daymap' });
    await user().press(await screen.findByTestId('daymap-list-toggle'));
    expect(await screen.findByTestId('daymap-day-2026-12-05')).toHaveAccessibleName(
      'Saturday 5 December: high spending day, one thousand four hundred twenty rupees. Opens that day’s spends',
    );
    expect(screen.getByTestId('daymap-day-2026-12-01')).toHaveAccessibleName(
      'Tuesday 1 December: No-spend day',
    );
    expect(screen.getByTestId('daymap-day-2026-12-02')).toHaveAccessibleName(
      'Wednesday 2 December: Nothing logged',
    );
    expect(screen.getByTestId('daymap-day-2026-12-10')).toHaveAccessibleName(/^Today, Thursday/);
    const legend = screen.getByTestId('daymap-legend');
    for (const word of ['No-spend day', 'Nothing logged', 'Less', 'More'])
      expect(within(legend).getByText(word)).toBeOnTheScreen();
  });

  it('facts and weekday averages as text', async () => {
    await renderRouter(APP, { initialUrl: '/insights/daymap' });
    const facts = await screen.findByTestId('daymap-facts');
    expect(within(facts).getByText('1 no-spend day this cycle · 3 last cycle')).toBeOnTheScreen();
    expect(within(facts).getByText('Biggest day: Sat 5 Dec, ₹1,420')).toBeOnTheScreen();
    expect(within(facts).getByText('Most on Saturdays: ₹1,150 on average')).toBeOnTheScreen();
    expect(
      screen.getByText('Highest on Saturday: one thousand one hundred fifty rupees'),
    ).toBeOnTheScreen();
  });

  it('a day opens that day’s entries; list view shows the same days', async () => {
    await renderRouter(APP, { initialUrl: '/insights/daymap' });
    expect(await screen.findByTestId('daymap-row-2026-12-05')).toBeOnTheScreen();
    await user().press(screen.getByTestId('daymap-row-2026-12-05'));
    expect(screen).toHavePathname('/entries');
    expect(screen).toHaveSearchParams({ day: '2026-12-05' });
  });
});

// Conflict-log 107 C5: past reads through a "Past months" row (PRD §8.2 row 8).
describe('Past months', () => {
  it('a row under Your month so far opens the month picker', async () => {
    serve({ 'GET /insights/summary': () => json(200, SUMMARY) });
    await renderRouter(APP, { initialUrl: '/spends?view=insights' });
    await user().press(await screen.findByTestId('insights-past-months-open'));
    await waitFor(() => expect(screen).toHavePathname('/cycles'));
    expect(screen).toHaveSearchParams({ from: 'insights' });
  });
});

describe('P-MoneyType (PRD §8.6)', () => {
  it('how it is decided, so far this month and the last 6 months', async () => {
    serve({
      'GET /insights/money-type': () =>
        json(200, {
          current: SUMMARY.moneyType,
          history: [
            { cycleStart: '2026-11-01', type: 'comeback_kid' },
            { cycleStart: '2026-10-01', type: 'balanced' },
          ],
        }),
    });
    await renderRouter(APP, { initialUrl: '/insights/money-type' });
    const sheet = await screen.findByTestId('money-type');
    expect(within(sheet).getByText('Weekend Spender')).toBeOnTheScreen();
    expect(within(sheet).getByText('So far this month')).toBeOnTheScreen();
    expect(within(sheet).getByText('Also: Foodie')).toBeOnTheScreen();
    expect(within(sheet).getByTestId('money-type-history-2026-11-01')).toHaveAccessibleName(
      'November, Comeback Kid',
    );
    for (const w of allWords('money-type')) expect(w).not.toMatch(FORBIDDEN);
  });

  it('locked: unlocks after 10 spends', async () => {
    serve({
      'GET /insights/money-type': () =>
        json(200, { current: { status: 'locked', spendsNeeded: 4, daysNeeded: 3 }, history: [] }),
    });
    await renderRouter(APP, { initialUrl: '/insights/money-type' });
    expect(await screen.findByText('Your money type unlocks after 10 spends')).toBeOnTheScreen();
  });
});

// Conflict-log 107 C4: the reveal shows the first time Insights opens after the type unlocks.
describe('P-MoneyTypeReveal on the first Insights visit after the unlock', () => {
  const open = async (current: unknown) => {
    serve({
      'GET /insights/summary': () => json(200, SUMMARY),
      'GET /insights/money-type': () => json(200, { current, history: [] }),
    });
    return renderRouter(APP, { initialUrl: '/spends?view=insights' });
  };

  it('locked: Insights stays', async () => {
    const app = await open({ status: 'locked', spendsNeeded: 4, daysNeeded: 3 });
    await screen.findByTestId('insights');
    expect(app).toHavePathname('/spends');
  });

  it('unlocked: the reveal opens once; the next visit stays on Insights', async () => {
    const first = await open(SUMMARY.moneyType);
    await waitFor(() => expect(first).toHavePathname('/insights/money-type/reveal'));
    await first.unmount();
    resetMemoryCacheForTests();
    const again = await open(SUMMARY.moneyType);
    await screen.findByTestId('insights');
    expect(again).toHavePathname('/spends');
  });
});

describe('P-MoneyTypeReveal (PRD §8.7)', () => {
  it('story card with the type, proof and also; Share opens the money-type share card', async () => {
    serve({
      'GET /insights/money-type': () => json(200, { current: SUMMARY.moneyType, history: [] }),
    });
    await renderRouter(APP, { initialUrl: '/insights/money-type/reveal' });
    const card = await screen.findByTestId('money-type-reveal');
    expect(within(card).getByRole('header', { name: 'Weekend Spender' })).toBeOnTheScreen();
    expect(within(card).getByText('Weekends cost 2.3× weekdays')).toBeOnTheScreen();
    expect(within(card).getByText('Also: Foodie')).toBeOnTheScreen();
    await user().press(screen.getByTestId('money-type-reveal-share'));
    expect(screen).toHavePathname('/share/money-type');
  });
});

describe('P-Grade (PRD §8.8)', () => {
  it('building your baseline before the 4th salary day (AC4)', async () => {
    serve({
      'GET /insights/report-card': () => json(200, { status: 'building_baseline', cyclesLeft: 2 }),
    });
    await renderRouter(APP, { initialUrl: '/insights/grade' });
    expect(await screen.findByText('Building your baseline')).toBeOnTheScreen();
  });

  it('letters only: overall, each category, and fix one thing', async () => {
    serve({ 'GET /insights/report-card': () => json(200, SUMMARY.reportCard) });
    await renderRouter(APP, { initialUrl: '/insights/grade' });
    const grade = await screen.findByTestId('grade');
    expect(within(grade).getByTestId('grade-overall')).toHaveAccessibleName(
      'Overall grade: B plus. So far this month',
    );
    expect(within(grade).getByTestId('grade-category-eating_out')).toHaveAccessibleName(
      'Eating out, grade C, four thousand rupees',
    );
    for (const w of allWords('grade')) expect(w).not.toMatch(FORBIDDEN);
    await user().press(within(grade).getByTestId('grade-fix-one'));
    expect(screen).toHavePathname('/entries');
    expect(screen).toHaveSearchParams({ category: 'eating_out' });
  });
});

describe('P-Share (PRD §8.10)', () => {
  it('money type: the name and its line, DIS-12, never an amount or grade (AC5)', async () => {
    const share = jest
      .spyOn(Share, 'share')
      .mockResolvedValue({ action: 'sharedAction', activityType: undefined });
    serve({
      'GET /insights/money-type': () => json(200, { current: SUMMARY.moneyType, history: [] }),
    });
    await renderRouter(APP, { initialUrl: '/share/money-type' });
    const card = await screen.findByTestId('share-card');
    expect(within(card).getByText('Weekend Spender')).toBeOnTheScreen();
    expect(within(card).getByText('paisaroll.com · Not financial advice.')).toBeOnTheScreen();
    for (const w of allWords('share-card')) {
      expect(w).not.toMatch(/₹|rupees|grade/i);
      expect(w).not.toMatch(FORBIDDEN);
    }
    await user().press(screen.getByTestId('share-send'));
    expect(share).toHaveBeenCalledWith({
      message: expect.stringContaining('Weekend Spender') as string,
    });
    share.mockRestore();
  });
});

it('insights not ready: the locked tiles show their art', async () => {
  const view = await openInsights({ ...SUMMARY, tiles: [], tilesLocked: true });
  await waitFor(() => expect(artIn(view)).toEqual(['magnifying-glass-tilted-left']));
});
