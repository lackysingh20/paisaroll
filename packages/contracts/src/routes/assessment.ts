import { createRoute, z } from '@hono/zod-openapi';
import {
  bearerAuth,
  Cursor,
  errors,
  IsoDate,
  json,
  MAX_AMOUNT_PAISE,
  MAX_DB_INT,
  PageQuery,
  Paise,
  Timestamp,
  Uuid,
} from '../common';

/**
 * Quiz answers, assessment and monthly plan (master plan §3 A; engine-spec.md §2). The engine runs
 * on the phone for the quiz and reveal; the server re-runs it on save and is the source of truth.
 * Nothing here carries the internal score, weights, thresholds, points, plank counts or a numeric
 * level (product rule 1).
 */

const answer = <T extends z.ZodType>(name: string, value: T, description: string) =>
  z
    .discriminatedUnion('status', [
      z.object({ status: z.literal('known'), value }),
      z.object({ status: z.literal('unknown') }),
      z.object({ status: z.literal('not_applicable') }),
    ])
    .openapi(name, {
      description: `${description} "unknown" is "Not sure" and is never read as zero (product rule 2).`,
    });

const AnswerPaise = answer(
  'AnswerPaise',
  Paise.min(0).max(MAX_AMOUNT_PAISE),
  'An amount in paise. "not_applicable" is a confirmed ₹0 (no loan, no dependants).',
);
const AnswerBoolean = answer(
  'AnswerBoolean',
  z.boolean(),
  'Yes or no. "not_applicable" removes the component (engine-spec.md §2.1).',
);
const AnswerAge = answer('AnswerAge', z.number().int().min(0).max(120), 'Age in whole years.');
const AnswerCity = answer(
  'AnswerCity',
  z.string().min(1).max(60),
  'A city from the quiz list (data/benchmarks city factors) or "Other".',
);

export const FinancialAnswers = z
  .object({
    age: AnswerAge,
    city: AnswerCity,
    salary: AnswerPaise.openapi({ description: 'Monthly in-hand salary.' }),
    extraIncome: AnswerPaise,
    expenses: z.object({
      homeBills: AnswerPaise,
      dailyNeeds: AnswerPaise,
      family: AnswerPaise,
      emis: AnswerPaise,
      lifestyle: AnswerPaise,
    }),
    insurance: z.object({
      selfHealth: AnswerBoolean,
      familyHealth: AnswerBoolean,
      term: AnswerBoolean,
      premium: AnswerPaise,
    }),
    emergencyFund: AnswerPaise,
    monthlyInvestments: AnswerPaise,
  })
  .openapi('FinancialAnswers', {
    description:
      'The five quiz steps (PR-BRD §01; engine-spec.md §2.1). One source of truth per answer.',
  });

export const FinancialProfile = z
  .object({
    version: z.number().int().positive().openapi({ description: 'Increases with every save.' }),
    answers: FinancialAnswers,
    updatedAt: Timestamp,
  })
  .openapi('FinancialProfile');

export const getFinancialProfile = createRoute({
  method: 'get',
  path: '/profile/financial',
  operationId: 'getFinancialProfile',
  tags: ['assessment'],
  summary: 'The latest saved quiz answers',
  description:
    'Pre-fills P-PlanInputs. 404 quiz_not_taken on the skip path until the quiz is done.',
  security: bearerAuth,
  responses: {
    200: { description: 'The answers.', content: json(FinancialProfile) },
    ...errors(401, 403, 404),
  },
});

export const Identity = z
  .enum(['rookie', 'grinder', 'strategist', 'money_master', 'high_roller'])
  .openapi('Identity', {
    description:
      'Display names live in config (D11). The order is the ladder; no number is attached.',
  });

export const CapKey = z
  .enum([
    'no_income',
    'basic_living',
    'overspend',
    'self_health',
    'ef1',
    'term',
    'ef3',
    'ef6',
    'family_health',
    'unconfirmed',
  ])
  .openapi('CapKey', { description: 'Why the identity is held where it is (PR-ID §3).' });

export const StepKey = z
  .enum([
    'deficit',
    'essentials',
    'health',
    'term',
    'emergency',
    'investments',
    'lifestyle',
    'roll',
    'grow',
  ])
  .openapi('StepKey');

export const Step = z
  .object({
    key: StepKey,
    confirm: z
      .boolean()
      .openapi({ description: 'A "confirm your …" step because an answer was "Not sure".' }),
    amountPaise: Paise.nullable(),
    fixedCostsGapPaise: Paise.optional(),
    missing: z.enum(['self', 'family', 'both']).optional(),
    targetPaise: Paise.optional(),
    monthlyPaise: Paise.optional(),
    monthsCoveredTenths: z
      .number()
      .int()
      .optional()
      .openapi({ description: 'Months of salary the emergency fund covers, × 10.' }),
    capacityPaise: Paise.optional(),
    currentPaise: Paise.optional(),
    budgetPaise: Paise.optional(),
    emergencyComplete: z.boolean().optional(),
  })
  .openapi('Step', { description: 'A next step (PR-BRD §07). At most 3, the first highlighted.' });

export const NextMilestone = z
  .object({
    next: Identity.nullable().openapi({ description: 'Null at The High Roller.' }),
    kind: z.enum(['clear_caps', 'improve', 'stay']),
    actions: z.array(
      z.object({
        cap: CapKey,
        confirm: z.boolean(),
        amountPaise: Paise.nullable(),
        monthlyPaise: Paise.nullable(),
        etaMonths: z.number().int().nullable(),
      }),
    ),
    step: StepKey.nullable(),
    keepInvestingPaise: Paise.nullable(),
  })
  .openapi('NextMilestone', {
    description: 'The next identity and how to reach it (engine-spec.md §8.6).',
  });

export const Obstacle = z
  .enum([
    'deficit',
    'essentials',
    'debt',
    'health',
    'term',
    'emergency',
    'investing',
    'lifestyle',
    'unplanned',
  ])
  .openapi('Obstacle', { description: 'The highest-priority real gap (PR-BR §2).' });

export const Bridge = z
  .object({
    stage: z.enum(['no_quiz', 'rookie', 'grinder', 'strategist', 'money_master', 'high_roller']),
    obstacle: Obstacle.nullable().openapi({ description: 'Null when The High Roller crosses.' }),
  })
  .openapi('Bridge', {
    description: 'A stage key only. The scene renderer maps it to art; the API never sends counts.',
  });

export const AssessmentFlag = z
  .enum([
    'age_unsupported',
    'city_unsupported',
    'salary_unknown',
    'insufficient_income',
    'expense_benchmark_unavailable',
    'reference_extrapolated',
    'expenses_incomplete',
    'premium_unknown',
    'emergency_unknown',
    'investments_unknown',
    'extra_income_not_in_targets',
    'check_dependents',
  ])
  .openapi('AssessmentFlag');

export const PlanLines = z
  .object({
    essentialsPaise: Paise,
    emergencyPaise: Paise,
    lifestylePaise: Paise,
    rollPaise: Paise,
    investmentPaise: Paise.openapi({ description: 'Planned capacity; never counted as done.' }),
    deficitPaise: Paise,
    emergencyTargetPaise: Paise,
    rollCapPaise: Paise,
    emergencyComplete: z.boolean(),
    extraIncomePaise: Paise.openapi({ description: 'Shown separately; not in V1 targets.' }),
  })
  .openapi('PlanLines', { description: 'The monthly plan lines (PR-BRD §03).' });

export const AssessmentTrigger = z
  .enum([
    'quiz_completed',
    'plan_inputs_saved',
    'salary_changed',
    'emergency_goal_changed',
    'statement_salary_applied',
    'cycle_close',
  ])
  .openapi('AssessmentTrigger', {
    description: 'Recalculation triggers (PR-BRD §04; prd-v1.md §4.10 rule 7).',
  });

export const Assessment = z
  .object({
    id: Uuid,
    identity: Identity,
    previousIdentity: Identity.nullable().openapi({
      description:
        'The identity before this assessment, for the level-up moment (or I08 after a level-down).',
    }),
    provisional: z.boolean(),
    reasons: z.array(z.object({ cap: CapKey, confirm: z.boolean() })),
    plan: PlanLines,
    next: NextMilestone,
    steps: z.array(Step).max(3),
    bridge: Bridge,
    flags: z.array(AssessmentFlag),
    trigger: AssessmentTrigger,
    engineVersion: z.string(),
    benchmarkVersion: z.string(),
    assessedAt: Timestamp,
  })
  .openapi('Assessment');

export const SaveFinancialProfileRequest = z
  .object({
    answers: FinancialAnswers,
    source: z.enum(['quiz', 'plan_inputs']),
    baseVersion: z.number().int().positive().max(MAX_DB_INT).nullable().openapi({
      description:
        'The profile version these answers were edited from; null for the first save. A stale version gets 409.',
    }),
  })
  .openapi('SaveFinancialProfileRequest');

export const saveFinancialProfile = createRoute({
  method: 'put',
  path: '/profile/financial',
  operationId: 'saveFinancialProfile',
  tags: ['assessment'],
  summary: 'Save quiz answers and re-run the assessment',
  description:
    'Stores a new profile version and a new assessment. Age under 18 gets 422 under_18 and starts the under-18 ' +
    'path (prd-v1.md §4.10 rule 12). A salary change takes effect in the plan from the next salary day (rule 8).',
  security: bearerAuth,
  request: { body: { content: json(SaveFinancialProfileRequest), required: true } },
  responses: {
    200: {
      description: 'The saved profile and the new assessment.',
      content: json(z.object({ profile: FinancialProfile, assessment: Assessment })),
    },
    ...errors(400, 401, 403, 409, 422),
  },
});

export const getAssessment = createRoute({
  method: 'get',
  path: '/assessment',
  operationId: 'getAssessment',
  tags: ['assessment'],
  summary: 'The latest assessment',
  description: '404 quiz_not_taken on the skip path (D2); the app shows the no-quiz bridge.',
  security: bearerAuth,
  responses: {
    200: { description: 'The assessment.', content: json(Assessment) },
    ...errors(401, 403, 404),
  },
});

export const CycleSpan = z
  .object({ start: IsoDate, end: IsoDate })
  .openapi('CycleSpan', { description: 'Salary day to the day before the next salary day.' });

export const MonthlyPlan = z
  .object({
    cycle: CycleSpan,
    status: z.enum(['open', 'closed']),
    provisional: z.boolean(),
    assessmentId: Uuid,
    planned: PlanLines,
    roll: z.object({
      openingPaise: Paise,
      contributionPaise: Paise,
      spentPaise: Paise.openapi({
        description: 'Lifestyle spend above the plan, drawn from the Roll (D5).',
      }),
      closingPaise: Paise.nullable().openapi({ description: 'Set when the cycle closes.' }),
      excessPaise: Paise.openapi({
        description: 'Spend beyond the Roll. The Roll never goes negative.',
      }),
    }),
    emergency: z.object({ openingPaise: Paise, contributionPaise: Paise }),
  })
  .openapi('MonthlyPlan', {
    description:
      'Planned amounts for one cycle. Actuals are separate (product rule 4): see /insights/summary.',
  });

export const getCurrentPlan = createRoute({
  method: 'get',
  path: '/plan/current',
  operationId: 'getCurrentPlan',
  tags: ['assessment'],
  summary: "This cycle's plan and Monthly Roll",
  description: '404 quiz_not_taken on the skip path; 404 tracker_not_set_up before tracker setup.',
  security: bearerAuth,
  responses: {
    200: { description: 'The plan.', content: json(MonthlyPlan) },
    ...errors(401, 403, 404),
  },
});

export const listPlanHistory = createRoute({
  method: 'get',
  path: '/plan/history',
  operationId: 'listPlanHistory',
  tags: ['assessment'],
  summary: 'Plans of earlier cycles, newest first',
  security: bearerAuth,
  request: { query: PageQuery },
  responses: {
    200: {
      description: 'A page of plans.',
      content: json(z.object({ plans: z.array(MonthlyPlan), nextCursor: Cursor.nullable() })),
    },
    ...errors(400, 401, 403),
  },
});
