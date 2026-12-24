import { schema } from '@paisaroll/db';
import { addDays, type LocalDate } from '@paisaroll/engine';
import { sql } from 'drizzle-orm';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { closeCycles, creditSalaries } from '../../../src/modules/cycle-close';
import { TEST_ENV } from '../../support/config';
import { useHarness } from '../../support/harness';
import { ev, expense, istDay, newUser, push, rs, setUpTracker, takeQuiz } from './helpers';

// J18 steps 4 and 5 as the nightly runs them: e2e/fixtures/age-account.mjs `freeze-used`, a backdated
// spend from the phone, then stage `late-entry`; what the api answers is what j18-late-entry/ reads.
const h = useHarness();
const FIXTURE = fileURLToPath(
  new URL('../../../../../e2e/fixtures/age-account.mjs', import.meta.url),
);

type User = Awaited<ReturnType<typeof newUser>>;

async function age(stage: string, u: User) {
  const out = execFileSync(process.execPath, [FIXTURE, stage, u.phone], {
    encoding: 'utf8',
    env: { ...process.env, PHONE_HMAC_KEY: TEST_ENV.PHONE_HMAC_KEY },
  });
  await h.db.execute(sql.raw(out));
}

const daysAgo = (n: number) => addDays(istDay(h.clock.now()) as LocalDate, -n);

/** The nightly up to J18: a closed month, then the day before yesterday covered by the freeze. */
async function frozenDayUser() {
  h.clock.set(new Date().toISOString()); // the fixture's SQL uses the database's own now()
  const u = await newUser(h);
  await takeQuiz(u, { self: 'no', family: 0 });
  await setUpTracker(u);
  await push(h, u, [ev.create(h, expense(h, rs(250)))]);
  const [coins] = await h.db
    .insert(schema.coinLedger)
    .values({
      userId: u.id,
      type: 'spend',
      reason: 'streak_freeze',
      coins: -50,
      on: istDay(h.clock.now()),
      createdAt: h.clock.now(),
    })
    .returning();
  await h.db
    .insert(schema.streakFreezes)
    .values({ userId: u.id, coinEntryId: coins!.id, purchasedAt: h.clock.now() });
  for (const stage of ['tracker-day-10', 'week-logged', 'salary-day']) await age(stage, u);
  await creditSalaries(h.deps);
  await closeCycles(h.deps);
  await age('freeze-used', u);
  expect(await missedDay(u)).toEqual({ state: 'frozen', current: 7, freezesHeld: 0 });
  return u;
}

async function missedDay(u: User) {
  const s = (await u.as('GET', '/streak')).body;
  const day = s.days.find((d: { date: string }) => d.date === daysAgo(2));
  return { state: day.state, current: s.current, freezesHeld: s.freezesHeld };
}

async function spentInClosedMonth(u: User) {
  const { reads } = (await u.as('GET', '/insights/monthly-reads')).body;
  const read = (await u.as('GET', `/insights/monthly-read?cycle=${reads[0].cycle.start}`)).body;
  return read.cards.find((c: { kind: string }) => c.kind === 'numbers').spentPaise;
}

/** What the flow saves: a spend made today, dated on the missed day. */
const backdate = (u: User) =>
  push(h, u, [ev.create(h, expense(h, rs(100), { entryDate: daysAgo(2) }))]);

describe('age-account.mjs: late-entry (J18 steps 4 and 5)', () => {
  it('a spend saved today and dated on the missed day repairs nothing (step 5)', async () => {
    const u = await frozenDayUser();
    expect(await spentInClosedMonth(u)).toBe(rs(700));
    expect((await backdate(u)).body.results[0].status).toBe('applied');
    expect(await spentInClosedMonth(u)).toBe(rs(800)); // what the flow waits for on the read
    expect(await missedDay(u)).toEqual({ state: 'frozen', current: 7, freezesHeld: 0 });
  });

  it('one saved on the missed day that arrives now makes it logged and returns the freeze (step 4)', async () => {
    const u = await frozenDayUser();
    await backdate(u);

    await age('late-entry', u);

    expect(await missedDay(u)).toEqual({ state: 'logged', current: 8, freezesHeld: 1 });
  });

  it('the stages after it still work: the money type, then the A Grade month', async () => {
    const u = await frozenDayUser();
    await backdate(u);
    await age('late-entry', u);

    await age('money-type', u);
    expect((await u.as('GET', '/insights/money-type')).body.current).toMatchObject({
      status: 'ready',
      type: 'foodie',
    });
    await age('a-grade', u);
    await creditSalaries(h.deps);
    expect(await closeCycles(h.deps)).toMatchObject({ closed: 1 });
    const { badges } = (await u.as('GET', '/badges')).body;
    expect(badges).toContainEqual(
      expect.objectContaining({ badge: 'a_grade', earnedAt: expect.any(String) }),
    );
  });
});
