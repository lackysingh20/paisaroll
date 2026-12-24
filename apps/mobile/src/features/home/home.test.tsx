import { act, screen, userEvent, waitFor } from '@testing-library/react-native';
import { requestPermissionsAsync } from 'expo-notifications';
import { router } from 'expo-router';
import { renderRouter } from 'expo-router/testing-library';
import { StyleSheet } from 'react-native';

import { createSecureTokenStore } from '@/core/api';
import { TransportError } from '@/core/api/errors';
import { platformFetch } from '@/core/api/platform-fetch';
import * as analytics from '@/core/telemetry/analytics';

import { apiAssessmentFor } from '@/features/bridge/testing/api-assessment';
import { clearDraft, loadDraft, saveDraft } from '@/features/quiz/model/draft-store';
import { PARITY } from '@/features/quiz/model/fixtures';
import {
  markPromptDone,
  markPromptDue,
  levelDownSeen,
  offerRemindersAgain,
  promptDue,
  readOpened,
  remindersMoment,
} from '@/features/home/model/prompts';
import { clearVisitForTests, loadVisit, saveVisit } from '@/features/home/model/what-changed';
import { resetMemoryCacheForTests } from '@/features/spends/data/remote';
import { resetToastForTests } from '@/features/spends/ui/Toast';
import type { TrackerSummary } from '@/features/spends/model/summary';
import {
  createMemoryOutbox,
  resetEntriesOutboxForTests,
} from '@/features/spends/testing/memory-outbox';

jest.mock('@/core/api/platform-fetch', () => ({ platformFetch: jest.fn() }));
jest.mock('expo-notifications', () => ({
  AndroidImportance: { DEFAULT: 5 },
  setNotificationChannelAsync: jest.fn(async () => null),
  getPermissionsAsync: jest.fn(async () => ({ granted: false, canAskAgain: true })),
  requestPermissionsAsync: jest.fn(async () => ({ granted: true })),
}));
jest.mock('@/core/outbox/OutboxProvider', () =>
  jest
    .requireActual<typeof import('@/features/spends/testing/memory-outbox')>(
      '@/features/spends/testing/memory-outbox',
    )
    .mockOutboxProvider(),
);

const APP = './src/app';
/** 10 Dec 2026, 11:30 am IST. */
const NOW = Date.UTC(2026, 11, 10, 6, 0);

const SUMMARY: TrackerSummary = {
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

const PROFILE = {
  version: 1,
  answers: { salary: { status: 'known', value: 5_000_000 } },
  updatedAt: new Date(NOW).toISOString(),
};
const NO_QUIZ = { error: { code: 'quiz_not_taken', message: 'Find your money level first.' } };
const NOT_SET_UP = { error: { code: 'tracker_not_set_up', message: 'Set up your tracker first.' } };

type Reply =
  | { status: number; body?: unknown }
  | 'network'
  | ((req: Request) => Promise<{ status: number; body?: unknown }>);

let sent: { method: string; path: string; body: unknown }[];
let outbox: ReturnType<typeof createMemoryOutbox>;
let requested: string[];

function serve(routes: Record<string, Reply>) {
  (platformFetch as jest.Mock).mockImplementation(async (req: Request) => {
    const key = `${req.method} ${new URL(req.url).pathname}`;
    requested.push(key);
    if (req.method !== 'GET') {
      const text = await req.clone().text();
      sent.push({ method: req.method, path: key, body: text ? JSON.parse(text) : null });
    }
    let reply = routes[key];
    if (reply === 'network') throw new TransportError('network');
    if (typeof reply === 'function') reply = await reply(req);
    if (!reply) return new Response(null, { status: 404 });
    return new Response(reply.body === undefined ? null : JSON.stringify(reply.body), {
      status: reply.status,
      headers: { 'content-type': 'application/json' },
    });
  });
}

const user = () => userEvent.setup({ advanceTimers: jest.advanceTimersByTime });

beforeEach(async () => {
  jest.useFakeTimers({ now: NOW, advanceTimers: true });
  sent = [];
  requested = [];
  outbox = createMemoryOutbox({ now: () => Date.now() });
  resetEntriesOutboxForTests(outbox);
  resetMemoryCacheForTests();
  resetToastForTests();
  clearVisitForTests();
  await clearDraft();
  await createSecureTokenStore().save({
    accessToken: 'test-access',
    accessExpiresAt: NOW + 3_600_000,
    refreshToken: 'test-refresh',
    userId: '0193a1b2-7c1a-7b3e-9f00-2a5b6c7d8e9f',
  });
});

afterEach(async () => {
  jest.useRealTimers();
  await createSecureTokenStore().clear();
});

describe('P-Home (PRD §6.2)', () => {
  it('greets by name, shows coins, streak, the money card and today’s insight', async () => {
    serve({
      'GET /me': { status: 200, body: { name: 'Asha Rao' } },
      'GET /coins': { status: 200, body: { balance: 120, nextExpiry: null, tasks: [] } },
      'GET /streak': {
        status: 200,
        body: { current: 0, best: 0, freezesHeld: 0, todayLogged: false, lastLoggedDay: null },
      },
      'GET /tracker/summary': { status: 200, body: SUMMARY },
      'GET /profile/financial': { status: 200, body: PROFILE },
      'GET /insights/today': {
        status: 200,
        body: {
          day: '2026-12-10',
          insight: { key: 'days_to_salary', values: { n: 22 }, filter: null },
        },
      },
    });
    await renderRouter(APP, { initialUrl: '/' });
    expect(await screen.findByText('Good morning, Asha')).toBeOnTheScreen();
    expect(await screen.findByText('120 coins')).toBeOnTheScreen();
    expect(screen.getByText('Start a streak')).toBeOnTheScreen();
    expect(await screen.findByTestId('card-balance')).toBeOnTheScreen();
    expect(await screen.findByText('22 days to your salary.')).toBeOnTheScreen();
    expect(screen.queryByTestId('home-find-level')).toBeNull();
    expect(screen.queryByTestId('home-not-set-up')).toBeNull();
  });

  it('signed in while the local store is still opening: no Set up card (seen in the iOS nightly)', async () => {
    resetEntriesOutboxForTests(null);
    serve({
      'GET /me': { status: 200, body: { name: 'Asha Rao' } },
      'GET /tracker/summary': { status: 200, body: SUMMARY },
      'GET /profile/financial': { status: 200, body: PROFILE },
    });
    await renderRouter(APP, { initialUrl: '/' });
    expect(await screen.findByText('Good morning, Asha')).toBeOnTheScreen();
    expect(screen.queryByTestId('home-not-set-up')).toBeNull();
  });

  it('skip path, not set up: Set up and Find your money level cards, no insight', async () => {
    serve({
      'GET /tracker/summary': { status: 404, body: NOT_SET_UP },
      'GET /profile/financial': { status: 404, body: NO_QUIZ },
      'GET /insights/today': { status: 200, body: { day: '2026-12-10', insight: null } },
    });
    await renderRouter(APP, { initialUrl: '/' });
    expect(await screen.findByText('Good morning')).toBeOnTheScreen();
    expect(await screen.findByText('Track your salary and save for a goal')).toBeOnTheScreen();
    expect(await screen.findByTestId('home-find-level')).toBeOnTheScreen();
    expect(screen.queryByTestId('home-insight')).toBeNull();

    await user().press(screen.getByRole('button', { name: 'Set up' }));
    await waitFor(() => expect(screen).toHavePathname('/setup'));
  });

  it('after sign-in: saves the finished quiz once, clears it, then opens setup', async () => {
    let saved = false;
    serve({
      'GET /tracker/summary': { status: 404, body: NOT_SET_UP },
      'GET /tracker/profile': { status: 404, body: NOT_SET_UP },
      'GET /profile/financial': async () =>
        saved ? { status: 200, body: PROFILE } : { status: 404, body: NO_QUIZ },
      'PUT /profile/financial': async () => {
        saved = true;
        return { status: 200, body: {} };
      },
    });
    await saveDraft({ answers: PARITY, step: 5, finished: true });
    await renderRouter(APP, { initialUrl: '/' });
    await waitFor(() => expect(screen).toHavePathname('/setup'));
    expect(sent.filter((s) => s.path === 'PUT /profile/financial')).toEqual([
      expect.objectContaining({
        body: expect.objectContaining({ source: 'quiz', baseVersion: null }),
      }),
    ]);
    expect(await loadDraft()).toBeNull();
  });

  it('a returning number: asks before replacing the saved plan; Keep sends nothing', async () => {
    serve({
      'GET /tracker/summary': { status: 200, body: SUMMARY },
      'GET /profile/financial': { status: 200, body: { ...PROFILE, version: 4 } },
    });
    await saveDraft({ answers: PARITY, step: 5, finished: true });
    await renderRouter(APP, { initialUrl: '/' });
    expect(await screen.findByText('Use these new answers for your plan?')).toBeOnTheScreen();
    await user().press(screen.getByTestId('home-replace-plan-cancel'));
    await waitFor(() =>
      expect(screen.queryByText('Use these new answers for your plan?')).toBeNull(),
    );
    expect(await loadDraft()).toBeNull();
    expect(sent).toEqual([]);
  });

  it('a returning number: Use new answers replaces the saved version', async () => {
    serve({
      'GET /tracker/summary': { status: 200, body: SUMMARY },
      'GET /tracker/profile': { status: 200, body: {} },
      'GET /profile/financial': { status: 200, body: { ...PROFILE, version: 4 } },
      'PUT /profile/financial': { status: 200, body: {} },
    });
    await saveDraft({ answers: PARITY, step: 5, finished: true });
    await renderRouter(APP, { initialUrl: '/' });
    await user().press(await screen.findByTestId('home-replace-plan-confirm'));
    await waitFor(() =>
      expect(sent).toEqual([
        expect.objectContaining({
          path: 'PUT /profile/financial',
          body: expect.objectContaining({ baseVersion: 4 }),
        }),
      ]),
    );
    // Then it checks setup (done), so Home stays.
    await waitFor(() => expect(requested).toContain('GET /tracker/profile'));
    expect(screen).toHavePathname('/');
  });

  it('offline after sign-in: says the plan is kept on the phone, and keeps the draft', async () => {
    serve({
      'GET /tracker/summary': 'network',
      'GET /profile/financial': { status: 404, body: NO_QUIZ },
      'PUT /profile/financial': 'network',
    });
    await saveDraft({ answers: PARITY, step: 5, finished: true });
    await renderRouter(APP, { initialUrl: '/' });
    expect(
      await screen.findByText(
        "You're offline. Your plan is still on this phone; we'll save it when you're back online.",
      ),
    ).toBeOnTheScreen();
    expect(await loadDraft()).not.toBeNull();
  });
});

describe('P-Setup (PRD §6.3)', () => {
  it('quiz salary known: no salary field; salary date 1st by default; then the suggested goal', async () => {
    serve({
      'GET /profile/financial': { status: 200, body: PROFILE },
      'PUT /tracker/profile': { status: 200, body: {} },
    });
    await renderRouter(APP, { initialUrl: '/setup' });
    expect(await screen.findByText('1st of every month · Default')).toBeOnTheScreen();
    expect(screen.queryByTestId('setup-salary')).toBeNull();

    await user().press(screen.getByTestId('setup-save'));
    expect(await screen.findByText('Enter the money in your bank today.')).toBeOnTheScreen();
    expect(sent).toEqual([]);

    await user().type(screen.getByTestId('setup-balance'), '20000');
    await user().press(screen.getByTestId('setup-save'));
    await waitFor(() => expect(screen).toHavePathname('/goals/new'));
    expect(sent).toEqual([
      {
        method: 'PUT',
        path: 'PUT /tracker/profile',
        body: { salaryDay: 1, balancePaise: 2_000_000 },
      },
    ]);
  });

  it('skip path: asks the salary (₹1,000–₹10,00,000), a changed date, then the suggested goal', async () => {
    serve({
      'GET /profile/financial': { status: 404, body: NO_QUIZ },
      'PUT /tracker/profile': { status: 200, body: {} },
    });
    await renderRouter(APP, { initialUrl: '/setup' });
    await user().type(await screen.findByTestId('setup-salary'), '500');
    await user().type(screen.getByTestId('setup-balance'), '0');
    await user().press(screen.getByTestId('setup-save'));
    expect(await screen.findByText('Enter an amount from ₹1,000 to ₹10,00,000.')).toBeOnTheScreen();
    expect(sent).toEqual([]);

    await user().clear(screen.getByTestId('setup-salary'));
    await user().type(screen.getByTestId('setup-salary'), '45000');
    await user().press(screen.getByTestId('setup-day-change'));
    await user().press(screen.getByRole('radio', { name: '31' }));
    expect(screen.getByText('Last day of every month')).toBeOnTheScreen();
    await user().press(screen.getByTestId('setup-save'));
    await waitFor(() =>
      expect(sent).toEqual([
        {
          method: 'PUT',
          path: 'PUT /tracker/profile',
          body: { salaryDay: 31, balancePaise: 0, salaryPaise: 4_500_000 },
        },
      ]),
    );
    // journeys J2 step 4: the emergency fund is suggested on the skip path too.
    await waitFor(() => expect(screen).toHavePathname('/goals/new'));
    expect(screen).toHaveSearchParams({ suggested: 'emergency' });
  });

  it('offline: keeps the numbers and says setting up needs the internet', async () => {
    serve({
      'GET /profile/financial': { status: 200, body: PROFILE },
      'PUT /tracker/profile': 'network',
    });
    await renderRouter(APP, { initialUrl: '/setup' });
    await user().type(await screen.findByTestId('setup-balance'), '20000');
    await user().press(screen.getByTestId('setup-save'));
    expect(
      await screen.findByText(
        "You're offline. Setting up needs the internet; your numbers are kept here.",
      ),
    ).toBeOnTheScreen();
    expect(screen.getByTestId('setup-balance')).toHaveDisplayValue('20,000');
  });
});

describe('P-Home bridge card (PRD §6.2 row 7)', () => {
  /** What the API sends for the parity quiz. */
  const ASSESSMENT = apiAssessmentFor(PARITY);

  /** Every text and label inside the card: no plank count, no score, no "of 20". */
  function cardWords() {
    const card = screen.getByTestId('home-bridge');
    const words: string[] = [];
    const walk = (node: typeof card) => {
      const { accessibilityLabel, children } = node.props as {
        accessibilityLabel?: string;
        children?: unknown;
      };
      if (accessibilityLabel) words.push(accessibilityLabel);
      if (typeof children === 'string') words.push(children);
      for (const c of node.children) if (typeof c !== 'string') walk(c);
    };
    walk(card);
    return words;
  }

  it('quiz taken: identity, the obstacle and Next, with a words-only bridge label', async () => {
    serve({
      'GET /tracker/summary': { status: 200, body: SUMMARY },
      'GET /profile/financial': { status: 200, body: PROFILE },
      'GET /assessment': { status: 200, body: ASSESSMENT },
    });
    await renderRouter(APP, { initialUrl: '/' });
    expect(await screen.findByTestId('home-bridge')).toBeOnTheScreen();
    expect(screen.getByText('You are The Grinder')).toBeOnTheScreen();
    expect(screen.getByTestId('home-bridge-open')).toHaveProp('accessibilityRole', 'button');
    expect(screen.getAllByTestId('plank-built')).toHaveLength(8);
    expect(screen.getAllByTestId('plank-next')).toHaveLength(1);
    const scene = screen.getByTestId('home-bridge-scene');
    expect(scene).toHaveProp('accessibilityRole', 'image');
    expect(screen.getByText('Unexpected expenses could undo your progress.')).toBeOnTheScreen();
    expect(
      screen.getByText('Next: emergency fund ₹50,000 → The Strategist · about 7 months'),
    ).toHaveProp(
      'accessibilityLabel',
      'Next: emergency fund fifty thousand rupees, to reach The Strategist, in about 7 months',
    );
    expect(scene).toHaveProp(
      'accessibilityLabel',
      'You are The Grinder. Next: emergency fund fifty thousand rupees, to reach The Strategist, in about 7 months',
    );
    for (const w of cardWords()) expect(w).not.toMatch(/\b(8|12|20)\b|\/|plank|score/i);
  });

  it('skip path: the no-quiz bridge with the "no clear monthly plan" obstacle, no identity', async () => {
    serve({
      'GET /tracker/summary': { status: 200, body: SUMMARY },
      'GET /profile/financial': { status: 404, body: NO_QUIZ },
      'GET /assessment': { status: 404, body: NO_QUIZ },
    });
    await renderRouter(APP, { initialUrl: '/' });
    expect(await screen.findByTestId('home-bridge')).toBeOnTheScreen();
    expect(screen.getByText('Spends money without a clear monthly plan.')).toBeOnTheScreen();
    expect(screen.queryByText(/^You are /)).toBeNull();
    expect(screen.queryAllByTestId('plank-built')).toHaveLength(0);
    expect(screen.queryByTestId('plank-next')).toBeNull();
    expect(screen.getByTestId('home-bridge-scene')).toHaveProp(
      'accessibilityLabel',
      'Spends money without a clear monthly plan.',
    );
    expect(await screen.findByTestId('home-find-level')).toBeOnTheScreen();
    // The button has its own ID for end-to-end flows (journeys J2 step 5).
    await user().press(screen.getByTestId('home-find-level-start'));
    await waitFor(() => expect(screen).toHavePathname('/quiz'));
  });

  it('no bridge card while the assessment can’t load', async () => {
    serve({
      'GET /tracker/summary': { status: 200, body: SUMMARY },
      'GET /profile/financial': { status: 200, body: PROFILE },
      'GET /assessment': 'network',
    });
    await renderRouter(APP, { initialUrl: '/' });
    expect(await screen.findByTestId('card-balance')).toBeOnTheScreen();
    expect(screen.queryByTestId('home-bridge')).toBeNull();
  });
});

describe('P-Home what changed (I06)', () => {
  const USER = '0193a1b2-7c1a-7b3e-9f00-2a5b6c7d8e9f';
  const STREAK = (current: number) => ({
    status: 200,
    body: { current, best: current, freezesHeld: 0, todayLogged: true, lastLoggedDay: null },
  });

  it('a return visit leads with what changed since yesterday', async () => {
    saveVisit({ userId: USER, day: '2026-12-09', coins: 100, streak: 5, pendingIds: [] });
    serve({
      'GET /tracker/summary': { status: 200, body: SUMMARY },
      'GET /coins': { status: 200, body: { balance: 120, nextExpiry: null, tasks: [] } },
      'GET /streak': STREAK(6),
    });
    await renderRouter(APP, { initialUrl: '/' });
    expect(await screen.findByTestId('home-what-changed')).toHaveTextContent(
      'Since yesterday: 6-day streak · +20 coins',
    );
  });

  it('nothing changed: no line', async () => {
    saveVisit({ userId: USER, day: '2026-12-09', coins: 120, streak: 6, pendingIds: [] });
    serve({
      'GET /tracker/summary': { status: 200, body: SUMMARY },
      'GET /coins': { status: 200, body: { balance: 120, nextExpiry: null, tasks: [] } },
      'GET /streak': STREAK(6),
    });
    await renderRouter(APP, { initialUrl: '/' });
    expect(await screen.findByText('120 coins')).toBeOnTheScreen();
    expect(await screen.findByText('6-day streak')).toBeOnTheScreen();
    expect(screen.queryByTestId('home-what-changed')).toBeNull();
  });

  it('first visit shows no line, and leaving Home saves the visit for next time', async () => {
    serve({
      'GET /tracker/summary': { status: 404, body: NOT_SET_UP },
      'GET /coins': { status: 200, body: { balance: 50, nextExpiry: null, tasks: [] } },
      'GET /streak': STREAK(2),
    });
    await renderRouter(APP, { initialUrl: '/' });
    expect(await screen.findByText('50 coins')).toBeOnTheScreen();
    expect(await screen.findByText('2-day streak')).toBeOnTheScreen();
    expect(screen.queryByTestId('home-what-changed')).toBeNull();
    expect(loadVisit()).toBeNull();

    await user().press(await screen.findByRole('button', { name: 'Set up' }));
    await waitFor(() => expect(screen).toHavePathname('/setup'));
    expect(loadVisit()).toEqual({
      userId: USER,
      day: '2026-12-10',
      coins: 50,
      streak: 2,
      pendingIds: [],
    });
  });
});

describe('P-AnalyticsCard (PRD §5.6)', () => {
  const USER = '0193a1b2-7c1a-7b3e-9f00-2a5b6c7d8e9f';
  const CONFIG = {
    status: 200,
    body: {
      configVersion: 1,
      flags: { plusEnabled: false, partnerProductsEnabled: false },
      minSupportedAppVersion: { android: '0.0.0', ios: '0.0.0' },
      values: { 'consent.analytics.version': '1.0' },
    },
  };
  const GRANTED = {
    status: 200,
    body: {
      type: 'analytics',
      status: 'granted',
      documentVersion: '1.0',
      updatedAt: new Date(NOW).toISOString(),
    },
  };

  it('setup makes it due; Allow records the consent once and it never comes back', async () => {
    serve({
      'GET /config': CONFIG,
      'GET /tracker/summary': { status: 200, body: SUMMARY },
      'GET /tracker/profile': { status: 404, body: NOT_SET_UP },
      'GET /profile/financial': { status: 404, body: NO_QUIZ },
      'PUT /tracker/profile': { status: 200, body: {} },
      'GET /assessment': { status: 404, body: NO_QUIZ },
      'PUT /consents/analytics': GRANTED,
    });
    await renderRouter(APP, { initialUrl: '/setup' });
    expect(screen.queryByTestId('home-analytics-sheet')).toBeNull();
    await user().type(await screen.findByTestId('setup-salary'), '50000');
    await user().type(screen.getByTestId('setup-balance'), '20000');
    await user().press(screen.getByRole('button', { name: 'Next: set a goal' }));
    // The suggested goal comes first (journeys J2 step 4); Later opens Home.
    await user().press(await screen.findByTestId('goal-suggested-later'));

    expect(await screen.findByText('Help us improve PaisaRoll?')).toBeOnTheScreen();
    expect(sent.filter((s) => s.path.startsWith('PUT /consents'))).toEqual([]);
    await user().press(screen.getByTestId('home-analytics-allow'));
    await waitFor(() => expect(screen.queryByTestId('home-analytics-sheet')).toBeNull());
    expect(sent.filter((s) => s.path.startsWith('PUT /consents'))).toEqual([
      {
        method: 'PUT',
        path: 'PUT /consents/analytics',
        body: { status: 'granted', documentVersion: '1.0' },
      },
    ]);
    expect(promptDue(USER, 'analyticsCard')).toBe(false);
    await waitFor(() => expect(requested).toContain('PUT /me/moments/analytics_card'));
  });

  it('already seen on another phone: not shown, and done here too', async () => {
    markPromptDue(USER, 'analyticsCard');
    serve({
      'GET /config': CONFIG,
      'GET /tracker/summary': { status: 200, body: SUMMARY },
      'GET /me/moments': { status: 200, body: { seen: ['analytics_card'] } },
    });
    await renderRouter(APP, { initialUrl: '/' });
    expect(await screen.findByTestId('card-balance')).toBeOnTheScreen();
    await waitFor(() => expect(promptDue(USER, 'analyticsCard')).toBe(false));
    expect(screen.queryByTestId('home-analytics-sheet')).toBeNull();
  });

  it('Not now records nothing and the card never returns', async () => {
    markPromptDue(USER, 'analyticsCard');
    serve({ 'GET /config': CONFIG, 'GET /tracker/summary': { status: 200, body: SUMMARY } });
    await renderRouter(APP, { initialUrl: '/' });
    await user().press(await screen.findByTestId('home-analytics-not-now'));
    await waitFor(() => expect(screen.queryByTestId('home-analytics-sheet')).toBeNull());
    expect(sent.filter((s) => s.path.startsWith('PUT /consents'))).toEqual([]);
    expect(promptDue(USER, 'analyticsCard')).toBe(false);
    expect(requested).toContain('PUT /me/moments/analytics_card');
    markPromptDue(USER, 'analyticsCard');
    expect(promptDue(USER, 'analyticsCard')).toBe(false);
  });

  it('offline on Allow: says so, and the card stays due for the next open', async () => {
    markPromptDue(USER, 'analyticsCard');
    serve({
      'GET /config': CONFIG,
      'GET /tracker/summary': { status: 200, body: SUMMARY },
      'PUT /consents/analytics': 'network',
    });
    await renderRouter(APP, { initialUrl: '/' });
    await user().press(await screen.findByTestId('home-analytics-allow'));
    // findAll: WS8's Spends tab also mounts a toast host while it's hidden (raised with WS8).
    expect(
      (
        await screen.findAllByText("You're offline. We'll ask again next time you open the app.")
      )[0],
    ).toBeOnTheScreen();
    expect(screen.queryByTestId('home-analytics-sheet')).toBeNull();
    expect(promptDue(USER, 'analyticsCard')).toBe(true);
  });
});

describe('P-FirstSpend (PRD §6.4)', () => {
  const USER = '0193a1b2-7c1a-7b3e-9f00-2a5b6c7d8e9f';
  const READY = { 'GET /tracker/summary': { status: 200, body: SUMMARY } } as const;

  it('the example opens ready to edit; saving it says "Day 1 of your streak" and asks about reminders next', async () => {
    markPromptDue(USER, 'firstSpend');
    serve({ ...READY });
    await renderRouter(APP, { initialUrl: '/' });
    expect(await screen.findByText('Try it')).toBeOnTheScreen();
    await user().press(screen.getByTestId('home-first-spend-try'));
    await waitFor(() => expect(screen).toHavePathname('/voice'));
    expect(await screen.findByTestId('voice-text')).toHaveDisplayValue('Aaj 240 ka lunch');

    await user().press(screen.getByTestId('voice-save'));
    await waitFor(() => expect(screen).toHavePathname('/'));
    expect((await screen.findAllByText('Day 1 of your streak'))[0]).toBeOnTheScreen();
    expect(screen.queryByTestId('home-first-spend')).toBeNull();
    expect(promptDue(USER, 'firstSpend')).toBe(false);
    expect(promptDue(USER, 'notifPrime')).toBe(true);
  });

  it('Skip dismisses it for good, without the reminders prompt', async () => {
    markPromptDue(USER, 'firstSpend');
    serve({ ...READY });
    await renderRouter(APP, { initialUrl: '/' });
    await user().press(await screen.findByTestId('home-first-spend-skip'));
    expect(screen.queryByTestId('home-first-spend')).toBeNull();
    expect(promptDue(USER, 'firstSpend')).toBe(false);
    expect(promptDue(USER, 'notifPrime')).toBe(false);
  });

  it('a spend already on the phone (e.g. from a statement) is not the first spend', async () => {
    outbox.createEntry({
      type: 'expense',
      amountPaise: 25_000,
      category: 'food',
      note: 'Lunch',
      entryDate: '2026-12-10',
      source: 'manual',
    });
    markPromptDue(USER, 'firstSpend');
    serve({ ...READY });
    await renderRouter(APP, { initialUrl: '/' });
    expect(await screen.findByTestId('home-first-spend')).toBeOnTheScreen();
    // Something else changes on the phone: an income, which isn't a spend either.
    await act(async () => {
      outbox.createEntry({
        type: 'income',
        amountPaise: 100_000,
        incomeKind: 'other',
        entryDate: '2026-12-10',
        source: 'manual',
      });
    });
    expect(screen.getByTestId('home-first-spend')).toBeOnTheScreen();
    expect(screen.queryByText('Day 1 of your streak')).toBeNull();
    expect(promptDue(USER, 'firstSpend')).toBe(true);
  });

  it('not shown when setup has not made it due', async () => {
    serve({ ...READY });
    await renderRouter(APP, { initialUrl: '/' });
    expect(await screen.findByTestId('card-balance')).toBeOnTheScreen();
    expect(screen.queryByTestId('home-first-spend')).toBeNull();
  });
});

describe('P-NotifPrime (PRD §6.5)', () => {
  const USER = '0193a1b2-7c1a-7b3e-9f00-2a5b6c7d8e9f';
  const CONFIG = {
    status: 200,
    body: {
      configVersion: 1,
      flags: { plusEnabled: false, partnerProductsEnabled: false },
      minSupportedAppVersion: { android: '0.0.0', ios: '0.0.0' },
      values: { 'consent.reminders.version': '1.0' },
    },
  };
  const askOs = requestPermissionsAsync as jest.Mock;

  beforeEach(() => askOs.mockClear());

  it('after the first spend: Turn on records the consent, then shows the OS dialog', async () => {
    markPromptDue(USER, 'firstSpend');
    let consentSent = false;
    askOs.mockImplementation(async () => {
      expect(consentSent).toBe(true); // never the OS dialog before the consent
      return { granted: true };
    });
    serve({
      'GET /config': CONFIG,
      'GET /tracker/summary': { status: 200, body: SUMMARY },
      'PUT /consents/reminders': async () => {
        consentSent = true;
        return {
          status: 200,
          body: {
            type: 'reminders',
            status: 'granted',
            documentVersion: '1.0',
            updatedAt: new Date(NOW).toISOString(),
          },
        };
      },
    });
    await renderRouter(APP, { initialUrl: '/' });
    expect(screen.queryByTestId('home-reminders-sheet')).toBeNull();
    await user().press(await screen.findByTestId('home-first-spend-try'));
    await user().press(await screen.findByTestId('voice-save'));

    expect(await screen.findByText('Want a 9pm nudge?')).toBeOnTheScreen();
    expect(askOs).not.toHaveBeenCalled();
    await user().press(screen.getByTestId('home-reminders-on'));
    await waitFor(() => expect(screen.queryByTestId('home-reminders-sheet')).toBeNull());
    expect(sent.filter((x) => x.path.startsWith('PUT /consents'))).toEqual([
      {
        method: 'PUT',
        path: 'PUT /consents/reminders',
        body: { status: 'granted', documentVersion: '1.0' },
      },
    ]);
    expect(askOs).toHaveBeenCalledTimes(1);
    expect(promptDue(USER, 'notifPrime')).toBe(false);
    await waitFor(() => expect(requested).toContain('PUT /me/moments/reminders_prompt'));
  });

  it('Not now: no consent, no OS dialog; offered once more after the check-in, then never', async () => {
    markPromptDue(USER, 'notifPrime');
    serve({ 'GET /config': CONFIG, 'GET /tracker/summary': { status: 200, body: SUMMARY } });
    await renderRouter(APP, { initialUrl: '/' });
    await user().press(await screen.findByTestId('home-reminders-not-now'));
    await waitFor(() => expect(screen.queryByTestId('home-reminders-sheet')).toBeNull());
    // Only the one-time moment: no consent.
    expect(sent).toEqual([{ method: 'PUT', path: 'PUT /me/moments/reminders_prompt', body: null }]);
    expect(askOs).not.toHaveBeenCalled();
    expect(promptDue(USER, 'notifPrime')).toBe(false);

    offerRemindersAgain(USER);
    expect(promptDue(USER, 'notifPrime')).toBe(true);
    expect(remindersMoment(USER)).toBe('reminders_prompt_retry');
    markPromptDone(USER, 'notifPrime');
    offerRemindersAgain(USER);
    expect(promptDue(USER, 'notifPrime')).toBe(false);
  });

  it('offline on Turn on: says so, keeps it due, and doesn’t show the OS dialog', async () => {
    markPromptDue(USER, 'notifPrime');
    serve({
      'GET /config': CONFIG,
      'GET /tracker/summary': { status: 200, body: SUMMARY },
      'PUT /consents/reminders': 'network',
    });
    await renderRouter(APP, { initialUrl: '/' });
    await user().press(await screen.findByTestId('home-reminders-on'));
    expect(
      (
        await screen.findAllByText("You're offline. We'll ask again next time you open the app.")
      )[0],
    ).toBeOnTheScreen();
    expect(askOs).not.toHaveBeenCalled();
    expect(promptDue(USER, 'notifPrime')).toBe(true);
  });
});

describe('P-Home contextual card (journeys §4)', () => {
  const USER = '0193a1b2-7c1a-7b3e-9f00-2a5b6c7d8e9f';
  const INSIGHT = {
    status: 200,
    body: {
      day: '2026-12-10',
      insight: { key: 'days_to_salary', values: { n: 22 }, filter: null },
    },
  };
  const BASE = {
    'GET /tracker/summary': { status: 200, body: SUMMARY },
    'GET /insights/today': INSIGHT,
  } as const;

  it('the insight card opens Insights (screens.md P-Insights entry)', async () => {
    serve({ ...BASE, 'GET /insights/summary': 'network' });
    await renderRouter(APP, { initialUrl: '/' });
    await user().press(await screen.findByTestId('home-insight'));
    await waitFor(() => expect(screen).toHavePathname('/spends'));
    expect(await screen.findByTestId('insights')).toBeOnTheScreen();
  });

  it('check-in ready: its card takes the slot instead of the insight; Start opens it', async () => {
    serve({
      ...BASE,
      'GET /checkins/current': {
        status: 200,
        body: {
          checkin: {
            id: '0193a1b2-7c1a-7b3e-9f00-2a5b6c7d8e01',
            weekEnding: '2026-12-13',
            availableUntil: new Date(NOW + 3 * 86_400_000).toISOString(),
            first: false,
            completedAt: null,
            cards: [],
          },
        },
      },
    });
    await renderRouter(APP, { initialUrl: '/' });
    expect(
      await screen.findByText('Your weekly check-in is ready. 2 minutes, one small win.'),
    ).toBeOnTheScreen();
    expect(screen.queryByTestId('home-insight')).toBeNull();
    await user().press(screen.getByRole('button', { name: 'Start' }));
    await waitFor(() => expect(screen).toHavePathname('/check-in'));
  });

  it('monthly read ready: shown until opened', async () => {
    serve({
      ...BASE,
      'GET /insights/monthly-reads': {
        status: 200,
        body: {
          reads: [
            {
              cycle: { start: '2026-11-01', end: '2026-11-30' },
              createdAt: new Date(NOW - 86_400_000).toISOString(),
            },
          ],
        },
      },
    });
    await renderRouter(APP, { initialUrl: '/' });
    expect(await screen.findByTestId('home-context-monthlyRead')).toBeOnTheScreen();
    await user().press(screen.getByRole('button', { name: 'Open' }));
    await waitFor(() => expect(screen).toHavePathname('/monthly-read'));
    expect(readOpened(USER, '2026-11-01')).toBe(true);
  });

  it('level changed down: names the new level and the reason, no celebration, once', async () => {
    const down = apiAssessmentFor(PARITY, {
      id: '0193a1b2-7c1a-7b3e-9f00-2a5b6c7d8e91',
      previousIdentity: 'strategist',
      trigger: 'plan_inputs_saved',
    });
    serve({ ...BASE, 'GET /assessment': { status: 200, body: down } });
    await renderRouter(APP, { initialUrl: '/' });
    expect(await screen.findByText('Your level changed to The Grinder')).toBeOnTheScreen();
    expect(screen.getByText("Here's the way back.")).toBeOnTheScreen();
    expect(levelDownSeen(USER)).toBe(down.id);
  });

  it('freeze intro at a 7-day streak: shown once for the account', async () => {
    serve({
      ...BASE,
      'GET /streak': {
        status: 200,
        body: { current: 7, best: 7, freezesHeld: 0, todayLogged: true, lastLoggedDay: null },
      },
      'GET /me/moments': { status: 200, body: { seen: [] } },
    });
    await renderRouter(APP, { initialUrl: '/' });
    expect(
      await screen.findByText(
        'Protect your streak: a streak freeze costs 50 coins and covers one missed day.',
      ),
    ).toBeOnTheScreen();
    await waitFor(() => expect(requested).toContain('PUT /me/moments/freeze_intro'));
  });

  it('the freeze intro opens the freeze sheet from the Home card (events.md §4.6 from=home_card)', async () => {
    const track = jest.spyOn(analytics, 'track').mockImplementation(() => undefined);
    try {
      serve({
        ...BASE,
        'GET /streak': {
          status: 200,
          body: { current: 7, best: 7, freezesHeld: 0, todayLogged: true, lastLoggedDay: null },
        },
        'GET /me/moments': { status: 200, body: { seen: [] } },
      });
      await renderRouter(APP, { initialUrl: '/' });
      await user().press(await screen.findByTestId('home-freeze-get'));
      await waitFor(() => expect(screen).toHavePathname('/rewards/freeze'));
      await waitFor(() =>
        expect(track.mock.calls.filter(([name]) => name === 'freeze_offer_viewed')).toEqual([
          ['freeze_offer_viewed', { from: 'home_card' }],
        ]),
      );
    } finally {
      track.mockRestore();
    }
  });

  it('a streak that reset: fresh start, never a broken-streak message', async () => {
    serve({
      ...BASE,
      'GET /streak': {
        status: 200,
        body: { current: 0, best: 12, freezesHeld: 0, todayLogged: false, lastLoggedDay: null },
      },
    });
    await renderRouter(APP, { initialUrl: '/' });
    expect(
      await screen.findByText('New day, fresh start. Log one spend to begin a new streak.'),
    ).toBeOnTheScreen();
    expect(screen.queryByText(/broke|lost|missed/i)).toBeNull();
  });
});

describe('P-Setup edit mode (PRD §6.3)', () => {
  const TRACKER = {
    salaryDay: 1,
    nextSalaryDay: null,
    balance: { amountPaise: 2_000_000, updatedAt: new Date(NOW).toISOString() },
    trackingSince: '2026-12-01',
    setUpAt: new Date(NOW).toISOString(),
  };
  const SAVED = { status: 200, body: TRACKER };

  async function open(routes: Record<string, Reply>) {
    serve({
      'GET /tracker/summary': { status: 200, body: SUMMARY },
      'GET /tracker/profile': SAVED,
      'GET /profile/financial': { status: 200, body: PROFILE },
      ...routes,
    });
    await renderRouter(APP, { initialUrl: '/' });
    await screen.findByTestId('home-greeting');
    await act(async () => router.push('/you/salary'));
    return screen.findByTestId('salary-edit-salary');
  }

  it('salary and salary date only (no balance); a new date applies from the next cycle', async () => {
    await open({ 'PUT /tracker/profile': SAVED });
    expect(screen.getByTestId('salary-edit-salary')).toHaveDisplayValue('50,000');
    expect(screen.queryByText('Money in your bank today')).toBeNull();
    await user().press(screen.getByTestId('salary-edit-day-change'));
    await user().press(screen.getByRole('radio', { name: '15' }));
    expect(screen.getByTestId('salary-edit-day')).toHaveTextContent('15th of every month');
    expect(screen.getByTestId('salary-edit-from-next')).toHaveTextContent(
      'Your new salary date starts from your next salary day.',
    );
    await user().press(screen.getByTestId('salary-edit-save'));
    await waitFor(() => expect(screen).toHavePathname('/'));
    expect(sent.filter((x) => x.path === 'PUT /tracker/profile')).toEqual([
      { method: 'PUT', path: 'PUT /tracker/profile', body: { salaryDay: 15 } },
    ]);
  });

  it('a salary change asks first; Keep sends nothing, Change saves it', async () => {
    await open({ 'PUT /tracker/profile': SAVED });
    await user().clear(screen.getByTestId('salary-edit-salary'));
    await user().type(screen.getByTestId('salary-edit-salary'), '60000');
    await user().press(screen.getByTestId('salary-edit-save'));
    expect(
      await screen.findByText(
        'Your level updates now. Your plan changes from your next salary day.',
      ),
    ).toBeOnTheScreen();
    await user().press(screen.getByTestId('salary-edit-confirm-cancel'));
    expect(sent).toEqual([]);

    await user().press(screen.getByTestId('salary-edit-save'));
    await user().press(await screen.findByTestId('salary-edit-confirm-confirm'));
    await waitFor(() => expect(screen).toHavePathname('/'));
    expect(sent.filter((x) => x.path === 'PUT /tracker/profile')).toEqual([
      {
        method: 'PUT',
        path: 'PUT /tracker/profile',
        body: { salaryDay: 1, salaryPaise: 6_000_000 },
      },
    ]);
  });

  it('a known salary can’t be cleared; offline keeps the screen and says so', async () => {
    await open({ 'PUT /tracker/profile': 'network' });
    await user().clear(screen.getByTestId('salary-edit-salary'));
    await user().press(screen.getByTestId('salary-edit-save'));
    expect(await screen.findByText('Enter your monthly salary.')).toBeOnTheScreen();
    expect(sent).toEqual([]);

    await user().press(screen.getByTestId('salary-edit-day-change'));
    await user().press(screen.getByRole('radio', { name: '5' }));
    await user().type(screen.getByTestId('salary-edit-salary'), '50000');
    await user().press(screen.getByTestId('salary-edit-save'));
    expect(
      await screen.findByText(
        "You're offline. Changes need the internet; your numbers are kept here.",
      ),
    ).toBeOnTheScreen();
    expect(screen).toHavePathname('/you/salary');
  });
});

describe('consent prompts: equal prominence (consents.md §1 rule 4)', () => {
  const USER = '0193a1b2-7c1a-7b3e-9f00-2a5b6c7d8e9f';
  const look = (id: string) => StyleSheet.flatten(screen.getByTestId(id).props.style);

  it.each([
    ['analyticsCard', 'home-analytics-allow', 'home-analytics-not-now'],
    ['notifPrime', 'home-reminders-on', 'home-reminders-not-now'],
  ] as const)('%s: both choices have the same style', async (prompt, yes, no) => {
    markPromptDue(USER, prompt);
    serve({ 'GET /tracker/summary': { status: 200, body: SUMMARY } });
    await renderRouter(APP, { initialUrl: '/' });
    await screen.findByTestId(yes);
    expect(look(yes)).toEqual(look(no));
  });
});

describe('P-Home bridge card → P-Level', () => {
  it('tapping the card opens P-Level', async () => {
    serve({
      'GET /tracker/summary': { status: 200, body: SUMMARY },
      'GET /assessment': { status: 404, body: NO_QUIZ },
    });
    await renderRouter(APP, { initialUrl: '/' });
    await user().press(await screen.findByTestId('home-bridge-open'));
    await waitFor(() => expect(screen).toHavePathname('/level'));
  });
});

describe('P-Home → Rewards (screens.md P-Home exits)', () => {
  const routes = (streak: number) => ({
    'GET /tracker/summary': { status: 200, body: SUMMARY },
    'GET /coins': { status: 200, body: { balance: 120, nextExpiry: null, tasks: [] } },
    'GET /streak': {
      status: 200,
      body: {
        current: streak,
        best: streak,
        freezesHeld: 0,
        todayLogged: true,
        lastLoggedDay: null,
      },
    },
    'GET /badges': { status: 200, body: { badges: [] } },
    'GET /me/moments': { status: 200, body: { seen: [] } },
  });

  it('the coin pill opens Rewards', async () => {
    serve(routes(6));
    await renderRouter(APP, { initialUrl: '/' });
    const pill = await screen.findByTestId('home-coins-open');
    expect(pill).toHaveAccessibleName('120 coins. Opens rewards.');
    await user().press(pill);
    await waitFor(() => expect(screen).toHavePathname('/rewards'));
  });

  it('the streak chip opens how streaks work', async () => {
    serve(routes(6));
    await renderRouter(APP, { initialUrl: '/' });
    await user().press(await screen.findByTestId('home-streak-open'));
    await waitFor(() => expect(screen).toHavePathname('/rewards/streak'));
  });

  it('the freeze intro card (I04) offers Get a freeze', async () => {
    serve(routes(7));
    await renderRouter(APP, { initialUrl: '/' });
    await user().press(await screen.findByTestId('home-freeze-get'));
    await waitFor(() => expect(screen).toHavePathname('/rewards/freeze'));
  });
});
