import { createRoute, z } from '@hono/zod-openapi';
import {
  bearerAuth,
  Bucket,
  Category,
  Cursor,
  errors,
  IsoDate,
  json,
  PageQuery,
  Paise,
  Timestamp,
} from '../common';

/**
 * Tracker setup, balance, the money card and categories (prd-v1.md §6; engine-spec.md §11). The
 * phone computes the same numbers for instant display; the server's values win after sync
 * (prd-v1.md §6.18 rule 11).
 */

const SalaryDay = z.number().int().min(1).max(31).openapi({
  description: 'Day of the month; 29–31 in a short month means its last day (SH §10.7).',
});

/** ₹0–₹50,00,000 (prd-v1.md §6.3). */
const BalancePaise = Paise.min(0).max(500_000_000);

export const TrackerProfile = z
  .object({
    salaryDay: SalaryDay,
    nextSalaryDay: SalaryDay.nullable().openapi({
      description:
        'A changed salary day waiting for the next cycle; the current cycle keeps its end (Proposed).',
    }),
    balance: z.object({ amountPaise: Paise, updatedAt: Timestamp }),
    trackingSince: IsoDate,
    setUpAt: Timestamp,
    salaryPaise: Paise.nullable().openapi({
      description:
        'The known monthly salary, from the quiz or given at setup; null when it is "Not sure". ' +
        'Lets the quiz pre-fill it on the skip path, where GET /profile/financial is 404 (prd-v1.md §4.3 rule 9).',
    }),
  })
  .openapi('TrackerProfile');

export const getTrackerProfile = createRoute({
  method: 'get',
  path: '/tracker/profile',
  operationId: 'getTrackerProfile',
  tags: ['tracker'],
  summary: 'Tracker settings',
  description: '404 tracker_not_set_up until setup is done.',
  security: bearerAuth,
  responses: {
    200: { description: 'The tracker profile.', content: json(TrackerProfile) },
    ...errors(401, 403, 404),
  },
});

export const SaveTrackerProfileRequest = z
  .object({
    salaryDay: SalaryDay,
    salaryPaise: Paise.min(100_000)
      .max(100_000_000)
      .optional()
      .openapi({
        description:
          '₹1,000–₹10,00,000. Required at setup only when the quiz has no known salary (skip path or "Not sure"); ' +
          'never asked twice. When given later it is a salary change: a new profile version and assessment, and the ' +
          'plan changes from the next salary day (prd-v1.md §4.10 rule 8).',
      }),
    balancePaise: BalancePaise.optional().openapi({
      description:
        'Money in the bank today. Required at setup; refused afterwards (use PUT /tracker/balance).',
    }),
  })
  .openapi('SaveTrackerProfileRequest');

export const saveTrackerProfile = createRoute({
  method: 'put',
  path: '/tracker/profile',
  operationId: 'saveTrackerProfile',
  tags: ['tracker'],
  summary: 'Set up the tracker, or change salary or salary day',
  description: 'The first save is setup and earns the one-time setup coins (SH §13.3).',
  security: bearerAuth,
  request: { body: { content: json(SaveTrackerProfileRequest), required: true } },
  responses: {
    200: { description: 'The saved profile.', content: json(TrackerProfile) },
    ...errors(400, 401, 403),
  },
});

export const Cycle = z
  .object({
    start: IsoDate,
    end: IsoDate,
    nextSalaryDate: IsoDate,
    status: z.enum(['open', 'closed']),
    lateEntriesUntil: IsoDate.nullable().openapi({
      description:
        'A closed cycle accepts entries until this date, 7 days after its close (conflict-log 63).',
    }),
  })
  .openapi('Cycle');

export const TrackerSummary = z
  .object({
    asOf: Timestamp,
    cycle: Cycle,
    balancePaise: Paise.openapi({ description: 'Spending money now. Can be negative.' }),
    balanceUpdatedAt: Timestamp,
    outdated: z.enum(['salary_not_credited', 'stale']).nullable().openapi({
      description: 'Why the balance needs updating (SH §10.6–10.7), or null.',
    }),
    billsDuePaise: Paise.openapi({ description: 'Unpaid bills due before the next salary day.' }),
    setAsidePaise: Paise.openapi({
      description: 'Planned set-asides not yet made this cycle (prd-v1.md §6.18 rule 5).',
    }),
    leftUntilSalaryPaise: Paise,
    perDayPaise: Paise.min(0),
    daysToSalary: z.number().int().min(1).openapi({ description: 'Today included.' }),
    spentPaise: Paise,
    incomePaise: Paise,
    lifestyleLeftPaise: Paise.nullable().openapi({
      description: 'Lifestyle plan + Roll available − lifestyle spent; null without a quiz plan.',
    }),
    beyondRollPaise: Paise.openapi({
      description: 'Lifestyle spend beyond the Roll (D5); 0 when none.',
    }),
  })
  .openapi('TrackerSummary', {
    description: 'The money card on Home and Spends (prd-v1.md §6.2, §6.6).',
  });

export const getTrackerSummary = createRoute({
  method: 'get',
  path: '/tracker/summary',
  operationId: 'getTrackerSummary',
  tags: ['tracker'],
  summary: 'Left until salary, ₹ a day and this cycle so far',
  security: bearerAuth,
  responses: {
    200: { description: 'The summary.', content: json(TrackerSummary) },
    ...errors(401, 403, 404),
  },
});

export const UpdateBalanceRequest = z
  .object({ amountPaise: BalancePaise })
  .openapi('UpdateBalanceRequest');

export const updateBalance = createRoute({
  method: 'put',
  path: '/tracker/balance',
  operationId: 'updateBalance',
  tags: ['tracker'],
  summary: 'Update the bank balance',
  description:
    'Resets the balance base and clears the outdated state (SH §10.6–10.7). Needs internet.',
  security: bearerAuth,
  request: { body: { content: json(UpdateBalanceRequest), required: true } },
  responses: {
    200: { description: 'The new summary.', content: json(TrackerSummary) },
    ...errors(400, 401, 403, 404),
  },
});

export const listCycles = createRoute({
  method: 'get',
  path: '/cycles',
  operationId: 'listCycles',
  tags: ['tracker'],
  summary: 'Every cycle since tracking started, newest first',
  security: bearerAuth,
  request: { query: PageQuery },
  responses: {
    200: {
      description: 'Cycles.',
      content: json(z.object({ cycles: z.array(Cycle), nextCursor: Cursor.nullable() })),
    },
    ...errors(400, 401, 403, 404),
  },
});

export const CategoryMap = z
  .object({
    categories: z.array(z.object({ category: Category, bucket: Bucket, isDefault: z.boolean() })),
    effectiveFrom: IsoDate.openapi({
      description:
        'Changes apply from the current cycle; closed cycles keep their map (categories.md §5).',
    }),
  })
  .openapi('CategoryMap');

export const getCategoryMap = createRoute({
  method: 'get',
  path: '/categories/map',
  operationId: 'getCategoryMap',
  tags: ['tracker'],
  summary: 'Which bucket each category counts in',
  security: bearerAuth,
  responses: {
    200: { description: 'The map.', content: json(CategoryMap) },
    ...errors(401, 403),
  },
});

export const SetCategoryMapRequest = z
  .object({
    remaps: z
      .array(z.object({ category: Category, bucket: Bucket }))
      .max(11)
      .openapi({
        description: 'Every category that differs from the default. Empty resets to the default.',
      }),
  })
  .openapi('SetCategoryMapRequest');

export const setCategoryMap = createRoute({
  method: 'put',
  path: '/categories/map',
  operationId: 'setCategoryMap',
  tags: ['tracker'],
  summary: 'Move categories between buckets',
  security: bearerAuth,
  request: { body: { content: json(SetCategoryMapRequest), required: true } },
  responses: {
    200: { description: 'The new map.', content: json(CategoryMap) },
    ...errors(400, 401, 403),
  },
});
