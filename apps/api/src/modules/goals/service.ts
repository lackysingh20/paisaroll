import type {
  CreateDepositRequest,
  CreateGoalRequest,
  Goal as GoalSchema,
  GoalDeposit as GoalDepositSchema,
  UpdateGoalRequest,
} from '@paisaroll/contracts';
import { schema } from '@paisaroll/db';
import {
  dailyTarget,
  entryDateStatus,
  goalRewardCheck,
  IDENTITY_KEYS,
  milestoneRewards,
  milestonesCrossed,
  monthlyTarget,
  rewardReversalDue,
  type LocalDate,
  type Paise,
} from '@paisaroll/engine';
import { and, asc, desc, eq, inArray, lt, max, ne, sql } from 'drizzle-orm';
import { z } from 'zod';
import type { DbOrTx, Tx } from '../../core/db';
import type { AppDeps } from '../../core/deps';
import { errors } from '../../core/errors';
import { stableId } from '../../core/stable-id';
import {
  assessmentErrors,
  knownSalary,
  latestAssessmentRow,
  latestProfile,
  reassess,
  type FinancialAnswers,
} from '../assessment';
import { grantBadge } from '../badges';
import { applyLateEntries } from '../cycle-close/late';
import { award, coinErrors, ledgerRows, reverseEarns } from '../coins';
import { correctedSaveTime, insertGoalDepositEntry } from '../entries';
import { moveLevelUpPush, planGoalMilestonePush, planLevelUpPush } from '../notifications';
import { rollOpeningNow, syncCurrentPlan } from '../plan';
import { cycleAt, getTrackerRow } from '../tracker';
import { istDateOf, istToday } from '../tracker/dates';
import { lockUser } from '../tracker/lock';
import { goalErrors } from './errors';
import {
  BACKGROUND_DEPOSIT_MS,
  EMERGENCY_STEPS,
  MAX_CUSTOM_GOALS,
  SAVER_BADGE_PAISE,
} from './policy';

const { goals, goalDeposits, goalMilestones, coinLedger } = schema;
type GoalRow = typeof goals.$inferSelect;
type DepositRow = typeof goalDeposits.$inferSelect;

/**
 * A stamp strictly after the user's last one in `table`. Callers hold the user lock, so list order
 * and deposit replays (milestones are matched on `reachedAt`) never come down to a random id.
 */
async function nextStamp(
  tx: Tx,
  table: typeof goals | typeof goalDeposits,
  userId: string,
  now: Date,
) {
  const [row] = await tx
    .select({ last: max(table.createdAt) })
    .from(table)
    .where(eq(table.userId, userId));
  return new Date(Math.max(now.getTime(), (row?.last?.getTime() ?? 0) + 1));
}
type GoalBody = z.infer<typeof GoalSchema>;
type DepositBody = z.infer<typeof GoalDepositSchema>;
type Milestone = GoalBody['milestonesReached'][number];

// ---- reads ----

async function ownGoal(db: DbOrTx, userId: string, id: string): Promise<GoalRow> {
  const [row] = await db
    .select()
    .from(goals)
    .where(and(eq(goals.id, id), eq(goals.userId, userId), ne(goals.status, 'deleted')))
    .limit(1);
  if (!row) throw errors.notFound();
  return row;
}

/** Deposits minus withdrawals per goal (the opening amount is not a deposit), dated before a day. */
async function netDeposits(
  db: DbOrTx,
  goalIds: string[],
  before?: LocalDate,
): Promise<Map<string, number>> {
  if (goalIds.length === 0) return new Map();
  const rows = await db
    .select({ goalId: goalDeposits.goalId, net: sql<string>`sum(${goalDeposits.amountPaise})` })
    .from(goalDeposits)
    .where(
      and(
        inArray(goalDeposits.goalId, goalIds),
        before === undefined ? undefined : lt(goalDeposits.depositDate, before),
      ),
    )
    .groupBy(goalDeposits.goalId);
  return new Map(rows.map((r) => [r.goalId, Number(r.net)]));
}

/**
 * The skip path's goal set-aside (PRD §6.18 rule 5; SH §10.7): what each active custom goal still
 * needs this cycle. Its monthly saving is fixed when the cycle starts (owner, 2026-12-14): the
 * engine's `monthlyTarget` from what was saved before the cycle, counted from the cycle start or
 * the goal's creation if later. Net deposits this cycle come off it, floored at ₹0 per goal. A goal
 * with no target date sets nothing aside.
 */
export async function customGoalSetAside(
  db: DbOrTx,
  userId: string,
  cycleStart: LocalDate,
): Promise<number> {
  const rows = await db
    .select()
    .from(goals)
    .where(and(eq(goals.userId, userId), eq(goals.kind, 'custom'), eq(goals.status, 'active')));
  const dated = rows.filter((g) => g.targetDate !== null);
  if (dated.length === 0) return 0;
  const sums = await db
    .select({
      goalId: goalDeposits.goalId,
      before: sql<string>`coalesce(sum(${goalDeposits.amountPaise}) filter (where ${goalDeposits.depositDate} < ${cycleStart}), 0)`,
      during: sql<string>`coalesce(sum(${goalDeposits.amountPaise}) filter (where ${goalDeposits.depositDate} >= ${cycleStart}), 0)`,
    })
    .from(goalDeposits)
    .where(
      inArray(
        goalDeposits.goalId,
        dated.map((g) => g.id),
      ),
    )
    .groupBy(goalDeposits.goalId);
  const byGoal = new Map(sums.map((s) => [s.goalId, s]));
  let total = 0;
  for (const g of dated) {
    const s = byGoal.get(g.id);
    const created = istDateOf(g.createdAt);
    const monthly = monthlyTarget({
      target: g.targetPaise as Paise,
      saved: (g.openingPaise + Number(s?.before ?? 0)) as Paise,
      today: created > cycleStart ? created : cycleStart,
      by: g.targetDate as LocalDate,
    });
    total += Math.max(0, monthly - Number(s?.during ?? 0));
  }
  return total;
}

async function reachedMilestones(db: DbOrTx, goalIds: string[]) {
  const out = new Map<string, Milestone[]>();
  if (goalIds.length === 0) return out;
  const rows = await db
    .select()
    .from(goalMilestones)
    .where(inArray(goalMilestones.goalId, goalIds))
    .orderBy(asc(goalMilestones.percent));
  for (const r of rows) out.set(r.goalId, [...(out.get(r.goalId) ?? []), r.percent as Milestone]);
  return out;
}

/** The plan's monthly Emergency line from the latest assessment (PRD §7.4 suggested mode). */
async function emergencyMonthly(db: DbOrTx, userId: string): Promise<number> {
  const a = await latestAssessmentRow(db, userId);
  return (a?.result as { plan?: { emergency?: number } } | undefined)?.plan?.emergency ?? 0;
}

/**
 * PRD §4.10 rule 9: once the emergency-fund goal exists, E is its saved amount; with `before`, what
 * it held when that day began.
 */
export async function emergencySaved(
  db: DbOrTx,
  userId: string,
  before?: LocalDate,
): Promise<Paise | null> {
  const [ef] = await db
    .select()
    .from(goals)
    .where(and(eq(goals.userId, userId), eq(goals.kind, 'emergency'), ne(goals.status, 'deleted')))
    .limit(1);
  if (!ef) return null;
  return (ef.openingPaise + ((await netDeposits(db, [ef.id], before)).get(ef.id) ?? 0)) as Paise;
}

/** The next step of the emergency fund above `saved` (policy EMERGENCY_STEPS), or the last. */
function emergencyTarget(salary: number, saved: number): number {
  const step = EMERGENCY_STEPS.find((m) => m * salary > saved) ?? EMERGENCY_STEPS.at(-1)!;
  return step * salary;
}

function toBody(
  row: GoalRow,
  net: number,
  reached: Milestone[],
  today: LocalDate,
  efMonthly: number,
): GoalBody {
  const saved = row.openingPaise + net;
  const gap = row.targetPaise - saved;
  const done = row.status === 'achieved' || gap <= 0;
  const monthly =
    row.kind === 'custom'
      ? done
        ? 0
        : monthlyTarget({
            target: row.targetPaise as Paise,
            saved: saved as Paise,
            today,
            by: row.targetDate as LocalDate,
          })
      : done
        ? 0
        : efMonthly;
  return {
    id: row.id,
    kind: row.kind,
    tile: row.tile,
    name: row.name,
    targetPaise: row.targetPaise,
    savedPaise: saved,
    openingPaise: row.openingPaise,
    targetDate: row.targetDate,
    etaMonths:
      row.kind === 'custom' ? null : done ? 0 : efMonthly > 0 ? Math.ceil(gap / efMonthly) : null,
    monthlyTargetPaise: monthly,
    dailyTargetPaise: dailyTarget(monthly as Paise),
    milestonesReached: reached,
    status: row.status === 'achieved' ? 'achieved' : 'active',
    createdAt: row.createdAt.toISOString(),
    achievedAt: row.achievedAt?.toISOString() ?? null,
  };
}

async function bodiesOf(db: DbOrTx, deps: AppDeps, userId: string, rows: GoalRow[]) {
  const ids = rows.map((r) => r.id);
  const [net, reached, efMonthly] = await Promise.all([
    netDeposits(db, ids),
    reachedMilestones(db, ids),
    emergencyMonthly(db, userId),
  ]);
  const today = istToday(deps.clock);
  return rows.map((r) => toBody(r, net.get(r.id) ?? 0, reached.get(r.id) ?? [], today, efMonthly));
}

async function goalBody(db: DbOrTx, deps: AppDeps, userId: string, row: GoalRow) {
  return (await bodiesOf(db, deps, userId, [row]))[0]!;
}

/** GET /goals: active and achieved goals, the emergency fund first (PRD §7.2). */
export async function listGoals(deps: AppDeps, userId: string) {
  const rows = await deps.db
    .select()
    .from(goals)
    .where(and(eq(goals.userId, userId), ne(goals.status, 'deleted')))
    .orderBy(desc(sql`${goals.kind} = 'emergency'`), asc(goals.createdAt), asc(goals.id));
  return { goals: await bodiesOf(deps.db, deps, userId, rows) };
}

const depositBody = (d: DepositRow): DepositBody => ({
  id: d.id,
  amountPaise: d.amountPaise,
  depositDate: d.depositDate,
  createdAt: d.createdAt.toISOString(),
});

/** Opaque cursor: the last deposit shown. Postgres compares it at full precision. */
const DepositCursor = z.object({ i: z.uuid() });

/** GET /goals/{id}/deposits, newest first, a page at a time. */
export async function listDeposits(
  deps: AppDeps,
  userId: string,
  goalId: string,
  query: { cursor?: string | undefined; limit: number },
) {
  await ownGoal(deps.db, userId, goalId);
  let after: string | null = null;
  if (query.cursor !== undefined) {
    try {
      after = DepositCursor.parse(
        JSON.parse(Buffer.from(query.cursor, 'base64url').toString('utf8')),
      ).i;
    } catch {
      throw errors.invalidRequest();
    }
  }
  const rows = await deps.db
    .select()
    .from(goalDeposits)
    .where(
      and(
        eq(goalDeposits.goalId, goalId),
        after === null
          ? undefined
          : sql`(${goalDeposits.createdAt}, ${goalDeposits.id}) < (select d.created_at, d.id from goal_deposits d where d.id = ${after} and d.goal_id = ${goalId})`,
      ),
    )
    .orderBy(desc(goalDeposits.createdAt), desc(goalDeposits.id))
    .limit(query.limit + 1);
  const page = rows.slice(0, query.limit);
  return {
    deposits: page.map(depositBody),
    nextCursor:
      rows.length > query.limit
        ? Buffer.from(JSON.stringify({ i: page.at(-1)!.id })).toString('base64url')
        : null,
  };
}

// ---- writes ----

/**
 * POST /goals (PRD §7.4, §7.6 rules 1–2). The first goal of any kind earns +25 once. The same
 * `Idempotency-Key` returns the goal it made (api.md rule 8), as it is now if it changed since.
 */
export async function createGoal(
  deps: AppDeps,
  userId: string,
  key: string | undefined,
  body: z.infer<typeof CreateGoalRequest>,
) {
  return deps.db.transaction(async (tx) => {
    await lockUser(tx, userId);
    const id = key && stableId(`goal:${userId}:${key}`);
    if (id) {
      const [prior] = await tx.select().from(goals).where(eq(goals.id, id)).limit(1);
      if (prior) {
        const changed = prior.updatedAt.getTime() !== prior.createdAt.getTime();
        const same =
          prior.kind === body.kind &&
          (changed ||
            body.kind === 'emergency' ||
            (prior.tile === body.tile &&
              prior.name === body.name &&
              prior.targetPaise === body.targetPaise &&
              prior.targetDate === body.targetDate));
        if (!same) throw coinErrors.idempotencyKeyReused();
        return goalBody(tx, deps, userId, prior);
      }
    }
    const now = await nextStamp(tx, goals, userId, deps.clock.now());
    let values: typeof goals.$inferInsert;
    if (body.kind === 'emergency') {
      if ((await emergencySaved(tx, userId)) !== null) throw goalErrors.emergencyExists();
      // PROPOSED: the target needs a salary, from the quiz or from setup on the skip path
      // (journeys J2 step 4); a quiz answered "Not sure" can't size it.
      const salary = await knownSalary(tx, userId);
      if (salary === null) throw assessmentErrors.quizNotTaken();
      const answer = ((await latestProfile(tx, userId))?.answers as FinancialAnswers | undefined)
        ?.emergencyFund;
      const opening = answer?.status === 'known' ? answer.value : 0;
      values = {
        userId,
        kind: 'emergency',
        tile: 'emergency_fund',
        name: 'Emergency fund',
        targetPaise: emergencyTarget(salary, opening),
        openingPaise: opening,
        targetDate: null,
        createdAt: now,
        updatedAt: now,
      };
    } else {
      const [{ n } = { n: 0 }] = await tx
        .select({ n: sql<number>`count(*)::int` })
        .from(goals)
        .where(and(eq(goals.userId, userId), eq(goals.kind, 'custom'), eq(goals.status, 'active')));
      if (n >= MAX_CUSTOM_GOALS) throw goalErrors.limitReached();
      // Conflict-log 107: a target date in the past is refused (the app offers 3/6/12 months).
      if (body.targetDate < istToday(deps.clock)) throw errors.invalidRequest();
      values = {
        userId,
        kind: 'custom',
        tile: body.tile,
        name: body.name,
        targetPaise: body.targetPaise,
        targetDate: body.targetDate,
        createdAt: now,
        updatedAt: now,
      };
    }
    const [row] = await tx
      .insert(goals)
      .values({ ...values, id })
      .returning();
    await award(tx, deps, userId, {
      reason: 'first_goal',
      on: istToday(deps.clock),
      awardKey: 'first_goal',
    });
    return goalBody(tx, deps, userId, row!);
  });
}

/**
 * CL 34; SH §13.4: this goal's reward coins earned in the last 30 days are taken back, only what is
 * still unspent, so the balance never goes below zero.
 */
async function reverseGoalRewards(
  tx: Tx,
  deps: AppDeps,
  userId: string,
  goalId: string,
  detail: 'goal_deleted' | 'goal_target_lowered',
) {
  const today = istToday(deps.clock);
  const rewards = (await ledgerRows(tx, userId)).filter(
    (r) =>
      r.type === 'earn' &&
      (r.reason === 'goal_milestone' || r.reason === 'goal_achieved') &&
      (r.ref === goalId || r.ref?.startsWith(`${goalId}:`)) &&
      rewardReversalDue(r.on as LocalDate, today),
  );
  await reverseEarns(
    tx,
    deps,
    userId,
    rewards.map((r) => ({ earnId: r.id, on: today, detail, awardKey: `reversal:${r.id}` })),
  );
}

/** Re-runs the assessment when the emergency fund changes (PRD §7.6 rule 7, §4.10 rule 9). */
async function reassessEmergency(tx: Tx, deps: AppDeps, userId: string) {
  const before = (await latestAssessmentRow(tx, userId))?.identity ?? null;
  const rollOpening = await rollOpeningNow(tx, deps, userId);
  const out = await reassess(tx, deps, userId, 'emergency_goal_changed', {
    ...(rollOpening === null ? {} : { rollOpening }),
  });
  await syncCurrentPlan(tx, deps, userId);
  const after = out?.row.identity ?? null;
  return before !== null && after !== null && before !== after ? { from: before, to: after } : null;
}
type LevelChange = Awaited<ReturnType<typeof reassessEmergency>>;

/**
 * PATCH /goals/{id}: custom goals only. Lowering the target takes back this goal's unspent reward
 * coins from the last 30 days (CL 34). PROPOSED: a target lowered to what is already saved finishes
 * the goal with no coins and no badge, since rewards come only from deposits.
 */
export async function updateGoal(
  deps: AppDeps,
  userId: string,
  id: string,
  body: z.infer<typeof UpdateGoalRequest>,
) {
  return deps.db.transaction(async (tx) => {
    await lockUser(tx, userId);
    const goal = await ownGoal(tx, userId, id);
    if (goal.kind === 'emergency') throw errors.invalidRequest();
    if (goal.status === 'achieved') throw goalErrors.notActive();
    if (body.targetDate !== undefined && body.targetDate < istToday(deps.clock)) {
      throw errors.invalidRequest();
    }
    const now = deps.clock.now();
    const target = body.targetPaise ?? goal.targetPaise;
    if (target < goal.targetPaise) {
      await reverseGoalRewards(tx, deps, userId, id, 'goal_target_lowered');
    }
    const saved = goal.openingPaise + ((await netDeposits(tx, [id])).get(id) ?? 0);
    const finished = saved >= target;
    const [row] = await tx
      .update(goals)
      .set({
        ...(body.name === undefined ? {} : { name: body.name }),
        ...(body.targetDate === undefined ? {} : { targetDate: body.targetDate }),
        targetPaise: target,
        updatedAt: now,
        ...(finished ? { status: 'achieved' as const, achievedAt: now } : {}),
      })
      .where(eq(goals.id, id))
      .returning();
    return goalBody(tx, deps, userId, row!);
  });
}

/** DELETE /goals/{id}: saved money returns to spending money; recent unspent rewards are reversed. */
export async function deleteGoal(deps: AppDeps, userId: string, id: string) {
  await deps.db.transaction(async (tx) => {
    await lockUser(tx, userId);
    const goal = await ownGoal(tx, userId, id);
    const now = deps.clock.now();
    await tx
      .update(goals)
      .set({ status: 'deleted', deletedAt: now, updatedAt: now })
      .where(eq(goals.id, id));
    await reverseGoalRewards(tx, deps, userId, id, 'goal_deleted');
    if (goal.kind === 'emergency') await reassessEmergency(tx, deps, userId);
  });
}

/** What a deposit's first answer can be rebuilt from on a retry (api.md rule 8). */
async function replayDeposit(tx: Tx, deps: AppDeps, userId: string, prior: DepositRow) {
  const goal = await ownGoal(tx, userId, prior.goalId);
  const crossed = (
    await tx
      .select({ percent: goalMilestones.percent })
      .from(goalMilestones)
      .where(
        and(eq(goalMilestones.goalId, prior.goalId), eq(goalMilestones.reachedAt, prior.createdAt)),
      )
      .orderBy(asc(goalMilestones.percent))
  ).map((m) => m.percent as Milestone);
  const keys = [
    ...crossed.map((p) => `goal_milestone:${prior.goalId}:${p}`),
    ...(crossed.includes(100) ? [`goal_achieved:${prior.goalId}`] : []),
  ];
  const earned =
    keys.length === 0
      ? []
      : await tx
          .select({ coins: coinLedger.coins })
          .from(coinLedger)
          .where(and(eq(coinLedger.userId, userId), inArray(coinLedger.awardKey, keys)));
  return {
    deposit: depositBody(prior),
    goal: await goalBody(tx, deps, userId, goal),
    milestonesCrossed: crossed,
    coinsAwarded: earned.reduce((s, r) => s + r.coins, 0),
    levelChange: prior.levelChange as LevelChange,
  };
}

type DepositInput = z.infer<typeof CreateDepositRequest>;

/** Conflict log 95. The phone's clock error is taken out as for entries (offline-sync.md §9). */
function isBackground(body: DepositInput, receivedAt: Date): boolean {
  if (body.direction !== 'deposit' || !body.recordedAt || !body.clientTime) return false;
  const saved = correctedSaveTime(new Date(body.recordedAt), new Date(body.clientTime), receivedAt);
  return receivedAt.getTime() - saved.getTime() > BACKGROUND_DEPOSIT_MS;
}

/** N15 and N20 for a background deposit; the app celebrates every other one itself (G9). */
async function planBackgroundPushes(
  tx: Tx,
  input: {
    userId: string;
    goalId: string;
    percents: readonly Milestone[];
    levelChange: LevelChange;
    assessmentBefore: string | null;
    at: Date;
  },
) {
  const { userId, goalId, percents, levelChange, assessmentBefore, at } = input;
  await planGoalMilestonePush(tx, { userId, goalId, percents, at });
  const latest = await latestAssessmentRow(tx, userId);
  if (!latest || latest.id === assessmentBefore) return;
  if (levelChange === null) {
    if (assessmentBefore) {
      await moveLevelUpPush(tx, { userId, from: assessmentBefore, to: latest.id });
    }
  } else if (IDENTITY_KEYS.indexOf(levelChange.to) > IDENTITY_KEYS.indexOf(levelChange.from)) {
    await planLevelUpPush(tx, { userId, assessmentId: latest.id, at });
  }
}

/**
 * POST /goals/{id}/deposits (PRD §7.5–§7.6). Money moves between spending money and the goal; the
 * deposit shows in the pull stream as a read-only `goal_deposit` entry. Milestones count on first
 * crossing; goal coins need a ₹2,000 target; the goal reward has its checks (rule 5); an
 * emergency-fund change re-runs the assessment. A background deposit also plans its pushes.
 */
export async function createDeposit(
  deps: AppDeps,
  userId: string,
  goalId: string,
  idempotencyKey: string,
  body: DepositInput,
) {
  const receivedAt = deps.clock.now();
  return deps.db.transaction(async (tx) => {
    await lockUser(tx, userId);
    const amount = body.direction === 'deposit' ? body.amountPaise : -body.amountPaise;
    const [prior] = await tx
      .select()
      .from(goalDeposits)
      .where(and(eq(goalDeposits.userId, userId), eq(goalDeposits.idempotencyKey, idempotencyKey)))
      .limit(1);
    if (prior) {
      const same =
        prior.goalId === goalId &&
        prior.amountPaise === amount &&
        prior.depositDate === body.depositDate;
      if (!same) throw coinErrors.idempotencyKeyReused();
      return replayDeposit(tx, deps, userId, prior);
    }

    const goal = await ownGoal(tx, userId, goalId);
    if (goal.status === 'achieved') throw goalErrors.notActive();
    const today = istToday(deps.clock);
    if (body.depositDate > today) throw errors.invalidRequest();
    const tracker = await getTrackerRow(tx, userId);
    const cycleStart = tracker ? cycleAt(tracker, today).start : today;
    // Adding money dated in the cycle that just closed is taken for 7 days, as entries are (CL 63;
    // owner, 2026-12-23): a deposit saved offline before salary day can sync after it. Taking money
    // out stays in this cycle.
    const late =
      tracker !== null &&
      amount > 0 &&
      entryDateStatus(body.depositDate as LocalDate, today, tracker.salaryDay) === 'late_closed';
    if (body.depositDate < cycleStart && !late) throw goalErrors.outsideCycle();

    const before = goal.openingPaise + ((await netDeposits(tx, [goalId])).get(goalId) ?? 0);
    if (amount < 0 && -amount > before) throw goalErrors.withdrawalExceedsSaved();
    const now = await nextStamp(tx, goalDeposits, userId, deps.clock.now());
    const [deposit] = await tx
      .insert(goalDeposits)
      .values({
        goalId,
        userId,
        amountPaise: amount,
        depositDate: body.depositDate,
        idempotencyKey,
        createdAt: now,
      })
      .returning();
    await insertGoalDepositEntry(tx, {
      userId,
      goalId,
      goalDepositId: deposit!.id,
      amountPaise: amount,
      entryDate: body.depositDate as LocalDate,
      at: now,
    });
    // Its goal_deposit entry updates that closed cycle's read, as a late entry does.
    if (late) await applyLateEntries(tx, deps, userId, [body.depositDate]);

    const after = before + amount;
    let target = goal.targetPaise;
    const reached = new Set((await reachedMilestones(tx, [goalId])).get(goalId) ?? []);
    const crossed = (
      milestonesCrossed(before as Paise, after as Paise, target as Paise) as Milestone[]
    ).filter((p) => !reached.has(p));
    // The emergency fund steps up instead of finishing, until its last step (policy).
    const salary = goal.kind === 'emergency' ? await knownSalary(tx, userId) : null;
    const stepUp =
      goal.kind === 'emergency' && salary !== null && crossed.includes(100)
        ? emergencyTarget(salary, after)
        : null;
    // One deposit can pass every step: the target still moves to the last one, and the goal is done.
    const finished = crossed.includes(100) && (stepUp === null || after >= stepUp);
    const recorded = finished ? crossed : crossed.filter((p) => p !== 100);
    if (recorded.length > 0) {
      await tx
        .insert(goalMilestones)
        .values(recorded.map((percent) => ({ goalId, percent, reachedAt: now })))
        .onConflictDoNothing();
    }

    let coinsAwarded = 0;
    const rewarded = new Set(milestoneRewards(before as Paise, after as Paise, target as Paise));
    for (const p of recorded.filter((m) => rewarded.has(m))) {
      const res = await award(tx, deps, userId, {
        reason: 'goal_milestone',
        on: today,
        ref: `${goalId}:${p}`,
        awardKey: `goal_milestone:${goalId}:${p}`,
      });
      coinsAwarded += res.coins;
    }

    if (stepUp !== null && stepUp > target) {
      target = stepUp;
      await tx
        .update(goals)
        .set({ targetPaise: target, updatedAt: now })
        .where(eq(goals.id, goalId));
    }
    if (finished) {
      await tx
        .update(goals)
        .set({ status: 'achieved', achievedAt: now, updatedAt: now })
        .where(eq(goals.id, goalId));
      await grantBadge(tx, deps, userId, 'goal_achiever', goalId);
      coinsAwarded += await goalReward(tx, deps, userId, goal, tracker?.balanceBaseAt ?? null);
    }

    await grantSaverBadge(tx, deps, userId);
    const assessmentBefore = (await latestAssessmentRow(tx, userId))?.id ?? null;
    const levelChange =
      goal.kind === 'emergency' ? await reassessEmergency(tx, deps, userId) : null;
    // Kept so a retry with the same key answers the same (data-model.md, goal_deposits).
    if (levelChange) {
      await tx.update(goalDeposits).set({ levelChange }).where(eq(goalDeposits.id, deposit!.id));
    }
    if (isBackground(body, receivedAt)) {
      await planBackgroundPushes(tx, {
        userId,
        goalId,
        percents: recorded,
        levelChange,
        assessmentBefore,
        at: receivedAt,
      });
    }
    const [fresh] = await tx.select().from(goals).where(eq(goals.id, goalId));
    return {
      deposit: depositBody(deposit!),
      goal: await goalBody(tx, deps, userId, fresh!),
      milestonesCrossed: recorded,
      coinsAwarded,
      levelChange,
    };
  });
}

/**
 * PRD §7.6 rule 5 (engine `goalRewardCheck`): +250 if the goal is 30+ days old, the target is
 * ₹2,000+, there were 4+ separate deposit days and the balance was updated in the last 7 days; 1 a
 * month (engine `earn`). The engine's `balance_below_goal` is ignored: CL 40 drops it (engine-spec
 * §12.1, §20 D-23, vector G-9; Proposed, Q13) and WS1 removes it on sign-off.
 */
async function goalReward(
  tx: Tx,
  deps: AppDeps,
  userId: string,
  goal: GoalRow,
  balanceSetAt: Date | null,
): Promise<number> {
  const today = istToday(deps.clock);
  const deposits = await tx
    .select({ day: goalDeposits.depositDate, amount: goalDeposits.amountPaise })
    .from(goalDeposits)
    .where(eq(goalDeposits.goalId, goal.id));
  const check = goalRewardCheck({
    goalCreatedOn: istDateOf(goal.createdAt),
    target: goal.targetPaise as Paise,
    depositDates: deposits.filter((d) => d.amount > 0).map((d) => d.day as LocalDate),
    balance: {
      amount: goal.targetPaise as Paise,
      setOn: balanceSetAt ? istDateOf(balanceSetAt) : ('1970-01-01' as LocalDate),
    },
    today,
  });
  if (check.failed.some((f) => f !== 'balance_below_goal')) return 0;
  const res = await award(tx, deps, userId, {
    reason: 'goal_achieved',
    on: today,
    ref: goal.id,
    awardKey: `goal_achieved:${goal.id}`,
  });
  return res.coins;
}

/** ₹10K Saver (PRD §9.7, "net" Proposed): net deposits across the user's goals reach ₹10,000. */
async function grantSaverBadge(tx: Tx, deps: AppDeps, userId: string) {
  const [row] = await tx
    .select({ net: sql<string>`coalesce(sum(${goalDeposits.amountPaise}), 0)` })
    .from(goalDeposits)
    .innerJoin(goals, eq(goals.id, goalDeposits.goalId))
    .where(and(eq(goalDeposits.userId, userId), ne(goals.status, 'deleted')));
  if (Number(row?.net ?? 0) >= SAVER_BADGE_PAISE) await grantBadge(tx, deps, userId, 'saver_10k');
}
