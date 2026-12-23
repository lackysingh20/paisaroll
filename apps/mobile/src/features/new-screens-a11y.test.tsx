/**
 * The accessibility pass (gate G3) for what batch 9 added after the first audit (lane B): the
 * Provisional chip and its suggestion, P-Share's identity card, P-Phone's titles and offline state,
 * the Set up card, the statement salary sheet, "Add your spends by hand", the EMI prompt, "Needs
 * internet", the emergency fund's target, Goal Achiever, and P-LevelUp after a deposit. Each at 200%
 * text: jest's window has a font scale of 2.
 */
import { act, screen, userEvent, waitFor, within } from '@testing-library/react-native';
import { getDocumentAsync } from 'expo-document-picker';
import * as Network from 'expo-network';
import { renderRouter } from 'expo-router/testing-library';
import { AccessibilityInfo, Dimensions, Platform } from 'react-native';

import { ApiError } from '@/core/api';
import { auditA11y, canScrollTo, readingOrder, turnOnItsSide } from '@/core/testing/a11y-audit';

import { apiAssessmentFor } from './bridge/testing/api-assessment';
import type { Goal } from './goals/model/goals';
import { homeRoutes, NOW, serve, signIn, signOut, type Reply } from './home/testing/signed-in-home';
import { markIntroSeen } from './intro/model/introSeen';
import { toEngineAnswers, type QuizDraftAnswers } from './quiz/model/answers';
import { clearDraft, saveDraft } from './quiz/model/draft-store';
import { PARITY } from './quiz/model/fixtures';
import { createMemoryOutbox, resetEntriesOutboxForTests } from './spends/testing/memory-outbox';
import { keepPreview, resetPreviewsForTests } from './statements/data/preview';
import { uploadStatement } from './statements/data/upload';

jest.mock('@/core/api/platform-fetch', () => ({ platformFetch: jest.fn() }));
jest.mock('@/core/outbox/OutboxProvider', () =>
  jest
    .requireActual<typeof import('./spends/testing/memory-outbox')>(
      './spends/testing/memory-outbox',
    )
    .mockOutboxProvider(),
);
jest.mock('expo-document-picker', () => ({ getDocumentAsync: jest.fn() }));
jest.mock('./statements/data/upload', () => ({ uploadStatement: jest.fn() }));

const APP = './src/app';
const STATEMENT = '0193a1b2-0000-7000-8000-0000000000aa';
const EF_ID = '0193a1b2-0000-7000-8000-0000000000ef';
const ok = (body: unknown): Reply => ({ status: 200, body });
const missing = (code: string): Reply => ({
  status: 404,
  body: { error: { code, message: '', requestId: 'r' } },
});

/** Parity's answers with one Not sure, so the result is provisional; the emergency fund is known. */
const UNSURE: QuizDraftAnswers = { ...PARITY, monthlyInvestments: { kind: 'unknown' } };
const PROVISIONAL = apiAssessmentFor(UNSURE);
const financial = (answers: QuizDraftAnswers): Reply =>
  ok({
    version: 1,
    answers: toEngineAnswers(answers)!,
    updatedAt: new Date(NOW).toISOString(),
  });
const PLAN = {
  cycle: { start: '2026-12-01', end: '2026-12-31' },
  status: 'open',
  provisional: true,
  assessmentId: PROVISIONAL.id,
  planned: PROVISIONAL.plan,
  roll: {
    openingPaise: 0,
    contributionPaise: 250_000,
    spentPaise: 0,
    closingPaise: null,
    excessPaise: 0,
  },
  emergency: { openingPaise: 0, contributionPaise: 750_000 },
};
const DONE: Goal = {
  id: '0193a1b2-0000-7000-8000-000000000003',
  kind: 'custom',
  tile: 'trip',
  name: 'Goa trip',
  targetPaise: 1_500_000,
  savedPaise: 1_500_000,
  openingPaise: 0,
  targetDate: null,
  etaMonths: null,
  monthlyTargetPaise: 0,
  dailyTargetPaise: 0,
  milestonesReached: [25, 50, 75, 100],
  status: 'achieved',
  createdAt: '2026-11-01T10:00:00+05:30',
  achievedAt: '2026-12-01T10:00:00+05:30',
};
const EF: Goal = {
  ...DONE,
  id: EF_ID,
  kind: 'emergency',
  tile: 'emergency_fund',
  name: 'Emergency fund',
  targetPaise: 5_000_000,
  savedPaise: 4_800_000,
  milestonesReached: [25, 50, 75],
  status: 'active',
  achievedAt: null,
};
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
  found: {
    salary: { amountPaise: 5_000_000, dayOfMonth: 1 },
    bills: [],
    closingBalance: { amountPaise: 2_100_000, on: '2026-12-06' },
  },
  thisCycleDebits: [],
} as Parameters<typeof keepPreview>[0];

const ROUTES = (over: Record<string, Reply> = {}) =>
  homeRoutes({
    'GET /config': ok({
      configVersion: 1,
      flags: { plusEnabled: false, partnerProductsEnabled: false },
      minSupportedAppVersion: { android: '0.0.0', ios: '0.0.0' },
      values: { 'consent.statement_processing.version': '2026-12' },
    }),
    'GET /assessment': ok(PROVISIONAL),
    'GET /plan/current': ok(PLAN),
    'GET /profile/financial': financial(UNSURE),
    ...over,
  });

const user = () => userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
const open = (initialUrl: string) => renderRouter(APP, { initialUrl });
const settle = () => act(async () => void jest.advanceTimersByTime(4_000));

/** Pinned by existing tests, as in the areas' own a11y tests (accessibility-audit.md §5). */
const PINNED = [
  /^month: Salary cycle 1–31 Dec\. Change cycle$/,
  /^money: (Salary ₹50,000, paid on day 1|Today’s balance ₹21,000)$/,
];
const findings = () => auditA11y().filter((f) => !PINNED.some((p) => p.test(f)));

const os = Platform.OS;
let said: jest.SpyInstance;
/** What VoiceOver was told. */
const heard = () => said.mock.calls.map(([words]) => String(words));

const offline = { isConnected: false, isInternetReachable: false };
const online = { isConnected: true, isInternetReachable: true };
const startOffline = () =>
  (Network.getNetworkStateAsync as jest.Mock).mockResolvedValue(offline as never);
/** The phone loses or regains its connection. */
const connection = (state: typeof offline) =>
  act(async () => {
    for (const [listener] of (Network.addNetworkStateListener as jest.Mock).mock.calls)
      (listener as (s: typeof offline) => void)(state);
  });

beforeEach(async () => {
  jest.useFakeTimers({ now: NOW, advanceTimers: true });
  Platform.OS = 'ios';
  said = jest
    .spyOn(AccessibilityInfo, 'announceForAccessibilityWithOptions')
    .mockClear()
    .mockImplementation(() => undefined);
  (Network.addNetworkStateListener as jest.Mock).mockClear();
  await signIn();
  resetEntriesOutboxForTests(createMemoryOutbox({ now: () => NOW }));
  resetPreviewsForTests();
  markIntroSeen();
  serve(ROUTES());
});
afterEach(async () => {
  Platform.OS = os;
  (Network.getNetworkStateAsync as jest.Mock).mockResolvedValue(online as never);
  jest.useRealTimers();
  await clearDraft();
  await signOut();
});

it('is checked at 200% text', () => {
  expect(Dimensions.get('window').fontScale).toBe(2);
});

describe('the Provisional chip (A1, A2, D4)', () => {
  it.each([
    ['/', 'home-provisional'],
    ['/level', 'level-provisional'],
    ['/plan', 'plan-provisional'],
    ['/goals', 'goals-ef-provisional'],
    ['/goals/new?suggested=emergency', 'goal-suggested-provisional'],
  ])('%s: a screen reader reaches it by itself, and it says where it goes', async (path, id) => {
    await open(path);
    const chip = await screen.findByTestId(id);
    await settle();
    expect(chip).toHaveProp('accessibilityRole', 'button');
    expect(chip).toHaveAccessibleName('Provisional');
    expect(chip).toHaveProp('accessibilityHint', 'Opens your Not sure answers to add them');
    expect(findings()).toEqual([]);
  });

  it('Home: the level card, then its chip, each once, then the next step and DIS-5', async () => {
    await open('/');
    await screen.findByTestId('home-provisional');
    const order = ['home-bridge-open', 'home-provisional', 'home-next-step', 'home-dis-5'];
    expect(readingOrder(order)).toEqual(order);
    // The card's label already has its words, so they aren't read again.
    expect(screen.queryByText(/^You are The /)).toBeNull();
    expect(screen.getByText(/^You are The /, { includeHiddenElements: true })).toBeTruthy();
  });

  it('Home: the card and its chip each open their own screen', async () => {
    const app = await open('/');
    await user().press(await screen.findByTestId('home-bridge-open'));
    await waitFor(() => expect(app.getPathname()).toBe('/level'));
    await app.unmount();
    const again = await open('/');
    await user().press(await screen.findByTestId('home-provisional'));
    await waitFor(() => expect(again.getPathname()).toMatch(/^\/plan\/inputs/));
  });

  it('P-Reveal’s is words, not a control', async () => {
    await saveDraft({ answers: UNSURE, step: 5, finished: true });
    await open('/reveal');
    const chip = await screen.findByTestId('reveal-provisional');
    expect(chip).not.toHaveProp('accessibilityRole', 'button');
    expect(readingOrder(['reveal-identity', 'reveal-provisional', 'reveal-ladder'])).toEqual([
      'reveal-identity',
      'reveal-provisional',
      'reveal-ladder',
    ]);
    expect(findings()).toEqual([]);
  });
});

describe('P-HowCalc from P-Plan and P-Level (A3)', () => {
  it.each([
    ['/plan', 'plan-how'],
    ['/level', 'level-how'],
  ])('%s', async (path, id) => {
    await open(path);
    await user().press(await screen.findByTestId(id));
    await settle();
    const sheet = within(screen.getByTestId('how-calc'));
    expect(sheet.getAllByRole('header').length).toBeGreaterThan(1);
    expect(sheet.getByTestId('how-calc-close')).toBeOnTheScreen();
    expect(findings()).toEqual([]);
  });
});

describe('P-Share, identity (A7)', () => {
  it('one heading, the card read as one, then Share', async () => {
    await saveDraft({ answers: PARITY, step: 5, finished: true });
    await open('/share/identity');
    const card = await screen.findByTestId('share-card');
    expect(screen.getAllByRole('header')).toHaveLength(1);
    expect(card.props.accessible).toBe(true);
    const name = card.props.accessibilityLabel as string;
    expect(name).toMatch(/^Share card: My money identity\. The Grinder\. /);
    expect(name).not.toMatch(/\.\./);
    expect(readingOrder(['share-card', 'share-send'])).toEqual(['share-card', 'share-send']);
    expect(findings()).toEqual([]);
  });

  it('without a result it says so, to VoiceOver too', async () => {
    await open('/share/identity');
    await screen.findByText('This card isn’t ready yet.');
    expect(heard()).toContain('This card isn’t ready yet.');
    expect(findings()).toEqual([]);
  });
});

describe('P-Phone (B3, B4)', () => {
  beforeEach(() => signOut());

  it.each([
    ['/phone?from=save', 'Enter your mobile number'],
    ['/phone?from=login', 'Welcome back'],
  ])('%s', async (path, title) => {
    await open(path);
    expect(await screen.findByRole('header', { name: title })).toBeOnTheScreen();
    expect(findings()).toEqual([]);
  });

  it('the connection goes while it is open: said, and the button waits', async () => {
    await open('/phone?from=save');
    await screen.findByTestId('phone-submit');
    await connection(offline);
    expect(heard()).toContain('Needs internet to send your code.');
    expect(screen.getByTestId('phone-submit')).toBeDisabled();
    expect(findings()).toEqual([]);
  });
});

describe('"Needs internet" (C7)', () => {
  it.each([
    ['/setup', 'setup-save'],
    ['/balance', 'balance-save'],
    ['/statement/upload', 'statement-submit'],
  ])('%s: the connection goes, and it is said without moving focus (4.1.3)', async (path, id) => {
    serve(ROUTES({ 'GET /profile/financial': missing('quiz_not_taken') }));
    await open(path);
    await screen.findByTestId(id);
    expect(heard()).not.toContain('Needs internet');
    await connection(offline);
    const line = screen.getByText('Needs internet');
    expect(line).toHaveProp('accessibilityLiveRegion', 'polite');
    expect(heard()).toContain('Needs internet');
    expect(findings()).toEqual([]);
  });

  it.each(['/setup', '/balance', '/statement/upload'])('%s opened offline', async (path) => {
    startOffline();
    serve(ROUTES({ 'GET /profile/financial': missing('quiz_not_taken') }));
    await open(path);
    expect(await screen.findByText('Needs internet')).toBeOnTheScreen();
    expect(findings()).toEqual([]);
  });
});

describe('Spends, bills and statements (C2, C3, C4, C6)', () => {
  it('the Set up card', async () => {
    serve(ROUTES({ 'GET /tracker/summary': missing('tracker_not_set_up') }));
    await open('/spends');
    expect(await screen.findByRole('button', { name: 'Set up' })).toBeOnTheScreen();
    expect(findings()).toEqual([]);
  });

  it('the salary sheet: a heading, and the safe choice before the change', async () => {
    const less = { ...UNSURE, salary: { kind: 'amount', paise: 4_500_000 } } as QuizDraftAnswers;
    serve(ROUTES({ 'GET /profile/financial': financial(less) }));
    keepPreview(PREVIEW);
    await open(`/statement/${STATEMENT}/review`);
    await user().press(await screen.findByRole('switch', { name: /^Salary/ }));
    expect(await screen.findByRole('header', { name: 'Change your salary?' })).toBeOnTheScreen();
    await settle();
    const names = screen
      .getAllByRole('button')
      .map((b) => b.props.accessibilityLabel ?? within(b).queryByText(/./)?.props.children);
    expect(names.indexOf('Keep my salary')).toBeLessThan(names.indexOf('Change salary'));
    expect(names.indexOf('Keep my salary')).toBeGreaterThan(-1);
    expect(findings()).toEqual([]);
  });

  it('a statement that can’t be read: the reason is said, then the way on', async () => {
    const reason = 'We couldn’t read this statement.';
    (uploadStatement as jest.Mock).mockRejectedValue(
      new ApiError(422, 'statement_unreadable', reason),
    );
    (getDocumentAsync as jest.Mock).mockResolvedValue({
      canceled: false,
      assets: [{ uri: 'file:///cache/s.pdf', lastModified: NOW, name: 's.pdf', size: 1_000 }],
    });
    await open('/statement/upload');
    await user().press(await screen.findByTestId('statement-choose'));
    await user().press(await screen.findByTestId('statement-consent'));
    await user().press(screen.getByTestId('statement-submit'));
    await waitFor(() => expect(heard()).toContain(reason));
    const byHand = await screen.findByTestId('statement-by-hand');
    expect(byHand).toHaveAccessibleName('Add your spends by hand');
    const order = ['statement-choose', 'statement-by-hand', 'statement-submit'];
    expect(readingOrder(order)).toEqual(order);
    expect(findings()).toEqual([]);
  });

  it('the EMI prompt', async () => {
    const emis = { ...PARITY, emis: { kind: 'amount', paise: 500_000 } } as QuizDraftAnswers;
    serve(ROUTES({ 'GET /profile/financial': financial(emis) }));
    await open('/bills');
    expect(await screen.findByTestId('bills-emi-prompt')).toBeOnTheScreen();
    expect(readingOrder(['bills-title', 'bills-emi-prompt'])).toEqual([
      'bills-title',
      'bills-emi-prompt',
    ]);
    expect(findings()).toEqual([]);
  });
});

describe('Goals and levels (D1–D3)', () => {
  it('the start card gives its target in words', async () => {
    await open('/goals');
    const line = await screen.findByText(/^Reach ₹/);
    expect(line.props.accessibilityLabel).toMatch(/^Reach .+ rupees/);
    expect(findings()).toEqual([]);
  });

  // §3.2 rule 1 asks for one stop per row; goals.test and flow prd-gap/05 pin the words as their own.
  it('a finished goal: Goal Achiever, then the goal', async () => {
    serve(ROUTES({ 'GET /goals': ok({ goals: [EF, DONE] }) }));
    await open('/goals');
    await user().press(await screen.findByRole('button', { name: /Achieved/ }));
    const row = within(screen.getByTestId(`goal-achieved-${DONE.id}`));
    expect(row.getAllByText(/./).map((n) => n.children.join(''))[0]).toBe('Goal Achiever');
    expect(row.getByRole('button')).toHaveAccessibleName(/^Goa trip: 100 percent/);
    expect(findings()).toEqual([]);
  });

  it('P-LevelUp after a deposit: its words, then always a way out', async () => {
    const rose = apiAssessmentFor(
      { ...PARITY, emergencyFund: { kind: 'amount', paise: 5_000_000 } },
      { previousIdentity: 'grinder' },
    );
    serve(
      ROUTES({
        'GET /assessment': ok(rose),
        'GET /goals': ok({ goals: [EF] }),
        [`POST /goals/${EF_ID}/deposits`]: {
          status: 201,
          body: {
            deposit: { id: 'd', amountPaise: 200_000, depositDate: '2026-12-10', createdAt: '' },
            goal: { ...EF, savedPaise: 5_000_000 },
            milestonesCrossed: [],
            coinsAwarded: 0,
            levelChange: { from: 'grinder', to: 'strategist' },
          },
        },
      }),
    );
    await open(`/goals/${EF_ID}/deposit?mode=deposit`);
    await user().type(await screen.findByTestId('deposit-amount'), '2000');
    await user().press(screen.getByTestId('deposit-save'));
    expect(await screen.findByTestId('level-up-title')).toBeOnTheScreen();
    // level-up.test checks the focus itself, on the heading.
    expect(readingOrder(['level-up-title', 'level-up-done'])).toEqual([
      'level-up-title',
      'level-up-done',
    ]);
    expect(screen.getByTestId('level-up-done')).toBeEnabled();
    await settle();
    expect(findings()).toEqual([]);
  });
});

describe('on its side, at 200% text (1.3.4)', () => {
  let turnBack: () => void;
  beforeEach(() => {
    turnBack = turnOnItsSide();
  });
  afterEach(() => turnBack());

  it.each([
    ['/share/identity', 'share-send'],
    ['/plan', 'plan-how'],
    ['/level', 'level-how'],
    ['/goals', 'goals-ef-provisional'],
    ['/bills', 'bills-title'],
  ])('%s scrolls to %s', async (path, id) => {
    await saveDraft({ answers: PARITY, step: 5, finished: true });
    await open(path);
    await screen.findByTestId(id);
    expect(canScrollTo(id)).toBe(true);
    expect(findings()).toEqual([]);
  });
});
