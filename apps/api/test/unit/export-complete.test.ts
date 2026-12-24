import { schema } from '@paisaroll/db';
import { getTableColumns, getTableName, is, type Column } from 'drizzle-orm';
import { PgTable } from 'drizzle-orm/pg-core';
import { beforeAll, describe, expect, it } from 'vitest';
import type { DbOrTx } from '../../src/core/db';
import type { PhoneCipher } from '../../src/core/crypto';
import {
  buildExportDocument,
  EXPORTED_TABLES,
  NOT_EXPORTED,
} from '../../src/modules/privacy/export-document';

/**
 * The export is complete (dpdp.md D17; retention.md §8): every table and every column of
 * `packages/db` is in the member's file, or is listed here with the reason it isn't. A new table or
 * column fails until someone decides. The file is built from the real code over a stand-in database
 * that records which columns it reads.
 */

/** Tables that hold nothing about a member, or nothing that can be tied to an account. */
const NOT_MEMBER_DATA: Record<string, string> = {
  app_config: 'Settings we publish',
  benchmark_versions: 'Reference data versions',
  content: 'Our own texts',
  funnel_counters: 'Daily counts with no user, device or IP',
  parser_corrections: 'Phrases stored with no link to any user (consents.md §4.4)',
  staff_users: 'Staff accounts',
  webhook_events: 'Provider event ids only',
  // Keyed by a hash, never by account; each ages out within days or months (retention.md §3.1, §7.3).
  fraud_markers: 'Keyed hashes from accounts already erased',
  otp_lockouts: 'Security record keyed by a hash of a number, not linked to an account',
  otp_requests: 'Security record keyed by a hash of a number, not linked to an account',
  rate_limits: 'Security counters, not linked to an account',
};

const ROW_ID = 'Our id for the row';
const OWNER = 'The member: the whole file is theirs';
const BOOKKEEPING = 'When we last wrote the row';
const RETRY_KEY = 'Stops a retry from doing the same thing twice';

/** Columns of exported tables that are not in the file, and why. */
const NOT_EXPORTED_COLUMNS: Record<string, Record<string, string>> = {
  users: {
    phoneHmac: 'Keyed hash of the number, which is in the file (masked)',
    referredBy: "Another member's id; the file says whether there was an invite",
    updatedAt: BOOKKEEPING,
    deletedAt: 'Set only once the account is erased',
  },
  user_moments: { userId: OWNER },
  consents: {
    id: ROW_ID,
    userId: OWNER,
    textSha256: 'Hash of the notice; its version is in the file',
    requestId: 'Links the row to our logs',
  },
  devices: {
    id: ROW_ID,
    userId: OWNER,
    expoPushToken: 'A key that can send pushes to the phone',
    appAttestKeyId: 'Security key material',
    appAttestPublicKey: 'Security key material',
    appAttestCounter: 'Security key material',
  },
  entitlements: { userId: OWNER, updatedAt: BOOKKEEPING },
  privacy_requests: {
    id: ROW_ID,
    userId: OWNER,
    downloadObject: 'Where the file is in our storage',
    downloadExpiresAt: 'The status says when a file has expired',
  },
  financial_profiles: { id: ROW_ID, userId: OWNER },
  assessments: {
    id: ROW_ID,
    userId: OWNER,
    profileId: ROW_ID,
    engineVersion: 'Version of our rules',
    benchmarkVersion: 'Version of our reference data',
    internal: 'The internal score (product rule 1; dpdp.md L7)',
  },
  monthly_plans: {
    id: ROW_ID,
    userId: OWNER,
    assessmentId: ROW_ID,
    closedAt: 'When our job ran; the cycle end is in the file',
  },
  tracker_profiles: { userId: OWNER, updatedAt: BOOKKEEPING },
  balance_updates: { id: ROW_ID, userId: OWNER },
  entries: {
    userId: OWNER,
    occurredAtCorrected: 'The save time adjusted for a wrong phone clock; the save time is there',
    receivedAt: 'Sync record',
    version: 'Sync record',
    changeSeq: 'Sync record',
    goalDepositId: ROW_ID,
  },
  no_spend_days: {
    id: ROW_ID,
    userId: OWNER,
    occurredAtCorrected: 'Sync record; the day is in the file',
  },
  category_remaps: { userId: OWNER },
  goals: { userId: OWNER, updatedAt: BOOKKEEPING },
  goal_deposits: {
    id: ROW_ID,
    userId: OWNER,
    idempotencyKey: RETRY_KEY,
    levelChange: 'Kept for a retry; the money identity history has every change',
  },
  goal_milestones: {},
  bills: { userId: OWNER, updatedAt: BOOKKEEPING },
  bill_occurrences: {},
  statements: { userId: OWNER, consentId: 'Row id; the consent history has the consent itself' },
  coin_ledger: {
    userId: OWNER,
    ref: 'Stops a second award for the same thing',
    awardKey: 'Stops a second award for the same thing',
    actor: 'Can name a staff member',
    idempotencyKey: RETRY_KEY,
  },
  streak_freezes: { id: ROW_ID, userId: OWNER, coinEntryId: ROW_ID },
  user_themes: { userId: OWNER, coinEntryId: ROW_ID },
  streaks: { userId: OWNER, lastClosedDay: 'When our job ran', updatedAt: BOOKKEEPING },
  streak_days: { userId: OWNER, closedAt: 'When our job ran' },
  user_badges: { userId: OWNER },
  referrals: {
    id: ROW_ID,
    flags: 'Checks on the other person (retention.md §8: no friend details)',
    coinEntryId: ROW_ID,
    reviewedBy: 'Names a staff member',
    reviewReason: 'Can describe the other person',
    updatedAt: BOOKKEEPING,
  },
  weekly_checkins: {
    id: ROW_ID,
    userId: OWNER,
    first: 'The first one in the list',
    availableAt: 'When our job offered it',
    availableUntil: 'When our job offered it',
    createdAt: BOOKKEEPING,
  },
  monthly_summaries: {
    id: ROW_ID,
    userId: OWNER,
    moneyTypeProof: 'Internal numbers behind the money type (retention.md §8)',
    lateEntriesUntil: 'A deadline worked out from the cycle',
    createdAt: BOOKKEEPING,
    updatedAt: BOOKKEEPING,
  },
  notification_prefs: { userId: OWNER, updatedAt: BOOKKEEPING },
  notifications: {
    id: ROW_ID,
    userId: OWNER,
    dedupeKey: RETRY_KEY,
    variant: 'Which of our wordings was used',
    createdAt: BOOKKEEPING,
  },
  insight_impressions: { userId: OWNER },
};

const ID = '00000000-0000-4000-8000-000000000001';

/** A value the export code can format. Every id is the same, so rows that belong together match. */
function sample(column: Column): unknown {
  if (column.enumValues?.length) return column.enumValues[0];
  switch (column.dataType) {
    case 'date':
      return new Date(0);
    case 'number':
      return 1;
    case 'boolean':
      return true;
    case 'json':
      return {};
    case 'custom':
      return Buffer.alloc(1);
    default:
      return column.getSQLType() === 'uuid' ? ID : 'text';
  }
}

/** Answers every `select().from(table)` with one row and records the columns read from it. */
function recordingDb(reads: Map<string, Set<string>>) {
  const from = (table: PgTable) => {
    const columns = getTableColumns(table);
    const seen = reads.get(getTableName(table)) ?? new Set<string>();
    reads.set(getTableName(table), seen);
    const row = new Proxy<Record<string, unknown>>(
      {},
      {
        get(_, key) {
          const column = columns[key as string];
          if (!column) return undefined;
          seen.add(key as string);
          return sample(column);
        },
      },
    );
    const rows = Promise.resolve([row]);
    const query = {
      where: () => query,
      orderBy: () => query,
      limit: () => query,
      then: rows.then.bind(rows),
    };
    return query;
  };
  return { select: () => ({ from }) } as unknown as DbOrTx;
}

describe('the export is complete (dpdp.md D17)', () => {
  const tables = Object.values(schema).filter((t) => is(t, PgTable)) as PgTable[];
  const reads = new Map<string, Set<string>>();

  beforeAll(async () => {
    const phoneCipher = { decrypt: () => '+919876543210' } as unknown as PhoneCipher;
    await buildExportDocument(recordingDb(reads), { phoneCipher }, ID, new Date(0));
  });

  it('every table is in the file, or has a reason not to be', () => {
    const decided = [
      ...EXPORTED_TABLES,
      ...Object.keys(NOT_EXPORTED),
      ...Object.keys(NOT_MEMBER_DATA),
    ];
    expect([...decided].sort()).toEqual(tables.map((t) => getTableName(t)).sort());
  });

  it('the tables listed as exported are the ones the file reads', () => {
    expect([...reads.keys()].sort()).toEqual([...EXPORTED_TABLES].sort());
  });

  it.each(EXPORTED_TABLES)('%s: every column is in the file, or has a reason not to be', (name) => {
    const columns = Object.keys(getTableColumns(tables.find((t) => getTableName(t) === name)!));
    const missing = columns.filter((c) => !reads.get(name)!.has(c));
    expect(missing.sort()).toEqual(Object.keys(NOT_EXPORTED_COLUMNS[name] ?? {}).sort());
  });
});
