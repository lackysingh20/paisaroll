import { createGoalDeposit } from '@paisaroll/contracts';
import { schema } from '@paisaroll/db';
import { assess, type QuizAnswers } from '@paisaroll/engine';
import { desc, eq, sql } from 'drizzle-orm';
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { TEST_ENV } from '../../support/config';
import { expectContract, useHarness } from '../../support/harness';
import { istDay, newUser, rs, setUpTracker, takeQuiz, type User } from './helpers';

// e2e/fixtures/age-account.mjs, the stages lane B's PRD-gap flows need in the aged phase (prd-gap
// 09 to 11), run as the nightly runs them: their SQL on the real schema, then what the api answers.
const h = useHarness();
const FIXTURE = fileURLToPath(
  new URL('../../../../../e2e/fixtures/age-account.mjs', import.meta.url),
);

async function age(stage: string, phone: string) {
  const out = execFileSync(process.execPath, [FIXTURE, stage, phone], {
    encoding: 'utf8',
    env: { ...process.env, PHONE_HMAC_KEY: TEST_ENV.PHONE_HMAC_KEY },
  });
  await h.db.execute(sql.raw(out));
}

const fails = (p: Promise<unknown>) =>
  p.then(
    () => null,
    (e: Error) => String(e.cause ?? e),
  );

/** J2's user as the aged phase finds them: J2's quiz answers with J15's salary, and a tracker. */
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
    emi: 0,
    life: 5_000,
    self: 'no',
    fam: 'na',
    term: 'na',
    premium: 0,
    ef: 0,
    inv: 0,
  });
  await setUpTracker(u);
  return u;
}

async function emergencyGoal(u: User) {
  const [goal] = await h.db
    .select()
    .from(schema.goals)
    .where(eq(schema.goals.userId, u.id))
    .orderBy(desc(schema.goals.createdAt));
  return goal!;
}

function deposit(u: User, goalId: string, rupees: number) {
  return u.as(
    'POST',
    `/goals/${goalId}/deposits`,
    { direction: 'deposit', amountPaise: rs(rupees), depositDate: istDay(h.clock.now()) },
    { 'idempotency-key': randomUUID() },
  );
}

describe('age-account.mjs: the stages for lane B’s PRD-gap flows', () => {
  it('level-below: The Rookie with ₹86,000 in the emergency fund; ₹1,000 more raises the level', async () => {
    const u = await j2User();
    expect((await u.as('GET', '/assessment')).body.identity).toBe('rookie');

    await age('level-below', u.phone);

    const goal = await emergencyGoal(u);
    expect(goal).toMatchObject({ kind: 'emergency', targetPaise: rs(180_000) });
    const res = await deposit(u, goal.id, 1_000);
    expectContract(res, createGoalDeposit, 201);
    expect(res.body.levelChange).toEqual({ from: 'rookie', to: 'grinder' });
    // No milestone sheet first: 48% of the target is still under the 50% milestone.
    expect(res.body.milestonesCrossed).toEqual([]);
  });

  it('level-below: the threshold is the engine’s, ₹86,000 just under it and ₹87,000 over', async () => {
    const u = await j2User();
    await age('level-below', u.phone);
    const [profile] = await h.db
      .select()
      .from(schema.financialProfiles)
      .where(eq(schema.financialProfiles.userId, u.id))
      .orderBy(desc(schema.financialProfiles.version));
    const at = (paise: number) =>
      assess({
        ...(profile!.answers as unknown as QuizAnswers),
        emergencyFund: { status: 'known', value: paise },
      } as QuizAnswers).result.identity;
    expect(at(rs(86_000))).toBe('rookie');
    expect(at(rs(87_000))).toBe('grinder');
  });

  it('level-below: an existing emergency-fund goal is set to ₹86,000 whatever its deposits', async () => {
    const u = await j2User();
    await age('level-below', u.phone); // makes the goal
    const goal = await emergencyGoal(u);
    expectContract(await deposit(u, goal.id, 500), createGoalDeposit, 201);
    // Back to The Rookie by hand, as before any deposit; then the stage again.
    await h.db.execute(sql`UPDATE assessments SET identity = 'rookie' WHERE user_id = ${u.id}`);
    await age('level-below', u.phone);
    const res = await deposit(u, goal.id, 1_000);
    expect(res.body.levelChange).toEqual({ from: 'rookie', to: 'grinder' });
  });

  it('level-below: an account above The Rookie is an error, not a silent no-op', async () => {
    const u = await j2User();
    await takeQuiz(u, { self: 'yes' }, 1); // own health cover: The Grinder
    expect((await u.as('GET', '/assessment')).body.identity).not.toBe('rookie');
    expect(await fails(age('level-below', u.phone))).toContain('not The Rookie');
  });

  it('emis-answered: the saved answers now pay ₹5,000 of EMIs, the rest unchanged', async () => {
    const u = await j2User();
    const before = (await u.as('GET', '/profile/financial')).body;

    await age('emis-answered', u.phone);

    const after = (await u.as('GET', '/profile/financial')).body;
    expect(after.answers.expenses.emis).toEqual({ status: 'known', value: rs(5_000) });
    expect({ ...after.answers, expenses: { ...after.answers.expenses, emis: null } }).toEqual({
      ...before.answers,
      expenses: { ...before.answers.expenses, emis: null },
    });
    expect((await u.as('GET', '/bills')).body.bills ?? []).toEqual([]);
  });

  it('emis-answered: a bill already in EMIs is an error', async () => {
    const u = await j2User();
    await u.as('POST', '/bills', {
      name: 'Bike loan',
      amountPaise: rs(3_000),
      dueDay: 5,
      category: 'emis',
    });
    expect(await fails(age('emis-answered', u.phone))).toContain('already has a bill in EMIs');
  });

  it('no-tracker: signed in with no tracker, then set up again', async () => {
    const u = await j2User();

    await age('no-tracker', u.phone);

    const summary = await u.as('GET', '/tracker/summary');
    expect(summary.status).toBe(404);
    expect(summary.body.error.code).toBe('tracker_not_set_up');
    expect((await setUpTracker(u, { balancePaise: rs(20_000) })).status).toBe(200);
    expect((await u.as('GET', '/tracker/summary')).status).toBe(200);
  });

  it('no-tracker: an account with no tracker is an error', async () => {
    const u = await j2User();
    await age('no-tracker', u.phone);
    expect(await fails(age('no-tracker', u.phone))).toContain('has no tracker');
  });
});
