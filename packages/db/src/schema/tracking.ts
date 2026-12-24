import { sql } from 'drizzle-orm';
import {
  bigint,
  boolean,
  date,
  index,
  integer,
  jsonb,
  pgEnum,
  pgSequence,
  pgTable,
  primaryKey,
  smallint,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { consents, createdAt, users } from './platform';

/**
 * Tracker, entries and offline sync, categories, goals, bills and statements (prd-v1.md §6–§7;
 * offline-sync.md; categories.md). Money is bigint paise; calendar days are IST dates.
 */

const paise = () => bigint({ mode: 'number' });
const day = () => date({ mode: 'string' });

export const category = pgEnum('category', [
  'food',
  'eating_out',
  'travel',
  'shopping',
  'bills',
  'rent',
  'family',
  'emis',
  'health',
  'fun',
  'other',
]);

export const bucket = pgEnum('bucket', [
  'home_bills',
  'daily_needs',
  'family',
  'loans_emis',
  'lifestyle',
]);

export const outdatedReason = pgEnum('outdated_reason', ['salary_not_credited', 'stale']);

/** One row per user once tracker setup is done (SH §10.1). Salary lives in financial_profiles. */
export const trackerProfiles = pgTable('tracker_profiles', {
  userId: uuid()
    .primaryKey()
    .references(() => users.id, { onDelete: 'cascade' }),
  salaryDay: smallint().notNull(),
  /** A changed salary day that starts with the next cycle (prd-v1.md §6.3, Proposed). */
  nextSalaryDay: smallint(),
  /** The last balance the user entered and when: the base for "since that time" (offline-sync.md §9). */
  balanceBasePaise: paise().notNull(),
  balanceBaseAt: timestamp({ withTimezone: true }).notNull(),
  outdatedReason: outdatedReason(),
  trackingSince: day().notNull(),
  setUpAt: createdAt(),
  updatedAt: createdAt(),
});

export const balanceSource = pgEnum('balance_source', ['setup', 'manual', 'statement']);

/** Every balance the user entered, for the outdated rule and the balance_fresh coins (SH §10.6, §13.3). */
export const balanceUpdates = pgTable(
  'balance_updates',
  {
    id: uuid().primaryKey().defaultRandom(),
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    amountPaise: paise().notNull(),
    source: balanceSource().notNull(),
    at: createdAt(),
  },
  (t) => [index('balance_updates_user_at_idx').on(t.userId, t.at.desc().nullsFirst())],
);

export const entryType = pgEnum('entry_type', [
  'expense',
  'income',
  'investment',
  'card_bill_payment',
  'salary',
  'goal_deposit',
]);

export const entrySource = pgEnum('entry_source', [
  'manual',
  'voice',
  'text',
  'statement',
  'bill',
  'system',
]);

export const incomeKind = pgEnum('income_kind', ['bonus', 'freelance', 'gift', 'refund', 'other']);

/** Cursor for GET /entries. Assigned under a per-user advisory lock, so order = commit order per user. */
export const entryChangeSeq = pgSequence('entry_change_seq');

/**
 * Entries: phone-made (client UUIDv7 ids) and server-made. Deletes are tombstones kept at least 90
 * days (offline-sync.md §7). Server jobs only create rows; they never edit what the user wrote (§8).
 */
export const entries = pgTable(
  'entries',
  {
    id: uuid().primaryKey(),
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    type: entryType().notNull(),
    /** Positive, except a goal_deposit withdrawal. */
    amountPaise: paise().notNull(),
    category: category(),
    incomeKind: incomeKind(),
    note: text(),
    entryDate: day().notNull(),
    source: entrySource().notNull(),
    occurredAt: timestamp({ withTimezone: true }).notNull(),
    /** occurredAt shifted by the device clock skew (offline-sync.md §9). Streak credit uses this. */
    occurredAtCorrected: timestamp({ withTimezone: true }).notNull(),
    receivedAt: createdAt(),
    version: integer().notNull().default(1),
    changeSeq: bigint({ mode: 'number' })
      .notNull()
      .default(sql`nextval('entry_change_seq')`),
    deleted: boolean().notNull().default(false),
    deletedAt: timestamp({ withTimezone: true }),
    goalId: uuid().references(() => goals.id, { onDelete: 'set null' }),
    goalDepositId: uuid().references(() => goalDeposits.id, { onDelete: 'set null' }),
    billId: uuid().references(() => bills.id, { onDelete: 'set null' }),
    statementId: uuid().references(() => statements.id, { onDelete: 'set null' }),
    updatedAt: createdAt(),
  },
  (t) => [
    uniqueIndex('entries_change_seq_key').on(t.changeSeq),
    index('entries_user_change_seq_idx').on(t.userId, t.changeSeq),
    index('entries_user_entry_date_idx').on(t.userId, t.entryDate),
    // Erasing an account deletes its goals, deposits, bills and statements, and each one looks for
    // its entries: without these, every deleted row reads the whole table.
    index('entries_goal_idx')
      .on(t.goalId)
      .where(sql`${t.goalId} is not null`),
    index('entries_goal_deposit_idx')
      .on(t.goalDepositId)
      .where(sql`${t.goalDepositId} is not null`),
    index('entries_bill_idx')
      .on(t.billId)
      .where(sql`${t.billId} is not null`),
    index('entries_statement_idx')
      .on(t.statementId)
      .where(sql`${t.statementId} is not null`),
  ],
);

export const syncOp = pgEnum('sync_op', [
  'entry.create',
  'entry.update',
  'entry.delete',
  'day.no_spend',
]);

export const syncEventStatus = pgEnum('sync_event_status', ['applied', 'rejected', 'gone']);

/** Processed sync event ids and their outcome, kept at least 90 days (offline-sync.md §4). */
export const syncEvents = pgTable(
  'sync_events',
  {
    eventId: uuid().primaryKey(),
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    op: syncOp().notNull(),
    entityId: uuid().notNull(),
    status: syncEventStatus().notNull(),
    rejectCode: text(),
    entityVersion: integer(),
    changeSeq: bigint({ mode: 'number' }),
    receivedAt: createdAt(),
  },
  (t) => [
    index('sync_events_received_idx').on(t.receivedAt),
    // For erasure, which deletes by user.
    index('sync_events_user_idx').on(t.userId),
  ],
);

/** "No spend today" markers: one per IST day, today only (conflict-log 33; offline-sync.md §5.1). */
export const noSpendDays = pgTable(
  'no_spend_days',
  {
    id: uuid().primaryKey(),
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    day: day().notNull(),
    occurredAtCorrected: timestamp({ withTimezone: true }).notNull(),
    /** A spend saved later for the same day cancels the no-spend coins (Proposed); the streak day stays. */
    cancelledAt: timestamp({ withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex('no_spend_days_user_day_key').on(t.userId, t.day)],
);

/** Categories moved to another bucket; absent means the default map (categories.md §5). */
export const categoryRemaps = pgTable(
  'category_remaps',
  {
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    category: category().notNull(),
    bucket: bucket().notNull(),
    updatedAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.category] })],
);

export const goalKind = pgEnum('goal_kind', ['emergency', 'custom']);

export const goalTile = pgEnum('goal_tile', [
  'emergency_fund',
  'new_phone',
  'trip',
  'bike',
  'wedding',
  'education',
  'other',
]);

export const goalStatus = pgEnum('goal_status', ['active', 'achieved', 'deleted']);

/** The emergency fund (system goal, accepted by the user) and up to 5 custom goals (prd-v1.md §7.6). */
export const goals = pgTable(
  'goals',
  {
    id: uuid().primaryKey().defaultRandom(),
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    kind: goalKind().notNull(),
    tile: goalTile().notNull(),
    name: text().notNull(),
    targetPaise: paise().notNull(),
    /** Emergency fund: the quiz answer it started from. Not a deposit; crosses no milestone. */
    openingPaise: paise().notNull().default(0),
    targetDate: day(),
    status: goalStatus().notNull().default('active'),
    createdAt: createdAt(),
    updatedAt: createdAt(),
    achievedAt: timestamp({ withTimezone: true }),
    deletedAt: timestamp({ withTimezone: true }),
  },
  (t) => [
    index('goals_user_idx').on(t.userId),
    uniqueIndex('goals_one_emergency_per_user_key')
      .on(t.userId)
      .where(sql`${t.kind} = 'emergency' and ${t.status} <> 'deleted'`),
  ],
);

/** Deposits (positive) and withdrawals (negative). Online only, with an idempotency key. */
export const goalDeposits = pgTable(
  'goal_deposits',
  {
    id: uuid().primaryKey().defaultRandom(),
    goalId: uuid()
      .notNull()
      .references(() => goals.id, { onDelete: 'cascade' }),
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    amountPaise: paise().notNull(),
    depositDate: day().notNull(),
    idempotencyKey: uuid().notNull(),
    /** The first answer's `levelChange` ({ from, to } or null), so a retry with the same key returns it again. */
    levelChange: jsonb().$type<{ from: string; to: string } | null>(),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex('goal_deposits_user_idempotency_key').on(t.userId, t.idempotencyKey),
    index('goal_deposits_goal_idx').on(t.goalId),
  ],
);

/** First crossing of 25/50/75/100% per goal (prd-v1.md §7.6 rule 4). */
export const goalMilestones = pgTable(
  'goal_milestones',
  {
    goalId: uuid()
      .notNull()
      .references(() => goals.id, { onDelete: 'cascade' }),
    percent: smallint().notNull(),
    reachedAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.goalId, t.percent] })],
);

export const billSource = pgEnum('bill_source', ['manual', 'statement']);

/** Bills and EMIs with reminders (SH §11.4; prd-v1.md §6.16–6.17). */
export const bills = pgTable(
  'bills',
  {
    id: uuid().primaryKey().defaultRandom(),
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    name: text().notNull(),
    amountPaise: paise().notNull(),
    dueDay: smallint().notNull(),
    repeatsMonthly: boolean().notNull().default(true),
    category: category().notNull().default('bills'),
    remind: boolean().notNull().default(true),
    source: billSource().notNull().default('manual'),
    statementId: uuid().references(() => statements.id, { onDelete: 'set null' }),
    createdAt: createdAt(),
    updatedAt: createdAt(),
    deletedAt: timestamp({ withTimezone: true }),
  },
  (t) => [
    index('bills_user_idx').on(t.userId),
    index('bills_statement_idx')
      .on(t.statementId)
      .where(sql`${t.statementId} is not null`),
  ],
);

export const billOccurrenceStatus = pgEnum('bill_occurrence_status', ['unpaid', 'paid', 'skipped']);

/** Each due date of a bill: paid, skipped or still unpaid. Reminder jobs read this. */
export const billOccurrences = pgTable(
  'bill_occurrences',
  {
    billId: uuid()
      .notNull()
      .references(() => bills.id, { onDelete: 'cascade' }),
    dueDate: day().notNull(),
    status: billOccurrenceStatus().notNull().default('unpaid'),
    settledAt: timestamp({ withTimezone: true }),
    entryId: uuid(),
  },
  (t) => [
    primaryKey({ columns: [t.billId, t.dueDate] }),
    index('bill_occurrences_due_idx').on(t.dueDate, t.status),
  ],
);

export const statementStatus = pgEnum('statement_status', [
  'parsed',
  'applied',
  'failed',
  'data_deleted',
]);

/**
 * One row per upload: an audit record and the pattern summary. The PDF and its transactions are
 * never stored (SH §11.5). `consent_id` is the statement_processing grant for this upload (consents.md §6).
 */
export const statements = pgTable(
  'statements',
  {
    id: uuid().primaryKey().defaultRandom(),
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    consentId: uuid()
      .notNull()
      .references(() => consents.id, { onDelete: 'restrict' }),
    bank: text(),
    periodFrom: day(),
    periodTo: day(),
    monthsCovered: smallint(),
    transactionCount: integer(),
    status: statementStatus().notNull(),
    failureCode: text(),
    pattern: jsonb().$type<Record<string, unknown>>(),
    uploadedAt: createdAt(),
    appliedAt: timestamp({ withTimezone: true }),
    /** When the parse returned and the PDF left memory (retention.md §5 rule 4). Nothing is ever written to disk. */
    fileDeletedAt: timestamp({ withTimezone: true }),
    dataDeletedAt: timestamp({ withTimezone: true }),
  },
  (t) => [
    index('statements_user_idx').on(t.userId),
    // Deleting a consent checks for its statements: without this, each one scans the whole table.
    index('statements_consent_idx').on(t.consentId),
  ],
);

/** Anonymised phrase → category corrections, with no link to any user (consents.md §4.4). */
export const parserCorrections = pgTable('parser_corrections', {
  id: uuid().primaryKey().defaultRandom(),
  phrase: text().notNull(),
  category: category().notNull(),
  engineVersion: text().notNull(),
  createdAt: createdAt(),
});
