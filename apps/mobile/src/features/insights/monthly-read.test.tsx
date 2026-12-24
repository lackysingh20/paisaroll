/** P-MonthlyRead (PRD §8.9; engine-spec §13.7; conflict-log 32, 63, 83). */
import { act, fireEvent, screen, userEvent, waitFor, within } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';
import { BackHandler } from 'react-native';
import { createMMKV } from 'react-native-mmkv';

import { createSecureTokenStore, type components } from '@/core/api';
import { TransportError } from '@/core/api/errors';
import { platformFetch } from '@/core/api/platform-fetch';
import * as analytics from '@/core/telemetry/analytics';
import { apiAssessmentFor } from '@/features/bridge/testing/api-assessment';
import { allWords, FORBIDDEN } from '@/features/bridge/testing/words';
import {
  levelUpSeen,
  levelUpShown,
  markLevelUpSeen,
  readOpened,
} from '@/features/home/model/prompts';
import { PARITY } from '@/features/quiz/model/fixtures';
import { artIn } from '@/features/art/testing/art-in';
import { resetMemoryCacheForTests } from '@/features/spends/data/remote';
import {
  createMemoryOutbox,
  resetEntriesOutboxForTests,
} from '@/features/spends/testing/memory-outbox';

jest.mock('@/core/api/platform-fetch', () => ({ platformFetch: jest.fn() }));
jest.mock('@/core/outbox/OutboxProvider', () =>
  jest
    .requireActual<typeof import('@/features/spends/testing/memory-outbox')>(
      '@/features/spends/testing/memory-outbox',
    )
    .mockOutboxProvider(),
);
jest.mock('@paisaroll/ui', () => ({ ...jest.requireActual('@paisaroll/ui'), haptic: jest.fn() }));

type Read = components['schemas']['MonthlyRead'];
type Card = Read['cards'][number];

const APP = './src/app';
const USER = '0193a1b2-7c1a-7b3e-9f00-2a5b6c7d8e9f';
/** 3 Dec 2026, 11:30 am IST. */
const NOW = Date.UTC(2026, 11, 3, 6, 0);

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

type Handler = (req: Request) => Response | 'network';
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

function serve(routes: Record<string, Handler>) {
  (platformFetch as jest.Mock).mockImplementation(async (req: Request) => {
    const handler = routes[`${req.method} ${new URL(req.url).pathname}`];
    const res = handler ? handler(req) : new Response(null, { status: 404 });
    if (res === 'network') throw new TransportError('network');
    return res;
  });
}
const reads = (...starts: string[]) =>
  json(200, {
    reads: starts.map((start) => ({
      cycle: { start, end: '2026-11-30' },
      createdAt: READ.createdAt,
    })),
  });
/** The cycle each `GET /insights/monthly-read` asked for; null is "so far". */
let asked: (string | null)[];
const serveRead = (read: Partial<Read> = {}, extra: Record<string, Handler> = {}) =>
  serve({
    'GET /insights/monthly-reads': () => reads('2026-11-01', '2026-10-01'),
    'GET /insights/monthly-read': (req) => {
      asked.push(new URL(req.url).searchParams.get('cycle'));
      return json(200, { ...READ, ...read });
    },
    ...extra,
  });

const user = () => userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
const open = (initialUrl = '/monthly-read') => renderRouter(APP, { initialUrl });
const next = async () => user().press(await screen.findByTestId('monthly-read-next'));
async function goTo(card: Card['kind']) {
  await screen.findByTestId(/^monthly-read-card-/);
  while (!screen.queryByTestId(`monthly-read-card-${card}`)) await next();
  return screen.getByTestId(`monthly-read-card-${card}`);
}

let track: jest.SpyInstance;
const sent = (event: string) =>
  track.mock.calls.filter(([e]) => e === event).map(([, props]) => props as unknown);

beforeEach(async () => {
  jest.useFakeTimers({ now: NOW, advanceTimers: true });
  resetEntriesOutboxForTests(createMemoryOutbox({ now: () => Date.now() }));
  resetMemoryCacheForTests();
  asked = [];
  track = jest.spyOn(analytics, 'track').mockImplementation(() => undefined);
  await createSecureTokenStore().save({
    accessToken: 'a',
    accessExpiresAt: NOW + 3_600_000,
    refreshToken: 'r',
    userId: USER,
  });
});
afterEach(async () => {
  track.mockRestore();
  jest.useRealTimers();
  await createSecureTokenStore().clear();
});

describe('P-MonthlyRead: which month', () => {
  it('opened with no month (the Home card): the newest closed read, then marked opened', async () => {
    serveRead();
    await open();
    expect(await screen.findByText('1–30 Nov')).toBeOnTheScreen();
    expect(screen.queryByText('So far this month')).toBeNull();
    expect(asked[0]).toBe('2026-11-01');
    expect(readOpened(USER, '2026-11-01')).toBe(true);
  });

  it('no closed read yet: the month so far', async () => {
    serveRead(
      { soFar: true, cycle: { start: '2026-12-01', end: '2026-12-31' } },
      { 'GET /insights/monthly-reads': () => reads() },
    );
    await open();
    expect(await screen.findByText('So far this month')).toBeOnTheScreen();
    expect(asked[0]).toBeNull();
  });

  it('from Insights: always the month so far', async () => {
    serveRead({ soFar: true, cycle: { start: '2026-12-01', end: '2026-12-31' } });
    await open('/monthly-read?from=insights');
    expect(await screen.findByText('So far this month')).toBeOnTheScreen();
    expect(asked[0]).toBeNull();
    expect(sent('monthly_read_opened')).toEqual([{ source: 'insights', cycle_age_days: 0 }]);
  });

  it('an earlier month by its cycle, without marking the newest one opened', async () => {
    serveRead({ cycle: { start: '2026-09-01', end: '2026-09-30' } });
    await open('/monthly-read?cycle=2026-09-01');
    expect(await screen.findByText('1–30 Sep')).toBeOnTheScreen();
    expect(asked[0]).toBe('2026-09-01');
    expect(readOpened(USER, '2026-09-01')).toBe(false);
  });
});

describe('P-MonthlyRead: cards (PRD §8.9)', () => {
  it('headline: saving first, amounts in words for screen readers', async () => {
    serveRead();
    await open();
    const card = await goTo('headline');
    expect(within(card).getByText('You saved ₹2,500 for Phone')).toBeOnTheScreen();
    expect(within(card).getByRole('header')).toHaveAccessibleName(
      'Card 1 of 5. You saved two thousand five hundred rupees for Phone',
    );
    expect(within(card).getByText('You logged on 18 days this month')).toBeOnTheScreen();
  });

  it('nothing saved: the habit leads, and nothing says so', async () => {
    serveRead({ cards: [{ ...HEADLINE, savedPaise: 0, goalName: null }, GRADE] });
    await open();
    const card = await goTo('headline');
    expect(
      within(card).getByRole('header', { name: /You logged on 18 days this month$/ }),
    ).toBeOnTheScreen();
    expect(within(card).queryByText(/saved|₹0/)).toBeNull();
  });

  it('numbers: four stats, the plan check in words and the Roll carried forward', async () => {
    serveRead();
    await open();
    const card = await goTo('numbers');
    expect(
      within(card).getByLabelText('Spent, fourteen thousand eight hundred rupees'),
    ).toBeOnTheScreen();
    expect(within(card).getByText('₹14,800')).toBeOnTheScreen();
    expect(
      within(card).getByLabelText(
        'Biggest day, Saturday 7 November, one thousand four hundred twenty rupees',
      ),
    ).toBeOnTheScreen();
    expect(within(card).getByLabelText('Top category, Eating out')).toBeOnTheScreen();
    expect(within(card).getByLabelText('No-spend days, 3')).toBeOnTheScreen();
    expect(within(card).getByText('3 of 5 buckets within plan')).toBeOnTheScreen();
    expect(within(card).getByText('₹1,500 of your Roll carries into December')).toBeOnTheScreen();
  });

  it('numbers without a plan: no plan check and no Roll line', async () => {
    serveRead({
      cards: [
        {
          ...NUMBERS,
          biggestDay: null,
          topCategory: null,
          bucketsWithinPlan: null,
          bucketsPlanned: null,
          rollCarriedPaise: null,
        } as unknown as Card,
        GRADE,
      ],
    });
    await open();
    const card = await goTo('numbers');
    expect(within(card).queryByText(/within plan|Roll|Biggest day|Top category/)).toBeNull();
  });

  it('report card: the letter, last month and one thing to fix', async () => {
    serveRead();
    await open();
    const card = await goTo('report_card');
    expect(within(card).getByLabelText('Overall grade: B plus')).toBeOnTheScreen();
    expect(within(card).getByLabelText('Last month: A minus')).toBeOnTheScreen();
    expect(within(card).getByText('Fix one thing: Eating out')).toBeOnTheScreen();
  });

  it('before the 4th salary day: building your baseline (conflict-log 32)', async () => {
    serveRead({
      cards: [
        {
          kind: 'report_card',
          reportCard: { status: 'building_baseline', cyclesLeft: 2 },
          previousOverall: null,
        } as unknown as Card,
      ],
    });
    await open();
    const card = await goTo('report_card');
    expect(within(card).getByRole('header', { name: /Building your baseline$/ })).toBeOnTheScreen();
    expect(within(card).queryByText(/grade/i)).toBeNull();
  });

  it('money type: the type, its proof and the also type', async () => {
    serveRead();
    await open();
    const card = await goTo('money_type');
    expect(within(card).getByRole('header', { name: /Weekend Spender$/ })).toBeOnTheScreen();
    expect(within(card).getByText('Weekends cost 2.3× weekdays')).toBeOnTheScreen();
    expect(within(card).getByText('Also: Foodie')).toBeOnTheScreen();
  });

  it('next month: the milestone with its ETA; Done goes Home', async () => {
    serveRead();
    await open();
    const card = await goTo('next_month');
    expect(
      within(card).getByText('Next: emergency fund ₹50,000 → The Strategist · about 7 months'),
    ).toBeOnTheScreen();
    expect(within(card).queryByText(/bridge/)).toBeNull();
    await user().press(screen.getByTestId('monthly-read-done'));
    expect(screen).toHavePathname('/');
  });

  it('Share on the last card opens the identity card from the saved assessment (CL 107 F4)', async () => {
    serveRead({}, { 'GET /assessment': () => json(200, apiAssessmentFor(PARITY)) });
    await open();
    await goTo('next_month');
    await user().press(screen.getByTestId('monthly-read-share'));
    await waitFor(() => expect(screen).toHavePathname('/share/identity'));
    expect(screen).toHaveSearchParams({ kind: 'identity', from: 'assessment' });
    expect(await screen.findByTestId('share-card')).toHaveTextContent(/The Grinder/);
  });

  it('next month when improving: the next step in words', async () => {
    serveRead({
      cards: [
        {
          ...NEXT,
          next: { ...NEXT.next, kind: 'improve', actions: [], step: 'investments' },
        } as Card,
      ],
    });
    await open();
    const card = await goTo('next_month');
    expect(within(card).getByText(/^Next: .+ → The Strategist$/)).toBeOnTheScreen();
  });

  it('level rose: a teaser, and Done opens the level-up', async () => {
    serveRead(
      { cards: [{ ...NEXT, levelChange: { from: 'rookie', to: 'grinder' } } as Card] },
      { 'GET /assessment': () => json(200, apiAssessmentFor(PARITY)) },
    );
    await open();
    const card = await goTo('next_month');
    expect(within(card).getByText('Something changed in your money level…')).toBeOnTheScreen();
    await user().press(screen.getByTestId('monthly-read-done'));
    expect(await screen.findByTestId('level-up-title')).toBeOnTheScreen();
    expect(screen).toHavePathname('/level-up');
    expect(screen).toHaveSearchParams({ from: 'rookie' });
  });

  it('a locked money type or a card this version does not know is left out', async () => {
    serveRead({
      cards: [
        HEADLINE,
        { kind: 'money_type', moneyType: { status: 'locked', spendsNeeded: 3, daysNeeded: 0 } },
        { kind: 'something_new' } as unknown as Card,
        GRADE,
      ],
    });
    await open();
    expect(within(await goTo('headline')).getByRole('header')).toHaveAccessibleName(/^Card 1 of 2/);
    await next();
    expect(screen.getByTestId('monthly-read-card-report_card')).toBeOnTheScreen();
    expect(screen.queryByTestId('monthly-read-next')).toBeNull();
  });

  it('a short closed read asks for a few more spends, without blame', async () => {
    serveRead({ cards: [HEADLINE, GRADE] });
    await open();
    await goTo('report_card');
    expect(
      screen.getByText('Log a few more spends next month for a fuller read'),
    ).toBeOnTheScreen();
  });

  it('a full read and the month so far do not', async () => {
    serveRead();
    await open();
    await goTo('next_month');
    expect(screen.queryByText(/fuller read/)).toBeNull();
  });

  it('no score, rank or level number on any card', async () => {
    serveRead({ updatedWithLateEntries: true });
    await open();
    for (const c of READ.cards) {
      await goTo(c.kind);
      for (const w of allWords('monthly-read')) expect(w).not.toMatch(FORBIDDEN);
    }
  });
});

describe('P-MonthlyRead: late entries (conflict-log 63, 83)', () => {
  it('says "Updated with late entries" on every card', async () => {
    serveRead({ updatedWithLateEntries: true });
    await open();
    await goTo('headline');
    expect(screen.getByText('Updated with late entries')).toBeOnTheScreen();
    await goTo('report_card');
    expect(screen.getByText('Updated with late entries')).toBeOnTheScreen();
  });

  it('says nothing when there were none', async () => {
    serveRead();
    await open();
    await goTo('headline');
    expect(screen.queryByText('Updated with late entries')).toBeNull();
  });
});

describe('P-MonthlyRead: a short first cycle (journeys J7, coveredDays)', () => {
  it('says how many days the read covers, on every card', async () => {
    serveRead({ coveredDays: 12 });
    await open();
    await goTo('headline');
    // J7's wording (owner approval, 2026-12-23; owner question 4).
    const line = 'Your first month was short, so this read covers 12 days.';
    expect(screen.getByText(line)).toBeOnTheScreen();
    await goTo('report_card');
    expect(screen.getByText(line)).toBeOnTheScreen();
  });

  it('one day', async () => {
    serveRead({ coveredDays: 1 });
    await open();
    expect(
      await screen.findByText('Your first month was short, so this read covers 1 day.'),
    ).toBeOnTheScreen();
  });

  it('says nothing for a full cycle', async () => {
    serveRead();
    await open();
    await goTo('headline');
    expect(screen.queryByText(/this read covers/)).toBeNull();
  });
});

describe('P-MonthlyRead: investments (categories §8.4)', () => {
  const entry = (id: string, over: object) => ({
    id: `0193a1b2-0000-7000-8000-0000000000${id}`,
    type: 'expense',
    amountPaise: 1_480_000,
    category: 'eating_out',
    incomeKind: null,
    note: null,
    entryDate: '2026-11-07',
    source: 'manual',
    occurredAt: '2026-11-07T06:00:00.000Z',
    ...over,
  });

  it('never in Spent or a bucket; listed in the month’s entries the card opens', async () => {
    serveRead(
      {},
      {
        'GET /cycles/2026-11-01/entries': () =>
          json(200, {
            entries: [
              entry('01', {}),
              entry('02', {
                type: 'investment',
                amountPaise: 100_000,
                category: null,
                note: 'SIP',
              }),
            ],
            nextCursor: null,
          }),
      },
    );
    await open();
    const card = await goTo('numbers');
    expect(within(card).getByText('₹14,800')).toBeOnTheScreen();
    expect(
      within(card).getByText('Investments aren’t counted as spends. They’re in your entries.'),
    ).toBeOnTheScreen();
    await user().press(within(card).getByTestId('monthly-read-entries'));
    expect(screen).toHavePathname('/entries');
    expect(screen).toHaveSearchParams({ cycle: '2026-11-01' });
    expect(await screen.findByLabelText(/one thousand rupees invested/)).toBeOnTheScreen();
  });

  it('the month so far opens this cycle’s entries on the phone', async () => {
    serveRead({ soFar: true, cycle: { start: '2026-12-01', end: '2026-12-31' } });
    await open('/monthly-read?from=insights');
    await user().press(within(await goTo('numbers')).getByTestId('monthly-read-entries'));
    expect(screen).toHavePathname('/entries');
    expect(screen).toHaveSearchParams({});
  });
});

// interaction-pass.md MR1.
describe('P-MonthlyRead: tiles that open the entries behind them', () => {
  const tile = async (name: string) =>
    within(await goTo('numbers')).getByTestId(`monthly-read-${name}`);

  it('Biggest day opens that day of that month, and Back returns to the same card', async () => {
    serveRead({}, { 'GET /cycles/2026-11-01/entries': () => json(200, { entries: [] }) });
    await open('/monthly-read?cycle=2026-11-01');
    await user().press(await tile('biggest-day'));
    expect(screen).toHavePathname('/entries');
    expect(screen).toHaveSearchParams({ day: '2026-11-07', cycle: '2026-11-01' });
    await user().press(await screen.findByRole('button', { name: 'Back' }));
    expect(screen).toHavePathname('/monthly-read');
    expect(screen.getByTestId('monthly-read-card-numbers')).toBeOnTheScreen();
  });

  it('Top category opens that category; the month so far has no cycle in the link', async () => {
    serveRead({ soFar: true, cycle: { start: '2026-11-01', end: '2026-11-30' } });
    await open('/monthly-read?from=insights');
    await user().press(await tile('top-category'));
    expect(screen).toHavePathname('/entries');
    expect(screen).toHaveSearchParams({ category: 'eating_out' });
  });

  it('only those two are buttons with a chevron', async () => {
    serveRead();
    await open();
    const card = await goTo('numbers');
    expect(within(card).getByRole('button', { name: /^Biggest day, / })).toBeOnTheScreen();
    expect(within(card).getByRole('button', { name: /^Top category, / })).toBeOnTheScreen();
    expect(within(card).queryByRole('button', { name: /^(Spent|No-spend days), / })).toBeNull();
    const chevron = String.fromCodePoint(0xe5cc);
    expect(within(card).getAllByText(chevron, { includeHiddenElements: true })).toHaveLength(2);
  });

  it('a swipe that starts on a tile turns the card and doesn’t press the tile', async () => {
    serveRead();
    await open();
    const card = await goTo('numbers');
    const at = (pageX: number) => ({ nativeEvent: { pageX, locationX: 5 } });
    // The tile takes the touch; the card only notes where it began.
    expect(card.props.onStartShouldSetResponderCapture(at(300))).toBe(false);
    // A small move is still a press; a swipe is the card's.
    expect(card.props.onMoveShouldSetResponderCapture(at(280))).toBe(false);
    expect(card.props.onMoveShouldSetResponderCapture(at(255))).toBe(true);
    await fireEvent(card, 'responderGrant', at(255));
    await fireEvent(card, 'responderRelease', at(200));
    expect(screen.getByTestId('monthly-read-card-report_card')).toBeOnTheScreen();
  });
});

describe('P-MonthlyRead: moving between cards (components.md §28)', () => {
  const touch = (pageX: number) => ({ nativeEvent: { pageX, locationX: 5 } });

  it('Next and Back buttons, a swipe, and a tap on either half', async () => {
    serveRead();
    await open();
    await goTo('headline');
    expect(screen.queryByTestId('monthly-read-back')).toBeNull();
    await next();
    await user().press(screen.getByTestId('monthly-read-back'));
    const at = (k: string) => screen.getByTestId(`monthly-read-card-${k}`);
    const gesture = async (k: string, from: number, to: number) => {
      await fireEvent(at(k), 'responderGrant', touch(from));
      await fireEvent(at(k), 'responderRelease', touch(to));
    };
    await gesture('headline', 300, 100); // swipe left
    expect(at('numbers')).toBeOnTheScreen();
    await gesture('numbers', 100, 300); // swipe right
    expect(at('headline')).toBeOnTheScreen();
    await gesture('headline', 700, 700); // tap the right half
    expect(at('numbers')).toBeOnTheScreen();
    await gesture('numbers', 10, 10); // tap the left half
    expect(at('headline')).toBeOnTheScreen();
  });

  it('Android back steps back a card, and leaves from the first', async () => {
    const handlers: (() => unknown)[] = [];
    const spy = jest.spyOn(BackHandler, 'addEventListener').mockImplementation((_, handler) => {
      const h = handler as () => unknown;
      handlers.push(h);
      return { remove: () => void handlers.splice(handlers.indexOf(h), 1) };
    });
    serveRead();
    await open();
    await goTo('numbers');
    const press = () => [...handlers].reverse().some((h) => h() === true);
    await waitFor(() => {
      press();
      expect(screen.getByTestId('monthly-read-card-headline')).toBeOnTheScreen();
    });
    spy.mockRestore();
  });

  it('Close leaves at any card', async () => {
    serveRead();
    await open();
    await goTo('numbers');
    await user().press(screen.getByRole('button', { name: 'Close' }));
    expect(screen).toHavePathname('/');
  });
});

describe('P-MonthlyRead: states and events', () => {
  it('offline with nothing saved: says so, and Try again loads it', async () => {
    let up = false;
    serveRead({}, { 'GET /insights/monthly-reads': () => (up ? reads('2026-11-01') : 'network') });
    await open();
    expect(
      await screen.findByText('You’re offline. Connect to the internet to see your month.'),
    ).toBeOnTheScreen();
    expect(sent('error_shown')).toEqual([expect.objectContaining({ error_code: 'network' })]);
    expect(sent('monthly_read_opened')).toEqual([]);
    up = true;
    await user().press(screen.getByTestId('monthly-read-retry'));
    expect(await screen.findByTestId('monthly-read-card-headline')).toBeOnTheScreen();
  });

  it('a server error says so', async () => {
    serveRead(
      {},
      {
        'GET /insights/monthly-read': () =>
          json(500, { error: { code: 'internal_error', message: 'x' } }),
      },
    );
    await open();
    expect(
      await screen.findByText('Something went wrong on our side. Try again in a moment.'),
    ).toBeOnTheScreen();
    expect(sent('error_shown')).toEqual([
      expect.objectContaining({ error_code: 'internal_error', retryable: true }),
    ]);
  });

  it('offline after it loaded once: the saved copy, and says it is saved', async () => {
    let up = true;
    serveRead(
      {},
      { 'GET /insights/monthly-read': () => (up ? json(200, READ) : ('network' as const)) },
    );
    const first = await open();
    await goTo('headline');
    up = false;
    await first.unmount();
    await open();
    expect(await screen.findByTestId('monthly-read-card-headline')).toBeOnTheScreen();
    expect(await screen.findByText('You’re offline. Showing what we had saved.')).toBeOnTheScreen();
  });

  it('opened, each card once, and completed on the last card', async () => {
    serveRead();
    await open();
    await goTo('headline');
    expect(sent('monthly_read_opened')).toEqual([{ source: 'home_card', cycle_age_days: 2 }]);
    expect(sent('monthly_read_completed')).toEqual([]);
    await next();
    await user().press(screen.getByTestId('monthly-read-back'));
    await goTo('next_month');
    expect(sent('monthly_read_card_viewed')).toEqual(
      READ.cards.map((c, i) => ({ card_index: i + 1, card_code: c.kind })),
    );
    expect(sent('monthly_read_completed')).toEqual([{ cards_seen: 5, theme_code: 'classic' }]);
  });
});

describe('P-MonthlyRead: Done (conflict-log 90; journeys J7 steps 8–9)', () => {
  const ROSE = { ...NEXT, levelChange: { from: 'rookie', to: 'grinder' } } as Card;
  const GRINDER = apiAssessmentFor(PARITY);
  /** The account's moments, as the server keeps them. */
  let seen: string[];
  const moments = (): Record<string, Handler> => ({
    'GET /me/moments': () => json(200, { seen }),
    'PUT /me/moments/invite_prompt': () => {
      seen.push('invite_prompt');
      return new Response(null, { status: 204 });
    },
    'GET /assessment': () => json(200, GRINDER),
  });
  const shown = () => sent('referral_prompt_shown');

  /** Opens a read at its last card with everything loaded, then taps Done. */
  async function finish(url?: string) {
    const app = await open(url);
    await goTo('next_month');
    await act(async () => {
      await jest.advanceTimersByTimeAsync(50);
    });
    await user().press(screen.getByTestId('monthly-read-done'));
    return app;
  }

  beforeEach(() => {
    seen = [];
    createMMKV({ id: 'paisaroll.home' }).clearAll();
  });

  it('no level rise: the invite sheet once, then Home; a second read doesn’t show it', async () => {
    serveRead({}, moments());
    const first = await finish();
    expect(await screen.findByTestId('invite-sheet')).toBeOnTheScreen();
    expect(screen).toHavePathname('/monthly-read');
    expect(seen).toEqual(['invite_prompt']);
    expect(shown()).toEqual([{ trigger: 'monthly_read' }]);
    await user().press(screen.getByTestId('invite-sheet-not-now'));
    await waitFor(() => expect(screen).toHavePathname('/'));

    await first.unmount();
    await finish('/monthly-read?cycle=2026-10-01');
    await waitFor(() => expect(screen).toHavePathname('/'));
    expect(screen.queryByTestId('invite-sheet')).toBeNull();
    expect(shown()).toHaveLength(1);
  });

  it('level rose: P-LevelUp and not the sheet, which its own Done offers', async () => {
    serveRead({ cards: [ROSE] }, moments());
    await finish();
    expect(await screen.findByTestId('level-up-title')).toBeOnTheScreen();
    expect(screen.queryByTestId('invite-sheet')).toBeNull();
    expect(shown()).toEqual([]);
  });

  it('moments not loaded (offline): Home, with no sheet', async () => {
    serveRead({}, { ...moments(), 'GET /me/moments': () => 'network' });
    await finish();
    await waitFor(() => expect(screen).toHavePathname('/'));
    expect(shown()).toEqual([]);
    expect(seen).toEqual([]);
  });

  it('an older read whose level rose: never P-LevelUp', async () => {
    seen = ['invite_prompt'];
    serveRead({ cycle: { start: '2026-10-01', end: '2026-10-31' }, cards: [ROSE] }, moments());
    await finish('/monthly-read?cycle=2026-10-01');
    await waitFor(() => expect(screen).toHavePathname('/'));
    expect(levelUpSeen(USER)).toBeUndefined();
  });

  it('the newest read named by its cycle (a push link): P-LevelUp', async () => {
    serveRead({ cards: [ROSE] }, moments());
    await finish('/monthly-read?cycle=2026-11-01');
    expect(await screen.findByTestId('level-up-title')).toBeOnTheScreen();
  });

  it('a named read still opens when the list of reads fails', async () => {
    serveRead({}, { 'GET /insights/monthly-reads': () => json(500, { error: { code: 'x' } }) });
    await open('/monthly-read?cycle=2026-11-01');
    expect(await screen.findByTestId('monthly-read-card-headline')).toBeOnTheScreen();
  });

  it('the newest read, its level-up already seen: the sheet instead of P-LevelUp', async () => {
    markLevelUpSeen(USER, GRINDER.id);
    serveRead({ cards: [ROSE] }, moments());
    await finish();
    expect(await screen.findByTestId('invite-sheet')).toBeOnTheScreen();
    expect(screen).toHavePathname('/monthly-read');
  });

  describe('the read names the assessment whose rise it reports', () => {
    const RISE = '0193a1b2-0000-7000-8000-00000000aaaa';
    const LATER = '0193a1b2-0000-7000-8000-00000000bbbb';
    const read = { cards: [ROSE], levelRiseAssessmentId: RISE };

    it('shown once: an edited plan since then doesn’t show P-LevelUp again', async () => {
      seen = ['invite_prompt'];
      serveRead(read, moments());
      const first = await finish();
      expect(await screen.findByTestId('level-up-title')).toBeOnTheScreen();
      expect(levelUpShown(USER, RISE)).toBe(true);
      await first.unmount();

      serveRead(read, {
        ...moments(),
        'GET /assessment': () => json(200, { ...GRINDER, id: LATER }),
      });
      await finish();
      await waitFor(() => expect(screen).toHavePathname('/'));
      expect(screen.queryByTestId('level-up-title')).toBeNull();
    });

    it('a later level-up shown on its own doesn’t bring this one back', async () => {
      seen = ['invite_prompt'];
      markLevelUpSeen(USER, RISE);
      markLevelUpSeen(USER, LATER);
      serveRead(read, moments());
      await finish();
      await waitFor(() => expect(screen).toHavePathname('/'));
      expect(screen.queryByTestId('level-up-title')).toBeNull();
    });

    it('another assessment’s level-up was shown, this one wasn’t: P-LevelUp', async () => {
      markLevelUpSeen(USER, GRINDER.id);
      serveRead(read, moments());
      await finish();
      expect(await screen.findByTestId('level-up-title')).toBeOnTheScreen();
    });
  });
});

it('every card has its own picture, hidden from screen readers', async () => {
  serveRead();
  await open();
  const shown: Record<string, string[]> = {};
  for (const kind of ['headline', 'numbers', 'report_card', 'money_type', 'next_month'] as const) {
    const card = await goTo(kind);
    await waitFor(() => expect(artIn(card)).not.toContain('?'));
    shown[kind] = artIn(card);
  }
  expect(shown).toEqual({
    headline: ['seedling'],
    numbers: ['bar-chart'],
    report_card: ['clipboard'],
    money_type: ['mirror'],
    next_month: ['compass'],
  });
  expect(screen.queryByTestId('art')).toBeNull();
});
