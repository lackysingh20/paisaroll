/**
 * What each screen sends to analytics, against docs/product/events.md §4: the event once, with the
 * properties it lists and nothing else. The real pipeline runs, from the member's consent to PostHog's
 * own `capture`, so the guard on names, text and amounts (events.md §3) is part of the check.
 */
import { act, fireEvent, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import { renderRouter } from 'expo-router/testing-library';
import { getPermissionsAsync, requestPermissionsAsync } from 'expo-notifications';
import { openBrowserAsync } from 'expo-web-browser';
import { AppState, Share } from 'react-native';
import { createMMKV } from 'react-native-mmkv';

import { platformFetch } from '@/core/api/platform-fetch';
import { CLIENT_EVENTS, type ClientEvent } from '@/core/telemetry';
import { SCREEN_IDS } from '@/core/telemetry/screens';

import { apiAssessmentFor } from './bridge/testing/api-assessment';
import { markPromptDue } from './home/model/prompts';
import { endEveryScreen, EVERY_SCREEN, show, startEveryScreen } from './testing/every-screen';
import { rememberExport } from './you/data/account';

jest.mock('@/core/api/platform-fetch', () => ({ platformFetch: jest.fn() }));
jest.mock('@/core/outbox/OutboxProvider', () =>
  jest
    .requireActual<typeof import('./spends/testing/memory-outbox')>(
      './spends/testing/memory-outbox',
    )
    .mockOutboxProvider(),
);
jest.mock('expo-web-browser', () => ({ openBrowserAsync: jest.fn(async () => ({})) }));
jest.mock('expo-notifications', () => ({
  AndroidImportance: { DEFAULT: 5 },
  setNotificationChannelAsync: jest.fn(async () => null),
  getPermissionsAsync: jest.fn(async () => ({ granted: true, canAskAgain: true })),
  requestPermissionsAsync: jest.fn(async () => ({ granted: true })),
}));
const mockCapture = jest.fn();
jest.mock('posthog-react-native', () => ({
  __esModule: true,
  default: class {
    capture = mockCapture;
    optOut = jest.fn();
    reset = jest.fn();
    flush = async () => undefined;
  },
}));

const USER = '0193a1b2-7c1a-7b3e-9f00-2a5b6c7d8e9f';
const KEY = process.env.EXPO_PUBLIC_POSTHOG_KEY;
beforeEach(async () => {
  process.env.EXPO_PUBLIC_POSTHOG_KEY = 'phc_test';
  mockCapture.mockClear();
  await startEveryScreen();
  // The member allowed analytics before: this phone remembers it, so the first screen counts.
  createMMKV({ id: 'paisaroll.telemetry' }).set('consent.analytics', `${USER}:granted`);
});
afterEach(async () => {
  process.env.EXPO_PUBLIC_POSTHOG_KEY = KEY;
  await endEveryScreen();
});

/** What every event carries (events.md §2); the rest is its own. */
const COMMON = [
  ...['platform', 'app_version', 'build_channel', 'os_version', 'locale', 'screen_id'],
  ...['event_version', 'client_ts'],
  ...['theme', 'online', 'plan_tier', 'has_quiz', 'identity', 'provisional', 'cycle_day'],
];
/** Each time `event` was sent, its own properties. */
const sent = (event: ClientEvent) => {
  const own: readonly string[] = CLIENT_EVENTS[event];
  return mockCapture.mock.calls
    .filter(([name]) => name === event)
    .map(([, all]: [string, object]) =>
      Object.fromEntries(
        Object.entries(all).filter(([name]) => !COMMON.includes(name) || own.includes(name)),
      ),
    );
};

const settle = () => act(async () => void jest.advanceTimersByTime(1_500));
const open = (id: string, part?: string) =>
  show(EVERY_SCREEN.find((s) => s.id === id && (part === undefined || s.part === part))!);
const press = async (testID: string | RegExp) => {
  await fireEvent.press(screen.getAllByTestId(testID)[0]!);
  await settle();
};
const type = async (testID: string, text: string) => {
  await fireEvent.changeText(screen.getByTestId(testID), text);
};
/** From here on `route` answers with this, made from what it answers now. */
function answers(route: RegExp, make: (now: never) => unknown = () => ({})) {
  const mock = platformFetch as jest.Mock;
  const before = mock.getMockImplementation()!;
  mock.mockImplementation(async (req: Request) => {
    if (!route.test(`${req.method} ${new URL(req.url).pathname}`)) return before(req);
    const now: Response = await before(req);
    const body = make((now.ok ? await now.json() : {}) as never);
    return new Response(JSON.stringify(body), {
      headers: { 'content-type': 'application/json' },
    });
  });
}

function refuses(route: RegExp, status: number, code: string) {
  const mock = platformFetch as jest.Mock;
  const before = mock.getMockImplementation()!;
  mock.mockImplementation(async (req: Request) =>
    route.test(`${req.method} ${new URL(req.url).pathname}`)
      ? new Response(JSON.stringify({ error: { code, message: 'No' } }), {
          status,
          headers: { 'content-type': 'application/json' },
        })
      : before(req),
  );
}

const WHEN_SHOWN: [ClientEvent, string, string | undefined, object][] = [
  [
    'insights_viewed',
    'P-Insights',
    undefined,
    { has_plan: true, has_money_type: true, has_grade: true },
  ],
  ['daymap_opened', 'P-DayMap', undefined, {}],
  ['money_type_viewed', 'P-MoneyType', undefined, { type_code: 'weekend_spender', so_far: true }],
  ['grade_viewed', 'P-Grade', undefined, { grade: 'b_plus' }],
  ['plan_viewed', 'P-Plan', undefined, { provisional: false, deficit: false }],
  ['level_viewed', 'P-Level', undefined, { obstacle_code: 'emergency' }],
  ['level_up_viewed', 'P-LevelUp', undefined, { from: 'grinder', to: 'strategist' }],
  ['tracker_setup_started', 'P-Setup', 'create', { salary_needed: false }],
  ['goal_suggestion_shown', 'P-GoalEdit', 'suggested', { goal_type: 'emergency_fund' }],
];

it.each(WHEN_SHOWN)('%s: once, when %s shows (%s)', async (event, id, part, properties) => {
  await open(id, part);
  await settle();
  expect(sent(event)).toEqual([properties]);
});

type Steps = () => Promise<unknown>;
const WHEN_DONE: [ClientEvent, string, string | undefined, Steps, object][] = [
  ['daymap_day_opened', 'P-DayMap', undefined, () => press('daymap-row-2026-12-05'), {}],
  [
    'goal_deleted',
    'P-GoalDetail',
    undefined,
    async () => {
      answers(/^DELETE \/goals\//);
      await press('goal-detail-delete');
      await press('delete-goal-confirm');
    },
    {},
  ],
  ['how_calculated_opened', 'P-Plan', undefined, () => press('plan-how'), { from: 'plan' }],
  [
    'bill_added',
    'P-BillEdit',
    'new',
    async () => {
      answers(/^POST \/bills$/);
      await type('bill-name', 'House rent');
      await type('bill-amount', '12000');
      await press('bill-due-day-5');
      await press('bill-save');
    },
    { category: 'bills', source: 'manual' },
  ],
  [
    'bill_marked_paid',
    'P-Bills',
    undefined,
    async () => {
      answers(/^POST \/bills\/.*\/paid$/, () => ({ bill: {} }));
      await fireEvent.press(screen.getAllByTestId('bill-mark-paid')[1]!);
      await settle();
      await press('mark-paid-confirm');
    },
    { on_time: true, created_type: 'spend' },
  ],
  [
    'goal_edited',
    'P-GoalEdit',
    'edit',
    async () => {
      answers(/^PATCH \/goals\//);
      await type('goal-target', '9000');
      await press('goal-save');
    },
    { target_lowered: true, date_changed: false },
  ],
  [
    'category_remapped',
    'P-CategoryMap',
    undefined,
    async () => {
      answers(/^PUT \/categories\/map$/, () => ({ categories: [] }));
      await press('category-map-food');
      await press('category-map-picker-food-family');
      await press('category-map-save');
    },
    { category: 'food', from_bucket: 'daily_needs', to_bucket: 'family' },
  ],
  [
    'share_card_created',
    'P-Share',
    'money type',
    async () => {
      jest
        .spyOn(Share, 'share')
        .mockResolvedValue({ action: Share.sharedAction, activityType: undefined });
      await press('share-send');
    },
    { kind: 'money_type', channel: 'system' },
  ],
  [
    'share_card_created',
    'P-Share',
    'identity',
    async () => {
      jest
        .spyOn(Share, 'share')
        .mockResolvedValue({ action: Share.sharedAction, activityType: undefined });
      await press('share-send');
    },
    { kind: 'identity', channel: 'system' },
  ],
  [
    'theme_applied',
    'P-Themes',
    undefined,
    async () => {
      answers(/^PUT \/themes\/selected$/, () => ({ themes: [] }));
      await press(/^rewards-theme-use-/);
    },
    { theme_code: expect.stringMatching(/^(classic|sunset|royal_night)$/) },
  ],
];

it.each(WHEN_DONE)('%s: once, when it is done on %s (%s)', async (event, id, part, steps, own) => {
  await open(id, part);
  expect(sent(event)).toEqual([]);
  await steps();
  await settle();
  expect(sent(event)).toEqual([own]);
});

it('an insight tile says which, not what it says', async () => {
  await open('P-Insights');
  const tile = screen.getAllByTestId(/^insights-tile-/).find((n) => n.props.onClick)!;
  await fireEvent.press(tile);
  await settle();
  expect(sent('insight_tile_tapped')).toEqual([
    { insight_code: (tile.props.testID as string).replace('insights-tile-', '') },
  ]);
});

it('a share the member closed isn’t one', async () => {
  jest
    .spyOn(Share, 'share')
    .mockResolvedValue({ action: Share.dismissedAction, activityType: undefined });
  await open('P-Share', 'money type');
  await press('share-send');
  expect(sent('share_card_created')).toEqual([]);
});

it('plan_inputs_saved: which answers changed, never what they are', async () => {
  const { toEngineAnswers } =
    jest.requireActual<typeof import('./quiz/model/answers')>('./quiz/model/answers');
  const { PARITY } =
    jest.requireActual<typeof import('./quiz/model/fixtures')>('./quiz/model/fixtures');
  // They had said "Not sure" about the emergency fund.
  answers(/^GET \/profile\/financial$/, (now: object) => ({
    ...now,
    answers: toEngineAnswers({ ...PARITY, emergencyFund: { kind: 'unknown' } }),
  }));
  await open('P-PlanInputs');
  await press('plan-inputs-step-4');
  await type('quiz-emergencyFund-box', '50000');
  await press('plan-step-done');
  answers(/^PUT \/profile\/financial$/, () => ({ assessment: apiAssessmentFor(PARITY) }));
  await press('plan-inputs-save');
  expect(sent('plan_inputs_saved')).toEqual([
    { fields_changed: ['emergency_fund'], unknowns_resolved: 1 },
  ]);
});

it('goal_tip_tapped: once, when the tip is tapped', async () => {
  answers(/^GET \/insights\/summary$/, (now: object) => ({
    ...now,
    goalTip: {
      goalId: '0193a1b2-0000-7000-8000-000000000001',
      category: 'eating_out',
      typicalPaise: 400_000,
      perMonthPaise: 200_000,
      oldDate: '2027-03-10',
      newDate: '2027-02-10',
    },
  }));
  await open('P-Insights');
  await press('insights-goal-tip');
  expect(sent('goal_tip_tapped')).toEqual([{}]);
});

it('export_downloaded: once, when Download is tapped', async () => {
  rememberExport(USER, 'e1');
  answers(/^GET \/privacy\/export\/e1$/, () => ({
    id: 'e1',
    status: 'ready',
    downloadUrl: 'https://files.example/export.zip',
    downloadExpiresAt: '2026-12-11T10:00:00+05:30',
  }));
  await renderRouter('./src/app', { initialUrl: '/you/privacy/export' });
  await press('export-download');
  expect(openBrowserAsync).toHaveBeenCalledTimes(1);
  expect(sent('export_downloaded')).toEqual([{}]);
});

/** The quiz and reveal of a signed-in member (events.md §4.2): the anonymous counters are apart. */
const QUIZ: [ClientEvent, string, () => Promise<unknown>, object][] = [
  [
    'quiz_step_completed',
    'P-Quiz1',
    () => press('quiz-next'),
    {
      step: 1,
      unknown_count: 0,
      duration_band: 'lt_30',
      age_band: '25_27',
      city: 'mumbai',
      salary_band: '50k_1l',
      extra_income_given: false,
    },
  ],
  [
    'quiz_step_completed',
    'P-Quiz3',
    () => press('quiz-next'),
    {
      step: 3,
      unknown_count: 0,
      duration_band: 'lt_30',
      self_health: 'yes',
      family_health: 'na',
      term: 'na',
      premium_given: false,
    },
  ],
  ['quiz_back_tapped', 'P-Quiz2', () => press('quiz-back'), { from_step: 2 }],
  ['quiz_skipped', 'P-Quiz2', () => press('quiz-later'), { at_step: 2 }],
  ['quiz_completed', 'P-Quiz5', () => press('quiz-next'), { unknown_count: 0 }],
  ['reveal_cta_tapped', 'P-Reveal', () => press('reveal-save'), { cta: 'done' }],
  ['reveal_cta_tapped', 'P-Reveal', () => press('reveal-share'), { cta: 'share' }],
  ['reveal_cta_tapped', 'P-Reveal', () => press('reveal-change'), { cta: 'change_numbers' }],
  [
    'reveal_cta_tapped',
    'P-Reveal',
    async () => {
      await press('reveal-start-again');
      await press('start-again-confirm');
    },
    { cta: 'start_again' },
  ],
  ['how_calculated_opened', 'P-Reveal', () => press('reveal-how'), { from: 'reveal' }],
];

it.each(QUIZ)('%s: once, when it is done on %s', async (event, id, steps, own) => {
  await open(id);
  expect(sent(event)).toEqual([]);
  await steps();
  await settle();
  expect(sent(event)).toEqual([own]);
});

it.each([true, false])(
  'reveal_viewed: once, when the identity shows, and never a score (staging skipped: %s)',
  async (skipped) => {
    await open('P-Quiz5');
    await fireEvent.press(screen.getByTestId('quiz-next'));
    if (skipped) await press('reveal-skip');
    else {
      await settle();
      await settle();
    }
    await screen.findByTestId('reveal-how');
    expect(sent('reveal_viewed')).toEqual([
      {
        identity: 'grinder',
        provisional: false,
        obstacle_code: 'emergency',
        deficit: false,
        staging_skipped: skipped,
      },
    ]);
  },
);

it('quiz_started: once, on a fresh run, and says it is a retake', async () => {
  await renderRouter('./src/app', { initialUrl: '/quiz' });
  await settle();
  await press('quiz-next');
  expect(sent('quiz_started')).toEqual([{ is_retake: true }]);
});

it('quiz_blocked_under_18: once, and nothing about the age', async () => {
  await open('P-Quiz1');
  await type('quiz-age', '16');
  await press('quiz-next');
  expect(sent('quiz_blocked_under_18')).toEqual([{}]);
  expect(sent('quiz_step_completed')).toEqual([]);
});

describe('a code sent to a signed-in member', () => {
  const askAndEnter = async () => {
    await open('P-PhoneChange');
    await type('phone-change-phone', '9876543210');
    await press('phone-change-send-code');
    await type('phone-change-code', '123456');
    await press('phone-change-submit');
  };
  const code = () =>
    answers(/^POST \/auth\/otp\/send$/, () => ({
      otpRequestId: 'r1',
      resendAfterSeconds: 30,
      expiresInSeconds: 300,
    }));

  it('otp_requested and otp_verified: once each, never the number or the code', async () => {
    code();
    answers(/^POST \/me\/phone$/);
    await askAndEnter();
    expect(sent('otp_requested')).toEqual([
      { attempt_n: 1, channel: 'sms', context: 'phone_change' },
    ]);
    expect(sent('otp_verified')).toEqual([
      { attempt_n: 1, is_new_user: false, context: 'phone_change' },
    ]);
    expect(sent('otp_failed')).toEqual([]);
  });

  it('otp_failed: each wrong try, numbered', async () => {
    code();
    refuses(/^POST \/me\/phone$/, 400, 'otp_invalid');
    await askAndEnter();
    await press('phone-change-submit');
    expect(sent('otp_failed')).toEqual([
      { reason: 'wrong', attempt_n: 1 },
      { reason: 'wrong', attempt_n: 2 },
    ]);
    expect(sent('otp_verified')).toEqual([]);
  });
});

it('system_gate_shown: once, when the app is paused', async () => {
  answers(/^GET \/config$/, (now: { flags?: object }) => ({
    ...now,
    flags: { ...now.flags, maintenanceMode: true },
  }));
  await renderRouter('./src/app', { initialUrl: '/' });
  await settle();
  expect(screen.getByTestId('system-gate')).toBeVisible();
  expect(sent('system_gate_shown')).toEqual([{ kind: 'maintenance' }]);
});

/** Screens with a P-ID of their own to report (the quiz's steps send `quiz_step_completed`). */
const REPORTED = new Set(Object.values(SCREEN_IDS));
const ROUTED = EVERY_SCREEN.filter((s) => REPORTED.has(s.id) && !s.signedOut && !s.part);
it.each(ROUTED.map((s) => [s.id]))('screen_viewed: once, for %s, opened at launch', async (id) => {
  await open(id);
  await settle();
  const views = mockCapture.mock.calls.filter(([name]) => name === 'screen_viewed');
  expect(views.map(([, p]: [string, { screen_id: string }]) => p.screen_id)).toEqual([id]);
});

it('first_spend_guided: once, for the first spend only', async () => {
  await open('P-FirstSpend');
  const spend = async (text: string) => {
    await act(async () => router.push('/entry/new?type=expense'));
    await settle();
    await type('entry-amount', text);
    await press('entry-save');
    await settle();
  };
  await spend('120');
  await spend('80');
  expect(sent('first_spend_guided')).toEqual([{ method: 'manual' }]);
});

describe('the notification prompt', () => {
  const turnOn = async () => {
    markPromptDue(USER, 'notifPrime');
    answers(/^PUT \/consents\/reminders$/);
    answers(/^GET \/me\/moments$/, () => ({ seen: [] }));
    await renderRouter('./src/app', { initialUrl: '/' });
    await settle();
    await press('home-reminders-on');
  };

  it('notification_permission_prompted and _result: once each, with the answer', async () => {
    jest
      .mocked(getPermissionsAsync)
      .mockResolvedValue({ granted: false, canAskAgain: true } as never);
    jest.mocked(requestPermissionsAsync).mockResolvedValue({ granted: false } as never);
    await turnOn();
    expect(sent('notification_permission_prompted')).toEqual([{ context: 'first_spend' }]);
    expect(sent('notification_permission_result')).toEqual([{ granted: false }]);
  });

  it('neither, when the phone shows no prompt (it was allowed before)', async () => {
    jest
      .mocked(getPermissionsAsync)
      .mockResolvedValue({ granted: true, canAskAgain: true } as never);
    jest.mocked(requestPermissionsAsync).mockResolvedValue({ granted: true } as never);
    await turnOn();
    expect(requestPermissionsAsync).toHaveBeenCalled();
    expect(sent('notification_permission_prompted')).toEqual([]);
    expect(sent('notification_permission_result')).toEqual([]);
  });
});

describe('what every event says about the member (events.md §2)', () => {
  const latest = () => mockCapture.mock.lastCall![1] as object;
  const about = {
    theme: 'light',
    online: true,
    plan_tier: 'free',
    has_quiz: true,
    identity: 'grinder',
    provisional: false,
    cycle_day: 10,
  };

  it('the theme, the plan, the connection, their level and the day of their cycle', async () => {
    await open('P-Home');
    await settle();
    await act(async () => router.push('/bills'));
    await settle();
    expect(latest()).toMatchObject(about);
  });

  it('no quiz: no level', async () => {
    refuses(/^GET \/assessment$/, 404, 'quiz_not_taken');
    await open('P-Home');
    await settle();
    await act(async () => router.push('/bills'));
    await settle();
    expect(latest()).toMatchObject({ has_quiz: false, identity: 'none', provisional: false });
  });
});

describe('app_opened', () => {
  const app = (state: 'active' | 'background' | 'inactive') =>
    act(async () =>
      jest
        .mocked(AppState.addEventListener)
        .mock.calls.forEach(([event, told]) => event === 'change' && told(state)),
    );

  it('once at launch, and again each time it comes back from the background', async () => {
    jest.mocked(AppState.addEventListener).mockClear();
    jest.spyOn(AppState, 'addEventListener').mockReturnValue({ remove: jest.fn() });
    await open('P-Bills');
    await settle();
    expect(sent('app_opened')).toEqual([{ cold_start: true }]);
    await app('inactive'); // a call, or the notification shade
    await app('active');
    expect(sent('app_opened')).toHaveLength(1);
    await app('inactive');
    await app('background');
    await app('active');
    expect(sent('app_opened')).toEqual([{ cold_start: true }, { cold_start: false }]);
  });
});
