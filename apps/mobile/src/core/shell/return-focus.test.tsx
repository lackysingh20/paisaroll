/**
 * Focus goes back to the control that opened each sheet and modal screen when it closes
 * (accessibility.md §3.4; WCAG 2.4.3), and is left alone when the way out leads to another screen.
 * The kit's part is tested in packages/ui/test/returnFocus.test.tsx.
 */
import { act, fireEvent, screen, userEvent } from '@testing-library/react-native';
import { router } from 'expo-router';
import { renderRouter } from 'expo-router/testing-library';
import { AccessibilityInfo } from 'react-native';

import { apiAssessmentFor } from '@/features/bridge/testing/api-assessment';
import { homeRoutes, NOW, serve, signIn, signOut } from '@/features/home/testing/signed-in-home';
import { markIntroSeen } from '@/features/intro/model/introSeen';
import { toEngineAnswers, type QuizDraftAnswers } from '@/features/quiz/model/answers';
import { clearDraft, saveDraft } from '@/features/quiz/model/draft-store';
import { PARITY } from '@/features/quiz/model/fixtures';
import {
  createMemoryOutbox,
  resetEntriesOutboxForTests,
  type Outbox,
} from '@/features/spends/testing/memory-outbox';
import { keepPreview, resetPreviewsForTests } from '@/features/statements/data/preview';

jest.mock('@/core/api/platform-fetch', () => ({ platformFetch: jest.fn() }));
jest.mock('@/core/outbox/OutboxProvider', () =>
  jest
    .requireActual<typeof import('@/features/spends/testing/memory-outbox')>(
      '@/features/spends/testing/memory-outbox',
    )
    .mockOutboxProvider(),
);
jest.mock('expo-notifications', () => ({
  ...jest.requireActual<object>('expo-notifications'),
  getPermissionsAsync: jest.fn(async () => ({ granted: true, canAskAgain: true })),
}));
// The test renderer has no native tags: pass the instance through, to see which view gets focus.
jest.mock('react-native/Libraries/ReactNative/RendererProxy', () => ({
  ...jest.requireActual('react-native/Libraries/ReactNative/RendererProxy'),
  findNodeHandle: (ref: unknown) => ref,
}));

const APP = './src/app';
const ok = (body: unknown) => ({ status: 200, body });
const STATEMENT = '0193a1b2-0000-7000-8000-0000000000aa';
const GOAL = '0193a1b2-0000-7000-8000-000000000001';
const BILL = '0193a1b2-0000-7000-8000-000000000002';
const CYCLE = {
  start: '2026-12-01',
  end: '2026-12-31',
  nextSalaryDate: '2027-01-01',
  status: 'open',
  lateEntriesUntil: null,
};
const ASSESSMENT = apiAssessmentFor(PARITY);
const consent = (type: string) => ({
  type,
  status: 'granted',
  documentVersion: '1.0',
  updatedAt: '2026-12-05T18:30:00+05:30',
});
const ROUTES = homeRoutes({
  'GET /assessment': ok(ASSESSMENT),
  'GET /plan/current': ok({
    cycle: { start: CYCLE.start, end: CYCLE.end },
    status: 'open',
    provisional: false,
    assessmentId: ASSESSMENT.id,
    planned: ASSESSMENT.plan,
    roll: {
      openingPaise: 0,
      contributionPaise: 250_000,
      spentPaise: 0,
      closingPaise: null,
      excessPaise: 0,
    },
    emergency: { openingPaise: 0, contributionPaise: 750_000 },
  }),
  'GET /profile/financial': ok({
    version: 1,
    answers: toEngineAnswers(PARITY)!,
    updatedAt: new Date(NOW).toISOString(),
  }),
  'GET /tracker/profile': ok({
    salaryDay: 1,
    nextSalaryDay: null,
    trackingSince: '2026-11-01',
    salaryPaise: 5_000_000,
  }),
  'GET /cycles': ok({ cycles: [CYCLE] }),
  'GET /bills': ok({
    bills: [
      {
        id: BILL,
        name: 'Rent',
        amountPaise: 1_200_000,
        dueDay: 20,
        repeatsMonthly: true,
        category: 'rent',
        remind: true,
        source: 'manual',
        nextDueDate: '2026-12-20',
        current: { dueDate: '2026-12-20', status: 'unpaid', settledOn: null },
      },
    ],
  }),
  'GET /goals': ok({
    goals: [
      {
        id: GOAL,
        kind: 'custom',
        tile: 'new_phone',
        name: 'New phone',
        targetPaise: 1_500_000,
        savedPaise: 600_000,
        openingPaise: 0,
        targetDate: '2027-03-10',
        etaMonths: null,
        monthlyTargetPaise: 150_000,
        dailyTargetPaise: 5_000,
        milestonesReached: [25],
        status: 'active',
        createdAt: '2026-11-01T10:00:00+05:30',
        achievedAt: null,
      },
    ],
  }),
  [`GET /goals/${GOAL}/deposits`]: ok({ deposits: [] }),
  'GET /streak': ok({
    current: 6,
    best: 6,
    freezesHeld: 0,
    todayLogged: true,
    lastLoggedDay: '2026-12-10',
  }),
  'GET /badges': ok({ badges: [{ badge: 'streak_7', earnedAt: '2026-11-12T06:00:00Z' }] }),
  'GET /themes': ok({
    themes: [
      { theme: 'classic', priceCoins: 0, owned: true, selected: true },
      { theme: 'sunset', priceCoins: 50, owned: false, selected: false },
    ],
  }),
  'GET /categories/map': ok({
    categories: ['food', 'fun'].map((category) => ({
      category,
      bucket: category === 'fun' ? 'lifestyle' : 'daily_needs',
      isDefault: true,
    })),
  }),
  'GET /consents': ok({ consents: ['terms_privacy', 'account_updates'].map(consent) }),
  'GET /statements': ok({
    statements: [
      {
        id: 's1',
        bank: 'HDFC',
        uploadedAt: '2026-12-09T12:00:00+05:30',
        period: { from: '2026-09-01', to: '2026-11-30' },
        status: 'applied',
      },
    ],
  }),
  'GET /checkins/current': ok({
    checkin: {
      id: '0193a1b2-0000-7000-8000-0000000000c1',
      weekEnding: '2026-12-13',
      availableUntil: '2026-12-20T13:30:00.000Z',
      first: false,
      completedAt: null,
      cards: [{ kind: 'your_week', daysLogged: 6, streak: 14 }],
    },
  }),
});

const INSIGHTS = {
  cycle: { start: CYCLE.start, end: CYCLE.end },
  spentPaise: 0,
  incomePaise: 0,
  vsLastCycleBps: null,
  buckets: [],
  saved: { plannedPaise: 0, depositedPaise: 0 },
  roll: { availablePaise: 0, usedPaise: 0, leftPaise: 0, beyondRollPaise: 0 },
  moneyType: { status: 'locked' },
  reportCard: { status: 'building_baseline', cyclesLeft: 3 },
  tilesLocked: true,
  tiles: [],
  goalTip: null,
};
const LESS_SALARY = {
  ...PARITY,
  salary: { kind: 'amount', paise: 4_500_000 },
} as QuizDraftAnswers;
const PREVIEW = {
  statementId: STATEMENT,
  bank: 'HDFC',
  period: { from: '2026-10-01', to: '2026-12-06' },
  monthsCovered: 2,
  warnings: [],
  pattern: {
    averageMonthlySpendPaise: 3_200_000,
    monthlyTotals: [],
    topCategories: [],
    usualByCategory: [],
  },
  found: { salary: { amountPaise: 5_000_000, dayOfMonth: 1 }, bills: [], closingBalance: null },
  thisCycleDebits: [],
} as Parameters<typeof keepPreview>[0];

let outbox: Outbox;
let focus: jest.SpyInstance;
type Target = { props: { testID?: string; accessibilityLabel?: string } };
/** What focus was sent to since the last look: its test ID, or its name. */
const focused = () => {
  const to = focus.mock.calls.map(([n]) => {
    const { testID, accessibilityLabel } = (n as Target).props;
    return testID ?? accessibilityLabel;
  });
  focus.mockClear();
  return to;
};
const user = () => userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
/** Twice: it closes, then focus moves. */
const settle = async () => {
  for (let i = 0; i < 2; i++) await act(async () => void jest.advanceTimersByTime(1_500));
};
const press = async (id: string | RegExp) => {
  await user().press(await screen.findByTestId(id));
  await settle();
};
const shut = (sheet: string) => async () => {
  await fireEvent(screen.getByTestId(`${sheet}-modal`), 'requestClose');
  await settle();
};

beforeEach(async () => {
  jest.useFakeTimers({ now: NOW, advanceTimers: true });
  jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
  focus = jest
    .spyOn(AccessibilityInfo, 'setAccessibilityFocus')
    .mockClear()
    .mockImplementation(() => undefined);
  await signIn();
  outbox = createMemoryOutbox({ now: () => NOW });
  resetEntriesOutboxForTests(outbox);
  resetPreviewsForTests();
  markIntroSeen();
  serve(ROUTES);
});
afterEach(async () => {
  jest.useRealTimers();
  await clearDraft();
  await signOut();
});

describe('a sheet over its screen: closing it goes back to the control', () => {
  // [path, the control, the sheet]
  it.each([
    ['/reveal', 'reveal-how', 'how-calc'],
    ['/reveal', 'reveal-start-again', 'start-again-sheet'],
    ['/reveal', 'plan-essentials', 'plan-essentials-sheet'],
    ['/reveal', 'plan-investment', 'plan-investing-sheet'],
    ['/reveal', 'ladder-name-strategist', 'ladder-sheet'],
    ['/plan', 'plan-how', 'how-calc'],
    ['/level', 'level-how', 'how-calc'],
    ['/', 'add-button', 'add-sheet'],
    ['/spends', 'add-button', 'add-sheet'],
    ['/bills', 'bill-mark-paid', 'mark-paid-sheet'],
    ['/voice?text=xyz%2050', 'item-1-category', 'category-sheet'],
    ['/you', 'you-log-out', 'you-log-out-sheet'],
    ['/you/privacy', 'privacy-consent-terms-privacy', 'privacy-required-sheet'],
    ['/you/privacy', 'privacy-statement-delete-s1', 'privacy-statement-delete-sheet'],
    ['/rewards/themes', 'rewards-theme-buy-sunset', 'rewards-theme-sheet'],
    ['/categories', 'category-map-reset', 'category-map-reset-sheet-sheet'],
  ])('%s: %s → %s', async (path, control, sheet) => {
    if (path === '/reveal') await saveDraft({ answers: PARITY, step: 5, finished: true });
    await renderRouter(APP, { initialUrl: path });
    await screen.findByTestId(control);
    await settle();
    focused();
    await press(control);
    expect(screen.getByTestId(sheet)).toBeOnTheScreen();
    expect(focused()).toEqual([]);
    await shut(sheet)();
    expect(screen.queryByTestId(sheet)).toBeNull();
    expect(focused()).toEqual([control]);
  });

  it.each([
    [`/bills/${BILL}`, 'delete-bill-sheet'],
    [`/goals/${GOAL}`, 'delete-goal-sheet'],
  ])('%s: Delete → %s', async (path, sheet) => {
    await renderRouter(APP, { initialUrl: path });
    const remove = await screen.findByRole('button', { name: 'Delete' });
    await user().press(remove);
    await settle();
    expect(screen.getByTestId(sheet)).toBeOnTheScreen();
    focused();
    await shut(sheet)();
    // It has no test ID, so by what it does: the control given focus opens the sheet again.
    expect(focus).toHaveBeenCalledTimes(1);
    const [control] = focus.mock.calls[0] as [{ props: { onClick: (e: object) => void } }];
    await act(async () => control.props.onClick({ stopPropagation: () => undefined }));
    await settle();
    expect(screen.getByTestId(sheet)).toBeOnTheScreen();
  });

  it('the salary sheet from its Save', async () => {
    await renderRouter(APP, { initialUrl: '/you/salary' });
    await user().type(await screen.findByTestId('salary-edit-salary'), '0');
    await press('salary-edit-save');
    await press('salary-edit-confirm-cancel');
    expect(focused()).toEqual(['salary-edit-save']);
  });

  it('the statement’s salary sheet from its switch', async () => {
    serve({
      ...ROUTES,
      'GET /profile/financial': ok({
        version: 1,
        answers: toEngineAnswers(LESS_SALARY)!,
        updatedAt: new Date(NOW).toISOString(),
      }),
    });
    keepPreview(PREVIEW);
    await renderRouter(APP, { initialUrl: `/statement/${STATEMENT}/review` });
    await user().press(await screen.findByRole('switch', { name: /^Salary/ }));
    await settle();
    await user().press(screen.getByRole('button', { name: 'Keep my salary' }));
    await settle();
    expect(focused()).toEqual(['review-salary']);
  });

  it('the reminder time from its row', async () => {
    serve({
      ...ROUTES,
      'GET /notification-prefs': ok({
        daily: true,
        dailyTime: '21:00',
        bills: true,
        salaryDay: true,
        checkin: true,
        goalsLevels: true,
        coinsInvites: false,
      }),
      'GET /consents': ok({ consents: [consent('reminders')] }),
    });
    await renderRouter(APP, { initialUrl: '/you/reminders' });
    await press('reminders-daily-time');
    expect(screen.getByTestId('reminders-time-sheet')).toBeOnTheScreen();
    await shut('reminders-time-sheet')();
    expect(focused()).toEqual(['reminders-daily-time']);
  });

  it('the last step of deleting an account from its code', async () => {
    serve({
      ...ROUTES,
      'POST /auth/otp/send': {
        status: 202,
        body: {
          otpRequestId: STATEMENT,
          channel: 'sms',
          expiresInSeconds: 300,
          resendAfterSeconds: 30,
        },
      },
    });
    await renderRouter(APP, { initialUrl: '/you/privacy/delete' });
    await user().type(await screen.findByTestId('delete-otp-phone'), '9876543210');
    await press('delete-otp-send-code');
    await user().type(await screen.findByTestId('delete-otp-code'), '123456');
    await press('delete-otp-submit');
    focused();
    await press('delete-final-cancel');
    expect(focused()).toEqual(['delete-otp-submit']);
  });

  it('the prompt that follows a corrected category goes back past it', async () => {
    serve({
      ...ROUTES,
      'GET /me/moments': ok({ seen: [] }),
      'GET /config': ok({
        minSupportedAppVersion: { ios: '0.0.1', android: '0.0.1' },
        flags: {},
        values: { 'consent.parser_improvement.version': '1.0' },
      }),
    });
    await renderRouter(APP, { initialUrl: '/voice?text=xyz%2050' });
    await settle();
    await press('item-1-category');
    await user().press(screen.getByRole('radio', { name: 'Fun' }));
    await settle();
    expect(screen.getByTestId('parser-prompt')).toBeOnTheScreen();
    expect(focused()).toEqual([]);
    await shut('parser-prompt')();
    expect(focused()).toEqual(['item-1-category']);
  });

  it('moving a category from its Save', async () => {
    await renderRouter(APP, { initialUrl: '/categories' });
    await press('category-map-fun');
    await press('category-map-picker-fun-daily_needs');
    await press('category-map-save');
    await press('category-map-confirm-cancel');
    expect(focused()).toEqual(['category-map-save']);
  });
});

describe('a sheet that is a route of its own', () => {
  it.each([
    ['/rewards', 'rewards-get-freeze', 'rewards-freeze-cancel'],
    ['/rewards', 'rewards-how-streaks', 'rewards-streak-close'],
    ['/rewards', 'rewards-badge-streak_7', 'rewards-badge-close'],
    ['/', 'home-streak-open', 'rewards-streak-close'],
  ])('%s: %s, closed by %s', async (path, control, close) => {
    await renderRouter(APP, { initialUrl: path });
    await press(control);
    focused();
    await press(close);
    expect(focused()).toEqual([control]);
  });

  it('the freeze sheet that replaces the streak sheet goes back past it', async () => {
    await renderRouter(APP, { initialUrl: '/rewards' });
    await press('rewards-how-streaks');
    await press('rewards-streak-get-freeze');
    await press('rewards-freeze-cancel');
    expect(focused()).toEqual(['rewards-how-streaks']);
  });
});

describe('a modal screen', () => {
  const back = async () => {
    await act(async () => router.back());
    await settle();
  };

  it.each([
    ['/spends', 'cycle-chip', '/cycles'],
    ['/spends', 'card-edit', '/balance'],
    ['/', 'home-checkin-start', '/check-in'],
  ])('%s: %s → %s', async (path, control, to) => {
    const app = await renderRouter(APP, { initialUrl: path });
    await press(control);
    expect(app.getPathname()).toBe(to);
    focused();
    await back();
    expect(focused()).toEqual([control]);
  });

  it.each([
    ['add-spend', '/entry/new'],
    ['add-many', '/voice'],
    ['add-balance', '/balance'],
  ])('through the add sheet, %s: back to Add', async (choice, to) => {
    const app = await renderRouter(APP, { initialUrl: '/spends' });
    await press('add-button');
    await press(choice);
    expect(app.getPathname()).toBe(to);
    // The screen it led to keeps focus.
    expect(focused()).toEqual([]);
    await back();
    expect(focused()).toEqual(['add-button']);
  });

  it.each([
    ['welcome-login', '/phone'],
    ['welcome-find', '/quiz'],
  ])('signed out, %s → %s', async (control, to) => {
    await signOut();
    const app = await renderRouter(APP, { initialUrl: '/welcome' });
    await press(control);
    expect(app.getPathname()).toBe(to);
    focused();
    await back();
    expect(focused()).toEqual([control]);
  });

  it('closed by its own button, which is not the control that opened it', async () => {
    await renderRouter(APP, { initialUrl: '/spends' });
    await press('cycle-chip');
    focused();
    await user().press(screen.getByRole('button', { name: 'Close' }));
    await settle();
    expect(focused()).toEqual(['cycle-chip']);
  });

  it('an entry, back to its row', async () => {
    const e = outbox.createEntry({
      type: 'expense',
      amountPaise: 25_000,
      category: 'food',
      entryDate: '2026-12-10' as never,
      source: 'manual',
    });
    await renderRouter(APP, { initialUrl: '/entries' });
    await press(`entry-${e.id}`);
    expect(screen).toHavePathname(`/entry/${e.id}`);
    focused();
    await back();
    expect(focused()).toEqual([`entry-${e.id}`]);
  });
});

describe('the full-screen flows', () => {
  const back = async () => {
    await act(async () => router.back());
    await settle();
  };
  const CLOSED = { start: '2026-11-01', end: '2026-11-30' };
  const reads = (rose = false) => ({
    ...ROUTES,
    'GET /me/moments': ok({ seen: ['invite_prompt'] }),
    'GET /cycles': ok({ cycles: [CYCLE, { ...CYCLE, ...CLOSED, status: 'closed' }] }),
    'GET /insights/summary': ok(INSIGHTS),
    'GET /insights/monthly-reads': ok({
      reads: [{ cycle: CLOSED, createdAt: '2026-12-05T18:40:00.000Z' }],
    }),
    'GET /insights/monthly-read': ok({
      cycle: CLOSED,
      soFar: false,
      updatedWithLateEntries: false,
      theme: 'classic',
      cards: [
        {
          kind: 'next_month',
          next: ASSESSMENT.next,
          levelChange: rose ? { from: 'rookie', to: ASSESSMENT.identity } : null,
        },
      ],
      createdAt: '2026-12-05T18:40:00.000Z',
    }),
  });

  it.each([
    ['its back', back],
    ['Done', () => press('monthly-read-done')],
  ])('the monthly read from Home, closed by %s', async (_, close) => {
    serve({ ...reads(), 'GET /checkins/current': ok({ checkin: null }) });
    await renderRouter(APP, { initialUrl: '/' });
    await press('home-monthly-read-open');
    expect(screen).toHavePathname('/monthly-read');
    focused();
    await close();
    expect(screen).toHavePathname('/');
    // Its card has gone from Home once it is read, so there is no control to go back to.
    expect(focused()).toEqual([]);
  });

  it('the monthly read from Insights, back to its link', async () => {
    serve(reads());
    await renderRouter(APP, { initialUrl: '/spends?view=insights' });
    await press('insights-monthly-read-open');
    expect(screen).toHavePathname('/monthly-read');
    focused();
    await back();
    expect(focused()).toEqual(['insights-monthly-read-open']);
  });

  it('a past month’s read, back to its row, then to the link to past months', async () => {
    serve(reads());
    await renderRouter(APP, { initialUrl: '/spends?view=insights' });
    await press('insights-past-months-open');
    await press('cycle-2026-11-01');
    expect(screen).toHavePathname('/monthly-read');
    focused();
    await back();
    expect(focused()).toEqual(['cycle-2026-11-01']);
    await back();
    expect(focused()).toEqual(['insights-past-months-open']);
  });

  it('P-LevelUp after the monthly read, back past both', async () => {
    serve(reads(true));
    await renderRouter(APP, { initialUrl: '/spends?view=insights' });
    await press('insights-past-months-open');
    await press('cycle-2026-11-01');
    await press('monthly-read-done');
    expect(screen).toHavePathname('/level-up');
    focused();
    await press('level-up-done');
    expect(screen).toHavePathname('/cycles');
    expect(focused()).toEqual(['cycle-2026-11-01']);
  });

  it('P-LevelUp, its invite sheet too, back to the control behind them', async () => {
    serve({ ...reads(true), 'GET /me/moments': ok({ seen: [] }) });
    await renderRouter(APP, { initialUrl: `/goals/${GOAL}` });
    await press('goal-add-money');
    // As a deposit that raises the level does.
    await act(async () => router.replace({ pathname: '/level-up', params: { from: 'rookie' } }));
    await settle();
    expect(screen).toHavePathname('/level-up');
    focused();
    await press('level-up-done');
    await press('invite-sheet-not-now');
    expect(screen).toHavePathname(`/goals/${GOAL}`);
    expect(focused()).toEqual(['goal-add-money']);
  });

  it('the reveal, back past the quiz to what started it', async () => {
    await signOut();
    await renderRouter(APP, { initialUrl: '/welcome' });
    await saveDraft({ answers: PARITY, step: 5, finished: false });
    await press('welcome-find');
    await press('quiz-next');
    expect(screen).toHavePathname('/reveal');
    focused();
    await back();
    expect(screen).toHavePathname('/welcome');
    expect(focused()).toEqual(['welcome-find']);
  });
});

it('a sheet nobody opened, and one whose way out is another screen, leave focus alone', async () => {
  await renderRouter(APP, { initialUrl: '/you/privacy' });
  await press('privacy-consent-terms-privacy');
  await press('privacy-required-confirm');
  expect(screen).toHavePathname('/you/privacy/delete');
  expect(focused()).toEqual([]);
});
