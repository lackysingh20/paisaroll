import { getStreak, pushEntries } from '@paisaroll/contracts';
import { schema } from '@paisaroll/db';
import { asc, eq } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { closeAllStreaks } from '../../../src/modules/streaks';
import { expectContract, useHarness } from '../../support/harness';
import {
  ev,
  expense,
  insertEntry,
  istDay,
  newUser,
  push,
  rs,
  setUpTracker,
  takeQuiz,
  type User,
} from './helpers';

/** The streak rules no other test proves (docs/qa/conformance/api-rule-map.md S4, S8, S9, S11, S13, S17). */
const h = useHarness();
const DAY = 86_400_000;

async function trackedUser() {
  const u = await newUser(h);
  await takeQuiz(u);
  await setUpTracker(u);
  await h.db.insert(schema.coinLedger).values({
    userId: u.id,
    type: 'earn',
    reason: 'support_adjustment',
    coins: 500,
    on: '2026-12-06',
    expiresOn: '2027-12-06',
    actor: 'staff:test',
    createdAt: new Date(h.clock.now().getTime() + 1),
  });
  return u;
}

async function at(iso: string, u: User) {
  h.clock.set(iso);
  await u.renew();
}

async function pushOk(u: User, events: unknown[]) {
  const res = await push(h, u, events);
  expectContract(res, pushEntries, 200);
  expect(res.body.results.map((r: { status: string }) => r.status)).toEqual(
    events.map(() => 'applied'),
  );
}

async function streakOf(u: User) {
  const res = await u.as('GET', '/streak');
  expectContract(res, getStreak, 200);
  return res.body;
}

/** One entry a day at 10:00 IST for `n` days from 6 December; ends at 10:00 IST on the next day. */
async function logDays(u: User, n: number) {
  for (let i = 0; i < n; i += 1) {
    await pushOk(u, [ev.create(h, expense(h, rs(10)))]);
    h.clock.advance(DAY);
    await u.renew();
  }
}

async function buyFreeze(u: User) {
  const res = await u.as('POST', '/streak/freezes', undefined, {
    'idempotency-key': randomUUID(),
  });
  expect(res.status).toBe(200);
}

const outcomes = async (u: User) =>
  (
    await h.db
      .select({ day: schema.streakDays.day, outcome: schema.streakDays.outcome })
      .from(schema.streakDays)
      .where(eq(schema.streakDays.userId, u.id))
      .orderBy(asc(schema.streakDays.day))
  ).map((d) => `${d.day.slice(5)} ${d.outcome}`);

const savedAt = (iso: string) => {
  const when = new Date(iso);
  return ev.create(h, expense(h, rs(50), { entryDate: istDay(when) }), randomUUID(), when);
};

describe('a late entry (PRD §9.5 rules 2 and 5; offline-sync §9)', () => {
  // Saved at 12:00 IST on 7 December, a day with nothing else.
  const SAVED = '2026-12-07T06:30:00.000Z';

  it('arriving exactly 48 hours after it was saved, it repairs the day', async () => {
    const u = await trackedUser();
    await logDays(u, 1); // 6 December
    const offline = savedAt(SAVED);
    await at('2026-12-08T04:30:00.000Z', u);
    await pushOk(u, [ev.create(h, expense(h, rs(10)))]); // 8 December
    expect((await streakOf(u)).current).toBe(1);

    await at('2026-12-09T06:20:00.000Z', u); // a live session, minutes before
    h.clock.set('2026-12-09T06:30:00.000Z');
    await pushOk(u, [offline]);
    expect(await outcomes(u)).toEqual(['12-06 logged', '12-07 logged', '12-08 logged']);
    expect(await streakOf(u)).toMatchObject({ current: 3, todayLogged: false });
  });

  it('one millisecond later it counts on the day it arrived, and repairs nothing (AC 4)', async () => {
    const u = await trackedUser();
    await logDays(u, 1);
    const offline = savedAt(SAVED);
    await at('2026-12-08T04:30:00.000Z', u);
    await pushOk(u, [ev.create(h, expense(h, rs(10)))]);

    await at('2026-12-09T06:20:00.000Z', u); // a live session, minutes before
    h.clock.set('2026-12-09T06:30:00.001Z');
    await pushOk(u, [offline]);
    expect(await outcomes(u)).toEqual(['12-06 logged', '12-07 missed', '12-08 logged']);
    // 8 December, and today through the late arrival.
    expect(await streakOf(u)).toMatchObject({ current: 2, todayLogged: true });
  });

  it('gives back only the freeze of the day it repairs', async () => {
    const u = await trackedUser();
    await logDays(u, 2); // 6 and 7 December
    await buyFreeze(u);
    await buyFreeze(u);
    const offline = savedAt('2026-12-09T15:30:00.000Z'); // 21:00 IST on 9 December
    await at('2026-12-10T04:30:00.000Z', u); // 8 and 9 December frozen
    expect(await streakOf(u)).toMatchObject({ current: 2, freezesHeld: 0 });
    await pushOk(u, [offline]);
    expect(await outcomes(u)).toEqual([
      '12-06 logged',
      '12-07 logged',
      '12-08 frozen',
      '12-09 logged',
    ]);
    expect(await streakOf(u)).toMatchObject({ current: 3, freezesHeld: 1 });
  });

  it('shows at most 2 freezes when one comes back after another was bought (WS6-21)', async () => {
    const u = await trackedUser();
    await logDays(u, 2);
    await buyFreeze(u);
    await buyFreeze(u);
    const offline = savedAt('2026-12-08T15:30:00.000Z');
    await at('2026-12-09T04:30:00.000Z', u); // 8 December frozen
    await buyFreeze(u);
    await pushOk(u, [offline]);
    expect(await streakOf(u)).toMatchObject({ current: 3, freezesHeld: 2 });
  });
});

describe('missed days (PRD §9.5 rules 3, 4 and 6; journeys J18)', () => {
  it('each missed day uses one freeze; with none left the streak starts again at 0', async () => {
    const u = await trackedUser();
    await logDays(u, 3); // 6 to 8 December
    await buyFreeze(u);
    await buyFreeze(u);
    await at('2026-12-10T19:30:00.000Z', u); // 01:00 IST on 11 December: 9 and 10 missed
    await closeAllStreaks(h.deps);
    expect(await streakOf(u)).toMatchObject({ current: 3, freezesHeld: 0 });
    await at('2026-12-11T19:30:00.000Z', u); // 11 December missed too
    await closeAllStreaks(h.deps);
    expect(await streakOf(u)).toMatchObject({ current: 0, best: 3, freezesHeld: 0 });
    expect((await outcomes(u)).slice(-3)).toEqual(['12-09 frozen', '12-10 frozen', '12-11 missed']);
  });

  it('a freeze bought after the break brings nothing back, and stays held', async () => {
    const u = await trackedUser();
    await logDays(u, 3); // 6 to 8 December
    await at('2026-12-10T04:30:00.000Z', u); // 9 December missed
    expect(await streakOf(u)).toMatchObject({ current: 0 });
    await buyFreeze(u);
    await closeAllStreaks(h.deps);
    expect(await streakOf(u)).toMatchObject({ current: 0, freezesHeld: 1 });
    expect((await outcomes(u)).at(-1)).toBe('12-09 missed');
  });

  it('a held freeze does not expire: bought a year ago, it covers a missed day', async () => {
    const u = await trackedUser();
    await buyFreeze(u);
    await at('2028-01-04T04:30:00.000Z', u); // over 12 months later
    await pushOk(u, [ev.create(h, expense(h, rs(10)))]);
    await at('2028-01-05T19:30:00.000Z', u); // 01:00 IST on 6 January: the 5th was missed
    await closeAllStreaks(h.deps);
    expect(await streakOf(u)).toMatchObject({ current: 1, freezesHeld: 0 });
    expect((await outcomes(u)).at(-1)).toBe('01-05 frozen');
  });
});

describe('what counts as logging (PRD §9.5 rule 1; engine-spec §12.2 rule 1)', () => {
  it('statement spends and the salary credit do not', async () => {
    const u = await trackedUser();
    const spend = await insertEntry(h, u.id, { amountPaise: rs(100), entryDate: '2026-12-06' });
    await h.db
      .update(schema.entries)
      .set({ source: 'statement' })
      .where(eq(schema.entries.id, spend.id));
    const salary = await insertEntry(h, u.id, {
      type: 'salary',
      amountPaise: rs(50_000),
      entryDate: '2026-12-06',
    });
    await h.db
      .update(schema.entries)
      .set({ source: 'system' })
      .where(eq(schema.entries.id, salary.id));
    expect(await streakOf(u)).toMatchObject({ current: 0, todayLogged: false });
  });
});
