import { schema } from '@paisaroll/db';
import { eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { buildJobDeps } from '../../src/core/deps';
import type { JobsConfig } from '../../src/core/env';
import { eraseDueAccounts, hasFraudMarker, requestDeletion } from '../../src/modules/privacy';
import { ERASED_TABLES, KEPT, KEPT_UNLINKED } from '../../src/modules/privacy/erasure';
import { useHarness } from '../support/harness';

const h = useHarness();
const PHONE = '+919876543210';
const FRIEND = '+919811111111';
// Requested at 10:00 IST on 6 Dec 2026 (the harness clock): due 00:00 IST on 5 Jan 2027.
const DUE = new Date('2027-01-04T18:30:00.000Z');

function jobDeps() {
  const { config } = h.deps;
  const jobs: JobsConfig = {
    appEnv: config.appEnv,
    logLevel: config.logLevel,
    gcpProjectId: config.gcpProjectId,
    version: config.version,
    keys: { phoneHmac: config.keys.phoneHmac, phoneEncryption: config.keys.phoneEncryption },
    exportsBucket: undefined,
  };
  return buildJobDeps({ config: jobs, db: h.db, logger: h.deps.logger, clock: h.clock });
}

async function userRow(id: string) {
  const [row] = await h.db.select().from(schema.users).where(eq(schema.users.id, id));
  return row!;
}

/** An account with a little of everything WS2 writes, plus a coin entry and a referral. */
async function accountWithData() {
  const me = await h.signIn(PHONE);
  const token = me.tokens.accessToken;
  await h.call('PATCH', '/me', { token, body: { name: 'Asha', email: 'asha@example.com' } });
  await h.call('PUT', '/me/moments/analytics_card', { token });
  await h.call('PUT', '/devices/push-token', {
    token,
    body: { expoPushToken: 'ExponentPushToken[abc]' },
  });
  const [coin] = await h.db
    .insert(schema.coinLedger)
    .values({
      userId: me.user.id,
      type: 'earn',
      reason: 'referral',
      coins: 50,
      on: '2026-12-06',
    })
    .returning();
  const friend = await h.signIn(FRIEND, { referralCode: me.user.referralCode });
  await h.db.insert(schema.referrals).values({
    referrerId: me.user.id,
    friendId: friend.user.id,
    attribution: 'typed',
    coinEntryId: coin!.id,
  });
  return { me, friend, coinId: coin!.id };
}

async function rowsFor(table: string, userId: string) {
  const { rows } = await h.pool.query<{ n: number }>(
    `select count(*)::int as n from ${table} where user_id = $1`,
    [userId],
  );
  return rows[0]!.n;
}

describe('privacy-requests job (retention.md §7.3)', () => {
  it('erases a due account: pseudonymised user, no domain rows, consents and audit kept', async () => {
    const { me, friend } = await accountWithData();
    const before = await userRow(me.user.id);
    const [device] = await h.db
      .select()
      .from(schema.devices)
      .where(eq(schema.devices.userId, me.user.id));
    await requestDeletion(h.deps, me.user.id, 'under_18');

    h.clock.set(DUE.toISOString());
    expect(await eraseDueAccounts(jobDeps())).toEqual({ erased: 1, failed: 0 });

    const after = await userRow(me.user.id);
    expect(after).toMatchObject({
      name: null,
      email: null,
      referredBy: null,
      status: 'deleted',
      deletedAt: DUE,
    });
    expect(after.phoneHmac.equals(before.phoneHmac)).toBe(false);
    expect(after.phoneEnc.equals(before.phoneEnc)).toBe(false);
    expect(after.referralCode).not.toBe(before.referralCode);

    for (const table of ERASED_TABLES) {
      expect(await rowsFor(table, me.user.id), table).toBe(0);
    }
    expect(await rowsFor('consents', me.user.id)).toBeGreaterThan(0);
    const [request] = await h.db.select().from(schema.privacyRequests);
    expect(request).toMatchObject({ status: 'completed', completedAt: DUE });
    const audit = await h.db
      .select({ action: schema.auditLog.action })
      .from(schema.auditLog)
      .where(eq(schema.auditLog.targetUserId, me.user.id));
    expect(audit.map((a) => a.action).sort()).toEqual([
      'privacy.deletion_completed',
      'privacy.deletion_requested',
    ]);

    // The referral stays, pointing at the tombstone; its link to the erased coin entry goes.
    const [referral] = await h.db.select().from(schema.referrals);
    expect(referral).toMatchObject({
      referrerId: me.user.id,
      friendId: friend.user.id,
      coinEntryId: null,
    });
    // The friend's account is untouched.
    expect((await userRow(friend.user.id)).status).toBe('active');
    expect(await rowsFor('devices', friend.user.id)).toBe(1);

    // Fraud markers: the old number and the install, for 12 months.
    const jd = jobDeps();
    const markers = await h.db.select().from(schema.fraudMarkers);
    expect(markers).toHaveLength(2);
    expect(
      await hasFraudMarker(
        h.db,
        { phoneHmac: before.phoneHmac, installMarker: Buffer.alloc(32) },
        DUE,
      ),
    ).toBe(true);
    expect(
      await hasFraudMarker(
        h.db,
        { phoneHmac: Buffer.alloc(32), installMarker: jd.markerHash(device!.installId) },
        DUE,
      ),
    ).toBe(true);
    const inAYear = new Date(DUE.getTime() + 366 * 24 * 60 * 60 * 1000);
    expect(
      await hasFraudMarker(
        h.db,
        { phoneHmac: before.phoneHmac, installMarker: Buffer.alloc(32) },
        inAYear,
      ),
    ).toBe(false);
    // No plain number or install id in the markers.
    expect(JSON.stringify(markers)).not.toContain(PHONE.slice(3));

    // The logs carry no name, email or number.
    const logText = h.logs.lines.join('\n');
    expect(logText).not.toContain('Asha');
    expect(logText).not.toContain('asha@example.com');
    expect(logText).not.toContain(PHONE.slice(3));
  });

  it('frees the number: it signs up as a new account after erasure', async () => {
    const me = await h.signIn(PHONE);
    await requestDeletion(h.deps, me.user.id, 'under_18');
    h.clock.set(DUE.toISOString());
    await eraseDueAccounts(jobDeps());
    h.clock.advance(31_000);
    const again = await h.signIn(PHONE);
    expect(again.isNewUser).toBe(true);
    expect(again.user.id).not.toBe(me.user.id);
  });

  it('leaves accounts not yet due, and cancelled deletions, alone', async () => {
    const me = await h.signIn(PHONE);
    const kept = await h.signIn(FRIEND);
    await requestDeletion(h.deps, me.user.id, 'under_18');
    await requestDeletion(h.deps, kept.user.id, 'under_18');
    h.clock.advance(31_000);
    const back = await h.signIn(FRIEND, { consents: [] });
    await h.call('POST', '/privacy/delete/cancel', { token: back.tokens.accessToken });

    h.clock.set(new Date(DUE.getTime() - 60_000).toISOString());
    expect(await eraseDueAccounts(jobDeps())).toEqual({ erased: 0, failed: 0 });
    h.clock.set(DUE.toISOString());
    expect(await eraseDueAccounts(jobDeps())).toEqual({ erased: 1, failed: 0 });
    expect((await userRow(me.user.id)).status).toBe('deleted');
    expect((await userRow(kept.user.id)).status).toBe('active');
    // A second run finds nothing more to do.
    expect(await eraseDueAccounts(jobDeps())).toEqual({ erased: 0, failed: 0 });
  });

  it('covers every table that links to users (guard against a new table being missed)', async () => {
    const { rows: fks } = await h.pool.query<{ tbl: string }>(
      `select distinct cl.relname as tbl
         from pg_constraint c
         join pg_class cl on cl.oid = c.conrelid
         join pg_class ref on ref.oid = c.confrelid
        where c.contype = 'f' and ref.relname = 'users'`,
    );
    const linked = fks.map((r) => r.tbl).filter((t) => t !== 'users');
    expect(linked.sort()).toEqual([...ERASED_TABLES, ...KEPT].sort());

    const { rows: cols } = await h.pool.query<{ tbl: string }>(
      `select distinct table_name as tbl from information_schema.columns
        where table_schema = 'public' and column_name ~ '(^|_)user_id$'`,
    );
    const known = new Set<string>([...ERASED_TABLES, ...KEPT, ...KEPT_UNLINKED]);
    expect(cols.map((r) => r.tbl).filter((t) => !known.has(t))).toEqual([]);
  });
});
