import { schema } from '@paisaroll/db';
import { desc, eq, sql } from 'drizzle-orm';
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { closeCycles, creditSalaries } from '../../../src/modules/cycle-close';
import { TEST_ENV } from '../../support/config';
import { useHarness } from '../../support/harness';
import { ev, expense, istDay, newUser, push, rs, setUpTracker, takeQuiz } from './helpers';

// e2e/fixtures/age-account.mjs, stage `level-at-close`, run as the nightly runs it: its SQL on the
// real schema and the real jobs, then the read that j07-salary-level/ opens.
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

/** The two jobs, as the nightly runs them: some time after the stage, so the clock moves on first. */
async function closeCycle() {
  h.clock.set(new Date().toISOString());
  await creditSalaries(h.deps);
  return closeCycles(h.deps);
}

/** J2's user with J15's salary and one spend today: The Rookie. */
async function j2User() {
  h.clock.set(new Date().toISOString()); // the fixture's SQL uses the database's own now()
  const u = await newUser(h);
  await takeQuiz(u, {
    age: 30,
    city: 'Pune',
    salary: 60_000,
    home: 15_000,
    daily: 8_500,
    family: 0,
    self: 'no',
  });
  await setUpTracker(u);
  await push(h, u, [ev.create(h, expense(h, rs(250)))]);
  return u;
}

/** As the nightly leaves them before the stage: one month closed, then raised by a deposit (prd-gap 09). */
async function raisedByDeposit() {
  const u = await j2User();
  await age('tracker-day-10', u);
  await age('week-logged', u);
  await age('salary-day', u);
  await closeCycle();
  await age('money-type', u);
  await age('level-below', u);
  const { goals } = (await u.as('GET', '/goals')).body;
  const res = await u.as(
    'POST',
    `/goals/${goals[0].id}/deposits`,
    { direction: 'deposit', amountPaise: rs(1_000), depositDate: istDay(h.clock.now()) },
    { 'idempotency-key': randomUUID() },
  );
  expect(res.body.levelChange).toEqual({ from: 'rookie', to: 'grinder' });
  await age('emis-answered', u);
  return u;
}

const levelNow = async (u: User) => (await u.as('GET', '/assessment')).body;

async function latestRead(u: User) {
  const { reads } = (await u.as('GET', '/insights/monthly-reads')).body;
  return (await u.as('GET', `/insights/monthly-read?cycle=${reads[0].cycle.start}`)).body;
}

const levelChange = (read: { cards: { kind: string; levelChange?: unknown }[] }) =>
  read.cards.find((c) => c.kind === 'next_month')!.levelChange;

describe('age-account.mjs: level-at-close (J7 step 8)', () => {
  it('The Rookie until the close, which raises the level; the read reports that rise', async () => {
    const u = await raisedByDeposit();
    await age('level-at-close', u);

    expect((await levelNow(u)).identity).toBe('rookie');
    expect(await closeCycle()).toMatchObject({ closed: 1 });
    const now = await levelNow(u);
    expect(now).toMatchObject({ identity: 'grinder', trigger: 'cycle_close' });
    const read = await latestRead(u);
    expect(levelChange(read)).toEqual({ from: 'rookie', to: 'grinder' });
    expect(read.levelRiseAssessmentId).toBe(now.id);
  });

  it('the closed month’s Roll is what raises it: spent in full, the level stays', async () => {
    const u = await raisedByDeposit();
    await age('level-at-close', u);
    await h.db
      .update(schema.monthlyPlans)
      .set({ rollContributionPaise: 0 })
      .where(eq(schema.monthlyPlans.userId, u.id));
    await closeCycle();
    expect((await levelNow(u)).identity).toBe('rookie');
    expect(levelChange(await latestRead(u))).toBeNull();
  });

  it('a-grade, which the nightly runs next, still closes a month and awards its badge', async () => {
    const u = await raisedByDeposit();
    await age('level-at-close', u);
    await closeCycle();

    await age('a-grade', u);

    expect(await closeCycle()).toMatchObject({ closed: 1 });
    const { badges } = (await u.as('GET', '/badges')).body;
    expect(badges).toContainEqual(
      expect.objectContaining({ badge: 'a_grade', earnedAt: expect.any(String) }),
    );
  });

  it('with no emergency-fund goal it makes one, and the close still raises the level', async () => {
    const u = await j2User();
    await age('tracker-day-10', u); // tracking in the month that closes
    await age('level-at-close', u);
    await closeCycle();
    expect((await levelNow(u)).identity).toBe('grinder');
  });

  it('the screens after it still load', async () => {
    const u = await raisedByDeposit();
    await age('level-at-close', u);
    await closeCycle();
    for (const path of ['/insights/summary', '/tracker/summary', '/plan/current', '/goals'])
      expect((await u.as('GET', path)).status, path).toBe(200);
  });

  it('an account that was never The Rookie is an error, not a silent no-op', async () => {
    h.clock.set(new Date().toISOString());
    const u = await newUser(h);
    await takeQuiz(u); // the parity profile: The Grinder
    await setUpTracker(u);
    const rows = await h.db
      .select()
      .from(schema.assessments)
      .where(eq(schema.assessments.userId, u.id))
      .orderBy(desc(schema.assessments.createdAt));
    expect(rows.every((r) => r.identity !== 'rookie')).toBe(true);
    const failure = await age('level-at-close', u).then(
      () => null,
      (e: Error) => String(e.cause ?? e),
    );
    expect(failure).toContain('never The Rookie');
  });
});
