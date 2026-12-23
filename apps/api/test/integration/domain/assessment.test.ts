import {
  getAssessment,
  getCurrentPlan,
  getFinancialProfile,
  saveFinancialProfile,
} from '@paisaroll/contracts';
import { schema } from '@paisaroll/db';
import { eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { expectContract, useHarness } from '../../support/harness';
import { answers, newUser, rs, setUpTracker, takeQuiz } from './helpers';

const h = useHarness();

describe('quiz answers and assessment (PRD §4.10)', () => {
  it('answers 404 quiz_not_taken before the quiz (skip path, D2)', async () => {
    const u = await newUser(h);
    for (const path of ['/profile/financial', '/assessment']) {
      const res = await u.as('GET', path);
      expectContract(res, path === '/assessment' ? getAssessment : getFinancialProfile, 404);
      expect(res.body.error.code).toBe('quiz_not_taken');
    }
  });

  it('stores version 1 and returns the parity plan without any score (master plan §11)', async () => {
    const u = await newUser(h);
    const res = await takeQuiz(u);
    expectContract(res, saveFinancialProfile, 200);
    expect(res.body.profile.version).toBe(1);
    const a = res.body.assessment;
    expect(a).toMatchObject({
      identity: 'grinder',
      previousIdentity: null,
      provisional: false,
      trigger: 'quiz_completed',
      benchmarkVersion: 'v1',
    });
    expect(a.plan).toMatchObject({
      essentialsPaise: rs(23_500),
      emergencyPaise: rs(7_500),
      lifestylePaise: rs(5_000),
      rollPaise: rs(2_500),
      investmentPaise: rs(11_500),
    });
    expect(JSON.stringify(res.body)).not.toMatch(/score|weight|threshold|plank|"level"/i);

    // The internal part is stored for audit only (product rule 1).
    const [row] = await h.db
      .select()
      .from(schema.assessments)
      .where(eq(schema.assessments.userId, u.id));
    expect(typeof (row!.internal as { score: unknown }).score).toBe('number');

    const got = await u.as('GET', '/assessment');
    expectContract(got, getAssessment, 200);
    expect(got.body).toEqual(a);
    const profile = await u.as('GET', '/profile/financial');
    expectContract(profile, getFinancialProfile, 200);
    expect(profile.body.answers).toEqual(answers());
  });

  it('keeps "Not sure" as unknown and marks the result provisional (product rule 2)', async () => {
    const u = await newUser(h);
    const res = await takeQuiz(u, { ef: null, inv: null });
    expectContract(res, saveFinancialProfile, 200);
    expect(res.body.assessment.provisional).toBe(true);
    expect(res.body.profile.answers.emergencyFund).toEqual({ status: 'unknown' });
  });

  // Conflict-log 107 G2: engine-spec §4.1 rule 2 (a premium counts only when some cover is Yes) is
  // applied by the api too, so answers saved before the app's fix are read the same way.
  it('a premium counts only when some cover is Yes, also for answers saved before the app fix', async () => {
    const noCover = { self: 'no', fam: 'no', term: 'no' } as const;
    const unsure = await takeQuiz(await newUser(h), { ...noCover, premium: null });
    expectContract(unsure, saveFinancialProfile, 200);
    expect(unsure.body.assessment.provisional).toBe(false);

    const typed = await takeQuiz(await newUser(h), { ...noCover, premium: 2_000 });
    const none = await takeQuiz(await newUser(h), { ...noCover, premium: 0 });
    expect(typed.body.assessment.plan.essentialsPaise).toBe(
      none.body.assessment.plan.essentialsPaise,
    );

    const covered = await takeQuiz(await newUser(h), { ...noCover, term: 'yes', premium: 2_000 });
    expect(covered.body.assessment.plan.essentialsPaise).toBe(
      none.body.assessment.plan.essentialsPaise + rs(2_000),
    );
  });

  it('adds a version per save, records the previous identity and refuses a stale base', async () => {
    const u = await newUser(h);
    await takeQuiz(u);
    const second = await u.as('PUT', '/profile/financial', {
      answers: answers({ ef: 6 * 50_000, inv: 11_500 }),
      source: 'plan_inputs',
      baseVersion: 1,
    });
    expectContract(second, saveFinancialProfile, 200);
    expect(second.body.profile.version).toBe(2);
    expect(second.body.assessment).toMatchObject({
      trigger: 'plan_inputs_saved',
      previousIdentity: 'grinder',
    });

    for (const baseVersion of [1, null, 3]) {
      const stale = await u.as('PUT', '/profile/financial', {
        answers: answers(),
        source: 'plan_inputs',
        baseVersion,
      });
      expectContract(stale, saveFinancialProfile, 409);
      expect(stale.body.error.code).toBe('version_conflict');
    }
    const versions = await h.db
      .select()
      .from(schema.financialProfiles)
      .where(eq(schema.financialProfiles.userId, u.id));
    expect(versions).toHaveLength(2);
  });

  it('refuses under 18, stores nothing and asks for the deletion (PRD §4.10 rule 12)', async () => {
    // WS2's deletion (modules/privacy): an audit row, the 30-day wait, and the sessions revoked.
    const deletionsFor = async (id: string) =>
      (
        await h.db.select().from(schema.auditLog).where(eq(schema.auditLog.targetUserId, id))
      ).filter((a) => a.action === 'privacy.deletion_requested');
    const statusOf = async (id: string) =>
      (await h.db.select().from(schema.users).where(eq(schema.users.id, id)))[0]?.status;

    const u = await newUser(h);
    const res = await takeQuiz(u, { age: 17 });
    expectContract(res, saveFinancialProfile, 422);
    expect(res.body.error.code).toBe('under_18');
    expect(await h.db.select().from(schema.financialProfiles)).toHaveLength(0);
    expect(await deletionsFor(u.id)).toEqual([expect.objectContaining({ reason: 'under_18' })]);
    expect(await statusOf(u.id)).toBe('deletion_scheduled');
    expect((await u.as('GET', '/me')).body.error.code).toBe('session_revoked');

    // An account with a saved quiz edited to under 18: blocked, version 1 kept, deletion asked.
    const adult = await newUser(h);
    await takeQuiz(adult);
    const edit = await takeQuiz(adult, { age: 16 }, 1);
    expectContract(edit, saveFinancialProfile, 422);
    const versions = await h.db
      .select()
      .from(schema.financialProfiles)
      .where(eq(schema.financialProfiles.userId, adult.id));
    expect(versions.map((v) => v.version)).toEqual([1]);
    expect(await deletionsFor(adult.id)).toHaveLength(1);
    expect(await statusOf(adult.id)).toBe('deletion_scheduled');
  });

  it('a salary change updates the identity now and the plan from the next salary day (rule 8)', async () => {
    const u = await newUser(h);
    await takeQuiz(u);
    await setUpTracker(u);
    const before = await u.as('GET', '/plan/current');
    expectContract(before, getCurrentPlan, 200);

    const raised = await u.as('PUT', '/profile/financial', {
      answers: answers({ salary: 80_000 }),
      source: 'plan_inputs',
      baseVersion: 1,
    });
    expect(raised.body.assessment.trigger).toBe('salary_changed');
    expect(raised.body.assessment.plan.rollPaise).not.toBe(before.body.planned.rollPaise);
    const after = await u.as('GET', '/plan/current');
    expect(after.body.planned).toEqual(before.body.planned);
    expect(after.body.assessmentId).toBe(before.body.assessmentId);

    // Other edits while the new salary waits keep this cycle's plan too: it uses the new salary.
    const lifestyle = await u.as('PUT', '/profile/financial', {
      answers: answers({ salary: 80_000, life: 4_000 }),
      source: 'plan_inputs',
      baseVersion: 2,
    });
    expect(lifestyle.body.assessment.trigger).toBe('plan_inputs_saved');
    expect((await u.as('GET', '/plan/current')).body.assessmentId).toBe(before.body.assessmentId);
  });

  it('a plan-input change with the same salary shows in this cycle at once (J15)', async () => {
    const u = await newUser(h);
    await takeQuiz(u);
    await setUpTracker(u);
    const saved = await u.as('PUT', '/profile/financial', {
      answers: answers({ home: 12_000 }),
      source: 'plan_inputs',
      baseVersion: 1,
    });
    const plan = await u.as('GET', '/plan/current');
    expectContract(plan, getCurrentPlan, 200);
    expect(plan.body.assessmentId).toBe(saved.body.assessment.id);
    expect(plan.body.planned.essentialsPaise).toBe(rs(20_500));
  });

  it("never shows one user's answers or assessment to another (IDOR)", async () => {
    const a = await newUser(h);
    const b = await newUser(h);
    await takeQuiz(a);
    expect((await b.as('GET', '/profile/financial')).status).toBe(404);
    expect((await b.as('GET', '/assessment')).status).toBe(404);
    // B's first save is version 1 of B's own profile, whatever A has.
    const res = await takeQuiz(b, { salary: 30_000 });
    expect(res.body.profile.version).toBe(1);
    expect((await a.as('GET', '/profile/financial')).body.answers.salary.value).toBe(rs(50_000));
  });
});
