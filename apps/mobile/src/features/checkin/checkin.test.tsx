/** P-CheckIn (PRD §9.6; journeys J5 steps 4–7; engine-spec §13.8). */
import { screen, userEvent, waitFor, within } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';

import { createSecureTokenStore, type components } from '@/core/api';
import { TransportError } from '@/core/api/errors';
import { platformFetch } from '@/core/api/platform-fetch';
import * as analytics from '@/core/telemetry/analytics';
import { allWords, FORBIDDEN } from '@/features/bridge/testing/words';
import { declineReminders, promptDue } from '@/features/home/model/prompts';
import { artIn } from '@/features/art/testing/art-in';
import { resetMemoryCacheForTests } from '@/features/spends/data/remote';
import {
  createMemoryOutbox,
  resetEntriesOutboxForTests,
} from '@/features/spends/testing/memory-outbox';
import { resetToastForTests } from '@/features/spends/ui/Toast';

jest.mock('@/core/api/platform-fetch', () => ({ platformFetch: jest.fn() }));
jest.mock('@/core/outbox/OutboxProvider', () =>
  jest
    .requireActual<typeof import('@/features/spends/testing/memory-outbox')>(
      '@/features/spends/testing/memory-outbox',
    )
    .mockOutboxProvider(),
);
jest.mock('@paisaroll/ui', () => ({ ...jest.requireActual('@paisaroll/ui'), haptic: jest.fn() }));

type Checkin = NonNullable<components['schemas']['Checkin']>;
type Card = Checkin['cards'][number];

type WeekDay = NonNullable<Checkin['weekDays']>[number];

const APP = './src/app';
const USER = '0193a1b2-7c1a-7b3e-9f00-2a5b6c7d8e9f';
const ID = '0193a1b2-0000-7000-8000-0000000000c1';
/** Sunday 13 Dec 2026, 8 pm IST. */
const NOW = Date.UTC(2026, 11, 13, 14, 30);
const DAY = 86_400_000;

const WEEK: Card = { kind: 'your_week', daysLogged: 6, streak: 14 };
const SPENDING: Card = {
  kind: 'spending',
  spentThisWeekPaise: 320_000,
  lifestyleLeftPaise: 180_000,
};
const WIN: Card = { kind: 'win', win: 'goal_deposit', amountPaise: 200_000, days: null };
const TRY: Card = { kind: 'try_next', step: 'emergency' };
const COMING: Card = {
  kind: 'coming_up',
  bills: [{ name: 'Rent', amountPaise: 1_500_000, dueDate: '2026-12-20' }],
  daysToSalary: 19,
};
const CHECKIN: Checkin = {
  id: ID,
  weekEnding: '2026-12-13',
  availableUntil: '2026-12-20T13:30:00.000Z',
  first: false,
  completedAt: null,
  cards: [WEEK, SPENDING, WIN, TRY, COMING],
};
const DONE = { coinsAwarded: 10, coins: { balance: 130 } };

type Handler = (req: Request) => Response | 'network';
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const fault = (status: number, code: string) => json(status, { error: { code, message: 'x' } });

function serve(routes: Record<string, Handler>) {
  (platformFetch as jest.Mock).mockImplementation(async (req: Request) => {
    const handler = routes[`${req.method} ${new URL(req.url).pathname}`];
    const res = handler ? handler(req) : new Response(null, { status: 404 });
    if (res === 'network') throw new TransportError('network');
    return res;
  });
}
const COMPLETE = `POST /checkins/${ID}/complete`;
const serveCheckin = (checkin: Partial<Checkin> = {}, extra: Record<string, Handler> = {}) =>
  serve({
    'GET /checkins/current': () => json(200, { checkin: { ...CHECKIN, ...checkin } }),
    [COMPLETE]: () => json(200, DONE),
    ...extra,
  });

const user = () => userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
const open = (initialUrl = '/check-in') => renderRouter(APP, { initialUrl });
async function goTo(card: Card['kind']) {
  await screen.findByTestId(/^check-in-card-/);
  while (!screen.queryByTestId(`check-in-card-${card}`))
    await user().press(screen.getByTestId('check-in-next'));
  return screen.getByTestId(`check-in-card-${card}`);
}
const finish = async () => {
  await goTo('coming_up');
  await user().press(screen.getByTestId('check-in-done'));
};

let track: jest.SpyInstance;
const sent = (event: string) =>
  track.mock.calls.filter(([e]) => e === event).map(([, props]) => props as unknown);

beforeEach(async () => {
  jest.useFakeTimers({ now: NOW, advanceTimers: true });
  resetEntriesOutboxForTests(createMemoryOutbox({ now: () => Date.now() }));
  resetMemoryCacheForTests();
  resetToastForTests();
  track = jest.spyOn(analytics, 'track').mockImplementation(() => undefined);
  await createSecureTokenStore().save({
    accessToken: 'a',
    accessExpiresAt: NOW + 30 * DAY,
    refreshToken: 'r',
    userId: USER,
  });
});
afterEach(async () => {
  track.mockRestore();
  jest.useRealTimers();
  await createSecureTokenStore().clear();
});

describe('P-CheckIn cards (PRD §9.6 rule 2)', () => {
  it('your week: days logged and the streak', async () => {
    serveCheckin();
    await open();
    const card = await goTo('your_week');
    expect(screen.getByText('Week to Sun 13 Dec')).toBeOnTheScreen();
    expect(within(card).getByRole('header')).toHaveAccessibleName('Card 1 of 5. Your week');
    expect(within(card).getByText('You logged on 6 days')).toBeOnTheScreen();
    expect(within(card).getByText('14-day streak')).toBeOnTheScreen();
  });

  describe('pictures on the first two cards (interaction-pass CI1)', () => {
    const DAYS = [
      ['2026-12-07', 'logged'],
      ['2026-12-08', 'logged'],
      ['2026-12-09', 'frozen'],
      ['2026-12-10', 'logged'],
      ['2026-12-11', 'none'],
      ['2026-12-12', 'logged'],
      ['2026-12-13', 'logged'],
    ].map(([date, state]) => ({ date, state }) as WeekDay);

    it('your week: the seven days of that week, with no "today" on them', async () => {
      serveCheckin({ weekDays: DAYS });
      await open();
      const card = await goTo('your_week');
      expect(within(card).getByTestId('streak-strip')).toBeOnTheScreen();
      expect(within(card).getByTestId('streak-day-2026-12-09')).toHaveAccessibleName(
        'Wednesday 9 December: Freeze used',
      );
      expect(within(card).getByTestId('streak-day-2026-12-13')).toHaveAccessibleName(
        'Sunday 13 December: Logged',
      );
      expect(within(card).queryByText('Today', { includeHiddenElements: true })).toBeNull();
    });

    it('no strip without the days (an older check-in), or in a week with nothing logged', async () => {
      serveCheckin();
      await open();
      expect(within(await goTo('your_week')).queryByTestId('streak-strip')).toBeNull();
    });

    it('a week with nothing logged hides the strip', async () => {
      serveCheckin({
        weekDays: DAYS.map((d) => ({ ...d, state: 'none' as const })),
        cards: [{ ...WEEK, daysLogged: 0 } as Card, COMING],
      });
      await open();
      expect(within(await goTo('your_week')).queryByTestId('streak-strip')).toBeNull();
    });

    it('spending: the Lifestyle bar with planned and spent printed under it', async () => {
      serveCheckin({
        cards: [{ ...SPENDING, lifestylePlannedPaise: 500_000 } as Card, COMING],
      });
      await open();
      const bar = within(await goTo('spending')).getByTestId('check-in-lifestyle-bar');
      expect(
        within(bar).getByText('Lifestyle this cycle: planned ₹5,000 · spent ₹3,200'),
      ).toBeOnTheScreen();
      expect(bar).toHaveAccessibleName(
        'Lifestyle this cycle: planned five thousand rupees, spent three thousand two hundred rupees',
      );
    });

    it('spending: all of it used says so, without a number it can’t know', async () => {
      serveCheckin({
        cards: [
          { ...SPENDING, lifestyleLeftPaise: 0, lifestylePlannedPaise: 500_000 } as Card,
          COMING,
        ],
      });
      await open();
      const bar = within(await goTo('spending')).getByTestId('check-in-lifestyle-bar');
      expect(
        within(bar).getByText('Lifestyle this cycle: planned ₹5,000 · all used'),
      ).toBeOnTheScreen();
    });

    it('spending: no bar without a plan or without the planned amount', async () => {
      serveCheckin();
      await open();
      expect(within(await goTo('spending')).queryByTestId('check-in-lifestyle-bar')).toBeNull();
    });
  });

  it('no streak: says nothing about one', async () => {
    serveCheckin({ cards: [{ ...WEEK, streak: 0 } as Card, COMING] });
    await open();
    expect(within(await goTo('your_week')).queryByText(/streak/)).toBeNull();
  });

  it('spending: this week, and Lifestyle left this cycle only with a plan', async () => {
    serveCheckin();
    const { unmount } = await open();
    const card = await goTo('spending');
    expect(
      within(card).getByLabelText('Spent this week, three thousand two hundred rupees'),
    ).toBeOnTheScreen();
    expect(
      within(card).getByLabelText('Lifestyle left this cycle, one thousand eight hundred rupees'),
    ).toBeOnTheScreen();
    await unmount();
    resetMemoryCacheForTests();
    serveCheckin({ cards: [{ ...SPENDING, lifestyleLeftPaise: null } as Card, COMING] });
    await open();
    expect(within(await goTo('spending')).queryByText(/Lifestyle/)).toBeNull();
  });

  it.each([
    [WIN, 'You saved ₹2,000 this week'],
    [{ kind: 'win', win: 'no_spend_days', amountPaise: null, days: 2 }, '2 no-spend days'],
    [
      { kind: 'win', win: 'bucket_within_plan', amountPaise: null, days: null },
      'You kept spending within plan',
    ],
  ] as [Card, string][])('one win: %j', async (win, text) => {
    serveCheckin({ cards: [win, COMING] });
    await open();
    expect(within(await goTo('win')).getByText(text)).toBeOnTheScreen();
  });

  it('one thing to try: the next step in words', async () => {
    serveCheckin();
    await open();
    expect(within(await goTo('try_next')).getByText('Build your emergency fund')).toBeOnTheScreen();
  });

  describe('one thing to try: its button (interaction-pass CI2)', () => {
    it('opens the place where the step is done, without finishing the check-in', async () => {
      serveCheckin({}, { 'GET /goals': () => json(200, { goals: [] }) });
      await open();
      const card = await goTo('try_next');
      const button = await within(card).findByTestId('check-in-try-next-action');
      expect(button).toHaveTextContent('Start your emergency fund');
      await user().press(button);
      await waitFor(() => expect(screen).toHavePathname('/goals/new'));
      expect(screen).toHaveSearchParams({ suggested: 'emergency' });
      const completes = (platformFetch as jest.Mock).mock.calls.filter(
        ([req]: [Request]) => `${req.method} ${new URL(req.url).pathname}` === COMPLETE,
      );
      expect(completes).toHaveLength(0);
    });

    it('a step about investing gets no button (product rule 6)', async () => {
      serveCheckin({ cards: [{ kind: 'try_next', step: 'investments' }, COMING] });
      await open();
      const card = await goTo('try_next');
      expect(within(card).queryByTestId('check-in-try-next-action')).toBeNull();
    });
  });

  it('coming up: bills with their day, and days to salary', async () => {
    serveCheckin();
    await open();
    const card = await goTo('coming_up');
    expect(
      within(card).getByLabelText('Rent, fifteen thousand rupees, due Sunday 20 December'),
    ).toBeOnTheScreen();
    expect(within(card).getByText('19 days to salary')).toBeOnTheScreen();
  });

  it('coming up, opened days later: counts from today, and stops once salary day is here', async () => {
    jest.setSystemTime(NOW + 4 * DAY);
    serveCheckin();
    const { unmount } = await open();
    expect(within(await goTo('coming_up')).getByText('15 days to salary')).toBeOnTheScreen();
    await unmount();
    resetMemoryCacheForTests();
    serveCheckin({ cards: [{ ...COMING, bills: [], daysToSalary: 4 } as Card] });
    await open();
    const card = await goTo('coming_up');
    expect(within(card).queryByText(/to salary/)).toBeNull();
    expect(within(card).getByText('No bills due before your salary.')).toBeOnTheScreen();
  });

  it('a card this version does not know is left out; no score anywhere', async () => {
    serveCheckin({ first: true, cards: [WEEK, { kind: 'new' } as unknown as Card, COMING] });
    await open();
    expect(within(await goTo('your_week')).getByRole('header')).toHaveAccessibleName(
      /^Card 1 of 2/,
    );
    for (const k of ['your_week', 'coming_up'] as const) {
      await goTo(k);
      for (const w of allWords('check-in')) expect(w).not.toMatch(FORBIDDEN);
    }
  });
});

describe('P-CheckIn: no cards to show', () => {
  it.each([[[]], [[{ kind: 'new' } as unknown as Card]]])(
    '%j: Done still finishes it',
    async (cards) => {
      serveCheckin({ cards });
      await open();
      await user().press(await screen.findByTestId('check-in-done'));
      expect(await screen.findByText('+10 coins for your weekly check-in')).toBeOnTheScreen();
      expect(sent('checkin_completed')).toEqual([{ cards_seen: 0 }]);
    },
  );
});

describe('P-CheckIn: the first one introduces freezes (I04; J5 steps 4–5)', () => {
  it('ends with the freeze intro; Get a freeze opens the sheet from the check-in', async () => {
    serveCheckin({ first: true });
    await open();
    await goTo('try_next');
    expect(screen.queryByTestId('check-in-freeze')).toBeNull();
    await goTo('coming_up');
    expect(
      screen.getByText(
        'Protect your streak: a streak freeze costs 50 coins and covers one missed day.',
      ),
    ).toBeOnTheScreen();
    await user().press(screen.getByTestId('check-in-freeze'));
    expect(screen).toHavePathname('/rewards/freeze');
    expect(sent('freeze_offer_viewed')).toEqual([{ from: 'checkin' }]);
  });

  it('a later check-in does not', async () => {
    serveCheckin();
    await open();
    await goTo('coming_up');
    expect(screen.queryByTestId('check-in-freeze')).toBeNull();
  });
});

describe('P-CheckIn: Done', () => {
  it('finishes it on the server, says the coins earned and goes Home', async () => {
    serveCheckin();
    await open();
    await finish();
    await waitFor(() => expect(screen).toHavePathname('/'));
    expect(await screen.findByText('+10 coins for your weekly check-in')).toBeOnTheScreen();
    expect(sent('checkin_completed')).toEqual([{ cards_seen: 5 }]);
  });

  it.each([
    ['coins earned: a coin on the toast', 10, 1],
    ['none earned: no coin', 0, 0],
  ])('%s', async (_, coinsAwarded, count) => {
    serveCheckin({}, { [COMPLETE]: () => json(200, { ...DONE, coinsAwarded }) });
    await open();
    await finish();
    const toast = await screen.findByTestId('toast');
    expect(
      within(toast).queryAllByTestId('coin-glyph', { includeHiddenElements: true }),
    ).toHaveLength(count);
  });

  it('no coins paid (the daily cap): says it is done, with no coins', async () => {
    serveCheckin({}, { [COMPLETE]: () => json(200, { ...DONE, coinsAwarded: 0 }) });
    await open();
    await finish();
    expect(await screen.findByText('Check-in done')).toBeOnTheScreen();
    expect(screen.queryByText(/\+0/)).toBeNull();
  });

  it('the first one offers reminders again to a "Not now" user', async () => {
    declineReminders(USER);
    serveCheckin({ first: true });
    await open();
    await finish();
    await waitFor(() => expect(screen).toHavePathname('/'));
    expect(promptDue(USER, 'notifPrime')).toBe(true);
  });

  describe('the first_checkin moment', () => {
    const MOMENT = 'PUT /me/moments/first_checkin';
    const recorded = () =>
      (platformFetch as jest.Mock).mock.calls.filter(
        ([req]: [Request]) => `${req.method} ${new URL(req.url).pathname}` === MOMENT,
      ).length;
    beforeEach(() => (platformFetch as jest.Mock).mockClear());

    it('recorded once, when the first one is finished', async () => {
      let up = false;
      serveCheckin(
        { first: true },
        {
          [COMPLETE]: () => (up ? json(200, DONE) : 'network'),
          [MOMENT]: () => new Response(null, { status: 204 }),
        },
      );
      await open();
      await finish();
      await screen.findByText(/^You’re offline\. Connect to the internet to finish/);
      expect(recorded()).toBe(0);
      up = true;
      await user().press(screen.getByTestId('check-in-done'));
      await waitFor(() => expect(screen).toHavePathname('/'));
      await waitFor(() => expect(recorded()).toBe(1));
    });

    it.each([
      ['no internet', () => 'network' as const],
      ['a server error', () => fault(500, 'internal_error')],
    ])('failing to save it (%s) doesn’t block Done', async (_, reply) => {
      serveCheckin({ first: true }, { [MOMENT]: reply });
      await open();
      await finish();
      await waitFor(() => expect(screen).toHavePathname('/'));
      expect(await screen.findByText('+10 coins for your weekly check-in')).toBeOnTheScreen();
      expect(recorded()).toBe(1);
    });

    it('a later check-in doesn’t record it', async () => {
      serveCheckin();
      await open();
      await finish();
      await waitFor(() => expect(screen).toHavePathname('/'));
      expect(recorded()).toBe(0);
    });
  });

  it('offline: stays, says it needs internet, and Done works again after', async () => {
    let up = false;
    serveCheckin({}, { [COMPLETE]: () => (up ? json(200, DONE) : 'network') });
    await open();
    await finish();
    expect(
      await screen.findByText('You’re offline. Connect to the internet to finish your check-in.'),
    ).toBeOnTheScreen();
    expect(screen).toHavePathname('/check-in');
    expect(sent('checkin_completed')).toEqual([]);
    expect(sent('error_shown')).toEqual([expect.objectContaining({ error_code: 'network' })]);
    up = true;
    await user().press(screen.getByTestId('check-in-done'));
    await waitFor(() => expect(screen).toHavePathname('/'));
    expect(sent('checkin_completed')).toEqual([{ cards_seen: 5 }]);
  });

  it('a server error: stays and says so', async () => {
    serveCheckin({}, { [COMPLETE]: () => fault(500, 'internal_error') });
    await open();
    await finish();
    expect(
      await screen.findByText('Something went wrong on our side. Try again in a moment.'),
    ).toBeOnTheScreen();
    expect(screen).toHavePathname('/check-in');
  });

  it('left open past its week (404): loads the new one instead of a dead end', async () => {
    let current = CHECKIN;
    serve({
      'GET /checkins/current': () => json(200, { checkin: current }),
      [COMPLETE]: () => fault(404, 'not_found'),
    });
    await open();
    await goTo('coming_up');
    current = { ...CHECKIN, id: ID.replace('c1', 'c2'), weekEnding: '2026-12-20' };
    await user().press(screen.getByTestId('check-in-done'));
    expect(await screen.findByText('Week to Sun 20 Dec')).toBeOnTheScreen();
    expect(screen.getByTestId('check-in-card-your_week')).toBeOnTheScreen();
  });
});

describe('P-CheckIn: states and events', () => {
  it('none available: says so, with no error', async () => {
    serve({ 'GET /checkins/current': () => json(200, { checkin: null }) });
    await open();
    expect(await screen.findByTestId('check-in-none')).toBeOnTheScreen();
    expect(sent('checkin_opened')).toEqual([]);
    expect(sent('error_shown')).toEqual([]);
  });

  it('already finished: says so, with no second Done', async () => {
    serveCheckin({ completedAt: '2026-12-13T14:00:00.000Z' });
    await open();
    expect(await screen.findByText('You’ve finished this week’s check-in.')).toBeOnTheScreen();
    expect(screen.queryByTestId('check-in-done')).toBeNull();
    expect(sent('checkin_opened')).toEqual([]);
  });

  it('offline with nothing saved: says so, and Try again loads it', async () => {
    let up = false;
    serveCheckin(
      {},
      { 'GET /checkins/current': () => (up ? json(200, { checkin: CHECKIN }) : 'network') },
    );
    await open();
    expect(
      await screen.findByText('You’re offline. Connect to the internet to see your check-in.'),
    ).toBeOnTheScreen();
    expect(sent('error_shown')).toEqual([expect.objectContaining({ error_code: 'network' })]);
    up = true;
    await user().press(screen.getByTestId('check-in-retry'));
    expect(await screen.findByTestId('check-in-card-your_week')).toBeOnTheScreen();
  });

  it('opened and each card once; source from the link, else the Home card', async () => {
    serveCheckin();
    const { unmount } = await open();
    await goTo('coming_up');
    expect(sent('checkin_opened')).toEqual([{ source: 'home_card' }]);
    expect(sent('checkin_card_viewed')).toEqual(
      CHECKIN.cards.map((c, i) => ({ card_index: i + 1, card_code: c.kind })),
    );
    await unmount();
    track.mockClear();
    await open('/check-in?from=push');
    await screen.findByTestId('check-in-card-your_week');
    expect(sent('checkin_opened')).toEqual([{ source: 'push' }]);
  });
});

it('every card has its own picture, hidden from screen readers', async () => {
  serveCheckin();
  await open();
  const shown: Record<string, string[]> = {};
  for (const kind of ['your_week', 'spending', 'win', 'try_next', 'coming_up'] as const) {
    const card = await goTo(kind);
    await waitFor(() => expect(artIn(card)).not.toContain('?'));
    shown[kind] = artIn(card);
  }
  expect(shown).toEqual({
    your_week: ['spiral-calendar'],
    spending: ['shopping-bags'],
    win: ['star'],
    try_next: ['light-bulb'],
    coming_up: ['bell'],
  });
  expect(screen.queryByTestId('art')).toBeNull();
});
