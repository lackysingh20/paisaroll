import { sql } from 'drizzle-orm';
import {
  type AnyPgColumn,
  bigint,
  boolean,
  date,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  smallint,
  text,
  time,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { identity } from './assessment';
import { bytea, createdAt, users } from './platform';

/**
 * Streaks, coins, badges, themes, referrals, check-ins, monthly summaries, notifications and the
 * small per-user flags (prd-v1.md §8–§10; notifications.md). All server-authoritative
 * (offline-sync.md §10). Coins are counts, never money (product rule 7).
 */

const paise = () => bigint({ mode: 'number' });
const day = () => date({ mode: 'string' });

/** Streak state per user (D6). The phone shows it as "pending" until the server confirms. */
export const streaks = pgTable('streaks', {
  userId: uuid()
    .primaryKey()
    .references(() => users.id, { onDelete: 'cascade' }),
  current: integer().notNull().default(0),
  best: integer().notNull().default(0),
  /** The last IST day the 01:00 job closed. The last 3 days are re-closed on every push. */
  lastClosedDay: day(),
  updatedAt: createdAt(),
});

export const streakDayOutcome = pgEnum('streak_day_outcome', [
  'logged',
  'no_spend',
  'frozen',
  'missed',
]);

/** How each IST day closed, so late entries within 48 hours can return a freeze (engine-spec.md §12.2). */
export const streakDays = pgTable(
  'streak_days',
  {
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    day: day().notNull(),
    outcome: streakDayOutcome().notNull(),
    closedAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.day] })],
);

export const coinEntryType = pgEnum('coin_entry_type', ['earn', 'spend', 'expire', 'reverse']);

export const coinReason = pgEnum('coin_reason', [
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
  'streak_freeze',
  'wrap_theme',
  'expiry',
  'reversal',
]);

/**
 * Append-only coin ledger (SH §13.7). The balance is always the sum; it is never stored. Earn amounts
 * are positive, the rest negative. `award_key` (user, reason, period) stops double awards (sync §10).
 */
export const coinLedger = pgTable(
  'coin_ledger',
  {
    id: uuid().primaryKey().defaultRandom(),
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    type: coinEntryType().notNull(),
    reason: coinReason().notNull(),
    coins: integer().notNull(),
    on: day().notNull(),
    /** Earn rows: 12 months after earning (SH §13.1). */
    expiresOn: day(),
    ref: text(),
    awardKey: text(),
    reversesId: uuid().references((): AnyPgColumn => coinLedger.id),
    /** Reversal reason shown in words: goal_deleted, goal_target_lowered, referral_rejected, support, no_spend_cleared. */
    detail: text(),
    /** `system`, `user` or `staff:<staff id>`. */
    actor: text().notNull().default('system'),
    /** Idempotency-Key of the user action that spent coins. */
    idempotencyKey: uuid(),
    createdAt: createdAt(),
  },
  (t) => [
    index('coin_ledger_user_created_idx').on(t.userId, t.createdAt.desc().nullsFirst()),
    uniqueIndex('coin_ledger_user_award_key')
      .on(t.userId, t.awardKey)
      .where(sql`${t.awardKey} is not null`),
    uniqueIndex('coin_ledger_user_idempotency_key')
      .on(t.userId, t.idempotencyKey)
      .where(sql`${t.idempotencyKey} is not null`),
    // Deleting a ledger row looks for the row that reverses it.
    index('coin_ledger_reverses_idx')
      .on(t.reversesId)
      .where(sql`${t.reversesId} is not null`),
  ],
);

/** Freezes bought with coins: held until used on a missed day; at most 2 held (D6). */
export const streakFreezes = pgTable(
  'streak_freezes',
  {
    id: uuid().primaryKey().defaultRandom(),
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    coinEntryId: uuid()
      .notNull()
      .references(() => coinLedger.id),
    purchasedAt: createdAt(),
    usedForDay: day(),
    /** A late entry for the frozen day within 48 hours gives the freeze back. */
    returnedAt: timestamp({ withTimezone: true }),
  },
  (t) => [
    // Read whenever the streak is: Home, coins and every save.
    index('streak_freezes_user_idx').on(t.userId),
    index('streak_freezes_coin_entry_idx').on(t.coinEntryId),
    index('streak_freezes_held_idx')
      .on(t.userId)
      .where(sql`${t.usedForDay} is null`),
  ],
);

export const badge = pgEnum('badge', [
  'goal_achiever',
  'streak_7',
  'no_spend_hero',
  'saver_10k',
  'a_grade',
  'squad_builder',
]);

export const userBadges = pgTable(
  'user_badges',
  {
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    badge: badge().notNull(),
    ref: text(),
    earnedAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.badge] })],
);

export const themeKey = pgEnum('theme_key', ['classic', 'sunset', 'royal_night']);

/** Wrap themes owned (bought once, kept forever) and the selected one. Classic is free. */
export const userThemes = pgTable(
  'user_themes',
  {
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    theme: themeKey().notNull(),
    coinEntryId: uuid().references(() => coinLedger.id),
    selected: boolean().notNull().default(false),
    acquiredAt: createdAt(),
  },
  (t) => [
    primaryKey({ columns: [t.userId, t.theme] }),
    uniqueIndex('user_themes_one_selected_key')
      .on(t.userId)
      .where(sql`${t.selected}`),
    index('user_themes_coin_entry_idx')
      .on(t.coinEntryId)
      .where(sql`${t.coinEntryId} is not null`),
  ],
);

export const referralAttribution = pgEnum('referral_attribution', [
  'typed',
  'install_referrer',
  'link',
]);

export const referralStatus = pgEnum('referral_status', [
  'joined',
  'finishing_setup',
  'pending_review',
  'approved',
  'rewarded',
  'not_eligible',
  'rejected',
]);

/** One row per invited friend (plan §2.3; prd-v1.md §9.8). The friend can be referred only once. */
export const referrals = pgTable(
  'referrals',
  {
    id: uuid().primaryKey().defaultRandom(),
    referrerId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    friendId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    attribution: referralAttribution().notNull(),
    status: referralStatus().notNull().default('joined'),
    /** Admin review flags: repeat_device, repeat_phone, attestation_failed, monthly_cap, setup_incomplete. */
    flags: text()
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    coinEntryId: uuid().references(() => coinLedger.id),
    reviewedBy: text(),
    reviewReason: text(),
    createdAt: createdAt(),
    updatedAt: createdAt(),
  },
  (t) => [
    uniqueIndex('referrals_friend_key').on(t.friendId),
    index('referrals_referrer_idx').on(t.referrerId),
    index('referrals_coin_entry_idx')
      .on(t.coinEntryId)
      .where(sql`${t.coinEntryId} is not null`),
  ],
);

export const fraudMarkerKind = pgEnum('fraud_marker_kind', ['phone', 'install']);

/**
 * Keyed hashes of erased accounts' numbers and install ids, kept 12 months so a re-registered number
 * or device earns no referral reward (retention.md §7.3, Proposed). Never a plain number.
 */
export const fraudMarkers = pgTable(
  'fraud_markers',
  {
    id: uuid().primaryKey().defaultRandom(),
    kind: fraudMarkerKind().notNull(),
    markerHmac: bytea().notNull(),
    createdAt: createdAt(),
    expiresAt: timestamp({ withTimezone: true }).notNull(),
  },
  (t) => [
    index('fraud_markers_lookup_idx').on(t.kind, t.markerHmac),
    index('fraud_markers_expiry_idx').on(t.expiresAt),
  ],
);

/** Weekly check-ins, generated for Sunday 7 pm (Q3, Proposed). Cards are the contract's CheckinCard list. */
export const weeklyCheckins = pgTable(
  'weekly_checkins',
  {
    id: uuid().primaryKey().defaultRandom(),
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    weekEnding: day().notNull(),
    first: boolean().notNull().default(false),
    cards: jsonb().$type<unknown[]>().notNull(),
    availableAt: timestamp({ withTimezone: true }).notNull(),
    availableUntil: timestamp({ withTimezone: true }).notNull(),
    completedAt: timestamp({ withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex('weekly_checkins_user_week_key').on(t.userId, t.weekEnding)],
);

export const moneyType = pgEnum('money_type', [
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
]);

/**
 * What a cycle closed with: actuals, the category map in force, money type and report card (locked on
 * salary day, SH §12.7), and the monthly read. Late entries within 7 days update the actuals only
 * (conflict-log 63).
 */
export const monthlySummaries = pgTable(
  'monthly_summaries',
  {
    id: uuid().primaryKey().defaultRandom(),
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    cycleStart: day().notNull(),
    cycleEnd: day().notNull(),
    spentPaise: paise().notNull(),
    incomePaise: paise().notNull(),
    savedPaise: paise().notNull(),
    rollCarriedPaise: paise(),
    /** Actual spend by category and by bucket, in paise. */
    actuals: jsonb().$type<Record<string, unknown>>().notNull(),
    categoryMap: jsonb().$type<Record<string, string>>().notNull(),
    moneyType: moneyType(),
    moneyTypeAlso: moneyType(),
    moneyTypeProof: jsonb().$type<Record<string, number>>(),
    reportCard: jsonb().$type<Record<string, unknown>>(),
    daysLogged: smallint().notNull(),
    noSpendDays: smallint().notNull(),
    identityBefore: identity(),
    identityAfter: identity(),
    theme: themeKey().notNull().default('classic'),
    lateEntriesUntil: day().notNull(),
    updatedWithLateEntries: boolean().notNull().default(false),
    createdAt: createdAt(),
    updatedAt: createdAt(),
  },
  (t) => [uniqueIndex('monthly_summaries_user_cycle_key').on(t.userId, t.cycleStart)],
);

/** Reminder switches under the `reminders` consent (notifications.md §1.3). */
export const notificationPrefs = pgTable('notification_prefs', {
  userId: uuid()
    .primaryKey()
    .references(() => users.id, { onDelete: 'cascade' }),
  daily: boolean().notNull().default(true),
  /** IST wall-clock time, 08:00–21:45 in 15-minute steps. */
  dailyTime: time({ precision: 0 }).notNull().default('21:00'),
  bills: boolean().notNull().default(true),
  salaryDay: boolean().notNull().default(true),
  checkin: boolean().notNull().default(true),
  goalsLevels: boolean().notNull().default(true),
  coinsInvites: boolean().notNull().default(true),
  updatedAt: createdAt(),
});

export const notificationChannel = pgEnum('notification_channel', ['push', 'sms', 'whatsapp']);

export const notificationStatus = pgEnum('notification_status', [
  'scheduled',
  'sent',
  'skipped',
  'failed',
]);

/**
 * Every notification planned or sent, for quiet hours, the 2-a-day cap and no repeats
 * (notifications.md). `kind` is the catalogue id (N01–N20). Never holds message text with amounts.
 */
export const notifications = pgTable(
  'notifications',
  {
    id: uuid().primaryKey().defaultRandom(),
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    kind: text().notNull(),
    channel: notificationChannel().notNull(),
    dedupeKey: text().notNull(),
    status: notificationStatus().notNull().default('scheduled'),
    scheduledFor: timestamp({ withTimezone: true }).notNull(),
    sentAt: timestamp({ withTimezone: true }),
    skipReason: text(),
    /**
     * The copy variant sent (`v1`, `read_v1`…), so N12 never repeats one twice in a row
     * (owner, conflict-log 107 G4). Null for an SMS or a row sent before it was recorded.
     */
    variant: text(),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex('notifications_user_dedupe_key').on(t.userId, t.dedupeKey),
    index('notifications_due_idx').on(t.status, t.scheduledFor),
  ],
);

export const insightSurface = pgEnum('insight_surface', ['home', 'tile']);

/** Which insight was shown where and when, for cooldowns and no repeats (prd-v1.md §8.11). */
export const insightImpressions = pgTable(
  'insight_impressions',
  {
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    surface: insightSurface().notNull(),
    shownOn: day().notNull(),
    insight: text().notNull(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.surface, t.shownOn, t.insight] })],
);

export const moment = pgEnum('moment', [
  'analytics_card',
  'reminders_prompt',
  'reminders_prompt_retry',
  'parser_prompt',
  'money_type_reveal',
  'first_checkin',
  'freeze_intro',
  'invite_prompt',
]);

/** One-time moments already shown, so a new phone doesn't repeat them (prd-v1.md §14.1 rule 5). */
export const userMoments = pgTable(
  'user_moments',
  {
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    moment: moment().notNull(),
    seenAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.moment] })],
);

/**
 * Anonymous pre-sign-up step counts: step and IST day only, no user, device, install id or IP
 * (events.md §3 rule 5; consents.md §10 option A, Proposed).
 */
export const funnelCounters = pgTable(
  'funnel_counters',
  {
    day: day().notNull(),
    step: text().notNull(),
    count: integer().notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.day, t.step] })],
);
