import { cancelDeletion, requestDeletion as requestDeletionRoute } from '@paisaroll/contracts';
import { schema } from '@paisaroll/db';
import { addDays, dayOfWeek, type LocalDate } from '@paisaroll/engine';
import { eq, getTableName, is } from 'drizzle-orm';
import { PgTable } from 'drizzle-orm/pg-core';
import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { buildJobDeps } from '../../src/core/deps';
import type { TestSmsSender } from '../../src/core/sms';
import { generateCheckins } from '../../src/modules/checkins';
import { expireCoins } from '../../src/modules/coins';
import { closeCycles, creditSalaries } from '../../src/modules/cycle-close';
import {
  dispatchDue,
  scheduleBillReminders,
  scheduleCheckinPushes,
  scheduleCoinExpiryPushes,
  scheduleDailyNudges,
  scheduleFreezePushes,
  scheduleMoneyTypePushes,
  scheduleSalaryDayPushes,
} from '../../src/modules/notifications';
import { TestPushSender } from '../../src/modules/notifications/push';
import { eraseDueAccounts } from '../../src/modules/privacy';
import { purgeExpired, purgeFraudMarkers, purgeKeptRecords } from '../../src/modules/privacy/purge';
import { closeAllStreaks } from '../../src/modules/streaks';
import { testJobsConfig } from '../support/config';
import { DOC_VERSION, expectContract, useHarness } from '../support/harness';
import { ev, expense, newUser, push, rs, setUpTracker, takeQuiz } from './domain/helpers';

/**
 * Account deletion from the request to the last record kept (retention.md §3.1, §7), with every
 * nightly job running throughout. erasure-complete.test.ts checks the erasure column by column;
 * this follows one member with real activity through the calendar.
 */
const h = useHarness();
const ist = (day: string, time = '00:00:00') => new Date(`${day}T${time}+05:30`);
const sender = new TestPushSender('test');
const jobDeps = () => ({
  ...buildJobDeps({
    config: testJobsConfig(),
    db: h.db,
    logger: h.deps.logger,
    clock: h.clock,
    smsSender: h.deps.smsSender as TestSmsSender,
  }),
  push: sender,
});

/** Day 0 is a Tuesday; the wait covers the salary day, a bill, two coin dates and four Sundays. */
const DAY_0 = '2026-12-15' as LocalDate;
const DAY_30 = '2027-01-14' as LocalDate;

/** Every job of one IST day, at its own time. */
async function jobsOn(day: LocalDate) {
  const at = (time: string) => h.clock.set(ist(day, time).toISOString());
  const d = jobDeps();
  let erased = 0;
  at('00:00:00');
  erased += (await eraseDueAccounts(d)).erased;
  at('00:05:00');
  await creditSalaries(d);
  at('00:10:00');
  await closeCycles(d);
  await scheduleSalaryDayPushes(d);
  at('01:00:00');
  await closeAllStreaks(d);
  await scheduleFreezePushes(d);
  await scheduleMoneyTypePushes(d);
  await purgeExpired(d);
  await purgeKeptRecords(d);
  at('02:00:00');
  await expireCoins(d);
  await scheduleCoinExpiryPushes(d);
  at('09:00:00');
  await dispatchDue(d);
  at('10:00:00');
  await scheduleBillReminders(d);
  await dispatchDue(d);
  if (dayOfWeek(day) === 0) {
    at('19:00:00');
    await generateCheckins(d);
    await scheduleCheckinPushes(d);
    await dispatchDue(d);
  }
  at('21:00:00');
  await scheduleDailyNudges(d);
  await dispatchDue(d);
  return erased;
}
async function jobsFrom(from: LocalDate, to: LocalDate) {
  let erased = 0;
  for (let d = from; d <= to; d = addDays(d, 1)) erased += await jobsOn(d);
  return erased;
}

/** A member with something of every kind, by the evening of day 0: a 9-day streak, a freeze held. */
async function busyMember(token: string) {
  h.clock.set(ist('2026-12-07', '10:00:00').toISOString());
  const u = await newUser(h);
  await u.as('PATCH', '/me', { name: 'Asha Rao', email: 'asha@example.com' });
  await takeQuiz(u);
  expect((await setUpTracker(u, { salaryDay: 1 })).status).toBe(200);
  await u.as('PUT', '/consents/reminders', { status: 'granted', documentVersion: DOC_VERSION });
  await u.as('PUT', '/devices/push-token', { expoPushToken: `ExponentPushToken[${token}]` });
  const bill = { name: 'Rent', amountPaise: rs(9_000), dueDay: 5, category: 'rent' };
  expect((await u.as('POST', '/bills', bill)).status).toBe(201);
  const goal = await u.as('POST', '/goals', {
    kind: 'custom',
    tile: 'new_phone',
    name: 'New phone',
    targetPaise: rs(20_000),
    targetDate: '2027-06-07',
  });
  expect(goal.status).toBe(201);
  const deposit = await u.as(
    'POST',
    `/goals/${goal.body.id}/deposits`,
    { direction: 'deposit', amountPaise: rs(6_000), depositDate: '2026-12-07' },
    { 'Idempotency-Key': randomUUID() },
  );
  expect(deposit.status).toBeLessThan(300);
  // One lot ends during the wait, the next 30 days after it began: an expiry and an N17 for others.
  for (const on of ['2025-12-20', '2026-01-20']) {
    await h.db.insert(schema.coinLedger).values({
      userId: u.id,
      type: 'earn',
      reason: 'support_adjustment',
      coins: 100,
      on,
      expiresOn: `${Number(on.slice(0, 4)) + 1}${on.slice(4)}`,
    });
  }
  for (let d = '2026-12-07' as LocalDate; d <= DAY_0; d = addDays(d, 1)) {
    h.clock.set(ist(d, '11:00:00').toISOString());
    await u.renew();
    const res = await push(h, u, [ev.create(h, expense(h, rs(120)))]);
    expect(res.body.results).toMatchObject([{ status: 'applied' }]);
    await u.as('GET', '/checkins/current');
  }
  const freeze = await u.as('POST', '/streak/freezes', undefined, {
    'Idempotency-Key': randomUUID(),
  });
  expect(freeze.status).toBe(200);
  return u;
}
type Member = Awaited<ReturnType<typeof busyMember>>;

async function askToDelete(u: Member, at: Date) {
  h.clock.set(at.toISOString());
  await u.renew();
  h.clock.advance(31_000);
  const sent = await u.as('POST', '/auth/otp/send', {
    phone: u.phone,
    purpose: 'delete',
    deviceId: u.deviceId,
    platform: 'android',
  });
  expect(sent.status).toBe(202);
  const res = await u.as('POST', '/privacy/delete', {
    otpRequestId: sent.body.otpRequestId,
    code: h.sender.lastCodeFor(u.phone),
  });
  expectContract(res, requestDeletionRoute, 202);
  return res.body as { id: string; scheduledFor: string };
}

const tables = (Object.values(schema).filter((t) => is(t, PgTable)) as PgTable[]).map((t) =>
  getTableName(t),
);
/** Every row that names the member, by table. */
async function rowsOf(userId: string) {
  const out: Record<string, string[]> = {};
  for (const name of tables) {
    const { rows } = await h.pool.query<{ row: string }>(
      `select t::text as row from ${name} t where t::text like $1 order by 1`,
      [`%${userId}%`],
    );
    if (rows.length) out[name] = rows.map((r) => r.row);
  }
  return out;
}
/** What signing in, asking and cancelling are allowed to touch. */
const ACCOUNT = [
  'users',
  'sessions',
  'devices',
  'otp_requests',
  'privacy_requests',
  'audit_log',
  'notifications',
  'consents',
  'rate_limits',
];
/** All but the security rows that age out on their own schedule meanwhile (§3.1). */
const settled = ({ sessions: _s, rate_limits: _r, ...rest }: Record<string, string[]>) => rest;
const moneyAndHabits = (rows: Record<string, string[]>) =>
  Object.fromEntries(Object.entries(rows).filter(([name]) => !ACCOUNT.includes(name)));
const sentTo = async (userId: string) =>
  (
    await h.db.select().from(schema.notifications).where(eq(schema.notifications.userId, userId))
  ).filter((n) => n.status === 'sent' && n.sentAt! > ist(DAY_0, '18:00:00'));

describe('the 30 days between asking and erasing (retention.md §7.2, §7.5)', () => {
  it('no job touches the account; keeping it on day 29 gives everything back as it was', async () => {
    const u = await busyMember('leaving');
    const stays = await busyMember('staying');
    const asked = await askToDelete(u, ist(DAY_0, '18:30:00'));
    expect(asked.scheduledFor).toBe(ist(DAY_30).toISOString());
    const before = await rowsOf(u.id);
    // Something of nearly everything is there to be changed.
    expect(Object.keys(moneyAndHabits(before))).toEqual(
      expect.arrayContaining(
        'entries goals goal_deposits bills coin_ledger streaks streak_days streak_freezes weekly_checkins monthly_plans assessments'.split(
          ' ',
        ),
      ),
    );

    expect(await jobsFrom(addDays(DAY_0, 1), addDays(DAY_30, -1))).toBe(0);
    expect(settled(await rowsOf(u.id))).toEqual(settled(before));
    // The one message is N05; the member who stayed had a month of them.
    expect((await sentTo(u.id)).map((n) => n.kind)).toEqual(['N05']);
    expect(new Set((await sentTo(stays.id)).map((n) => n.kind))).toEqual(
      new Set(['N07', 'N08', 'N10', 'N12', 'N13', 'N14', 'N17']),
    );

    h.clock.set(ist(addDays(DAY_30, -1), '22:00:00').toISOString());
    await u.renew();
    const kept = await u.as('POST', '/privacy/delete/cancel');
    expectContract(kept, cancelDeletion, 200);
    expect(moneyAndHabits(await rowsOf(u.id))).toEqual(moneyAndHabits(before));
    expect((await u.as('GET', '/goals')).body.goals).toMatchObject([
      { name: 'New phone', savedPaise: rs(6_000) },
    ]);
    // Day 30 comes and nothing is erased; the account is back in the jobs.
    expect(await jobsOn(DAY_30)).toBe(0);
    await u.renew();
    expect((await u.as('GET', '/me')).body).toMatchObject({ name: 'Asha Rao' });
    const later = await h.db
      .select()
      .from(schema.notifications)
      .where(eq(schema.notifications.userId, u.id));
    expect(later.map((n) => n.dedupeKey)).toContain(`N12:${DAY_30}`);

    // Asking again starts a new 30 days.
    const again = await askToDelete(u, ist(addDays(DAY_30, 1), '09:00:00'));
    expect(again.id).not.toBe(asked.id);
    expect(again.scheduledFor).toBe(ist(addDays(DAY_30, 31)).toISOString());
  });
});

describe('the erasure, and what is kept after it (retention.md §3.1, §7.3)', () => {
  it('at midnight on day 30 and not before; then each kept record goes when its time is up', async () => {
    const u = await busyMember('leaving');
    await askToDelete(u, ist(DAY_0, '18:30:00'));
    const [before] = await h.db.select().from(schema.users).where(eq(schema.users.id, u.id));
    await jobsFrom(addDays(DAY_0, 1), addDays(DAY_30, -1));
    h.clock.set(new Date(ist(DAY_30).getTime() - 1).toISOString());
    expect(await eraseDueAccounts(jobDeps())).toEqual({ erased: 0, failed: 0 });
    h.clock.set(ist(DAY_30).toISOString());
    expect(await eraseDueAccounts(jobDeps())).toEqual({ erased: 1, failed: 0 });

    // Only the documented records name the account.
    const kept = async () => Object.keys(await rowsOf(u.id)).sort();
    expect(await kept()).toEqual(['audit_log', 'consents', 'privacy_requests', 'users']);
    const actions = await h.db
      .select({ action: schema.auditLog.action })
      .from(schema.auditLog)
      .where(eq(schema.auditLog.targetUserId, u.id));
    expect(actions.map((a) => a.action).sort()).toEqual([
      'privacy.deletion_completed',
      'privacy.deletion_requested',
    ]);

    // The same number and phone start from nothing.
    h.clock.set(ist(DAY_30, '09:00:00').toISOString());
    const back = await h.signIn(u.phone, { deviceId: u.deviceId });
    expect(back).toMatchObject({ isNewUser: true, user: { name: null } });
    expect(Object.keys(moneyAndHabits(await rowsOf(back.user.id)))).toEqual([]);

    // The hashes that stop a second referral reward: 12 months.
    const markers = () => h.db.$count(schema.fraudMarkers);
    const purgeAt = async (days: number, ms = 0) => {
      h.clock.set(new Date(ist(DAY_30).getTime() + days * 86_400_000 + ms).toISOString());
      const d = jobDeps();
      await purgeExpired(d);
      await purgeKeptRecords(d);
      return purgeFraudMarkers(d);
    };
    expect(await markers()).toBe(2);
    expect(await purgeAt(365, -1)).toBe(0);
    expect(await markers()).toBe(2);
    expect(await purgeAt(365)).toBe(2);
    expect(await markers()).toBe(0);
    const { rows } = await h.pool.query(`select 1 from otp_requests where phone_hmac = $1`, [
      before!.phoneHmac,
    ]);
    expect(rows).toHaveLength(0);

    // Proof that the request was honoured, and of consent: 3 years. The empty row stays.
    await purgeAt(3 * 365 - 31);
    expect(await kept()).toEqual(['audit_log', 'consents', 'privacy_requests', 'users']);
    await purgeAt(3 * 365 + 1);
    expect(await kept()).toEqual(['users']);
    const [shell] = await h.db.select().from(schema.users).where(eq(schema.users.id, u.id));
    expect(shell).toMatchObject({ status: 'deleted', name: null, email: null, referredBy: null });
    expect(shell!.phoneHmac.equals(before!.phoneHmac)).toBe(false);
  });
});
