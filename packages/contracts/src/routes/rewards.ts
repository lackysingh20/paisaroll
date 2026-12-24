import { createRoute, z } from '@hono/zod-openapi';
import {
  bearerAuth,
  Coins,
  Cursor,
  errors,
  IdempotencyHeaders,
  IsoDate,
  json,
  PageQuery,
  Paise,
  Timestamp,
  Uuid,
} from '../common';
import { StepKey } from './assessment';

/**
 * Streaks, freezes, coins, badges, Wrap themes, referrals and the weekly check-in (prd-v1.md §9).
 * All server-authoritative (offline-sync.md §10). Coins have no cash value, can't be bought with
 * money and are never shown as rupees (product rule 7).
 */

export const Streak = z
  .object({
    current: z.number().int().min(0).openapi({ description: 'Consecutive IST days logged.' }),
    best: z.number().int().min(0),
    freezesHeld: z.number().int().min(0).max(2),
    todayLogged: z.boolean(),
    lastLoggedDay: IsoDate.nullable(),
  })
  .openapi('Streak', { description: 'Strict daily streak with coin-bought freezes (D6).' });

export const StreakDay = z
  .object({
    date: IsoDate,
    state: z.enum(['logged', 'frozen', 'none', 'today']).openapi({
      description:
        '`logged`: an entry or a "No spend today" mark counted. `frozen`: a streak freeze covered ' +
        'the day. `none`: nothing logged, or before the account. `today`: today, with nothing ' +
        'logged so far; once something is, today is `logged`.',
    }),
  })
  .openapi('StreakDay');

export const StreakWeek = Streak.extend({
  days: z
    .array(StreakDay)
    .length(7)
    .openapi({ description: 'The last 7 IST days, oldest first. The last one is always today.' }),
}).openapi('StreakWeek', { description: 'The streak with its last 7 days (Q37).' });

export const getStreak = createRoute({
  method: 'get',
  path: '/streak',
  operationId: 'getStreak',
  tags: ['rewards'],
  summary: 'The streak, freezes held and the last 7 days',
  security: bearerAuth,
  responses: {
    200: { description: 'The streak.', content: json(StreakWeek) },
    ...errors(401, 403),
  },
});

export const CoinEarnReason = z
  .enum([
    'tracker_setup',
    'first_goal',
    'goal_milestone',
    'goal_achieved',
    'streak_week',
    'no_spend_day',
    'lifestyle_within_plan',
    'balance_fresh',
    'weekly_checkin',
    'referral',
    'support_adjustment',
  ])
  .openapi('CoinEarnReason', { description: 'Earn rules: prd-v1.md §9.9.' });

export const CoinBalance = z
  .object({
    balance: Coins.min(0).openapi({ description: 'Always computed from the ledger (SH §13.7).' }),
    nextExpiry: z.object({ coins: Coins, on: IsoDate }).nullable(),
    tasks: z
      .array(
        z.object({
          reason: CoinEarnReason,
          coins: Coins,
          state: z.enum(['available', 'in_progress', 'earned']),
          progress: z.object({ done: z.number().int(), total: z.number().int() }).nullable(),
        }),
      )
      .max(4)
      .openapi({ description: 'Up to 4 live ways to earn (prd-v1.md §9.2).' }),
    pendingCoins: Coins.min(0)
      .optional()
      .openapi({
        description:
          'Coins earned but not yet credited: referral rewards held for review (prd-v1.md §9.8). ' +
          'Left out when there are none. Never part of the balance. The phone adds its own prediction for unsynced entries ' +
          '(offline-sync.md §10) to show "+N pending".',
      }),
  })
  .openapi('CoinBalance');

export const getCoins = createRoute({
  method: 'get',
  path: '/coins',
  operationId: 'getCoins',
  tags: ['rewards'],
  summary: 'Coin balance, next expiry and ways to earn',
  security: bearerAuth,
  responses: {
    200: { description: 'Coins.', content: json(CoinBalance) },
    ...errors(401, 403),
  },
});

export const CoinEntry = z
  .object({
    id: Uuid,
    type: z.enum(['earn', 'spend', 'expire', 'reverse']),
    reason: z.union([
      CoinEarnReason,
      z.enum(['streak_freeze', 'wrap_theme', 'expiry', 'reversal']),
    ]),
    coins: Coins.openapi({ description: 'Positive for earn, negative otherwise.' }),
    on: IsoDate,
    expiresOn: IsoDate.nullable(),
    detail: z
      .enum([
        'goal_deleted',
        'goal_target_lowered',
        'referral_rejected',
        'support',
        'no_spend_cleared',
      ])
      .nullable()
      .openapi({
        description:
          'Why a reversal happened, in words on screen. `no_spend_cleared`: a spend was logged on a "No spend today" day (conflict-log 70).',
      }),
  })
  .openapi('CoinEntry');

export const listCoinHistory = createRoute({
  method: 'get',
  path: '/coins/history',
  operationId: 'listCoinHistory',
  tags: ['rewards'],
  summary: 'The coin ledger, newest first',
  security: bearerAuth,
  request: { query: PageQuery },
  responses: {
    200: {
      description: 'A page of ledger entries.',
      content: json(z.object({ entries: z.array(CoinEntry), nextCursor: Cursor.nullable() })),
    },
    ...errors(400, 401, 403),
  },
});

export const PendingCoin = z
  .object({
    id: Uuid.openapi({ description: 'Stable id for the item; never names the friend.' }),
    reason: z.enum(['referral']),
    coins: Coins.min(1),
    heldOn: IsoDate.openapi({ description: 'The IST day the referral was held for review.' }),
    expectedOn: IsoDate.openapi({
      description:
        'When a decision is expected (PROPOSED: 7 days after it was held; today once that has passed).',
    }),
  })
  .openapi('PendingCoin');

export const listPendingCoins = createRoute({
  method: 'get',
  path: '/coins/pending',
  operationId: 'listPendingCoins',
  tags: ['rewards'],
  summary: 'Coins earned but held for review, newest first',
  description:
    'Referral rewards held for review (prd-v1.md §9.8, A-07), so coin history can label them pending (§9.3). ' +
    'Their total is `CoinBalance.pendingCoins`. Not part of the balance.',
  security: bearerAuth,
  responses: {
    200: {
      description: 'Held coins.',
      content: json(z.object({ items: z.array(PendingCoin) })),
    },
    ...errors(401, 403),
  },
});

export const buyStreakFreeze = createRoute({
  method: 'post',
  path: '/streak/freezes',
  operationId: 'buyStreakFreeze',
  tags: ['rewards'],
  summary: 'Buy a streak freeze with coins',
  description:
    'Costs coins only, never money; hold at most 2; applied automatically on a missed day (D6). ' +
    '409 max_freezes_held or insufficient_coins.',
  security: bearerAuth,
  request: { headers: IdempotencyHeaders },
  responses: {
    200: {
      description: 'Bought.',
      content: json(z.object({ streak: Streak, coins: CoinBalance })),
    },
    ...errors(400, 401, 403, 409, 422),
  },
});

export const BadgeKey = z
  .enum(['goal_achiever', 'streak_7', 'no_spend_hero', 'saver_10k', 'a_grade', 'squad_builder'])
  .openapi('BadgeKey', { description: 'prd-v1.md §9.7.' });

export const listBadges = createRoute({
  method: 'get',
  path: '/badges',
  operationId: 'listBadges',
  tags: ['rewards'],
  summary: 'All badges, earned or not',
  security: bearerAuth,
  responses: {
    200: {
      description: 'Badges.',
      content: json(
        z.object({
          badges: z.array(z.object({ badge: BadgeKey, earnedAt: Timestamp.nullable() })),
        }),
      ),
    },
    ...errors(401, 403),
  },
});

export const ThemeKey = z
  .enum(['classic', 'sunset', 'royal_night'])
  .openapi('ThemeKey', { description: 'Wrap themes; display names are open question Q4.' });

export const Theme = z
  .object({
    theme: ThemeKey,
    priceCoins: Coins.min(0),
    owned: z.boolean(),
    selected: z.boolean(),
  })
  .openapi('Theme');

export const listThemes = createRoute({
  method: 'get',
  path: '/themes',
  operationId: 'listThemes',
  tags: ['rewards'],
  summary: 'Wrap themes, owned and for coins',
  security: bearerAuth,
  responses: {
    200: { description: 'Themes.', content: json(z.object({ themes: z.array(Theme) })) },
    ...errors(401, 403),
  },
});

export const buyTheme = createRoute({
  method: 'post',
  path: '/themes/{theme}/purchase',
  operationId: 'buyTheme',
  tags: ['rewards'],
  summary: 'Buy a Wrap theme with coins',
  description: 'Bought once, kept forever (SH §13.5). 409 theme_owned or insufficient_coins.',
  security: bearerAuth,
  request: { params: z.object({ theme: ThemeKey }), headers: IdempotencyHeaders },
  responses: {
    200: {
      description: 'Bought.',
      content: json(z.object({ themes: z.array(Theme), coins: CoinBalance })),
    },
    ...errors(400, 401, 403, 409, 422),
  },
});

export const selectTheme = createRoute({
  method: 'put',
  path: '/themes/selected',
  operationId: 'selectTheme',
  tags: ['rewards'],
  summary: 'Choose the theme for monthly reads and share cards',
  security: bearerAuth,
  request: { body: { content: json(z.object({ theme: ThemeKey })), required: true } },
  responses: {
    200: { description: 'Themes.', content: json(z.object({ themes: z.array(Theme) })) },
    ...errors(400, 401, 403, 409),
  },
});

export const Referrals = z
  .object({
    code: z.string(),
    link: z.url().openapi({ example: 'https://paisaroll.com/r/AB12CD34' }),
    rewardCoins: Coins,
    rewardedThisMonth: z.number().int().min(0),
    counts: z
      .object({
        joined: z.number().int().min(0),
        finishingSetup: z.number().int().min(0),
        rewarded: z.number().int().min(0),
        notEligible: z.number().int().min(0),
      })
      .openapi({ description: 'Counts only: no friend names or numbers, and no ranking.' }),
  })
  .openapi('Referrals');

export const getReferrals = createRoute({
  method: 'get',
  path: '/referrals',
  operationId: 'getReferrals',
  tags: ['rewards'],
  summary: 'My invite code and how my invites are doing',
  security: bearerAuth,
  responses: {
    200: { description: 'Referrals.', content: json(Referrals) },
    ...errors(401, 403),
  },
});

export const CheckinCard = z
  .discriminatedUnion('kind', [
    z.object({
      kind: z.literal('your_week'),
      daysLogged: z.number().int().min(0).max(7),
      streak: z.number().int().min(0),
    }),
    z.object({
      kind: z.literal('spending'),
      spentThisWeekPaise: Paise,
      lifestyleLeftPaise: Paise.nullable(),
      lifestylePlannedPaise: Paise.nullable()
        .optional()
        .openapi({
          description:
            "What Lifestyle can use this cycle: the plan's Lifestyle plus the Roll at the start and " +
            'added this month, for the Lifestyle bar (interaction-pass CI1). Null without a plan; ' +
            'absent on check-ins made before this field.',
        }),
    }),
    z.object({
      kind: z.literal('win'),
      win: z.enum(['goal_deposit', 'no_spend_days', 'bucket_within_plan']),
      amountPaise: Paise.nullable(),
      days: z.number().int().nullable(),
    }),
    z.object({ kind: z.literal('try_next'), step: StepKey }),
    z.object({
      kind: z.literal('coming_up'),
      bills: z.array(z.object({ name: z.string(), amountPaise: Paise, dueDate: IsoDate })).max(3),
      daysToSalary: z.number().int().min(1),
    }),
  ])
  .openapi('CheckinCard', {
    description: 'Cards show only with data (prd-v1.md §9.6, Proposed content).',
  });

export const Checkin = z
  .object({
    id: Uuid,
    weekEnding: IsoDate,
    availableUntil: Timestamp,
    first: z
      .boolean()
      .openapi({ description: 'The first check-in also introduces streak freezes (I04).' }),
    completedAt: Timestamp.nullable(),
    weekDays: z
      .array(StreakDay)
      .length(7)
      .optional()
      .openapi({
        description:
          'The 7 days ending `weekEnding`, oldest first, for the strip on the "Your week" card ' +
          '(interaction-pass CI1). `logged`: a spend or a "No spend today" mark, the days ' +
          '`daysLogged` counts; `frozen`: a freeze covered it; `none`: neither. Never `today`. ' +
          'Absent when there is no "Your week" card, and on check-ins made before this field.',
      }),
    cards: z.array(CheckinCard).max(5),
  })
  .openapi('Checkin');

export const getCurrentCheckin = createRoute({
  method: 'get',
  path: '/checkins/current',
  operationId: 'getCurrentCheckin',
  tags: ['rewards'],
  summary: "This week's check-in, if one is available",
  security: bearerAuth,
  responses: {
    200: {
      description: 'The check-in, or null.',
      content: json(z.object({ checkin: Checkin.nullable() })),
    },
    ...errors(401, 403),
  },
});

export const completeCheckin = createRoute({
  method: 'post',
  path: '/checkins/{id}/complete',
  operationId: 'completeCheckin',
  tags: ['rewards'],
  summary: 'Finish the check-in',
  description: 'Coins once a week (Proposed). 409 checkin_already_completed.',
  security: bearerAuth,
  request: { params: z.object({ id: Uuid }) },
  responses: {
    200: {
      description: 'Completed.',
      content: json(z.object({ coinsAwarded: Coins.min(0), coins: CoinBalance })),
    },
    ...errors(400, 401, 403, 404, 409),
  },
});
