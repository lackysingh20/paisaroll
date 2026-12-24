/** The accessibility pass (gate G3) for sign-in, the quiz, the reveal, P-Level, P-Plan and P-Home. */
import { ThemeProvider } from '@paisaroll/ui';
import { act, fireEvent, render, screen, userEvent } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';
import { AccessibilityInfo, Platform, StyleSheet, TextInput } from 'react-native';

import { auditA11y, canScrollTo, readingOrder, turnOnItsSide } from '@/core/testing/a11y-audit';
import { NARROW, squeeze, whatDoesntFit } from '@/core/testing/narrow';
import { apiAssessmentFor } from '@/features/bridge/testing/api-assessment';
import { MilestoneSheet } from '@/features/goals/ui/MilestoneSheet';
import { markIntroSeen } from '@/features/intro/model/introSeen';
import { toEngineAnswers } from '@/features/quiz/model/answers';
import { clearDraft, saveDraft } from '@/features/quiz/model/draft-store';
import { PARITY } from '@/features/quiz/model/fixtures';
import {
  createMemoryOutbox,
  resetEntriesOutboxForTests,
} from '@/features/spends/testing/memory-outbox';

import { homeRoutes, NOW, serve, signIn, signOut, type Reply } from './testing/signed-in-home';
import { AnalyticsSheet } from './ui/AnalyticsSheet';
import { RemindersSheet } from './ui/RemindersSheet';

jest.mock('@/core/api/platform-fetch', () => ({ platformFetch: jest.fn() }));
jest.mock('@/core/outbox/OutboxProvider', () =>
  jest
    .requireActual<typeof import('@/features/spends/testing/memory-outbox')>(
      '@/features/spends/testing/memory-outbox',
    )
    .mockOutboxProvider(),
);

const APP = './src/app';
const noop = () => undefined;
const user = () => userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
const ASSESSMENT = apiAssessmentFor(PARITY);
const PROFILE = {
  version: 1,
  answers: toEngineAnswers(PARITY)!,
  updatedAt: new Date(NOW).toISOString(),
};
const PLAN = {
  cycle: { start: '2026-12-01', end: '2026-12-31' },
  status: 'open',
  provisional: false,
  assessmentId: ASSESSMENT.id,
  planned: ASSESSMENT.plan,
  roll: {
    openingPaise: 100_000,
    contributionPaise: 250_000,
    spentPaise: 50_000,
    closingPaise: null,
    excessPaise: 0,
  },
  emergency: { openingPaise: 0, contributionPaise: 750_000 },
};
const ROUTES = (over: Record<string, Reply> = {}) =>
  homeRoutes({
    'GET /assessment': { status: 200, body: ASSESSMENT },
    'GET /plan/current': { status: 200, body: PLAN },
    'GET /profile/financial': { status: 200, body: PROFILE },
    'GET /tracker/profile': {
      status: 200,
      body: { salaryDay: 1, nextSalaryDay: null, trackingSince: '2026-12-01' },
    },
    ...over,
  });

const flat = (id: string) => StyleSheet.flatten(screen.getByTestId(id).props.style);
/** The announcements VoiceOver gets. */
const spyOnVoiceOver = () => {
  Platform.OS = 'ios';
  return jest
    .spyOn(AccessibilityInfo, 'announceForAccessibilityWithOptions')
    .mockClear()
    .mockImplementation(() => undefined);
};
const os = Platform.OS;

beforeEach(async () => {
  jest.useFakeTimers({ now: NOW, advanceTimers: true });
  await signIn();
  resetEntriesOutboxForTests(createMemoryOutbox({ now: () => NOW }));
  markIntroSeen();
});
afterEach(async () => {
  Platform.OS = os;
  jest.useRealTimers();
  await clearDraft();
  await signOut();
});

describe('every control named and big enough, amounts and dates in words, nothing cut', () => {
  it.each([
    ['/', 'home-greeting'],
    ['/setup', 'setup-save'],
    ['/you/salary', 'salary-edit-salary'],
    ['/level', 'level-identity'],
    ['/level-up?from=grinder', 'level-up'],
    ['/plan', 'plan-roll-card'],
    ['/plan/inputs', 'plan-inputs-save'],
    ['/plan/inputs/2', 'plan-step-2'],
    ['/quiz?step=1', 'quiz-step-1'],
    ['/quiz?step=2', 'quiz-step-2'],
    ['/quiz?step=3', 'quiz-step-3'],
    ['/quiz?step=4', 'quiz-step-4'],
    ['/quiz?step=5', 'quiz-step-5'],
    ['/reveal', 'reveal'],
    ['/phone', 'phone-input'],
    ['/profile', 'name-input'],
    ['/consents', 'consents-submit'],
    ['/intro', 'intro'],
    ['/welcome', 'welcome'],
  ])('%s', async (path, id) => {
    const rose = apiAssessmentFor(
      { ...PARITY, emergencyFund: { kind: 'amount', paise: 5_000_000 } },
      { previousIdentity: 'grinder', trigger: 'plan_inputs_saved' },
    );
    serve(
      ROUTES(
        path.startsWith('/level-up') ? { 'GET /assessment': { status: 200, body: rose } } : {},
      ),
    );
    if (/quiz|reveal/.test(path)) await saveDraft({ answers: PARITY, step: 5, finished: true });
    if (/phone|consents|intro|welcome/.test(path)) await signOut();
    await renderRouter(APP, {
      initialUrl: path.startsWith('/plan/inputs/') ? '/plan/inputs' : path,
    });
    if (path.startsWith('/plan/inputs/')) {
      await user().press(await screen.findByTestId('plan-inputs-step-2'));
    }
    await screen.findByTestId(id);
    await act(async () => void jest.advanceTimersByTime(4_000));
    expect(auditA11y()).toEqual([]);
  });
});

describe('the sheets over them', () => {
  it('P-HowCalc', async () => {
    serve(ROUTES());
    await saveDraft({ answers: PARITY, step: 5, finished: true });
    await renderRouter(APP, { initialUrl: '/reveal' });
    await user().press(await screen.findByTestId('reveal-how'));
    await act(async () => void jest.advanceTimersByTime(1_000));
    expect(screen.getByTestId('how-calc')).toBeOnTheScreen();
    expect(auditA11y()).toEqual([]);
  });

  it('P-AddSheet', async () => {
    serve(ROUTES());
    await renderRouter(APP, { initialUrl: '/' });
    await user().press(await screen.findByTestId('add-button'));
    await act(async () => void jest.advanceTimersByTime(1_000));
    expect(screen.getByTestId('add-sheet')).toBeOnTheScreen();
    expect(auditA11y()).toEqual([]);
  });

  it.each([
    [
      'home-analytics-sheet',
      <AnalyticsSheet key="a" visible busy={false} onAllow={noop} onNotNow={noop} />,
    ],
    [
      'home-reminders-sheet',
      <RemindersSheet key="r" visible busy={false} onTurnOn={noop} onNotNow={noop} />,
    ],
    [
      'milestone-sheet',
      <MilestoneSheet
        key="m"
        saved={{ milestone: 50, coins: 20, name: 'Phone' }}
        onClosed={noop}
      />,
    ],
  ])('%s', async (id, sheet) => {
    await render(<ThemeProvider>{sheet}</ThemeProvider>);
    await act(async () => void jest.advanceTimersByTime(1_000));
    expect(screen.getByTestId(id)).toBeOnTheScreen();
    expect(auditA11y()).toEqual([]);
  });
});

describe('sign-in', () => {
  it('the code countdown is read as seconds, and never announced as it runs (§4, §12)', async () => {
    await signOut();
    serve({
      'POST /auth/otp/send': {
        status: 202,
        body: {
          otpRequestId: '0193a1b2-7c1a-7b3e-9f00-2a5b6c7d8e9f',
          channel: 'sms',
          expiresInSeconds: 300,
          resendAfterSeconds: 30,
        },
      },
    });
    await renderRouter(APP, { initialUrl: '/phone' });
    await user().type(screen.getByTestId('phone-input'), '9876543210');
    await user().press(screen.getByTestId('phone-submit'));
    const line = await screen.findByText(/Resend in 0:\d\d/);
    expect(line).toHaveProp(
      'accessibilityLabel',
      expect.stringMatching(/^Didn't get it\? Resend in \d+ seconds$/),
    );
    expect(line).toHaveProp('accessibilityLiveRegion', 'none');
  });

  it('a failed submit moves focus to the first field in error (§3.4)', async () => {
    serve({});
    const focus = jest.spyOn(TextInput.prototype ?? {}, 'focus' as never).mockClear();
    await renderRouter(APP, { initialUrl: '/profile' });
    await user().press(await screen.findByTestId('profile-submit'));
    expect(focus).toHaveBeenCalledTimes(1);
    focus.mockRestore();
  });

  it('a save that fails is announced and has an icon', async () => {
    const say = spyOnVoiceOver();
    serve({ 'PATCH /me': 'network' });
    await renderRouter(APP, { initialUrl: '/profile' });
    await user().type(await screen.findByTestId('name-input'), 'Asha');
    await user().press(screen.getByTestId('profile-submit'));
    await screen.findByTestId('profile-error');
    expect(say).toHaveBeenLastCalledWith(
      screen.getByTestId('profile-error').props.children as string,
      { queue: true },
    );
    expect(screen.getByTestId('profile-error-icon', { includeHiddenElements: true })).toBeTruthy();
  });
});

describe('P-Setup and the salary editor', () => {
  it.each([
    ['/setup', 'setup'],
    ['/you/salary', 'salary-edit'],
  ])(
    '%s: Change says what it changes and whether the days are open; the row wraps',
    async (path, id) => {
      serve(ROUTES());
      await renderRouter(APP, { initialUrl: path });
      const change = await screen.findByTestId(`${id}-day-change`);
      expect(change).toHaveAccessibleName('Change salary date');
      expect(change).toBeCollapsed();
      await user().press(change);
      expect(screen.getByTestId(`${id}-day-change`)).toBeExpanded();
      expect(flat(`${id}-day-row`)).toMatchObject({ flexWrap: 'wrap' });
    },
  );

  it('can’t load: announced on iOS too', async () => {
    const say = spyOnVoiceOver();
    serve(ROUTES({ 'GET /profile/financial': 'network' }));
    await renderRouter(APP, { initialUrl: '/setup' });
    await screen.findByText("We couldn't load your details. Please try again.");
    expect(say).toHaveBeenCalledWith("We couldn't load your details. Please try again.", {
      queue: true,
    });
  });
});

describe('the quiz', () => {
  it('the spent and left line is told to VoiceOver once typing stops, not on opening (§3.3)', async () => {
    const say = spyOnVoiceOver();
    await saveDraft({ answers: PARITY, step: 2, finished: false });
    await renderRouter(APP, { initialUrl: '/quiz' });
    await screen.findByTestId('quiz-spend-summary');
    await act(async () => void jest.advanceTimersByTime(3_000));
    const line = () => screen.getByTestId('quiz-spend-summary').props.accessibilityLabel as string;
    const said = () => say.mock.calls.map(([message]) => message);
    expect(said()).not.toContain(line());
    say.mockClear();
    const box = screen.getByTestId('quiz-dailyNeeds-box');
    await fireEvent.changeText(box, '9');
    await fireEvent.changeText(box, '9000');
    expect(say).not.toHaveBeenCalled();
    await act(async () => void jest.advanceTimersByTime(1_500));
    expect(say).toHaveBeenCalledTimes(1);
    expect(said()).toEqual([line()]);
  });
});

describe('P-Plan', () => {
  it('the cycle is read as "1 to 31 December" (§4)', async () => {
    serve(ROUTES());
    await renderRouter(APP, { initialUrl: '/plan' });
    expect(await screen.findByTestId('plan-cycle')).toHaveAccessibleName(
      'This cycle: 1 to 31 December',
    );
  });
});

describe('on its side, at 200% text (1.3.4)', () => {
  let turnBack: () => void;
  beforeEach(() => {
    turnBack = turnOnItsSide();
  });
  afterEach(() => turnBack());

  it.each([
    ['/', 'home-greeting'],
    ['/level', 'level-identity'],
    ['/plan', 'plan-roll-card'],
    ['/setup', 'setup-save'],
    ['/quiz?step=2', 'quiz-next'],
    ['/reveal', 'dis-1'],
    ['/phone', 'phone-input'],
    ['/consents', 'consents-submit'],
    ['/intro', 'intro-next'],
    ['/welcome', 'welcome-later'],
  ])('%s scrolls to its last control', async (path, id) => {
    serve(ROUTES());
    if (/quiz|reveal/.test(path)) await saveDraft({ answers: PARITY, step: 5, finished: true });
    if (/phone|consents|intro|welcome/.test(path)) await signOut();
    await renderRouter(APP, { initialUrl: path });
    await screen.findByTestId(id);
    expect(canScrollTo(id)).toBe(true);
    expect(auditA11y()).toEqual([]);
  });
});

describe('reading order (§6)', () => {
  it.each([
    [
      '/',
      [
        'home-greeting',
        'home-coins-open',
        'home-streak-open',
        'card-balance',
        'add-bar-input',
        'add-button',
        'home-bridge-open',
      ],
    ],
    [
      '/quiz?step=2',
      [
        'quiz-back',
        'quiz-later',
        'quiz-homeBills-box',
        'quiz-homeBills-slider',
        'quiz-lifestyle-box',
        'quiz-spend-summary',
        'quiz-next',
      ],
    ],
    [
      '/reveal',
      [
        'reveal-identity',
        'reveal-ladder',
        'reveal-reason',
        'plan-essentials',
        'reveal-missing',
        'reveal-step-1',

        'reveal-milestone',
        'reveal-save',
        'reveal-change',
        'reveal-how',
        'dis-1',
      ],
    ],
    [
      '/consents',
      [
        'consents-age',
        'consents-terms',
        'consents-updates',
        'consents-marketing',
        'consents-submit',
      ],
    ],
  ])('%s', async (path, order) => {
    serve(ROUTES());
    if (/quiz|reveal/.test(path)) await saveDraft({ answers: PARITY, step: 5, finished: true });
    if (path === '/consents') await signOut();
    await renderRouter(APP, { initialUrl: path });
    await screen.findByTestId(order.at(-1)!);
    expect(readingOrder(order)).toEqual(order);
  });
});

// A screen reader meets the reason before the disabled button (§6; conflict-log 107, M19).
it('P-Consent says what is missing before Continue', async () => {
  serve(ROUTES());
  await signOut();
  await renderRouter(APP, { initialUrl: '/consents' });
  const order = ['consents-marketing', 'consents-hint', 'consents-submit'];
  await screen.findByTestId('consents-submit');
  expect(readingOrder(order)).toEqual(order);
});

it('a focus ring shows on Home’s pills for a keyboard or switch (2.4.7)', async () => {
  serve(ROUTES());
  await renderRouter(APP, { initialUrl: '/' });
  const pill = await screen.findByTestId('home-coins-open');
  await fireEvent(pill, 'focus');
  expect(flat('home-coins-open')).toMatchObject({ outlineWidth: 2 });
  await fireEvent(pill, 'blur');
  expect(flat('home-coins-open').outlineWidth).toBeUndefined();
});

describe.each(NARROW)('on %s, nothing runs off the screen (1.4.10)', (_, size) => {
  let putBack: () => void;
  beforeEach(() => {
    putBack = squeeze(size);
  });
  afterEach(() => putBack());

  it.each([
    ['/', 'home-greeting'],
    ['/setup', 'setup-save'],
    ['/you/salary', 'salary-edit-salary'],
    ['/level', 'level-identity'],
    ['/plan', 'plan-roll-card'],
    ['/plan/inputs', 'plan-inputs-save'],
    ['/quiz?step=1', 'quiz-step-1'],
    ['/quiz?step=2', 'quiz-step-2'],
    ['/quiz?step=3', 'quiz-step-3'],
    ['/quiz?step=4', 'quiz-step-4'],
    ['/quiz?step=5', 'quiz-step-5'],
    ['/reveal', 'reveal'],
    ['/phone', 'phone-input'],
    ['/profile', 'name-input'],
    ['/consents', 'consents-submit'],
    ['/intro', 'intro-next'],
    ['/welcome', 'welcome-later'],
  ])('%s', async (path, id) => {
    serve(ROUTES());
    if (/quiz|reveal/.test(path)) await saveDraft({ answers: PARITY, step: 5, finished: true });
    if (/phone|consents|intro|welcome/.test(path)) await signOut();
    await renderRouter(APP, { initialUrl: path });
    await screen.findByTestId(id);
    expect(whatDoesntFit()).toEqual([]);
  });

  it.each([
    ['/reveal', 'reveal-how', 'how-calc'],
    ['/', 'add-button', 'add-sheet'],
  ])('%s: the sheet from %s', async (path, opener, sheet) => {
    serve(ROUTES());
    if (path === '/reveal') await saveDraft({ answers: PARITY, step: 5, finished: true });
    await renderRouter(APP, { initialUrl: path });
    await user().press(await screen.findByTestId(opener));
    expect(await screen.findByTestId(sheet)).toBeOnTheScreen();
    expect(whatDoesntFit()).toEqual([]);
  });
});
