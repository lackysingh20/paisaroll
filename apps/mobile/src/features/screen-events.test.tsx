/**
 * What each screen sends to analytics, against docs/product/events.md §4: the event once, with the
 * properties it lists and nothing else. The real pipeline runs, from the member's consent to PostHog's
 * own `capture`, so the guard on names, text and amounts (events.md §3) is part of the check.
 */
import { act, fireEvent, screen } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';
import { openBrowserAsync } from 'expo-web-browser';
import { Share } from 'react-native';
import { createMMKV } from 'react-native-mmkv';

import { platformFetch } from '@/core/api/platform-fetch';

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
];
/** Each time `event` was sent, its own properties. */
const sent = (event: string) =>
  mockCapture.mock.calls
    .filter(([name]) => name === event)
    .map(([, all]: [string, object]) =>
      Object.fromEntries(Object.entries(all).filter(([name]) => !COMMON.includes(name))),
    );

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

const WHEN_SHOWN: [string, string, string | undefined, object][] = [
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
const WHEN_DONE: [string, string, string | undefined, Steps, object][] = [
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
