import { createRoute, z } from '@hono/zod-openapi';
import {
  bearerAuth,
  Bucket,
  Category,
  CycleQuery,
  errors,
  IsoDate,
  json,
  Paise,
  Timestamp,
  Uuid,
} from '../common';
import { CycleSpan, Identity, NextMilestone } from './assessment';
import { ThemeKey } from './rewards';

/**
 * Plan vs actual, money type, report card, day map, insights and the monthly read (prd-v1.md §8;
 * engine-spec.md §13). Server-computed; the phone caches the last values. Copy lives in the content
 * table by key, so the API sends keys and numbers, never sentences. A past cycle shows what it
 * closed with (categories.md §5 rule 3).
 */

export const MoneyTypeKey = z
  .enum([
    'super_saver',
    'on_track_saver',
    'comeback_kid',
    'weekend_spender',
    'payday_splurger',
    'night_owl',
    'early_spender',
    'foodie',
    'shopaholic',
    'traveller',
    'auto_pay_fan',
    'little_by_little',
    'big_ticket',
    'steady_planner',
    'balanced',
  ])
  .openapi('MoneyTypeKey', {
    description: 'SH §12.7; display names live in config (renames Proposed).',
  });

export const MoneyTypeCard = z
  .discriminatedUnion('status', [
    z.object({
      status: z.literal('locked'),
      spendsNeeded: z.number().int().min(0),
      daysNeeded: z.number().int().min(0),
    }),
    z.object({
      status: z.literal('ready'),
      type: MoneyTypeKey,
      also: MoneyTypeKey.nullable(),
      proof: z.record(z.string(), z.number().int()).openapi({
        description: 'Facts for the proof line: paise amounts, basis-point shares, counts.',
      }),
      inARow: z.number().int().min(1),
      soFar: z.boolean().openapi({ description: 'Mid-cycle: "so far this month", can change.' }),
    }),
  ])
  .openapi('MoneyTypeCard');

export const OverallGrade = z
  .enum(['A', 'A-', 'B+', 'B', 'B-', 'C+', 'C', 'D'])
  .openapi('OverallGrade');

export const ReportCard = z
  .discriminatedUnion('status', [
    z.object({ status: z.literal('building_baseline'), cyclesLeft: z.number().int().min(1) }),
    z.object({
      status: z.literal('ready'),
      soFar: z.boolean(),
      overall: OverallGrade,
      categories: z.array(
        z.object({ category: Category, grade: z.enum(['A', 'B', 'C', 'D']), spentPaise: Paise }),
      ),
      fixOne: Category.nullable(),
    }),
  ])
  .openapi('ReportCard', {
    description:
      'Spending against your own 3-cycle average (SH §12.8); first grade on the 4th salary day (conflict-log 32).',
  });

export const InsightKey = z
  .enum([
    'days_of_work',
    'goal_share',
    'vs_usual',
    'merchant_group',
    'biggest_day',
    'category_jump',
    'no_spend_days',
    'subscriptions',
    'goal_tip',
    'days_to_salary',
    'streak_progress',
    'roll_left',
    'next_bill',
    'goal_progress',
    'emergency_progress',
  ])
  .openapi('InsightKey', {
    description: 'The insight pool, with the early pool before 10 spends (prd-v1.md §8.11).',
  });

export const Insight = z
  .object({
    key: InsightKey,
    values: z.record(z.string(), z.union([z.number().int(), z.string()])).openapi({
      description:
        'Numbers and names the copy needs (paise, tenths, dates, a category or goal name).',
    }),
    filter: z
      .object({ category: Category.optional(), bucket: Bucket.optional() })
      .nullable()
      .openapi({ description: 'Opens the entry list filtered.' }),
  })
  .openapi('Insight');

export const GoalTip = z
  .object({
    goalId: z.uuid(),
    category: Category,
    typicalPaise: Paise,
    perMonthPaise: Paise,
    oldDate: IsoDate.nullable(),
    newDate: IsoDate,
  })
  .openapi('GoalTip', {
    description: 'Shown only when the goal comes 2 weeks or more sooner (SH §12.6).',
  });

export const BucketHealth = z
  .enum(['healthy', 'okay', 'low', 'unavailable'])
  .openapi('BucketHealth');

export const InsightsSummary = z
  .object({
    cycle: CycleSpan,
    spentPaise: Paise,
    incomePaise: Paise.openapi({
      description:
        "The cycle's income as the money card counts it (refunds that reduce spend excluded), for " +
        "a past month's Spends (conflict-log 107 L3).",
    }),
    vsLastCycleBps: z.number().int().nullable().openapi({
      description: 'Change against the previous cycle in basis points; null in the first cycle.',
    }),
    buckets: z.array(
      z.object({
        bucket: Bucket,
        plannedPaise: Paise.nullable().openapi({
          description: 'Null without a plan, or when the answer was "Not sure".',
        }),
        actualPaise: Paise,
        health: BucketHealth,
      }),
    ),
    saved: z.object({ plannedPaise: Paise.nullable(), depositedPaise: Paise }),
    roll: z
      .object({ availablePaise: Paise, usedPaise: Paise, leftPaise: Paise, beyondRollPaise: Paise })
      .nullable()
      .openapi({ description: 'Null on the skip path.' }),
    moneyType: MoneyTypeCard,
    reportCard: ReportCard,
    tiles: z.array(Insight).max(2).openapi({ description: 'Empty until 10 spends this cycle.' }),
    tilesLocked: z.boolean().openapi({
      description:
        'True only while this cycle has fewer than 10 spends (PRD §8.2 "Add a few more spends"). ' +
        'With 10 or more, tiles can still be empty when no insight applies; tilesLocked is then false ' +
        '(conflict-log 107, orchestrator I1).',
    }),
    goalTip: GoalTip.nullable(),
    usual: z
      .array(z.object({ category: Category, usualPaise: Paise }))
      .nullable()
      .optional()
      .openapi({
        description:
          "Each category's usual spend: the average of the 3 earlier full cycles, up to the same day " +
          'of the cycle while it is open, for "18% more than usual" on P-Bucket (prd-v1.md §8.3; ' +
          'SH §12.6). Only categories with usual spend. Null until 3 full cycles are tracked (the ' +
          "report card's baseline, conflict-log 32).",
      }),
  })
  .openapi('InsightsSummary');

export const getInsightsSummary = createRoute({
  method: 'get',
  path: '/insights/summary',
  operationId: 'getInsightsSummary',
  tags: ['insights'],
  summary: 'Plan vs actual and the Insights view for a cycle',
  security: bearerAuth,
  request: { query: CycleQuery },
  responses: {
    200: { description: 'The summary.', content: json(InsightsSummary) },
    ...errors(400, 401, 403, 404),
  },
});

export const BucketYear = z
  .object({
    cycles: z
      .array(
        z.object({
          cycle: CycleSpan,
          soFar: z.boolean().openapi({ description: 'The open cycle: totals up to today.' }),
          buckets: z.array(z.object({ bucket: Bucket, actualPaise: Paise })),
        }),
      )
      .max(12)
      .openapi({
        description:
          'Up to the last 12 tracked cycles, oldest first, the open one last. Cycles before ' +
          'tracking started are left out, never shown as ₹0.',
      }),
  })
  .openapi('BucketYear', {
    description:
      "Actual spend by bucket for each cycle of the last year, for P-Bucket's Year view.",
  });

export const getBucketYear = createRoute({
  method: 'get',
  path: '/insights/year',
  operationId: 'getBucketYear',
  tags: ['insights'],
  summary: "Each bucket's total for each of the last 12 cycles",
  description: 'The Year segment of P-Bucket (prd-v1.md §8.3).',
  security: bearerAuth,
  responses: {
    200: { description: 'The year.', content: json(BucketYear) },
    ...errors(401, 403, 404),
  },
});

export const getTodayInsight = createRoute({
  method: 'get',
  path: '/insights/today',
  operationId: 'getTodayInsight',
  tags: ['insights'],
  summary: "Today's micro-insight for Home",
  description:
    'One a day, never the same as yesterday, with per-insight cooldowns (prd-v1.md §8.11).',
  security: bearerAuth,
  responses: {
    200: {
      description: 'The insight, or null.',
      content: json(z.object({ day: IsoDate, insight: Insight.nullable() })),
    },
    ...errors(401, 403),
  },
});

export const DayCell = z
  .object({
    date: IsoDate,
    band: z.enum(['no_spend', 'nothing_logged', 'light', 'medium', 'dark', 'future']).openapi({
      description:
        'no_spend only for a "No spend today" day; a day with nothing logged is never a no-spend day.',
    }),
    spentPaise: Paise,
  })
  .openapi('DayCell');

export const DayMap = z
  .object({
    cycle: CycleSpan,
    days: z.array(DayCell),
    weekdayAverages: z
      .array(z.object({ weekday: z.number().int().min(0).max(6), averagePaise: Paise }))
      .length(7)
      .openapi({ description: 'Sunday (0) first.' }),
    noSpendDays: z.number().int().min(0),
    noSpendDaysLastCycle: z.number().int().min(0).nullable(),
    biggestDay: z.object({ date: IsoDate, spentPaise: Paise }).nullable(),
  })
  .openapi('DayMap', { description: 'Calendar heatmap (SH §12.5; prd-v1.md §8.5).' });

export const getDayMap = createRoute({
  method: 'get',
  path: '/insights/daymap',
  operationId: 'getDayMap',
  tags: ['insights'],
  summary: 'Day by day for a cycle',
  security: bearerAuth,
  request: { query: CycleQuery },
  responses: {
    200: { description: 'The day map.', content: json(DayMap) },
    ...errors(400, 401, 403, 404),
  },
});

export const getMoneyType = createRoute({
  method: 'get',
  path: '/insights/money-type',
  operationId: 'getMoneyType',
  tags: ['insights'],
  summary: 'Money type now and for the last 6 cycles',
  security: bearerAuth,
  responses: {
    200: {
      description: 'Money type.',
      content: json(
        z.object({
          current: MoneyTypeCard,
          history: z.array(z.object({ cycleStart: IsoDate, type: MoneyTypeKey })).max(6),
        }),
      ),
    },
    ...errors(401, 403),
  },
});

export const getReportCard = createRoute({
  method: 'get',
  path: '/insights/report-card',
  operationId: 'getReportCard',
  tags: ['insights'],
  summary: 'Report card for a cycle',
  security: bearerAuth,
  request: { query: CycleQuery },
  responses: {
    200: { description: 'The report card.', content: json(ReportCard) },
    ...errors(400, 401, 403, 404),
  },
});

export const MonthlyReadCard = z
  .discriminatedUnion('kind', [
    z.object({
      kind: z.literal('headline'),
      savedPaise: Paise,
      goalName: z.string().nullable(),
      daysLogged: z.number().int().min(0),
    }),
    z.object({
      kind: z.literal('numbers'),
      spentPaise: Paise,
      biggestDay: z.object({ date: IsoDate, spentPaise: Paise }).nullable(),
      topCategory: Category.nullable(),
      noSpendDays: z.number().int().min(0),
      bucketsWithinPlan: z.number().int().min(0).nullable(),
      bucketsPlanned: z.number().int().min(0).nullable(),
      rollCarriedPaise: Paise.nullable(),
    }),
    z.object({
      kind: z.literal('report_card'),
      reportCard: ReportCard,
      previousOverall: OverallGrade.nullable(),
    }),
    z.object({ kind: z.literal('money_type'), moneyType: MoneyTypeCard }),
    z.object({
      kind: z.literal('next_month'),
      next: NextMilestone,
      levelChange: z.object({ from: Identity, to: Identity }).nullable(),
    }),
  ])
  .openapi('MonthlyReadCard');

export const MonthlyRead = z
  .object({
    cycle: CycleSpan,
    soFar: z.boolean(),
    updatedWithLateEntries: z.boolean(),
    coveredDays: z
      .number()
      .int()
      .positive()
      .optional()
      .openapi({
        description:
          "Days this read covers, from the tracker's start to the cycle's end, or to today while the cycle is open, both included. " +
          'Sent only when that is fewer than the days in the cycle (a short first cycle).',
      }),
    levelRiseAssessmentId: Uuid.optional().openapi({
      description:
        "The assessment whose level rise this read reports (the next-month card's `levelChange`). " +
        'Left out when the level did not rise.',
    }),
    theme: ThemeKey,
    cards: z
      .array(MonthlyReadCard)
      .max(5)
      .openapi({ description: 'A card appears only with enough data.' }),
    createdAt: Timestamp,
  })
  .openapi('MonthlyRead', {
    description: '"Your month" (prd-v1.md §8.9). Kind voice; no amounts on share cards.',
  });

export const getMonthlyRead = createRoute({
  method: 'get',
  path: '/insights/monthly-read',
  operationId: 'getMonthlyRead',
  tags: ['insights'],
  summary: 'The monthly read for a closed cycle, or "your month so far"',
  security: bearerAuth,
  request: { query: CycleQuery },
  responses: {
    200: { description: 'The monthly read.', content: json(MonthlyRead) },
    ...errors(400, 401, 403, 404),
  },
});

export const listMonthlyReads = createRoute({
  method: 'get',
  path: '/insights/monthly-reads',
  operationId: 'listMonthlyReads',
  tags: ['insights'],
  summary: 'Past monthly reads, newest first',
  security: bearerAuth,
  responses: {
    200: {
      description: 'Monthly reads.',
      content: json(
        z.object({ reads: z.array(z.object({ cycle: CycleSpan, createdAt: Timestamp })) }),
      ),
    },
    ...errors(401, 403),
  },
});
