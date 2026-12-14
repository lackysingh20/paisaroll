import { schema } from '@paisaroll/db';
import { eq, inArray } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { buildJobDeps } from '../../../src/core/deps';
import {
  DOMAIN_ERASED_TABLES,
  DOMAIN_EXPORTED_TABLES,
  DOMAIN_NOT_EXPORTED,
  eraseUserDomainData,
  exportUserDomainData,
} from '../../../src/modules/domain-privacy';
import { eraseDueAccounts, requestDeletion } from '../../../src/modules/privacy';
import { ERASED_TABLES } from '../../../src/modules/privacy/erasure';
import { buildExportDocument } from '../../../src/modules/privacy/export-document';
import { testJobsConfig } from '../../support/config';
import { useHarness } from '../../support/harness';
import {
  assertNoScoreNames,
  ev,
  expense,
  newUser,
  push,
  rs,
  setUpTracker,
  takeQuiz,
  type User,
} from './helpers';

const h = useHarness();
const key = () => ({ 'idempotency-key': randomUUID() });
const at = (offsetMs = 0) => new Date(h.clock.now().getTime() + offsetMs);
/** When the statement's file left memory (retention.md §5 rule 4). */
const FILE_GONE = new Date('2026-12-06T04:30:01.000Z');

async function coinRow(userId: string, reason: 'referral' | 'support_adjustment', coins: number) {
  const [row] = await h.db
    .insert(schema.coinLedger)
    .values({
      userId,
      type: 'earn',
      reason,
      coins,
      on: '2026-12-06',
      expiresOn: '2027-12-06',
      actor: reason === 'support_adjustment' ? 'staff:test' : 'system',
      createdAt: at(1),
    })
    .returning();
  return row!;
}

async function ok(res: Promise<{ status: number; body: unknown }>, status = 200) {
  const r = await res;
  expect(r.status, JSON.stringify(r.body)).toBe(status);
  return r.body as Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
}

/**
 * A user with at least one row in every WS6 table, invited by `inviter` and inviting `friend`,
 * each of whom has data of their own. The M3 tables (check-ins, monthly reads, notifications,
 * insights) have no routes on `main` yet, so their rows are written directly.
 */
async function richAccount() {
  const inviter = await newUser(h);
  await ok(inviter.as('PATCH', '/me', { name: 'Ravi' }));
  await ok(takeQuiz(inviter));
  await ok(setUpTracker(inviter));

  const me = await newUser(h, { referralCode: inviter.code });
  await ok(takeQuiz(me));
  await ok(setUpTracker(me)); // the referral row inviter → me is written here
  await ok(me.as('PUT', '/tracker/balance', { amountPaise: rs(48_000) }));
  const pushed = await ok(
    push(h, me, [ev.create(h, expense(h, rs(250), { entryDate: '2026-12-05' })), ev.noSpend(h)]),
  );
  expect(pushed.results.map((r: { status: string }) => r.status)).toEqual(['applied', 'applied']);
  await ok(me.as('PUT', '/categories/map', { remaps: [{ category: 'rent', bucket: 'family' }] }));

  const goal = await ok(
    me.as('POST', '/goals', {
      kind: 'custom',
      tile: 'new_phone',
      name: 'New phone',
      targetPaise: rs(15_000),
      targetDate: '2027-06-06',
    }),
    201,
  );
  await ok(
    me.as(
      'POST',
      `/goals/${goal.id}/deposits`,
      { direction: 'deposit', amountPaise: rs(8_000), depositDate: '2026-12-06' },
      key(),
    ),
    201,
  );
  const bill = await ok(
    me.as('POST', '/bills', {
      name: 'Rent',
      amountPaise: rs(15_000),
      dueDay: 10,
      category: 'rent',
    }),
    201,
  );
  await ok(me.as('POST', `/bills/${bill.id}/paid`, {}, key()));

  await coinRow(me.id, 'support_adjustment', 200);
  await ok(me.as('POST', '/streak/freezes', undefined, key()));
  await ok(me.as('POST', '/themes/sunset/purchase', undefined, key()));
  await h.db
    .insert(schema.streaks)
    .values({ userId: me.id, current: 3, best: 5 })
    .onConflictDoNothing();
  await h.db
    .insert(schema.streakDays)
    .values({ userId: me.id, day: '2026-12-04', outcome: 'logged' })
    .onConflictDoNothing();
  await h.db
    .insert(schema.userBadges)
    .values({ userId: me.id, badge: 'streak_7' })
    .onConflictDoNothing();

  const [grant] = await h.db
    .insert(schema.consents)
    .values({
      userId: me.id,
      type: 'statement_processing',
      status: 'granted',
      documentVersion: '2026-12-01',
    })
    .returning();
  await h.db.insert(schema.statements).values({
    userId: me.id,
    consentId: grant!.id,
    bank: 'HDFC',
    periodFrom: '2026-06-05',
    periodTo: '2026-12-04',
    monthsCovered: 6,
    transactionCount: 120,
    status: 'parsed',
    pattern: {
      pattern: { averageMonthlySpendPaise: rs(30_000), monthlyTotals: [], topCategories: [] },
      warnings: [],
      billKeys: [],
    },
    uploadedAt: FILE_GONE,
    fileDeletedAt: FILE_GONE,
  });

  await h.db.insert(schema.weeklyCheckins).values({
    userId: me.id,
    weekEnding: '2026-12-06',
    cards: [{ kind: 'logged_days', days: 5 }],
    availableAt: at(),
    availableUntil: at(86_400_000),
  });
  await h.db.insert(schema.monthlySummaries).values({
    userId: me.id,
    cycleStart: '2026-11-01',
    cycleEnd: '2026-11-30',
    spentPaise: rs(30_000),
    incomePaise: rs(50_000),
    savedPaise: rs(20_000),
    actuals: { food: rs(6_000) },
    categoryMap: { rent: 'essentials' },
    moneyType: 'steady_planner',
    moneyTypeProof: { weekendShare: 0.31, steadyScore: 0.8 },
    reportCard: { status: 'building_baseline', cyclesLeft: 2 },
    daysLogged: 24,
    noSpendDays: 3,
    identityAfter: 'grinder',
    lateEntriesUntil: '2026-12-07',
  });
  await h.db.insert(schema.notificationPrefs).values({ userId: me.id, daily: false });
  await h.db.insert(schema.notifications).values({
    userId: me.id,
    kind: 'N01',
    channel: 'push',
    dedupeKey: 'N01:2026-12-06',
    status: 'sent',
    scheduledFor: at(),
    sentAt: at(),
  });
  await h.db
    .insert(schema.insightImpressions)
    .values({ userId: me.id, surface: 'home', shownOn: '2026-12-06', insight: 'days_of_work' });

  // Referrals: the inviter's reward for me stays theirs; my reward for my friend is my coins.
  const inviterCoin = await coinRow(inviter.id, 'referral', 100);
  await h.db
    .update(schema.referrals)
    .set({ coinEntryId: inviterCoin.id, status: 'rewarded' })
    .where(eq(schema.referrals.friendId, me.id));
  const friend = await newUser(h, { referralCode: me.code });
  await ok(setUpTracker(friend, { salaryPaise: rs(40_000) })); // writes the row me → friend
  const myCoin = await coinRow(me.id, 'referral', 100);
  await h.db
    .update(schema.referrals)
    .set({ coinEntryId: myCoin.id, status: 'rewarded' })
    .where(eq(schema.referrals.friendId, friend.id));

  return { me, inviter, friend, inviterCoinId: inviterCoin.id, myCoinId: myCoin.id };
}

/** WS2's tables with a `user_id`; WS2's part of the erasure run handles them (retention.md §7.3). */
const PLATFORM = new Set(['consents', 'devices', 'sessions', 'entitlements', 'user_moments']);
const KEPT_BY_WS2 = new Set(['privacy_requests']);

/** Every WS6 table with a `user_id`, read from the migrated database, not from the code under test. */
async function ws6Tables() {
  const { rows } = await h.pool.query<{ tbl: string }>(
    `select distinct table_name as tbl from information_schema.columns
      where table_schema = 'public' and column_name = 'user_id'`,
  );
  return rows.map((r) => r.tbl).filter((t) => !PLATFORM.has(t) && !KEPT_BY_WS2.has(t));
}

/** Rows a user has in each WS6 table, including the goal milestones and bill months under them. */
async function domainCounts(userId: string) {
  const counts: Record<string, number> = {};
  for (const table of await ws6Tables()) {
    const { rows } = await h.pool.query<{ n: number }>(
      `select count(*)::int as n from ${table} where user_id = $1`,
      [userId],
    );
    counts[table] = rows[0]!.n;
  }
  const { rows: under } = await h.pool.query<{ milestones: number; months: number }>(
    `select (select count(*)::int from goal_milestones m join goals g on g.id = m.goal_id
              where g.user_id = $1) as milestones,
            (select count(*)::int from bill_occurrences o join bills b on b.id = o.bill_id
              where b.user_id = $1) as months`,
    [userId],
  );
  counts.goal_milestones = under[0]!.milestones;
  counts.bill_occurrences = under[0]!.months;
  return counts;
}

async function platformRows(userId: string) {
  const [user] = await h.db.select().from(schema.users).where(eq(schema.users.id, userId));
  const { rows } = await h.pool.query<{ consents: number; devices: number; sessions: number }>(
    `select (select count(*)::int from consents where user_id = $1) as consents,
            (select count(*)::int from devices where user_id = $1) as devices,
            (select count(*)::int from sessions where user_id = $1) as sessions`,
    [userId],
  );
  return { user, ...rows[0]! };
}

const erase = (u: Pick<User, 'id'>) => h.db.transaction((tx) => eraseUserDomainData(tx, u.id));

describe('eraseUserDomainData (retention.md §3.2, §7.3)', () => {
  it('erases every WS6 table that holds a user id (guard against a new table being missed)', async () => {
    expect((await ws6Tables()).sort()).toEqual([...DOMAIN_ERASED_TABLES].sort());
  });

  it("deletes every WS6 row of the user and nothing of anyone else's", async () => {
    const { me, inviter, friend } = await richAccount();
    const before = await domainCounts(me.id);
    // Every table really holds something to erase, or the test proves nothing.
    expect(Object.entries(before).filter(([, n]) => n === 0)).toEqual([]);
    const others = [await domainCounts(inviter.id), await domainCounts(friend.id)];
    const platform = await platformRows(me.id);

    await erase(me);

    const after = await domainCounts(me.id);
    expect(Object.entries(after).filter(([, n]) => n !== 0)).toEqual([]);
    expect([await domainCounts(inviter.id), await domainCounts(friend.id)]).toEqual(others);
    // The users row, consents, devices and sessions are WS2's part of the erasure run.
    expect(await platformRows(me.id)).toEqual(platform);
  });

  it('keeps the referral rows on both sides; only a link to the erased coins goes', async () => {
    const { me, inviter, friend, inviterCoinId } = await richAccount();
    await erase(me);
    const rows = await h.db
      .select()
      .from(schema.referrals)
      .where(inArray(schema.referrals.friendId, [me.id, friend.id]));
    expect(rows).toHaveLength(2);
    expect(rows.find((r) => r.friendId === me.id)).toMatchObject({
      referrerId: inviter.id,
      status: 'rewarded',
      coinEntryId: inviterCoinId,
    });
    expect(rows.find((r) => r.friendId === friend.id)).toMatchObject({
      referrerId: me.id,
      status: 'rewarded',
      coinEntryId: null,
    });
    // The inviter keeps the coins already earned (retention.md §3.2).
    const [coin] = await h.db
      .select()
      .from(schema.coinLedger)
      .where(eq(schema.coinLedger.id, inviterCoinId));
    expect(coin).toMatchObject({ userId: inviter.id, coins: 100 });
  });

  it('is idempotent: a second run finds nothing and changes nothing', async () => {
    const { me, inviter } = await richAccount();
    await erase(me);
    const referrals = await h.db.select().from(schema.referrals);
    const inviterRows = await domainCounts(inviter.id);
    await expect(erase(me)).resolves.toBeUndefined();
    expect(Object.values(await domainCounts(me.id)).every((n) => n === 0)).toBe(true);
    expect(await h.db.select().from(schema.referrals)).toEqual(referrals);
    expect(await domainCounts(inviter.id)).toEqual(inviterRows);
  });
});

describe('exportUserDomainData (retention.md §8)', () => {
  it("returns the user's own data in every domain section", async () => {
    const { me } = await richAccount();
    const doc = await exportUserDomainData(h.db, me.id);

    expect(doc.moneyIdentity.howItIsWorkedOut).toMatch(/quiz answers/);
    expect(doc.moneyIdentity.history).toMatchObject([
      { trigger: 'quiz_completed', identity: 'The Grinder', provisional: false },
    ]);
    expect(doc.quizAnswers).toMatchObject([{ version: 1, source: 'quiz' }]);
    expect(doc.plans).toMatchObject([{ cycleStart: '2026-12-01', status: 'open' }]);
    expect(doc.tracker).toMatchObject({ salaryDay: 1, balancePaise: rs(48_000) });
    expect(doc.balanceUpdates.length).toBeGreaterThan(0);
    expect(doc.entries.map((e) => [e.type, e.source, e.amountPaise]).sort()).toEqual(
      [
        ['expense', 'manual', rs(250)],
        ['goal_deposit', 'system', rs(8_000)],
        ['expense', 'bill', rs(15_000)],
      ].sort(),
    );
    // The rent paid today cleared the day's mark (CL 70); the cleared mark is still the user's data.
    expect(doc.noSpendDays).toMatchObject([{ day: '2026-12-06', cancelledAt: expect.any(String) }]);
    expect(doc.categoryChanges).toMatchObject([{ category: 'rent', bucket: 'family' }]);
    expect(doc.goals).toMatchObject([
      {
        name: 'New phone',
        targetPaise: rs(15_000),
        deposits: [{ amountPaise: rs(8_000), date: '2026-12-06' }],
        milestonesReached: expect.arrayContaining([expect.objectContaining({ percent: 25 })]),
      },
    ]);
    expect(doc.bills).toMatchObject([
      { name: 'Rent', months: [expect.objectContaining({ status: 'paid' })] },
    ]);
    expect(doc.statements).toMatchObject([
      {
        bank: 'HDFC',
        monthsCovered: 6,
        transactionCount: 120,
        fileDeletedAt: FILE_GONE.toISOString(),
      },
    ]);
    expect(doc.coins.map((c) => c.reason)).toEqual(
      expect.arrayContaining(['tracker_setup', 'streak_freeze', 'wrap_theme', 'referral']),
    );
    expect(doc.streakFreezes).toHaveLength(1);
    expect(doc.themes.map((t) => t.theme)).toContain('sunset');
    expect(doc.streak).toBeTruthy();
    expect(doc.streakDays.length).toBeGreaterThan(0);
    expect(doc.badges.map((b) => b.badge)).toContain('streak_7');
    expect(doc.referrals).toEqual({
      joinedWithAnInvite: true,
      invitesSent: [{ status: 'rewarded', attribution: 'typed', createdAt: expect.any(String) }],
    });
    expect(doc.weeklyCheckins).toMatchObject([{ weekEnding: '2026-12-06' }]);
    expect(doc.monthlyReads).toMatchObject([
      { cycleStart: '2026-11-01', moneyType: 'steady_planner', identityAfter: 'The Grinder' },
    ]);
    expect(doc.insightsShown).toEqual([
      { surface: 'home', shownOn: '2026-12-06', insight: 'days_of_work' },
    ]);
    expect(doc.notificationPreferences).toMatchObject({ daily: false, bills: true });
    expect(doc.notifications).toMatchObject([{ kind: 'N01', channel: 'push', status: 'sent' }]);
  });

  it('never includes the internal score, weights, thresholds or the money-type proof', async () => {
    const { me } = await richAccount();
    const [assessment] = await h.db
      .select()
      .from(schema.assessments)
      .where(eq(schema.assessments.userId, me.id));
    // What the engine keeps for audit must never leave: check it is really there to leave out.
    expect(Object.keys(assessment!.internal).join()).toMatch(/score/i);

    const doc = await exportUserDomainData(h.db, me.id);
    assertNoScoreNames(doc);
    const text = JSON.stringify(doc);
    for (const value of Object.values(assessment!.internal)) {
      if (typeof value === 'object' && value !== null) {
        expect(text).not.toContain(JSON.stringify(value));
      }
    }
    for (const name of ['internal', 'moneyTypeProof', 'weekendShare', 'steadyScore']) {
      expect(text).not.toContain(`"${name}"`);
    }
  });

  it('gives no detail of the inviter or of invited friends', async () => {
    const { me, inviter, friend } = await richAccount();
    const text = JSON.stringify(await exportUserDomainData(h.db, me.id));
    expect(text).not.toContain(inviter.id);
    expect(text).not.toContain(friend.id);
    expect(text).not.toContain('Ravi');
  });

  it('reads every table it erases, or says why one is left out (guard)', () => {
    const covered = new Set([...DOMAIN_EXPORTED_TABLES, ...Object.keys(DOMAIN_NOT_EXPORTED)]);
    expect(DOMAIN_ERASED_TABLES.filter((t) => !covered.has(t))).toEqual([]);
  });
});

describe("wired into WS2's privacy-requests job (integration edit)", () => {
  it('the export file carries every domain section exactly as exportUserDomainData gives it', async () => {
    const { me } = await richAccount();
    const domain = await exportUserDomainData(h.db, me.id);
    const file = await buildExportDocument(h.db, h.deps, me.id, h.clock.now());
    for (const [section, value] of Object.entries(domain)) {
      expect(file[section as keyof typeof file], section).toEqual(value);
    }
    assertNoScoreNames(file);
  });

  it("the erasure run erases the domain data through WS6's function", async () => {
    const { me, inviter, friend, inviterCoinId } = await richAccount();
    const others = [await domainCounts(inviter.id), await domainCounts(friend.id)];
    await requestDeletion(h.deps, me.id, 'under_18');
    // Requested on 6 Dec 2026: due 00:00 IST on day 30.
    h.clock.set('2027-01-04T19:00:00.000Z');
    const jobDeps = buildJobDeps({
      config: testJobsConfig(),
      db: h.db,
      logger: h.deps.logger,
      clock: h.clock,
    });
    expect(await eraseDueAccounts(jobDeps)).toEqual({ erased: 1, failed: 0 });

    expect(ERASED_TABLES).toEqual(expect.arrayContaining(DOMAIN_ERASED_TABLES));
    expect(Object.entries(await domainCounts(me.id)).filter(([, n]) => n !== 0)).toEqual([]);
    expect([await domainCounts(inviter.id), await domainCounts(friend.id)]).toEqual(others);
    const referrals = await h.db.select().from(schema.referrals);
    expect(referrals.find((r) => r.friendId === me.id)?.coinEntryId).toBe(inviterCoinId);
    expect(referrals.find((r) => r.friendId === friend.id)?.coinEntryId).toBeNull();
  });
});
