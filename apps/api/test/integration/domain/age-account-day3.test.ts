import { schema } from '@paisaroll/db';
import { addDays, type LocalDate } from '@paisaroll/engine';
import { eq, sql } from 'drizzle-orm';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { closeCycles, creditSalaries } from '../../../src/modules/cycle-close';
import { TEST_ENV } from '../../support/config';
import { useHarness } from '../../support/harness';
import { ev, expense, istDay, newUser, push, rs, setUpTracker, takeQuiz } from './helpers';

// e2e/fixtures/age-account.mjs for the flows of conflict-log 107 C5, C6 and L3, run as the nightly
// runs it: its SQL on the real schema and the real jobs, then what the api answers.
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

/** The salary-credit and cycle-close jobs, as the nightly runs them after a stage. */
async function closeCycle() {
  await creditSalaries(h.deps);
  return closeCycles(h.deps);
}

/** J2's user after the nightly's first aged stages: seven ₹100 Food days, then a closed cycle. */
async function closedMonthUser() {
  h.clock.set(new Date().toISOString()); // the fixture's SQL uses the database's own now()
  const u = await newUser(h);
  await takeQuiz(u, { self: 'no', family: 0 });
  await setUpTracker(u);
  await push(h, u, [ev.create(h, expense(h, rs(250)))]);
  await age('tracker-day-10', u);
  await age('week-logged', u);
  await age('salary-day', u);
  expect(await closeCycle()).toMatchObject({ closed: 1 });
  return u;
}

const today = () => istDay(h.clock.now()) as LocalDate;
const earned = async (u: User) =>
  (await h.db.select().from(schema.userBadges).where(eq(schema.userBadges.userId, u.id))).map(
    (b) => b.badge,
  );

describe('age-account.mjs: a closed month (conflict-log 107 C5, L3)', () => {
  it('salary-day: the picker lists one closed cycle, whose summary spent ₹700', async () => {
    const u = await closedMonthUser();
    const { cycles } = (await u.as('GET', '/cycles')).body;
    const closed = cycles.filter((c: { status: string }) => c.status === 'closed');
    expect(closed).toHaveLength(1);
    expect(closed[0].end).toBe(addDays(today(), -1));
    const { start } = closed[0];
    const summary = (await u.as('GET', `/insights/summary?cycle=${start}`)).body;
    expect(summary).toMatchObject({ spentPaise: rs(700), incomePaise: 0 });
    expect(
      summary.buckets.find((b: { bucket: string }) => b.bucket === 'daily_needs').actualPaise,
    ).toBe(rs(700));
  });
});

describe('age-account.mjs: a-grade (conflict-log 107 C6)', () => {
  it('the close after it awards the A Grade badge, and nothing before the close does', async () => {
    const u = await closedMonthUser();
    await age('money-type', u);

    await age('a-grade', u);

    expect(await earned(u)).not.toContain('a_grade');
    expect(await closeCycle()).toMatchObject({ closed: 1 });
    expect(await earned(u)).toContain('a_grade');
    const { badges } = (await u.as('GET', '/badges')).body;
    expect(badges).toContainEqual(expect.objectContaining({ badge: 'a_grade' }));
  });

  it('the screens after it still load', async () => {
    const u = await closedMonthUser();
    await age('money-type', u);
    await age('a-grade', u);
    await closeCycle();
    for (const path of ['/insights/summary', '/tracker/summary', '/plan/current', '/cycles'])
      expect((await u.as('GET', path)).status, path).toBe(200);
  });

  it('no-tracker and setting up again, which the nightly runs next, still work after it', async () => {
    const u = await closedMonthUser();
    await age('money-type', u);
    await age('a-grade', u);
    await closeCycle();
    await age('no-tracker', u);
    expect((await setUpTracker(u, { salaryDay: 1 })).status).toBe(200);
    for (const path of ['/insights/summary', '/tracker/summary', '/plan/current'])
      expect((await u.as('GET', path)).status, path).toBe(200);
  });

  it('an account with no open plan is an error, not a silent no-op', async () => {
    h.clock.set(new Date().toISOString());
    const u = await newUser(h);
    const failure = await age('a-grade', u).then(
      () => null,
      (e: Error) => String(e.cause ?? e),
    );
    expect(failure).toContain('no open plan');
  });
});
