/**
 * Motion and haptics the screens add to the shared components (motion-haptics.md §5, §7.2). Each
 * component's own motion is tested in packages/ui/test/motion.test.tsx.
 */
import { durations } from '@paisaroll/design-tokens';
import { localDate } from '@paisaroll/engine';
import { ThemeProvider, haptic } from '@paisaroll/ui';
import { act, render, screen, userEvent, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';
import { renderRouter } from 'expo-router/testing-library';
import { AccessibilityInfo, Animated, StyleSheet } from 'react-native';

import { createSecureTokenStore } from '@/core/api';
import { TransportError } from '@/core/api/errors';
import { platformFetch } from '@/core/api/platform-fetch';
import type { Outbox } from '@/core/outbox';

import { resetPlanEditForTests } from './bridge/plan-edit';
import { apiAssessmentFor } from './bridge/testing/api-assessment';
import type { Goal } from './goals/model/goals';
import { GoalProgress } from './goals/ui/GoalProgress';
import { toEngineAnswers } from './quiz/model/answers';
import { resetDraftStoreForTests } from './quiz/model/draft-store';
import { PARITY } from './quiz/model/fixtures';
import { Medallion } from './rewards/ui/Medallion';
import { resetMemoryCacheForTests } from './spends/data/remote';
import { createMemoryOutbox, resetEntriesOutboxForTests } from './spends/testing/memory-outbox';
import { resetToastForTests } from './spends/ui/Toast';

jest.mock('@/core/api/platform-fetch', () => ({ platformFetch: jest.fn() }));
jest.mock('@/core/outbox/OutboxProvider', () =>
  jest
    .requireActual<typeof import('./spends/testing/memory-outbox')>(
      './spends/testing/memory-outbox',
    )
    .mockOutboxProvider(),
);
jest.mock('@paisaroll/ui', () => ({
  ...jest.requireActual<typeof import('@paisaroll/ui')>('@paisaroll/ui'),
  haptic: jest.fn(),
}));

// The app's tsconfig has no Node types; Jest runs on Node, so these few are declared here.
declare function require(id: 'node:fs'): {
  readFileSync(path: string, encoding: 'utf8'): string;
  readdirSync(path: string, options: { recursive: true }): string[];
};
declare const __dirname: string;
const { readFileSync, readdirSync } = require('node:fs');

const APP = './src/app';
/** 10 Dec 2026, 11:30 am IST. */
const NOW = Date.UTC(2026, 11, 10, 6, 0);

const PHONE: Goal = {
  id: '0193a1b2-0000-7000-8000-000000000001',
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
};

type Reply = { status: number; body?: unknown } | 'network';
function serve(routes: Record<string, Reply | (() => Reply)>) {
  (platformFetch as jest.Mock).mockImplementation(async (req: Request) => {
    const route = routes[`${req.method} ${new URL(req.url).pathname}`];
    const reply = typeof route === 'function' ? route() : route;
    if (reply === 'network') throw new TransportError('network');
    if (!reply) return new Response(null, { status: 404 });
    return new Response(reply.body === undefined ? null : JSON.stringify(reply.body), {
      status: reply.status,
      headers: { 'content-type': 'application/json' },
    });
  });
}

const user = () => userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
const themed = (ui: React.ReactElement) => <ThemeProvider scheme="light">{ui}</ThemeProvider>;
const styleOf = (id: string) =>
  StyleSheet.flatten(screen.getByTestId(id, { includeHiddenElements: true }).props.style);

let outbox: Outbox;
let timing: jest.SpyInstance;
const ran = (toValue: number, duration: number) =>
  timing.mock.calls.filter(([, c]) => c.toValue === toValue && c.duration === duration).length;

function reduceMotion(on: boolean) {
  jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(on);
}

beforeEach(async () => {
  jest.useFakeTimers({ now: NOW, advanceTimers: true });
  timing = jest.spyOn(Animated, 'timing');
  outbox = createMemoryOutbox({ now: () => Date.now() });
  resetEntriesOutboxForTests(outbox);
  resetMemoryCacheForTests();
  resetToastForTests();
  resetDraftStoreForTests();
  (haptic as jest.Mock).mockClear();
  await createSecureTokenStore().save({
    accessToken: 'a',
    accessExpiresAt: NOW + 3_600_000,
    refreshToken: 'r',
    userId: '0193a1b2-7c1a-7b3e-9f00-2a5b6c7d8e9f',
  });
});

afterEach(async () => {
  jest.restoreAllMocks();
  jest.useRealTimers();
  await createSecureTokenStore().clear();
});

describe('Quiz step', () => {
  it.each([
    ['shifts and fades over medium', false, durations.medium],
    ['only fades, over short, under Reduce Motion', true, durations.short],
  ])('Next %s', async (_, reduced, duration) => {
    reduceMotion(reduced);
    serve({});
    await renderRouter(APP, { initialUrl: '/quiz' });
    await user().type(await screen.findByTestId('quiz-age'), '25');
    await user().press(screen.getByText('Mumbai'));
    await user().type(screen.getByTestId('quiz-salary-box'), '125000');
    timing.mockClear();
    await user().press(screen.getByTestId('quiz-next'));
    expect(await screen.findByTestId('quiz-step-2')).toBeOnTheScreen();
    expect(ran(1, duration)).toBeGreaterThan(0);
    expect(styleOf('quiz-content')).toMatchObject({ opacity: 1, transform: [{ translateX: 0 }] });
  });
});

describe('Skeleton to content', () => {
  const ROUTES = [
    '/bills',
    '/bills/0193a1b2-0000-7000-8000-000000000001',
    '/goals',
    '/goals/0193a1b2-0000-7000-8000-000000000001',
    '/goals/0193a1b2-0000-7000-8000-000000000001/edit',
    '/goals/0193a1b2-0000-7000-8000-000000000001/deposit',
    '/spends',
    '/cycles',
    '/entries?cycle=2026-11-01',
    '/setup',
    '/you/salary',
    '/plan',
    '/plan/inputs',
    '/level',
    '/check-in',
    '/monthly-read',
    '/insights/bucket/lifestyle',
    '/insights/daymap',
    '/insights/grade',
    '/insights/money-type',
    '/insights/money-type/reveal',
    '/share/money-type',
    '/categories',
    '/rewards',
    '/rewards/history',
    '/rewards/themes',
    '/you',
    '/you/profile',
    '/you/privacy',
    '/invite',
  ];
  const failing = async () =>
    new Response(JSON.stringify({ error: { code: 'internal_error', message: '' } }), {
      status: 500,
      headers: { 'content-type': 'application/json' },
    });
  // The other tabs keep theirs: they load when they are opened.
  const skeletons = () => screen.queryAllByTestId('skeleton-block');

  it.each(ROUTES)('%s: what replaces the skeleton fades in over short', async (initialUrl) => {
    reduceMotion(false);
    let answer = () => {};
    const held = new Promise<void>((go) => (answer = go));
    (platformFetch as jest.Mock).mockImplementation(() => held.then(failing));
    await renderRouter(APP, { initialUrl });
    await waitFor(() => expect(skeletons().length).toBeGreaterThan(0));
    const before = skeletons().length;
    timing.mockClear();
    await act(async () => answer());
    await waitFor(() => expect(skeletons().length).toBeLessThan(before));
    expect(ran(1, durations.short)).toBeGreaterThan(0);
  });

  it('every skeleton in the app is given to Loaded', () => {
    const files = readdirSync(__dirname, { recursive: true }).filter(
      (f) => f.endsWith('.tsx') && !f.endsWith('.test.tsx'),
    );
    const count = (text: string, what: RegExp) => text.match(what)?.length ?? 0;
    const bare = files.filter((f) => {
      const text = readFileSync(`${__dirname}/${f}`, 'utf8');
      return count(text, /<SkeletonBlock\b/g) !== count(text, /\bskeleton=\{/g);
    });
    expect(bare).toEqual([]);
  });
});

describe('Badge earned', () => {
  it.each([
    ['scales from 0.8 and fades in over medium', false, durations.medium],
    ['fades over short under Reduce Motion', true, durations.short],
  ])('the medallion %s', async (_, reduced, duration) => {
    reduceMotion(reduced);
    const view = await render(themed(<Medallion earned={false} />));
    expect(timing).not.toHaveBeenCalled();
    timing.mockImplementation(() => ({ start: jest.fn(), stop: jest.fn() }));
    await view.rerender(themed(<Medallion earned />));
    expect(ran(1, duration)).toBe(1);
    expect(styleOf('medallion')).toMatchObject({
      opacity: 0,
      transform: [{ scale: reduced ? 1 : 0.8 }],
    });
  });

  it('shows a Toast once and no haptic, only for a badge earned since the last look', async () => {
    reduceMotion(false);
    let earnedAt: string | null = null;
    serve({
      'GET /coins': { status: 200, body: { balance: 120, nextExpiry: null, tasks: [] } },
      'GET /streak': {
        status: 200,
        body: { current: 6, best: 6, freezesHeld: 1, todayLogged: true, lastLoggedDay: null },
      },
      'GET /badges': () => ({
        status: 200,
        body: {
          badges: [
            { badge: 'streak_7', earnedAt: '2026-11-12T06:00:00Z' },
            { badge: 'saver_10k', earnedAt },
          ],
        },
      }),
    });
    await renderRouter(APP, { initialUrl: '/rewards' });
    await screen.findByTestId('rewards-badge-saver_10k');
    expect(screen.queryByText(/^New badge/)).toBeNull();
    earnedAt = '2026-12-10T06:00:00Z';
    await user().press(screen.getByTestId('rewards-how-streaks'));
    await user().press(await screen.findByTestId('rewards-streak-close'));
    expect(await screen.findByText('New badge: ₹10K Saver')).toBeOnTheScreen();
    expect(haptic).not.toHaveBeenCalled();
  });
});

describe('Goal bar after a deposit', () => {
  it('grows from the old value to the new one over medium', async () => {
    reduceMotion(false);
    const bar = (savedPaise: number) =>
      themed(
        <GoalProgress
          goal={{ ...PHONE, savedPaise }}
          savedOf={{ text: 'x', a11y: 'x' }}
          testID="g"
        />,
      );
    const view = await render(bar(600_000));
    expect(ran(60, durations.medium)).toBe(0);
    await view.rerender(bar(900_000));
    expect(ran(60, durations.medium)).toBe(1);
  });
});

describe('Entry rows', () => {
  const add = (type: 'expense' | 'income') =>
    outbox.createEntry({
      ...(type === 'expense' ? { type, category: 'food' } : { type, incomeKind: 'other' }),
      amountPaise: 5_000,
      entryDate: localDate('2026-12-10'),
      source: 'manual',
    });

  it('a saved one expands in, a deleted one collapses; opening and filtering animate none', async () => {
    reduceMotion(false);
    serve({});
    add('expense');
    await renderRouter(APP, { initialUrl: '/entries' });
    await screen.findByText('Food');
    expect(ran(1, durations.short)).toBe(0);
    let saved!: ReturnType<typeof add>;
    await act(async () => void (saved = add('income')));
    expect(ran(1, durations.short)).toBe(1);
    timing.mockClear();
    await act(async () => outbox.deleteEntry(saved.id));
    expect(ran(0, durations.short)).toBe(1);
    timing.mockClear();
    await user().press(screen.getByRole('radio', { name: 'Income' }));
    await user().press(screen.getByRole('radio', { name: 'All' }));
    expect(await screen.findByText('Food')).toBeOnTheScreen();
    expect(ran(1, durations.short) + ran(0, durations.short)).toBe(0);
  });
});

describe('Error haptic: once per failed submit', () => {
  it('saving the category map offline', async () => {
    serve({
      'GET /categories/map': {
        status: 200,
        body: {
          categories: [{ category: 'food', bucket: 'daily_needs', isDefault: true }],
          effectiveFrom: '2026-12-01',
        },
      },
      'PUT /categories/map': 'network',
    });
    await renderRouter(APP, { initialUrl: '/categories' });
    await user().press(await screen.findByTestId('category-map-food'));
    await user().press(screen.getByTestId('category-map-picker-food-home_bills'));
    (haptic as jest.Mock).mockClear();
    await user().press(screen.getByTestId('category-map-save'));
    await waitFor(() => expect(haptic).toHaveBeenCalledWith('error'));
    expect(haptic).toHaveBeenCalledTimes(1);
  });

  it('saving the plan answers offline', async () => {
    resetPlanEditForTests();
    serve({
      'GET /profile/financial': {
        status: 200,
        body: {
          version: 3,
          answers: toEngineAnswers(PARITY),
          updatedAt: new Date(NOW).toISOString(),
        },
      },
      'GET /assessment': { status: 200, body: apiAssessmentFor(PARITY) },
      'PUT /profile/financial': 'network',
    });
    await renderRouter(APP, { initialUrl: '/plan/inputs' });
    await user().press(await screen.findByTestId('plan-inputs-step-4'));
    const box = await screen.findByTestId('quiz-emergencyFund-box');
    await user().clear(box);
    await user().type(box, '50000');
    await user().press(screen.getByTestId('plan-step-done'));
    (haptic as jest.Mock).mockClear();
    await user().press(await screen.findByTestId('plan-inputs-save'));
    await screen.findByTestId('plan-inputs-error');
    expect((haptic as jest.Mock).mock.calls).toEqual([['error']]);
  });

  it('deleting a goal offline', async () => {
    serve({
      'GET /goals': { status: 200, body: { goals: [PHONE] } },
      [`GET /goals/${PHONE.id}/deposits`]: { status: 200, body: { deposits: [] } },
      [`DELETE /goals/${PHONE.id}`]: 'network',
    });
    await renderRouter(APP, { initialUrl: `/goals/${PHONE.id}` });
    await user().press(await screen.findByRole('button', { name: 'Delete' }));
    await user().press(await screen.findByTestId('delete-goal-confirm'));
    await waitFor(() => expect(haptic).toHaveBeenCalledWith('error'));
    expect(haptic).toHaveBeenCalledTimes(1);
  });
});

describe('Leaving a sheet', () => {
  it('navigates only once the sheet has gone', async () => {
    reduceMotion(false);
    serve({
      'GET /coins': { status: 200, body: { balance: 120, nextExpiry: null, tasks: [] } },
      'GET /streak': {
        status: 200,
        body: { current: 6, best: 6, freezesHeld: 1, todayLogged: true, lastLoggedDay: null },
      },
      'GET /badges': { status: 200, body: { badges: [] } },
    });
    await renderRouter(APP, { initialUrl: '/rewards' });
    await user().press(await screen.findByTestId('rewards-how-streaks'));
    await screen.findByTestId('rewards-streak-sheet');
    const back = jest.spyOn(router, 'back').mockImplementation(() => undefined);
    let finish: ((r: { finished: boolean }) => void) | undefined;
    timing.mockImplementation((_, c) => ({
      start: (cb: typeof finish) => {
        if (c.toValue === 0) finish = cb;
      },
      stop: jest.fn(),
    }));
    await user().press(screen.getByTestId('rewards-streak-close'));
    expect(back).not.toHaveBeenCalled();
    await act(async () => finish?.({ finished: true }));
    expect(back).toHaveBeenCalledTimes(1);
  });
});
