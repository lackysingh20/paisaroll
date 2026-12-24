/**
 * Test-only: every app screen of docs/product/screens.md §1–10, opened with one rich account, so a
 * check can run over all of them. `every-screen.test.tsx` fails when a P-… row is missing here.
 *
 * A test file that uses it mocks the network and the outbox at its top:
 *
 *   jest.mock('@/core/api/platform-fetch', () => ({ platformFetch: jest.fn() }));
 *   jest.mock('@/core/outbox/OutboxProvider', () =>
 *     jest.requireActual('@/features/spends/testing/memory-outbox').mockOutboxProvider(),
 *   );
 */
import { ThemeProvider } from '@paisaroll/ui';
import { act, render, screen, userEvent } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';
import { createMMKV } from 'react-native-mmkv';

import type { components } from '@/core/api';
import { SystemGate } from '@/core/shell/SystemGate';
import { apiAssessmentFor } from '@/features/bridge/testing/api-assessment';
import type { Goal } from '@/features/goals/model/goals';
import {
  homeRoutes,
  NOW,
  serve,
  signIn,
  signOut,
  STREAK,
  type Reply,
} from '@/features/home/testing/signed-in-home';
import { markMoneyTypeRevealSeen, markPromptDue } from '@/features/home/model/prompts';
import { AnalyticsSheet } from '@/features/home/ui/AnalyticsSheet';
import { RemindersSheet } from '@/features/home/ui/RemindersSheet';
import { markIntroSeen } from '@/features/intro/model/introSeen';
import { toEngineAnswers } from '@/features/quiz/model/answers';
import { clearDraft, resetDraftStoreForTests, saveDraft } from '@/features/quiz/model/draft-store';
import { PARITY } from '@/features/quiz/model/fixtures';
import {
  createMemoryOutbox,
  resetEntriesOutboxForTests,
} from '@/features/spends/testing/memory-outbox';
import { keepPreview, resetPreviewsForTests } from '@/features/statements/data/preview';

type Schemas = components['schemas'];

const USER = '0193a1b2-7c1a-7b3e-9f00-2a5b6c7d8e9f';
const id = (tail: string) => `0193a1b2-0000-7000-8000-${tail.padStart(12, '0')}`;
const ok = (body: unknown): Reply => ({ status: 200, body });

const NOV = { start: '2026-11-01', end: '2026-11-30' };
const DEC = { start: '2026-12-01', end: '2026-12-31' };
const CYCLES = [
  { ...NOV, nextSalaryDate: '2026-12-01', status: 'closed', lateEntriesUntil: null },
  { ...DEC, nextSalaryDate: '2027-01-01', status: 'open', lateEntriesUntil: null },
];

const PHONE: Goal = {
  id: id('1'),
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
const EF: Goal = {
  ...PHONE,
  id: id('ef'),
  kind: 'emergency',
  tile: 'emergency_fund',
  name: 'Emergency fund',
  targetPaise: 5_000_000,
  savedPaise: 2_000_000,
  openingPaise: 1_000_000,
  targetDate: null,
  etaMonths: 4,
  monthlyTargetPaise: 750_000,
  dailyTargetPaise: 25_000,
};
const DONE: Goal = {
  ...PHONE,
  id: id('3'),
  name: 'Trip',
  tile: 'trip',
  savedPaise: 1_500_000,
  status: 'achieved',
  achievedAt: '2026-12-01T10:00:00+05:30',
};

const bill = (n: string, name: string, dueDate: string, settledOn: string | null = null) => ({
  id: id(n),
  name,
  amountPaise: 1_200_000,
  dueDay: +dueDate.slice(8, 10),
  repeatsMonthly: true,
  category: 'rent',
  remind: true,
  source: 'manual',
  nextDueDate: dueDate,
  current: { dueDate, status: settledOn ? 'paid' : 'unpaid', settledOn },
});
const RENT = bill('b1', 'Rent', '2026-12-20');
const CARD = bill('b2', 'HDFC Credit Card', '2026-12-15');
const GAS = bill('b3', 'Gas', '2026-12-02', '2026-12-03');

const MONEY_TYPE: Schemas['InsightsSummary']['moneyType'] = {
  status: 'ready',
  type: 'weekend_spender',
  also: 'foodie',
  proof: { ratioTenths: 23 },
  inARow: 1,
  soFar: true,
};
const REPORT: Schemas['InsightsSummary']['reportCard'] = {
  status: 'ready',
  soFar: true,
  overall: 'B+',
  categories: [
    { category: 'eating_out', grade: 'C', spentPaise: 400_000 },
    { category: 'food', grade: 'A', spentPaise: 500_000 },
  ],
  fixOne: 'eating_out',
};
const INSIGHTS: Schemas['InsightsSummary'] = {
  cycle: DEC,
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
  moneyType: MONEY_TYPE,
  reportCard: REPORT,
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
const DAYMAP: Schemas['DayMap'] = {
  cycle: DEC,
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
const READ: Schemas['MonthlyRead'] = {
  cycle: NOV,
  soFar: false,
  updatedWithLateEntries: true,
  theme: 'classic',
  cards: [
    { kind: 'headline', savedPaise: 250_000, goalName: 'Phone', daysLogged: 18 },
    {
      kind: 'numbers',
      spentPaise: 1_480_000,
      biggestDay: { date: '2026-11-07', spentPaise: 142_000 },
      topCategory: 'eating_out',
      noSpendDays: 3,
      bucketsWithinPlan: 3,
      bucketsPlanned: 5,
      rollCarriedPaise: 150_000,
    },
    {
      kind: 'report_card',
      reportCard: { ...REPORT, soFar: false },
      previousOverall: 'A-',
    },
    { kind: 'money_type', moneyType: { ...MONEY_TYPE, soFar: false } },
    {
      kind: 'next_month',
      next: {
        next: 'strategist',
        kind: 'clear_caps',
        actions: [
          {
            cap: 'ef1',
            confirm: false,
            amountPaise: 5_000_000,
            monthlyPaise: 750_000,
            etaMonths: 7,
          },
        ],
        step: null,
        keepInvestingPaise: null,
      },
      levelChange: null,
    },
  ],
  createdAt: '2026-11-30T18:40:00.000Z',
};
const CATEGORIES = [
  'rent',
  'bills',
  'emis',
  'food',
  'travel',
  'shopping',
  'fun',
  'eating_out',
  'health',
  'family',
  'other',
];
const CHECKIN: NonNullable<Schemas['Checkin']> = {
  id: id('c1'),
  weekEnding: '2026-12-13',
  availableUntil: '2026-12-20T13:30:00.000Z',
  first: false,
  completedAt: null,
  cards: [
    { kind: 'your_week', daysLogged: 6, streak: 14 },
    { kind: 'spending', spentThisWeekPaise: 320_000, lifestyleLeftPaise: 180_000 },
    { kind: 'win', win: 'goal_deposit', amountPaise: 200_000, days: null },
    { kind: 'try_next', step: 'emergency' },
    {
      kind: 'coming_up',
      bills: [{ name: 'Rent', amountPaise: 1_500_000, dueDate: '2026-12-20' }],
      daysToSalary: 19,
    },
  ],
};
const CONFIG = {
  configVersion: 1,
  flags: { plusEnabled: false, partnerProductsEnabled: false },
  minSupportedAppVersion: { android: '0.0.0', ios: '0.0.0' },
  values: {
    'consent.reminders.version': '1.0',
    'consent.analytics.version': '1.1',
    'consent.parser_improvement.version': '1.0',
    'consent.marketing.version': '1.0',
    'consent.statement_processing.version': '2026-12',
    'support.whatsapp': '+91 98000 00001',
    'support.phone': '+91 98000 00002',
  },
};
const CONSENTS = (
  [
    ['terms_privacy', 'granted', '1.0'],
    ['account_updates', 'granted', '1.0'],
    ['reminders', 'granted', '1.0'],
    ['analytics', 'granted', '1.1'],
    ['parser_improvement', 'withdrawn', '1.0'],
    ['marketing', 'withdrawn', '1.0'],
  ] as const
).map(([type, status, documentVersion]) => ({
  type,
  status,
  documentVersion,
  updatedAt: '2026-12-05T18:30:00+05:30',
}));
const STATEMENT = id('aa');
const PREVIEW = {
  statementId: STATEMENT,
  bank: 'HDFC',
  period: { from: '2026-10-01', to: '2026-12-06' },
  monthsCovered: 2,
  warnings: ['balance_mismatch'],
  pattern: {
    averageMonthlySpendPaise: 3_200_000,
    monthlyTotals: [
      { month: '2026-11', spentPaise: 3_300_000, partial: false },
      { month: '2026-12', spentPaise: 800_000, partial: true },
    ],
    topCategories: [{ category: 'rent', amountPaise: 1_500_000, percent: 47 }],
    usualByCategory: [{ category: 'food', amountPaise: 600_000 }],
  },
  found: {
    salary: { amountPaise: 5_000_000, dayOfMonth: 1 },
    bills: [{ key: 'b1', name: 'Rent', amountPaise: 1_500_000, dayOfMonth: 5, category: 'rent' }],
    closingBalance: { amountPaise: 2_100_000, on: '2026-12-06' },
  },
  thisCycleDebits: [],
} as Parameters<typeof keepPreview>[0];

const ASSESSMENT = apiAssessmentFor(PARITY);
const ROSE = apiAssessmentFor(
  { ...PARITY, emergencyFund: { kind: 'amount', paise: 5_000_000 } },
  { previousIdentity: 'grinder', trigger: 'plan_inputs_saved' },
);

const ROUTES = (): Record<string, Reply> =>
  homeRoutes({
    'GET /config': ok(CONFIG),
    'GET /me': ok({
      id: USER,
      phoneMasked: '+91 ••••• ••210',
      name: 'Priya Sharma',
      email: 'priya@example.com',
      referralCode: 'AB12CD34',
      createdAt: '2026-11-01T10:00:00+05:30',
      onboarding: { quizCompleted: true, trackerSetUp: true },
    }),
    'GET /assessment': ok(ASSESSMENT),
    'GET /plan/current': ok({
      cycle: DEC,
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
    }),
    'GET /goals': ok({ goals: [PHONE, EF, DONE] }),
    [`GET /goals/${PHONE.id}/deposits`]: ok({
      deposits: [
        {
          id: id('d1'),
          goalId: PHONE.id,
          amountPaise: 200_000,
          depositDate: '2026-12-02',
          createdAt: '2026-12-02T10:00:00+05:30',
        },
      ],
    }),
    [`GET /goals/${EF.id}/deposits`]: ok({ deposits: [] }),
    'GET /bills': ok({ bills: [CARD, RENT, GAS] }),
    'GET /cycles': ok({ cycles: CYCLES }),
    'GET /cycles/2026-11-01/entries': ok({
      entries: [
        {
          id: id('e1'),
          version: 1,
          changeSeq: 4,
          deleted: false,
          type: 'expense',
          amountPaise: 25_000,
          category: 'food',
          incomeKind: null,
          note: 'Lunch',
          entryDate: '2026-11-20',
          source: 'manual',
          occurredAt: '2026-11-20T10:00:00+05:30',
          goalId: null,
          billId: null,
        },
      ],
      nextCursor: null,
      bucketCategories: {},
    }),
    'GET /insights/summary': ok(INSIGHTS),
    'GET /insights/daymap': ok(DAYMAP),
    'GET /insights/report-card': ok(REPORT),
    'GET /insights/money-type': ok({
      current: MONEY_TYPE,
      history: [{ cycleStart: '2026-11-01', type: 'comeback_kid' }],
    }),
    'GET /insights/year': ok({
      cycles: [
        { cycle: NOV, soFar: false, buckets: [{ bucket: 'lifestyle', actualPaise: 900_000 }] },
        { cycle: DEC, soFar: true, buckets: [{ bucket: 'lifestyle', actualPaise: 600_000 }] },
      ],
    }),
    'GET /categories/map': ok({
      categories: CATEGORIES.map((category) => ({
        category,
        bucket: category === 'fun' ? 'lifestyle' : 'daily_needs',
        isDefault: true,
      })),
    }),
    'GET /insights/monthly-reads': ok({ reads: [{ cycle: NOV, createdAt: READ.createdAt }] }),
    'GET /insights/monthly-read': ok(READ),
    'GET /checkins/current': ok({ checkin: CHECKIN }),
    'GET /coins': ok({
      balance: 120,
      nextExpiry: { coins: 60, on: '2026-12-31' },
      pendingCoins: 50,
      tasks: [
        {
          reason: 'streak_week',
          coins: 20,
          state: 'in_progress',
          progress: { done: 5, total: 7 },
        },
        { reason: 'tracker_setup', coins: 50, state: 'earned', progress: null },
        { reason: 'first_goal', coins: 25, state: 'available', progress: null },
      ],
    }),
    'GET /streak': ok({ ...STREAK, freezesHeld: 1 }),
    'GET /badges': ok({
      badges: [
        { badge: 'streak_7', earnedAt: '2026-11-12T06:00:00Z' },
        { badge: 'goal_achiever', earnedAt: '2026-12-01T06:00:00Z' },
        ...['no_spend_hero', 'saver_10k', 'a_grade', 'squad_builder'].map((badge) => ({
          badge,
          earnedAt: null,
        })),
      ],
    }),
    'GET /themes': ok({
      themes: [
        { theme: 'classic', priceCoins: 0, owned: true, selected: true },
        { theme: 'sunset', priceCoins: 50, owned: false, selected: false },
        { theme: 'royal_night', priceCoins: 100, owned: true, selected: false },
      ],
    }),
    'GET /coins/history': ok({
      entries: [
        {
          id: id('f2'),
          type: 'spend',
          reason: 'streak_freeze',
          coins: -50,
          on: '2026-12-09',
          expiresOn: null,
          detail: null,
        },
        {
          id: id('f1'),
          type: 'earn',
          reason: 'tracker_setup',
          coins: 50,
          on: '2026-11-02',
          expiresOn: '2027-11-02',
          detail: null,
        },
      ],
      nextCursor: 'c2',
    }),
    'GET /coins/pending': ok({
      items: [
        {
          id: id('f3'),
          reason: 'referral',
          coins: 50,
          heldOn: '2026-12-08',
          expectedOn: '2026-12-15',
        },
      ],
    }),
    'GET /consents': ok({ consents: CONSENTS }),
    'GET /notification-prefs': ok({
      daily: true,
      dailyTime: '21:00',
      bills: true,
      salaryDay: true,
      checkin: true,
      goalsLevels: true,
      coinsInvites: false,
    }),
    'GET /statements': ok({
      statements: [
        {
          id: id('bb'),
          bank: 'HDFC',
          uploadedAt: '2026-12-08T12:00:00+05:30',
          period: { from: '2026-09-01', to: '2026-11-30' },
          status: 'applied',
        },
      ],
    }),
    'GET /referrals': ok({
      code: 'AB12CD34',
      link: 'https://paisaroll.com/r/AB12CD34',
      rewardCoins: 100,
      rewardedThisMonth: 1,
      counts: { joined: 3, finishingSetup: 1, rewarded: 1, notEligible: 1 },
    }),
  });

export interface EveryScreen {
  /** Its P-… ID in screens.md. */
  id: string;
  /** Which state or part of it, when it is here more than once. */
  part?: string;
  /** The route, or what to render when it has none. */
  open: string | (() => Promise<unknown>);
  /** The test ID that says it has loaded. */
  ready: string;
  signedOut?: true;
  /** A finished quiz draft on the phone. */
  draft?: true;
  before?: () => unknown;
  /** Pressed in turn once it is ready. */
  press?: string[];
}

const noop = () => undefined;
const alone = (ui: React.ReactElement) => () => render(<ThemeProvider>{ui}</ThemeProvider>);
const quiz = (step: number): EveryScreen => ({
  id: `P-Quiz${step}`,
  open: `/quiz?step=${step}`,
  ready: `quiz-step-${step}`,
  draft: true,
});

export const EVERY_SCREEN: EveryScreen[] = [
  {
    id: 'P-SystemGate',
    part: 'paused',
    open: alone(<SystemGate kind="paused" url={null} onRetry={noop} />),
    ready: 'system-gate',
  },
  {
    id: 'P-SystemGate',
    part: 'update',
    open: alone(<SystemGate kind="update" url="https://paisaroll.com" onRetry={noop} />),
    ready: 'system-gate',
  },
  { id: 'P-Intro', open: '/intro', ready: 'intro-next', signedOut: true },
  { id: 'P-Welcome', open: '/welcome', ready: 'welcome-later', signedOut: true },
  { id: 'P-Phone', open: '/phone?from=save', ready: 'phone-submit', signedOut: true },
  { id: 'P-OTP', open: '/otp', ready: 'otp-input', signedOut: true },
  { id: 'P-Consent', open: '/consents', ready: 'consents-submit', signedOut: true },
  { id: 'P-Name', open: '/profile', ready: 'profile-submit' },
  quiz(1),
  quiz(2),
  quiz(3),
  quiz(4),
  quiz(5),
  { id: 'P-Reveal', open: '/reveal', ready: 'reveal-how', draft: true },
  {
    id: 'P-HowCalc',
    open: '/reveal',
    ready: 'reveal-how',
    draft: true,
    press: ['reveal-how'],
  },
  { id: 'P-Plan', open: '/plan', ready: 'plan-roll-card' },
  { id: 'P-PlanInputs', open: '/plan/inputs', ready: 'plan-inputs-save' },
  {
    id: 'P-PlanInputs',
    part: 'a step',
    open: '/plan/inputs',
    ready: 'plan-inputs-step-2',
    press: ['plan-inputs-step-2'],
  },
  { id: 'P-Level', open: '/level', ready: 'level-identity' },
  {
    id: 'P-LevelUp',
    open: '/level-up?from=grinder',
    ready: 'level-up-share',
    before: () => serve({ ...ROUTES(), 'GET /assessment': ok(ROSE) }),
  },
  { id: 'P-Home', open: '/', ready: 'home-bridge-open' },
  { id: 'P-Setup', part: 'create', open: '/setup', ready: 'setup-save' },
  { id: 'P-Setup', part: 'edit', open: '/you/salary', ready: 'salary-edit-salary' },
  {
    id: 'P-FirstSpend',
    open: '/',
    ready: 'home-first-spend-try',
    before: () => markPromptDue(USER, 'firstSpend'),
  },
  {
    id: 'P-NotifPrime',
    open: alone(<RemindersSheet visible busy={false} onTurnOn={noop} onNotNow={noop} />),
    ready: 'home-reminders-on',
  },
  {
    id: 'P-AnalyticsCard',
    open: alone(<AnalyticsSheet visible busy={false} onAllow={noop} onNotNow={noop} />),
    ready: 'home-analytics-allow',
  },
  { id: 'P-Spends', open: '/spends', ready: 'upcoming-bills-see-all' },
  { id: 'P-AddSheet', open: '/add', ready: 'add-sheet' },
  { id: 'P-Entry', part: 'spend', open: '/entry/new?type=expense', ready: 'entry-save' },
  { id: 'P-Entry', part: 'income', open: '/entry/new?type=income', ready: 'entry-save' },
  {
    id: 'P-Entry',
    part: 'its dates',
    open: '/entry/new?type=expense',
    ready: 'entry-date',
    press: ['entry-date'],
  },
  { id: 'P-VoiceText', part: 'empty', open: '/voice', ready: 'voice-example-one' },
  {
    id: 'P-VoiceText',
    part: 'read',
    open: '/voice?text=Lunch%20250%2C%20xyz%2080',
    ready: 'voice-save',
  },
  { id: 'P-Balance', open: '/balance', ready: 'balance-save' },
  { id: 'P-EntryList', open: '/entries', ready: 'entry-list' },
  {
    id: 'P-EntryList',
    part: 'a past month',
    open: '/entries?cycle=2026-11-01',
    ready: 'past-cycle-spent',
  },
  { id: 'P-CyclePicker', open: '/cycles', ready: 'cycle-2026-11-01' },
  { id: 'P-StmtUpload', open: '/statement/upload', ready: 'statement-submit' },
  { id: 'P-StmtPattern', open: `/statement/${STATEMENT}/pattern`, ready: 'pattern-use' },
  { id: 'P-StmtReview', open: `/statement/${STATEMENT}/review`, ready: 'review-apply' },
  { id: 'P-Bills', open: '/bills', ready: `bill-row-${RENT.id}` },
  { id: 'P-BillEdit', part: 'new', open: '/bills/new', ready: 'bill-save' },
  { id: 'P-BillEdit', part: 'edit', open: `/bills/${RENT.id}`, ready: 'bill-save' },
  { id: 'P-Goals', open: '/goals', ready: `goal-${PHONE.id}` },
  { id: 'P-GoalDetail', open: `/goals/${PHONE.id}`, ready: 'goal-date-slider' },
  { id: 'P-GoalDetail', part: 'emergency', open: `/goals/${EF.id}`, ready: 'goal-progress' },
  { id: 'P-GoalEdit', part: 'new', open: '/goals/new', ready: 'goal-save' },
  {
    id: 'P-GoalEdit',
    part: 'suggested',
    open: '/goals/new?suggested=emergency',
    ready: 'goal-suggested-start',
  },
  { id: 'P-GoalEdit', part: 'edit', open: `/goals/${PHONE.id}/edit`, ready: 'goal-save' },
  { id: 'P-Deposit', open: `/goals/${PHONE.id}/deposit?mode=deposit`, ready: 'deposit-save' },
  { id: 'P-Insights', open: '/spends?view=insights', ready: 'insights-roll' },
  { id: 'P-Bucket', open: '/insights/bucket/lifestyle', ready: 'bucket-months' },
  { id: 'P-CategoryMap', open: '/categories', ready: 'category-map-save' },
  { id: 'P-DayMap', open: '/insights/daymap', ready: 'daymap-weekdays' },
  { id: 'P-MoneyType', open: '/insights/money-type', ready: 'money-type-history-2026-11-01' },
  {
    id: 'P-MoneyTypeReveal',
    open: '/insights/money-type/reveal',
    ready: 'money-type-reveal-insights',
  },
  { id: 'P-Grade', open: '/insights/grade', ready: 'grade-overall' },
  { id: 'P-MonthlyRead', open: '/monthly-read?cycle=2026-11-01', ready: 'monthly-read-next' },
  { id: 'P-Share', part: 'identity', open: '/share/identity', ready: 'share-send', draft: true },
  { id: 'P-Share', part: 'money type', open: '/share/money-type', ready: 'share-send' },
  { id: 'P-CheckIn', open: '/check-in', ready: 'check-in-next' },
  { id: 'P-Rewards', open: '/rewards', ready: 'rewards-balance' },
  { id: 'P-CoinHistory', open: '/rewards/history', ready: 'rewards-history-more' },
  { id: 'P-Themes', open: '/rewards/themes', ready: 'rewards-theme-classic' },
  { id: 'P-FreezeSheet', open: '/rewards/freeze', ready: 'rewards-freeze-confirm' },
  { id: 'P-StreakSheet', open: '/rewards/streak', ready: 'rewards-streak-sheet' },
  { id: 'P-BadgeSheet', open: '/rewards/badge/saver_10k', ready: 'rewards-badge-sheet' },
  { id: 'P-Referral', open: '/invite', ready: 'invite-status' },
  { id: 'P-You', open: '/you', ready: 'you-profile-card' },
  { id: 'P-ProfileEdit', open: '/you/profile', ready: 'profile-save' },
  { id: 'P-PhoneChange', open: '/you/phone', ready: 'phone-change-send-code' },
  { id: 'P-Reminders', open: '/you/reminders', ready: 'reminders-daily-time' },
  { id: 'P-Privacy', open: '/you/privacy', ready: `privacy-statement-${id('bb')}` },
  { id: 'P-Export', open: '/you/privacy/export', ready: 'export-request' },
  { id: 'P-Delete', open: '/you/privacy/delete', ready: 'delete-otp-send-code' },
  { id: 'P-Help', open: '/you/help', ready: 'help-call' },
  { id: 'P-FAQ', open: '/you/help/delete-account', ready: 'faq-answer' },
  { id: 'P-Legal', open: '/you/legal', ready: 'legal-version' },
  { id: 'P-Licences', open: '/you/licences', ready: 'licence-react' },
  { id: 'P-EMI', open: '/tools/emi', ready: 'emi-result' },
];

/** Rows of screens.md with nothing to render, and why. */
export const NOT_A_SCREEN: Record<string, string> = {
  'P-Splash': 'the native splash; then Home’s launch gate, which draws nothing',
  'P-RootWarning': 'not built yet (conflict-log 107, C12, C13)',
  'P-Plus': 'not built in the app (conflict-log 107, E15)',
  'P-PlusActive': 'not built in the app (conflict-log 107, E15)',
};

/** `it.each` rows: its name, and the screen. */
export const everyScreen = EVERY_SCREEN.map(
  (s) => [s.part ? `${s.id}, ${s.part}` : s.id, s] as const,
);

/** Before each test: the clock, the account and what it has on the phone. */
export async function startEveryScreen() {
  jest.useFakeTimers({ now: NOW, advanceTimers: true });
  await signIn();
  const outbox = createMemoryOutbox({ now: () => NOW });
  const on = { entryDate: '2026-12-10', source: 'manual' } as const;
  outbox.createEntry({
    type: 'expense',
    amountPaise: 25_000,
    category: 'food',
    note: 'Lunch',
    ...on,
  });
  outbox.createEntry({ type: 'investment', amountPaise: 100_000, note: 'SIP', ...on });
  outbox.createEntry({ type: 'income', amountPaise: 50_000, incomeKind: 'gift', ...on });
  resetEntriesOutboxForTests(outbox);
  resetDraftStoreForTests();
  resetPreviewsForTests();
  keepPreview(PREVIEW);
  markIntroSeen();
  markMoneyTypeRevealSeen(USER);
  createMMKV({ id: 'paisaroll.config' }).set('appConfig.v1', JSON.stringify(CONFIG));
  serve(ROUTES());
}

export async function endEveryScreen() {
  jest.useRealTimers();
  await clearDraft();
  await signOut();
}

/** Opens `s` and waits until it has settled. */
export async function show(s: EveryScreen) {
  if (s.draft) await saveDraft({ answers: PARITY, step: 5, finished: true });
  if (s.signedOut) await signOut();
  await s.before?.();
  if (typeof s.open === 'string') await renderRouter('./src/app', { initialUrl: s.open });
  else await s.open();
  await screen.findByTestId(s.ready);
  const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
  for (const testID of s.press ?? []) await user.press(screen.getByTestId(testID));
  await act(async () => void jest.advanceTimersByTime(4_000));
}
