import { sql } from 'drizzle-orm';
import {
  bigint,
  boolean,
  date,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { createdAt, users } from './platform';

/**
 * Quiz answers, assessments and monthly plans (master plan §6 data model; engine-spec.md §2).
 * Money is bigint paise. The internal score is stored for audit and never returned (product rule 1).
 */

const paise = () => bigint({ mode: 'number' });

export const identity = pgEnum('identity', [
  'rookie',
  'grinder',
  'strategist',
  'money_master',
  'high_roller',
]);

export const profileSource = pgEnum('profile_source', [
  'quiz',
  'plan_inputs',
  'tracker',
  'statement',
]);

export const assessmentTrigger = pgEnum('assessment_trigger', [
  'quiz_completed',
  'plan_inputs_saved',
  'salary_changed',
  'emergency_goal_changed',
  'statement_salary_applied',
  'cycle_close',
]);

/** Benchmark data versions the engine has used (data/benchmarks/<version>). */
export const benchmarkVersions = pgTable('benchmark_versions', {
  version: text().primaryKey(),
  /** sha256 of the source workbook the JSON was exported from (data/benchmarks/<version>/rules.json). */
  sourceSha256: text().notNull(),
  importedAt: createdAt(),
});

/**
 * Versioned quiz answers: one source of truth per answer (prd-v1.md §14.1 rule 1). `answers` holds
 * the contract's FinancialAnswers shape, with "Not sure" kept as `unknown`, never as zero.
 */
export const financialProfiles = pgTable(
  'financial_profiles',
  {
    id: uuid().primaryKey().defaultRandom(),
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    version: integer().notNull(),
    answers: jsonb().$type<Record<string, unknown>>().notNull(),
    source: profileSource().notNull(),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex('financial_profiles_user_version_key').on(t.userId, t.version)],
);

/** Every assessment run, with the engine and benchmark versions (PR-BRD §04; plan §8 risks). */
export const assessments = pgTable(
  'assessments',
  {
    id: uuid().primaryKey().defaultRandom(),
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    profileId: uuid()
      .notNull()
      .references(() => financialProfiles.id, { onDelete: 'cascade' }),
    trigger: assessmentTrigger().notNull(),
    identity: identity().notNull(),
    provisional: boolean().notNull(),
    engineVersion: text().notNull(),
    benchmarkVersion: text()
      .notNull()
      .references(() => benchmarkVersions.version),
    /** The engine's public AssessmentResult, as returned by the API. */
    result: jsonb().$type<Record<string, unknown>>().notNull(),
    /** The engine's AssessmentInternal: score, caps, components. Never returned by any API or export. */
    internal: jsonb().$type<Record<string, unknown>>().notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    index('assessments_user_created_idx').on(t.userId, t.createdAt.desc().nullsFirst()),
    // Deleting a profile version looks for its assessments.
    index('assessments_profile_idx').on(t.profileId),
  ],
);

export const planStatus = pgEnum('plan_status', ['open', 'closed']);

/**
 * One row per user per cycle: the planned lines and the Monthly Roll lifecycle (PR-BRD §03–§05; D5).
 * Actual spending is stored separately (entries, monthly_summaries): product rule 4.
 */
export const monthlyPlans = pgTable(
  'monthly_plans',
  {
    id: uuid().primaryKey().defaultRandom(),
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    cycleStart: date({ mode: 'string' }).notNull(),
    cycleEnd: date({ mode: 'string' }).notNull(),
    status: planStatus().notNull().default('open'),
    assessmentId: uuid()
      .notNull()
      .references(() => assessments.id),
    provisional: boolean().notNull(),
    essentialsPaise: paise().notNull(),
    emergencyPaise: paise().notNull(),
    lifestylePaise: paise().notNull(),
    rollPaise: paise().notNull(),
    investmentPaise: paise().notNull(),
    deficitPaise: paise().notNull(),
    emergencyTargetPaise: paise().notNull(),
    rollCapPaise: paise().notNull(),
    emergencyComplete: boolean().notNull(),
    extraIncomePaise: paise().notNull(),
    rollOpeningPaise: paise().notNull(),
    rollContributionPaise: paise().notNull(),
    rollSpentPaise: paise().notNull().default(0),
    rollClosingPaise: paise(),
    rollExcessPaise: paise().notNull().default(0),
    emergencyOpeningPaise: paise().notNull(),
    emergencyContributionPaise: paise().notNull(),
    createdAt: createdAt(),
    closedAt: timestamp({ withTimezone: true }),
  },
  (t) => [
    uniqueIndex('monthly_plans_user_cycle_key').on(t.userId, t.cycleStart),
    // Deleting an assessment looks for the plans made from it.
    index('monthly_plans_assessment_idx').on(t.assessmentId),
    index('monthly_plans_open_idx')
      .on(t.cycleEnd)
      .where(sql`${t.status} = 'open'`),
  ],
);
