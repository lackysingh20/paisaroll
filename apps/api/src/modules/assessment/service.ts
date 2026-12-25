import type {
  FinancialAnswers as FinancialAnswersSchema,
  FinancialProfile as FinancialProfileSchema,
  SaveFinancialProfileRequest,
} from '@paisaroll/contracts';
import { schema } from '@paisaroll/db';
import {
  assess,
  type AssessmentResult,
  BENCHMARKS_V1,
  ENGINE_VERSION,
  type Paise,
  type QuizAnswers,
} from '@paisaroll/engine';
import { asc, desc, eq } from 'drizzle-orm';
import type { z } from 'zod';
import type { DbOrTx, Tx } from '../../core/db';
import type { AppDeps } from '../../core/deps';
import { emergencySaved } from '../goals';
import { assessmentErrors } from './errors';
import { toAssessmentBody, type AssessmentBody } from './mapping';

const { financialProfiles, assessments, benchmarkVersions } = schema;

export type FinancialAnswers = z.infer<typeof FinancialAnswersSchema>;
type FinancialProfileBody = z.infer<typeof FinancialProfileSchema>;
type SaveRequest = z.infer<typeof SaveFinancialProfileRequest>;
export type ProfileRow = typeof financialProfiles.$inferSelect;
type AssessmentRow = typeof assessments.$inferSelect;
export type AssessmentTrigger = AssessmentBody['trigger'];

/** PRD §4.10 rule 12 (plan §2.3): PaisaRoll is for people 18 and over. */
const MIN_AGE = 18;

export async function latestProfile(db: DbOrTx, userId: string): Promise<ProfileRow | null> {
  const [row] = await db
    .select()
    .from(financialProfiles)
    .where(eq(financialProfiles.userId, userId))
    .orderBy(desc(financialProfiles.version))
    .limit(1);
  return row ?? null;
}

async function latestAssessments(db: DbOrTx, userId: string, n: number) {
  return db
    .select()
    .from(assessments)
    .where(eq(assessments.userId, userId))
    .orderBy(desc(assessments.createdAt), desc(assessments.id))
    .limit(n);
}

export async function latestAssessmentRow(db: DbOrTx, userId: string) {
  const [row] = await latestAssessments(db, userId, 1);
  return row ?? null;
}

/**
 * The quiz counts as taken once an assessment exists. The skip path can store a salary from tracker
 * setup (source `tracker`) without taking the quiz (D2): that alone runs no assessment.
 */
export async function isQuizTaken(db: DbOrTx, userId: string): Promise<boolean> {
  return (await latestAssessmentRow(db, userId)) !== null;
}

/** The salary on the latest profile, or null when there is none or it is "Not sure". */
export function salaryOf(profile: ProfileRow | null): Paise | null {
  const salary = (profile?.answers as FinancialAnswers | undefined)?.salary;
  return salary?.status === 'known' ? (salary.value as Paise) : null;
}

export async function knownSalary(db: DbOrTx, userId: string): Promise<Paise | null> {
  return salaryOf(await latestProfile(db, userId));
}

/** Every profile version's salary, oldest first, with when it was saved (engine-spec §11.3 rule 3). */
export async function salaryVersions(
  db: DbOrTx,
  userId: string,
): Promise<{ savedAt: Date; salary: Paise | null }[]> {
  const rows = await db
    .select()
    .from(financialProfiles)
    .where(eq(financialProfiles.userId, userId))
    .orderBy(asc(financialProfiles.version));
  return rows.map((r) => ({ savedAt: r.createdAt, salary: salaryOf(r) }));
}

function toProfileBody(row: ProfileRow): FinancialProfileBody {
  return {
    version: row.version,
    answers: row.answers as FinancialAnswers,
    updatedAt: row.createdAt.toISOString(),
  };
}

function bodyOf(row: AssessmentRow, previousIdentity: AssessmentRow['identity'] | null) {
  return toAssessmentBody({
    id: row.id,
    result: row.result as unknown as AssessmentResult,
    previousIdentity,
    trigger: row.trigger,
    engineVersion: row.engineVersion,
    benchmarkVersion: row.benchmarkVersion,
    createdAt: row.createdAt,
  });
}

/** GET /profile/financial: 404 quiz_not_taken until the quiz is done (skip path, D2). */
export async function getFinancialProfile(db: DbOrTx, userId: string) {
  if (!(await isQuizTaken(db, userId))) throw assessmentErrors.quizNotTaken();
  const row = await latestProfile(db, userId);
  if (!row) throw assessmentErrors.quizNotTaken();
  return toProfileBody(row);
}

/** GET /assessment: the latest assessment and the identity before it. */
export async function getAssessment(db: DbOrTx, userId: string): Promise<AssessmentBody> {
  const assessment = await findAssessment(db, userId);
  if (!assessment) throw assessmentErrors.quizNotTaken();
  return assessment;
}

/** `getAssessment`, or null before the quiz is taken. */
export async function findAssessment(db: DbOrTx, userId: string): Promise<AssessmentBody | null> {
  const [latest, previous] = await latestAssessments(db, userId, 2);
  return latest ? bodyOf(latest, previous?.identity ?? null) : null;
}

export interface AssessOverrides {
  /** The current cycle's opening Roll (engine-spec §2.2); omitted before tracker setup. */
  rollOpening?: Paise;
}

/**
 * Runs the engine on a stored profile and stores the result with the engine and benchmark versions
 * (PRD §4.10 rule 7). The internal part is stored for audit and never returned (product rule 1).
 */
export async function storeAssessment(
  tx: Tx,
  deps: Pick<AppDeps, 'clock'>,
  input: { userId: string; profile: ProfileRow; trigger: AssessmentTrigger } & AssessOverrides,
) {
  const previous = await latestAssessmentRow(tx, input.userId);
  // PRD §4.10 rule 9 (Proposed): once the emergency-fund goal exists, E is its saved amount.
  const fund = await emergencySaved(tx, input.userId);
  const answers = withPremiumRule(input.profile.answers as FinancialAnswers);
  const run = assess(
    (fund === null
      ? answers
      : { ...answers, emergencyFund: { status: 'known', value: fund } }) as unknown as QuizAnswers,
    input.rollOpening === undefined ? {} : { rollOpening: input.rollOpening },
  );
  // benchmark_versions records the data versions in use; the seed adds v1, this keeps it true.
  await tx
    .insert(benchmarkVersions)
    .values({ version: run.result.benchmarkVersion, sourceSha256: BENCHMARKS_V1.sourceSha256 })
    .onConflictDoNothing();
  const [row] = await tx
    .insert(assessments)
    .values({
      userId: input.userId,
      profileId: input.profile.id,
      trigger: input.trigger,
      identity: run.result.identity,
      provisional: run.result.provisional,
      engineVersion: ENGINE_VERSION,
      benchmarkVersion: run.result.benchmarkVersion,
      result: run.result as unknown as Record<string, unknown>,
      internal: run.internal as unknown as Record<string, unknown>,
      // Strictly increasing per user (the caller holds the user lock), so "latest" is never a tie.
      createdAt: new Date(
        Math.max(deps.clock.now().getTime(), (previous?.createdAt.getTime() ?? 0) + 1),
      ),
    })
    .returning();
  return { row: row!, result: run.result, body: bodyOf(row!, previous?.identity ?? null) };
}

/**
 * Engine-spec §4.1 rule 2 (conflict-log 107 G2): a premium counts only when some cover is Yes, as
 * paisaroll.com's quiz does (`premiumOf`). The app applies it before saving; this keeps answers
 * saved earlier, or by another client, from counting a premium nobody pays. The engine itself stays
 * identical to the site's engine.
 */
function withPremiumRule(a: FinancialAnswers): FinancialAnswers {
  const yes = (x: { status: string; value?: unknown }) => x.status === 'known' && x.value === true;
  const { selfHealth, familyHealth, term } = a.insurance;
  if (yes(selfHealth) || yes(familyHealth) || yes(term)) return a;
  return { ...a, insurance: { ...a.insurance, premium: { status: 'not_applicable' } } };
}

async function insertProfile(
  tx: Tx,
  deps: AppDeps,
  userId: string,
  answers: FinancialAnswers,
  source: ProfileRow['source'],
  after: ProfileRow | null,
) {
  const [row] = await tx
    .insert(financialProfiles)
    .values({
      userId,
      version: (after?.version ?? 0) + 1,
      answers: answers as unknown as Record<string, unknown>,
      source,
      createdAt: deps.clock.now(),
    })
    .returning();
  return row!;
}

/** PRD §4.10 rule 12: an age answer under 18. "Prefer not to say" is not under 18. */
export function isUnder18(answers: FinancialAnswers): boolean {
  return answers.age.status === 'known' && answers.age.value < MIN_AGE;
}

/**
 * PUT /profile/financial inside the caller's transaction (which holds the user lock). Adds a profile
 * version and an assessment. `baseVersion` must be the version the client last saw: null before the
 * quiz is taken (GET answers 404 then), otherwise the latest version.
 */
export async function saveProfileAndAssess(
  tx: Tx,
  deps: AppDeps,
  userId: string,
  body: SaveRequest,
  overrides: AssessOverrides,
) {
  if (isUnder18(body.answers)) throw assessmentErrors.under18();
  const before = await latestProfile(tx, userId);
  const quizTaken = await isQuizTaken(tx, userId);
  const visibleVersion = quizTaken ? (before?.version ?? null) : null;
  if (body.baseVersion !== visibleVersion) throw assessmentErrors.versionConflict();

  const salaryChanged = quizTaken && salaryOf(before) !== salaryFromAnswers(body.answers);
  const profile = await insertProfile(tx, deps, userId, body.answers, body.source, before);
  const trigger: AssessmentTrigger = !quizTaken
    ? 'quiz_completed'
    : salaryChanged
      ? 'salary_changed'
      : body.source === 'quiz'
        ? 'quiz_completed'
        : 'plan_inputs_saved';
  const assessment = await storeAssessment(tx, deps, { userId, profile, trigger, ...overrides });
  return { profile: toProfileBody(profile), assessment };
}

function salaryFromAnswers(answers: FinancialAnswers): number | null {
  return answers.salary.status === 'known' ? answers.salary.value : null;
}

/** Every answer "Not sure": the skip path's starting point when tracker setup stores a salary. */
function unknownAnswers(): FinancialAnswers {
  const u = { status: 'unknown' } as const;
  return {
    age: u,
    city: u,
    salary: u,
    extraIncome: u,
    expenses: { homeBills: u, dailyNeeds: u, family: u, emis: u, lifestyle: u },
    insurance: { selfHealth: u, familyHealth: u, term: u, premium: u },
    emergencyFund: u,
    monthlyInvestments: u,
  };
}

/** Where a salary outside the quiz came from: tracker setup or settings, or a statement (J10). */
export type SalaryFrom = Extract<ProfileRow['source'], 'tracker' | 'statement'>;

/**
 * A salary entered in tracker setup or settings (PRD §6.3) or taken from a statement: a new profile version with only the
 * salary changed. Once the quiz is taken it is a salary change: a new assessment now, and the plan
 * from the next salary day (PRD §4.10 rule 8). Returns null when the salary is unchanged.
 */
export async function saveSalary(
  tx: Tx,
  deps: AppDeps,
  userId: string,
  salaryPaise: number,
  from: SalaryFrom,
  overrides: AssessOverrides,
) {
  const before = await latestProfile(tx, userId);
  if (salaryOf(before) === salaryPaise) return null;
  const answers: FinancialAnswers = {
    ...((before?.answers as FinancialAnswers | undefined) ?? unknownAnswers()),
    salary: { status: 'known', value: salaryPaise },
  };
  const profile = await insertProfile(tx, deps, userId, answers, from, before);
  if (!(await isQuizTaken(tx, userId))) return { assessment: null };
  const assessment = await storeAssessment(tx, deps, {
    userId,
    profile,
    trigger: from === 'statement' ? 'statement_salary_applied' : 'salary_changed',
    ...overrides,
  });
  return { assessment };
}

/** Re-runs the latest answers for a trigger that changes no answer (cycle close, emergency goal). */
export async function reassess(
  tx: Tx,
  deps: Pick<AppDeps, 'clock'>,
  userId: string,
  trigger: AssessmentTrigger,
  overrides: AssessOverrides,
) {
  if (!(await isQuizTaken(tx, userId))) return null;
  const profile = await latestProfile(tx, userId);
  if (!profile) return null;
  return storeAssessment(tx, deps, { userId, profile, trigger, ...overrides });
}
