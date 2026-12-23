import { createGoalDeposit, pushEntries } from '@paisaroll/contracts';
import { schema } from '@paisaroll/db';
import { eq } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { AUTH_LIMITS, METRICS_POLICY } from '../../src/core/policy';
import { SYNC_POLICY } from '../../src/modules/entries/policy';
import { expectContract, REQUIRED_CONSENTS, useHarness, uuid } from '../support/harness';
import {
  ev,
  expense,
  istDay,
  newUser,
  push,
  rs,
  setUpTracker,
  takeQuiz,
  type User,
} from './domain/helpers';

// What the api does when the phone retries before the first answer arrives (offline-sync.md §4,
// api.md rule 8), and when a burst meets a limit (auth-sessions.md §2.5).
const h = useHarness();

const times = <T>(n: number, f: (i: number) => Promise<T>) =>
  Promise.all(Array.from({ length: n }, (_, i) => f(i)));
const statuses = (all: { status: number }[]) =>
  all.reduce<Record<number, number>>(
    (out, r) => ({ ...out, [r.status]: (out[r.status] ?? 0) + 1 }),
    {},
  );

async function trackedUser() {
  const u = await newUser(h);
  await takeQuiz(u);
  await setUpTracker(u);
  return u;
}

const coins = async (userId: string) =>
  (await h.db.select().from(schema.coinLedger).where(eq(schema.coinLedger.userId, userId)))
    .map((c) => `${c.reason}:${c.awardKey}`)
    .sort();

describe('outbox replay under concurrent retries', () => {
  it('applies one batch sent 8 times at once exactly once', async () => {
    const u = await trackedUser();
    const kept = ev.create(h, expense(h, rs(240)));
    const dropped = ev.create(h, expense(h, rs(90)));
    const batch = [
      kept,
      dropped,
      ev.update(h, kept.entityId, 1, { amountPaise: rs(250) }),
      ev.remove(h, dropped.entityId, 1),
    ];
    // Refused (a date in the future): a retry must hear the same refusal, not be tried again.
    const refused = ev.create(h, expense(h, rs(10), { entryDate: '2026-12-07' }));
    const answers = await times(8, () => push(h, u, [...batch, refused]));
    for (const a of answers) expectContract(a, pushEntries, 200);

    // Each event was applied by one of the sends; the others got the same entity back.
    batch.forEach((event, i) => {
      const got = answers.map((a) => a.body.results[i]);
      expect(got.every((r) => r.eventId === event.eventId)).toBe(true);
      expect(got.filter((r) => r.status === 'applied')).toHaveLength(1);
      expect(got.filter((r) => r.status === 'duplicate')).toHaveLength(7);
      expect(new Set(got.map((r) => JSON.stringify(r.entity))).size).toBe(1);
    });
    for (const a of answers) {
      expect(a.body.results.at(-1)).toMatchObject({
        status: 'rejected',
        code: 'entry_date_in_future',
      });
    }
    const rows = await h.db.select().from(schema.entries).where(eq(schema.entries.userId, u.id));
    expect(rows).toHaveLength(2);
    expect(rows.find((r) => r.id === kept.entityId)).toMatchObject({
      amountPaise: rs(250),
      version: 2,
      deleted: false,
    });
    expect(rows.find((r) => r.id === dropped.entityId)).toMatchObject({ deleted: true });
    const events = await h.db
      .select()
      .from(schema.syncEvents)
      .where(eq(schema.syncEvents.userId, u.id));
    expect(events).toHaveLength(batch.length + 1);
    const paid = await coins(u.id);
    expect(new Set(paid).size).toBe(paid.length);
  });

  it('applies events shared by overlapping batches once', async () => {
    const u = await trackedUser();
    const events = Array.from({ length: 12 }, () => ev.create(h, expense(h, rs(10))));
    // Retries whose batches were cut differently: 0–5, 2–7, 4–9, 6–11, each sent twice.
    const answers = await times(8, (i) => {
      const from = (i % 4) * 2;
      return push(h, u, events.slice(from, from + 6));
    });
    expect(statuses(answers)).toEqual({ 200: 8 });
    const applied = answers
      .flatMap((a) => a.body.results)
      .filter((r: { status: string }) => r.status === 'applied');
    expect(applied).toHaveLength(12);
    const rows = await h.db.select().from(schema.entries).where(eq(schema.entries.userId, u.id));
    expect(rows).toHaveLength(12);
  });
});

describe('deposits under concurrent retries', () => {
  async function goalFor(u: User) {
    const goal = await u.as('POST', '/goals', {
      kind: 'custom',
      tile: 'new_phone',
      name: 'New phone',
      targetPaise: rs(4_000),
      targetDate: '2027-06-06',
    });
    expect(goal.status).toBe(201);
    return goal.body.id as string;
  }
  const deposit = (u: User, goalId: string, key: string, rupees: number) =>
    u.as(
      'POST',
      `/goals/${goalId}/deposits`,
      { direction: 'deposit', amountPaise: rs(rupees), depositDate: istDay(h.clock.now()) },
      { 'idempotency-key': key },
    );

  it('saves one deposit sent 8 times at once exactly once, and every answer is the same', async () => {
    const u = await trackedUser();
    const goalId = await goalFor(u);
    const key = randomUUID();
    const answers = await times(8, () => deposit(u, goalId, key, 1_000));
    for (const a of answers) expectContract(a, createGoalDeposit, 201);
    expect(new Set(answers.map((a) => JSON.stringify(a.body))).size).toBe(1);
    expect(answers[0]!.body).toMatchObject({ milestonesCrossed: [25], coinsAwarded: 25 });

    expect(await h.db.select().from(schema.goalDeposits)).toHaveLength(1);
    const mirrored = await h.db
      .select()
      .from(schema.entries)
      .where(eq(schema.entries.type, 'goal_deposit'));
    expect(mirrored).toHaveLength(1);
    const paid = await coins(u.id);
    expect(new Set(paid).size).toBe(paid.length);
    expect((await u.as('GET', '/goals')).body.goals[0].savedPaise).toBe(rs(1_000));
  });

  it('keeps one of two different deposits racing on one key and refuses the other', async () => {
    const u = await trackedUser();
    const goalId = await goalFor(u);
    const key = randomUUID();
    const answers = await times(6, (i) => deposit(u, goalId, key, i % 2 ? 500 : 700));
    expect(statuses(answers)).toEqual({ 201: 3, 409: 3 });
    expect(await h.db.select().from(schema.goalDeposits)).toHaveLength(1);
  });

  it('never takes out more than is saved when withdrawals race', async () => {
    const u = await trackedUser();
    const goalId = await goalFor(u);
    expect((await deposit(u, goalId, randomUUID(), 1_000)).status).toBe(201);
    const answers = await times(6, () =>
      u.as(
        'POST',
        `/goals/${goalId}/deposits`,
        { direction: 'withdrawal', amountPaise: rs(400), depositDate: istDay(h.clock.now()) },
        { 'idempotency-key': randomUUID() },
      ),
    );
    expect(answers.filter((a) => a.status === 201)).toHaveLength(2);
    expect((await u.as('GET', '/goals')).body.goals[0].savedPaise).toBe(rs(200));
  });
});

describe('limits hold when requests arrive together (auth-sessions.md §2.5)', () => {
  const send = (phone: string, deviceId: string, ip: string) =>
    h.call('POST', '/auth/otp/send', { body: { phone, deviceId }, ip });
  const number = (i: number) => `+91960000${String(i).padStart(4, '0')}`;

  it('sends one code to a number asked for 10 times at once', async () => {
    const answers = await times(10, (i) => send(number(1), uuid(), `198.51.100.${i + 1}`));
    expect(statuses(answers)).toEqual({ 202: 1, 429: 9 });
    expect(h.sender.sent).toHaveLength(1);
    for (const a of answers.filter((x) => x.status === 429)) {
      expect(Number(a.headers.get('retry-after'))).toBeGreaterThan(0);
    }
  });

  it('lets exactly the per-IP number of sends through', async () => {
    const over = 15;
    const answers = await times(AUTH_LIMITS.otpSendPerIp.limit + over, (i) =>
      send(number(i), uuid(), '198.51.100.7'),
    );
    expect(statuses(answers)).toEqual({ 202: AUTH_LIMITS.otpSendPerIp.limit, 429: over });
    expect(h.sender.sent).toHaveLength(AUTH_LIMITS.otpSendPerIp.limit);
  });

  it('allows no more than 3 guesses at a code, however many arrive at once', async () => {
    const device = uuid();
    const sent = await send(number(2), device, '198.51.100.9');
    const right = h.sender.lastCodeFor(number(2))!;
    const guesses = Array.from({ length: 10 }, (_, i) =>
      String((Number(right) + i + 1) % 1_000_000).padStart(6, '0'),
    );
    const answers = await times(10, (i) =>
      h.call('POST', '/auth/otp/verify', {
        body: {
          otpRequestId: sent.body.otpRequestId,
          phone: number(2),
          code: guesses[i],
          device: { deviceId: device, platform: 'android', appVersion: '1.0.0' },
          consents: REQUIRED_CONSENTS,
          ageConfirmed: true,
        },
        ip: '198.51.100.9',
      }),
    );
    expect(statuses(answers)).toEqual({ 400: 2, 423: 8 });
    const [request] = await h.db.select().from(schema.otpRequests);
    expect(request!.attempts).toBe(3);
  });

  it('counts sync pushes per user, not per IP', async () => {
    const [a, b] = [await trackedUser(), await trackedUser()];
    const over = 5;
    // One event replayed: the limit counts requests, whatever is in them.
    const event = ev.create(h, expense(h, rs(10)));
    const answers = await times(SYNC_POLICY.pushesPerMinute + over, () => push(h, a, [event]));
    expect(statuses(answers)).toEqual({ 200: SYNC_POLICY.pushesPerMinute, 429: over });
    const limited = answers.find((r) => r.status === 429)!;
    const wait = Number(limited.headers.get('retry-after'));
    expect(wait).toBeGreaterThan(0);
    expect(wait).toBeLessThanOrEqual(60);
    expect((await push(h, b, [ev.create(h, expense(h, rs(10)))])).status).toBe(200);
    h.clock.advance(60_000);
    expect((await push(h, a, [event])).status).toBe(200);
  });

  it('limits refreshes per device and funnel counters per IP', async () => {
    const deviceId = uuid();
    const refreshes = await times(AUTH_LIMITS.refreshPerDevice.limit + 5, () =>
      h.call('POST', '/auth/refresh', { body: { refreshToken: 'x'.repeat(43), deviceId } }),
    );
    expect(statuses(refreshes)).toEqual({ 401: AUTH_LIMITS.refreshPerDevice.limit, 429: 5 });

    const funnel = await times(METRICS_POLICY.funnelPerIp.limit + 5, () =>
      h.call('POST', '/metrics/funnel', {
        body: { step: 'quiz_started', day: istDay(h.clock.now()) },
      }),
    );
    expect(statuses(funnel)).toEqual({ 204: METRICS_POLICY.funnelPerIp.limit, 429: 5 });
    const [counted] = await h.db.select().from(schema.funnelCounters);
    expect(counted!.count).toBe(METRICS_POLICY.funnelPerIp.limit);
  });
});
