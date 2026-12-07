import { readdirSync, readFileSync } from 'node:fs';
import { is } from 'drizzle-orm';
import { getTableConfig, PgTable } from 'drizzle-orm/pg-core';
import { describe, expect, it } from 'vitest';
import * as schema from '../src/schema';

const toSnake = (name: string) => name.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`);

const tables = Object.values(schema as Record<string, unknown>)
  .filter((value): value is PgTable => is(value, PgTable))
  .map((table) => getTableConfig(table));

const columns = tables.flatMap((t) =>
  t.columns.map((c) => ({ table: t.name, name: toSnake(c.name), sqlType: c.getSQLType() })),
);

describe('schema', () => {
  it('has the platform and domain tables', () => {
    const platform = [
      'app_config',
      'audit_log',
      'consents',
      'content',
      'devices',
      'entitlements',
      'otp_lockouts',
      'otp_requests',
      'privacy_requests',
      'rate_limits',
      'sessions',
      'staff_users',
      'users',
      'webhook_events',
    ];
    // Schema pass 2 (master plan §6 data model; data-model.md).
    const domain = [
      'assessments',
      'balance_updates',
      'benchmark_versions',
      'bill_occurrences',
      'bills',
      'category_remaps',
      'coin_ledger',
      'entries',
      'financial_profiles',
      'fraud_markers',
      'funnel_counters',
      'goal_deposits',
      'goal_milestones',
      'goals',
      'insight_impressions',
      'monthly_plans',
      'monthly_summaries',
      'no_spend_days',
      'notification_prefs',
      'notifications',
      'parser_corrections',
      'referrals',
      'statements',
      'streak_days',
      'streak_freezes',
      'streaks',
      'sync_events',
      'tracker_profiles',
      'user_badges',
      'user_moments',
      'user_themes',
      'weekly_checkins',
    ];
    expect(tables.map((t) => t.name).sort()).toEqual([...platform, ...domain].sort());
  });

  it('gives every table a primary key', () => {
    const missing = tables.filter(
      (t) => t.primaryKeys.length === 0 && !t.columns.some((c) => c.primary),
    );
    expect(missing.map((t) => t.name)).toEqual([]);
  });

  it('never stores a phone number, OTP or refresh token in plain text', () => {
    const plain = columns.filter((c) => /^(phone|otp|code|token|refresh_token)$/.test(c.name));
    expect(plain).toEqual([]);
    const secrets = columns.filter((c) => /^phone_enc$|_hmac$|_hash$/.test(c.name));
    expect(secrets.map((c) => c.name)).toEqual(
      expect.arrayContaining(['phone_enc', 'phone_hmac', 'code_hash', 'token_hash', 'marker_hmac']),
    );
    expect(secrets.filter((c) => c.sqlType !== 'bytea')).toEqual([]);
  });

  it('stores money as bigint paise', () => {
    const wrong = columns.filter((c) => c.name.endsWith('_paise') && c.sqlType !== 'bigint');
    expect(wrong).toEqual([]);
  });

  it('stores every time with a time zone', () => {
    const naive = columns.filter(
      (c) => c.sqlType.startsWith('timestamp') && !c.sqlType.includes('with time zone'),
    );
    expect(naive).toEqual([]);
  });
});

describe('migrations', () => {
  const meta = new URL('../migrations/meta/', import.meta.url);

  it('include every table in the latest snapshot (run `pnpm db:generate` after a schema change)', () => {
    const snapshots = readdirSync(meta)
      .filter((f) => f.endsWith('_snapshot.json'))
      .sort();
    const latest = JSON.parse(readFileSync(new URL(snapshots.at(-1)!, meta), 'utf8')) as {
      tables: Record<string, { columns: Record<string, unknown> }>;
    };
    const snapshotColumns = Object.entries(latest.tables)
      .flatMap(([table, t]) =>
        Object.keys(t.columns).map((c) => `${table.replace('public.', '')}.${c}`),
      )
      .sort();
    expect(snapshotColumns).toEqual(columns.map((c) => `${c.table}.${c.name}`).sort());
  });
});
