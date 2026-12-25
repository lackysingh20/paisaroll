import { createRoute, z } from '@hono/zod-openapi';
import {
  bearerAuth,
  Category,
  Coins,
  Cursor,
  errors,
  IdempotencyHeaders,
  IsoDate,
  json,
  MAX_AMOUNT_PAISE,
  PageQuery,
  Paise,
  PositivePaise,
  Timestamp,
  Uuid,
} from '../common';
import { Identity } from './assessment';
import { Entry } from './entries';

/**
 * Goals and bills (prd-v1.md §6.16–6.17, §7). Online only (offline-sync.md §1). Writes that move
 * money or coins take an Idempotency-Key header.
 */

export const GoalTile = z
  .enum(['emergency_fund', 'new_phone', 'trip', 'bike', 'wedding', 'education', 'other'])
  .openapi('GoalTile', {
    description: 'emergency_fund is the system goal; the rest are custom (SH §10.2).',
  });

export const Milestone = z.union([z.literal(25), z.literal(50), z.literal(75), z.literal(100)]);

export const Goal = z
  .object({
    id: Uuid,
    kind: z.enum(['emergency', 'custom']),
    tile: GoalTile,
    name: z.string(),
    targetPaise: PositivePaise,
    savedPaise: Paise.openapi({ description: 'Opening amount + deposits − withdrawals.' }),
    openingPaise: Paise.openapi({
      description:
        'Emergency fund only: the quiz answer it started from; not a deposit (prd-v1.md §7.6 rule 1).',
    }),
    targetDate: IsoDate.nullable().openapi({
      description: 'Custom goals; the emergency fund uses the plan ETA.',
    }),
    etaMonths: z
      .number()
      .int()
      .nullable()
      .openapi({ description: 'Emergency fund: months to the target at the plan rate.' }),
    monthlyTargetPaise: Paise,
    dailyTargetPaise: Paise,
    milestonesReached: z.array(Milestone),
    status: z.enum(['active', 'achieved']),
    createdAt: Timestamp,
    achievedAt: Timestamp.nullable(),
  })
  .openapi('Goal');

export const listGoals = createRoute({
  method: 'get',
  path: '/goals',
  operationId: 'listGoals',
  tags: ['goals'],
  summary: 'Active and achieved goals',
  security: bearerAuth,
  request: { query: PageQuery },
  responses: {
    200: {
      description: 'Goals.',
      content: json(z.object({ goals: z.array(Goal), nextCursor: Cursor.nullable() })),
    },
    ...errors(400, 401, 403),
  },
});

/** ₹500–₹50,00,000 (SH §10.2). */
const GoalTarget = Paise.min(50_000).max(500_000_000);
const GoalName = z.string().trim().min(2).max(30);

export const CreateGoalRequest = z
  .discriminatedUnion('kind', [
    z.object({ kind: z.literal('emergency') }).openapi({
      description: 'Target from the next milestone, opening from the quiz (prd-v1.md §7.6 rule 1).',
    }),
    z.object({
      kind: z.literal('custom'),
      tile: GoalTile.exclude(['emergency_fund']),
      name: GoalName,
      targetPaise: GoalTarget,
      targetDate: IsoDate,
    }),
  ])
  .openapi('CreateGoalRequest');

export const createGoal = createRoute({
  method: 'post',
  path: '/goals',
  operationId: 'createGoal',
  tags: ['goals'],
  summary: 'Start a goal',
  description:
    'Emergency fund plus up to 5 custom goals (SH §11.3): 409 goal_limit_reached or emergency_goal_exists. ' +
    'A retry with the same Idempotency-Key returns the goal it made; the key on another goal is 409 idempotency_key_reused. ' +
    'The emergency fund needs a known salary, from the quiz or from setup (404 quiz_not_taken); without the quiz it starts at zero. The first goal earns one-time coins.',
  security: bearerAuth,
  request: {
    headers: IdempotencyHeaders.partial(),
    body: { content: json(CreateGoalRequest), required: true },
  },
  responses: {
    201: { description: 'Created.', content: json(Goal) },
    ...errors(400, 401, 403, 404, 409),
  },
});

export const UpdateGoalRequest = z
  .object({
    name: GoalName.optional(),
    targetPaise: GoalTarget.optional(),
    targetDate: IsoDate.optional(),
  })
  .openapi('UpdateGoalRequest', {
    description:
      'Custom goals only; the emergency fund target steps up by itself. Lowering a target within 30 days of a ' +
      'reward reverses the unspent reward coins (SH §13.4; conflict-log 34).',
  });

export const updateGoal = createRoute({
  method: 'patch',
  path: '/goals/{id}',
  operationId: 'updateGoal',
  tags: ['goals'],
  summary: 'Edit a goal',
  security: bearerAuth,
  request: {
    params: z.object({ id: Uuid }),
    body: { content: json(UpdateGoalRequest), required: true },
  },
  responses: {
    200: { description: 'The goal.', content: json(Goal) },
    ...errors(400, 401, 403, 404, 409),
  },
});

export const deleteGoal = createRoute({
  method: 'delete',
  path: '/goals/{id}',
  operationId: 'deleteGoal',
  tags: ['goals'],
  summary: 'Delete a goal',
  description:
    'Saved money returns to the spending balance. Unspent reward coins from the last 30 days are reversed.',
  security: bearerAuth,
  request: { params: z.object({ id: Uuid }) },
  responses: {
    204: { description: 'Deleted.' },
    ...errors(400, 401, 403, 404),
  },
});

export const GoalDeposit = z
  .object({
    id: Uuid,
    amountPaise: Paise.openapi({ description: 'Negative for a withdrawal.' }),
    depositDate: IsoDate,
    createdAt: Timestamp,
  })
  .openapi('GoalDeposit');

export const listGoalDeposits = createRoute({
  method: 'get',
  path: '/goals/{id}/deposits',
  operationId: 'listGoalDeposits',
  tags: ['goals'],
  summary: 'Deposits and withdrawals, newest first',
  security: bearerAuth,
  request: { params: z.object({ id: Uuid }), query: PageQuery },
  responses: {
    200: {
      description: 'A page of deposits.',
      content: json(z.object({ deposits: z.array(GoalDeposit), nextCursor: Cursor.nullable() })),
    },
    ...errors(400, 401, 403, 404),
  },
});

export const CreateDepositRequest = z
  .object({
    direction: z.enum(['deposit', 'withdrawal']),
    amountPaise: PositivePaise.max(MAX_AMOUNT_PAISE),
    depositDate: IsoDate.openapi({
      description:
        'Today by default; within the current cycle, or up to 7 days after the previous cycle closed (conflict-log row 106).',
    }),
    recordedAt: Timestamp.optional().openapi({
      description:
        'Device clock when the user saved it. Send it with clientTime: a deposit that arrives more than ' +
        '5 minutes later is a background one, so a milestone or level rise is announced by push. ' +
        'Without both, the deposit counts as made in the app.',
    }),
    clientTime: Timestamp.optional().openapi({ description: 'Device clock at send.' }),
  })
  .openapi('CreateDepositRequest');

export const createGoalDeposit = createRoute({
  method: 'post',
  path: '/goals/{id}/deposits',
  operationId: 'createGoalDeposit',
  tags: ['goals'],
  summary: 'Add money to a goal or take it out',
  description:
    'Moves money between spending money and the goal (prd-v1.md §6.18 rule 2). A withdrawal above the saved amount ' +
    'gets 422 withdrawal_exceeds_saved. An emergency-fund change re-runs the assessment.',
  security: bearerAuth,
  request: {
    params: z.object({ id: Uuid }),
    headers: IdempotencyHeaders,
    body: { content: json(CreateDepositRequest), required: true },
  },
  responses: {
    201: {
      description: 'Saved.',
      content: json(
        z.object({
          deposit: GoalDeposit,
          goal: Goal,
          milestonesCrossed: z.array(Milestone),
          coinsAwarded: Coins.min(0),
          levelChange: z.object({ from: Identity, to: Identity }).nullable(),
        }),
      ),
    },
    ...errors(400, 401, 403, 404, 409, 422),
  },
});

// ---- bills ----

export const Bill = z
  .object({
    id: Uuid,
    name: z.string(),
    amountPaise: PositivePaise,
    dueDay: z.number().int().min(1).max(31),
    repeatsMonthly: z.boolean(),
    category: Category,
    remind: z.boolean(),
    source: z.enum(['manual', 'statement']),
    nextDueDate: IsoDate,
    current: z
      .object({
        dueDate: IsoDate,
        status: z.enum(['unpaid', 'paid', 'skipped']),
        settledOn: IsoDate.nullable(),
      })
      .openapi({
        description: 'This cycle’s occurrence. Paid and skipped bills reset at the next due date.',
      }),
  })
  .openapi('Bill');

export const listBills = createRoute({
  method: 'get',
  path: '/bills',
  operationId: 'listBills',
  tags: ['bills'],
  summary: 'Bills and EMIs, unpaid first by due date',
  security: bearerAuth,
  request: { query: PageQuery },
  responses: {
    200: {
      description: 'Bills.',
      content: json(z.object({ bills: z.array(Bill), nextCursor: Cursor.nullable() })),
    },
    ...errors(400, 401, 403),
  },
});

export const BillInput = z
  .object({
    name: z.string().trim().min(2).max(30).openapi({ description: 'Appears in reminders.' }),
    amountPaise: Paise.min(100).max(100_000_000),
    dueDay: z.number().int().min(1).max(31),
    repeatsMonthly: z.boolean().default(true),
    category: Category.default('bills'),
    remind: z.boolean().default(true),
  })
  .openapi('BillInput');

/**
 * PATCH body: only the fields sent change. Written out without BillInput's defaults, because zod
 * applies defaults inside `.partial()`, which would reset unsent fields.
 */
export const BillUpdate = z
  .object({
    name: BillInput.shape.name,
    amountPaise: BillInput.shape.amountPaise,
    dueDay: BillInput.shape.dueDay,
    repeatsMonthly: z.boolean(),
    category: Category,
    remind: z.boolean(),
  })
  .partial()
  .openapi('BillUpdate');

export const createBill = createRoute({
  method: 'post',
  path: '/bills',
  operationId: 'createBill',
  tags: ['bills'],
  summary: 'Add a bill or EMI',
  description:
    'A retry with the same Idempotency-Key returns the bill it made; the key on another bill is 409 idempotency_key_reused.',
  security: bearerAuth,
  request: {
    headers: IdempotencyHeaders.partial(),
    body: { content: json(BillInput), required: true },
  },
  responses: {
    201: { description: 'Created.', content: json(Bill) },
    ...errors(400, 401, 403, 409),
  },
});

export const updateBill = createRoute({
  method: 'patch',
  path: '/bills/{id}',
  operationId: 'updateBill',
  tags: ['bills'],
  summary: 'Edit a bill',
  security: bearerAuth,
  request: {
    params: z.object({ id: Uuid }),
    body: { content: json(BillUpdate), required: true },
  },
  responses: {
    200: { description: 'The bill.', content: json(Bill) },
    ...errors(400, 401, 403, 404),
  },
});

export const deleteBill = createRoute({
  method: 'delete',
  path: '/bills/{id}',
  operationId: 'deleteBill',
  tags: ['bills'],
  summary: 'Delete a bill',
  security: bearerAuth,
  request: { params: z.object({ id: Uuid }) },
  responses: {
    204: { description: 'Deleted.' },
    ...errors(400, 401, 403, 404),
  },
});

export const MarkBillPaidRequest = z
  .object({
    record: z
      .enum(['spend', 'card_bill_payment'])
      .default('spend')
      .openapi({
        description:
          'spend: add the amount as a spend. card_bill_payment: the card purchases were already logged one by one, so ' +
          'only a record is kept and the balance does not change (categories.md §8.5, Proposed).',
      }),
    amountPaise: Paise.min(100).max(100_000_000).optional(),
    category: Category.optional().openapi({ description: 'Defaults to the bill’s category.' }),
    paidOn: IsoDate.optional(),
  })
  .openapi('MarkBillPaidRequest');

export const markBillPaid = createRoute({
  method: 'post',
  path: '/bills/{id}/paid',
  operationId: 'markBillPaid',
  tags: ['bills'],
  summary: 'Mark this cycle’s bill paid',
  description:
    'The new entry also reaches the phone through GET /entries. 409 bill_already_settled.',
  security: bearerAuth,
  request: {
    params: z.object({ id: Uuid }),
    headers: IdempotencyHeaders,
    body: { content: json(MarkBillPaidRequest), required: true },
  },
  responses: {
    200: { description: 'Paid.', content: json(z.object({ bill: Bill, entry: Entry.nullable() })) },
    ...errors(400, 401, 403, 404, 409),
  },
});

export const skipBill = createRoute({
  method: 'post',
  path: '/bills/{id}/skip',
  operationId: 'skipBill',
  tags: ['bills'],
  summary: 'Skip this month',
  security: bearerAuth,
  request: { params: z.object({ id: Uuid }) },
  responses: {
    200: { description: 'Skipped.', content: json(Bill) },
    ...errors(400, 401, 403, 404, 409),
  },
});
