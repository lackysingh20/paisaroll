import { schema } from '@paisaroll/db';
import { addDays, type LocalDate } from '@paisaroll/engine';
import { and, desc, eq, sql } from 'drizzle-orm';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { closeCycles, creditSalaries } from '../../../src/modules/cycle-close';
import { TEST_ENV } from '../../support/config';
import { useHarness } from '../../support/harness';
import { ev, expense, istDay, newUser, push, rs, setUpTracker, takeQuiz } from './helpers';

// e2e/fixtures/age-account.mjs, stage `four-closes` (J7 from the 4th salary day), run as the nightly
// runs it: its SQL on the real schema, then the real jobs. The three screens that read the closed
// month are the flow's part (e2e/flows/j07-fourth-read); this file checks what the stage writes and
// what the close makes of it.
const h = useHarness();
const FIXTURE = fileURLToPath(
  new URL('../../../../../e2e/fixtures/age-account.mjs', import.meta.url),
);
const { entries, monthlyPlans, monthlySummaries, trackerProfiles } = schema;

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

/** J2's user where the nightly runs the stage: a month closed before, then set up again. */
async function nightlyUser() {
  h.clock.set(new Date().toISOString()); // the fixture's SQL uses the database's own now()
  const u = await newUser(h);
  await takeQuiz(u, { self: 'no', family: 0 });
  await setUpTracker(u);
  await push(h, u, [ev.create(h, expense(h, rs(250)))]);
  await age('tracker-day-10', u);
  await age('week-logged', u);
  await age('salary-day', u);
  expect(await closeCycle()).toMatchObject({ closed: 1 });
  await age('money-type', u);
  await age('a-grade', u);
  expect(await closeCycle()).toMatchObject({ closed: 1 });
  await age('no-tracker', u);
  await setUpTracker(u, { salaryDay: 1 });
  return u;
}

const today = () => istDay(h.clock.now()) as LocalDate;

/** `today` less whole months, as the stage's SQL counts them (a short month's last day). */
async function monthsBack(n: number): Promise<string> {
  const { rows } = await h.db.execute(
    sql.raw(`SELECT ((DATE '${today()}' - interval '${n} months')::date)::text AS d`),
  );
  return (rows[0] as { d: string }).d;
}

describe('age-account.mjs: four-closes (J7 from the 4th salary day)', () => {
  it('writes four full months of spends and leaves the closing to the job', async () => {
    const u = await nightlyUser();
    await age('four-closes', u);

    const [tracker] = await h.db
      .select()
      .from(trackerProfiles)
      .where(eq(trackerProfiles.userId, u.id));
    expect(tracker!.trackingSince).toBe(await monthsBack(4));
    expect(tracker!.salaryDay).toBe(Number(today().slice(8)));

    const spends = (
      await h.db
        .select()
        .from(entries)
        .where(
          and(eq(entries.userId, u.id), eq(entries.type, 'expense'), eq(entries.deleted, false)),
        )
    )
      .filter((e) => e.entryDate < today())
      .map((e) => `${e.entryDate} ${e.category} ${e.amountPaise}`)
      .sort();
    const expected = [];
    for (const [back, shopping] of [
      [4, 1000],
      [3, 1000],
      [2, 1000],
      [1, 1400],
    ] as const) {
      const d = await monthsBack(back);
      expected.push(`${d} food ${rs(2000)}`, `${d} shopping ${rs(shopping)}`);
    }
    expect(spends).toEqual(expected);

    const plans = await h.db.select().from(monthlyPlans).where(eq(monthlyPlans.userId, u.id));
    expect(plans).toHaveLength(1);
    expect(plans[0]).toMatchObject({
      status: 'open',
      cycleStart: await monthsBack(1),
      cycleEnd: addDays(today(), -1),
    });
    expect(
      await h.db.select().from(monthlySummaries).where(eq(monthlySummaries.userId, u.id)),
    ).toEqual([]);
  });

  it('the job closes the 4th month with graded categories, Shopping to fix', async () => {
    const u = await nightlyUser();
    await age('four-closes', u);
    // The two full months before it were never closed either, so the same run catches them up.
    expect(await closeCycle()).toEqual({ closed: 1, alreadyClosed: 0, notTracked: 0, caughtUp: 2 });

    const rows = await h.db
      .select()
      .from(monthlySummaries)
      .where(eq(monthlySummaries.userId, u.id))
      .orderBy(desc(monthlySummaries.cycleStart));
    expect(rows).toHaveLength(3);
    expect(rows[0]).toMatchObject({ cycleStart: await monthsBack(1), spentPaise: rs(3400) });
    expect(rows[0]!.reportCard).toMatchObject({
      status: 'ready',
      soFar: false,
      overall: 'B',
      categories: [
        { category: 'food', grade: 'A' },
        { category: 'shopping', grade: 'D' },
      ],
      fixOne: 'shopping',
    });
  });

  it('the open month still loads, with its report card graded so far', async () => {
    const u = await nightlyUser();
    await age('four-closes', u);
    await closeCycle();
    for (const path of ['/insights/summary', '/tracker/summary', '/plan/current', '/cycles'])
      expect((await u.as('GET', path)).status, path).toBe(200);
    const card = await u.as('GET', '/insights/report-card');
    expect(card.status).toBe(200);
    expect(card.body).toMatchObject({ status: 'ready', soFar: true });
  });

  it('an account with no tracker is an error, not a silent no-op', async () => {
    h.clock.set(new Date().toISOString());
    const u = await newUser(h);
    const failure = await age('four-closes', u).then(
      () => null,
      (e: Error) => String(e.cause ?? e),
    );
    expect(failure).toContain('no tracker');
  });
});
