import {
  type Category as CategorySchema,
  MoneyTypeCard as MoneyTypeCardSchema,
  ReportCard as ReportCardSchema,
  type MonthlyRead as MonthlyReadSchema,
  type MonthlyReadCard as MonthlyReadCardSchema,
} from '@paisaroll/contracts';
import { schema } from '@paisaroll/db';
import { daysBetween, IDENTITY_KEYS, type LocalDate, type MoneyTypeKey } from '@paisaroll/engine';
import { and, between, desc, eq, lt, lte, sql } from 'drizzle-orm';
import type { z } from 'zod';
import type { DbOrTx } from '../../core/db';
import type { AppDeps } from '../../core/deps';
import { getAssessment, isQuizTaken } from '../assessment';
import { cycleFacts, summaries, summaryFor, type CycleFacts } from './facts';
import { cycleOfQuery, moneyTypeCard, reportCardBody } from './service';

const { assessments, goals, goalDeposits, monthlySummaries, userThemes } = schema;

type MonthlyReadBody = z.infer<typeof MonthlyReadSchema>;
type Card = z.infer<typeof MonthlyReadCardSchema>;
type SummaryRow = typeof monthlySummaries.$inferSelect;

/** The goal that took the most money in the span, for the headline ("…for your phone"). */
async function topGoalName(db: DbOrTx, userId: string, span: { start: string; end: string }) {
  const [row] = await db
    .select({ name: goals.name, net: sql<string>`sum(${goalDeposits.amountPaise})` })
    .from(goalDeposits)
    .innerJoin(goals, eq(goals.id, goalDeposits.goalId))
    .where(
      and(eq(goalDeposits.userId, userId), between(goalDeposits.depositDate, span.start, span.end)),
    )
    .groupBy(goals.id, goals.name)
    .orderBy(desc(sql`sum(${goalDeposits.amountPaise})`), goals.name)
    .limit(1);
  return row && Number(row.net) > 0 ? row.name : null;
}

async function selectedTheme(db: DbOrTx, userId: string) {
  const [row] = await db
    .select({ theme: userThemes.theme })
    .from(userThemes)
    .where(and(eq(userThemes.userId, userId), eq(userThemes.selected, true)))
    .limit(1);
  return row?.theme ?? 'classic';
}

/** Days with a spend (from tracking start) or a standing "No spend today" mark. */
function daysLogged(f: CycleFacts, trackingSince: string) {
  return new Set([
    ...f.expenses.filter((e) => e.on >= trackingSince && e.on <= f.asOf).map((e) => e.on),
    ...f.noSpendDays,
  ]).size;
}

/** Card 2's plan check in words: buckets with a plan, and those within it (R3; D5). */
function planCheck(f: CycleFacts) {
  if (!f.health) return { bucketsWithinPlan: null, bucketsPlanned: null };
  const planned = Object.values(f.health.buckets).filter((h) => h !== 'unavailable');
  return {
    bucketsWithinPlan: planned.filter((h) => h === 'healthy').length,
    bucketsPlanned: planned.length,
  };
}

/**
 * The money type to show for a cycle: once it has closed and the close stored a type, that locked
 * type (engine-spec §13.5: late entries never change it; PRD §8.12 AC 3: Insights equals the read);
 * otherwise the type as it stands.
 */
export async function lockedMoneyType(
  deps: AppDeps,
  userId: string,
  f: CycleFacts,
  today: LocalDate,
  trackingSince: LocalDate,
): Promise<z.infer<typeof MoneyTypeCardSchema>> {
  if (today > f.span.end) {
    const s = await summaryFor(deps.db, userId, f.span.start);
    if (s?.moneyType) {
      return MoneyTypeCardSchema.parse({
        status: 'ready',
        type: s.moneyType,
        also: s.moneyTypeAlso,
        proof: s.moneyTypeProof ?? {},
        inARow: await inARowAt(deps.db, userId, s, s.moneyType),
        soFar: false,
      });
    }
  }
  return moneyTypeCard(f, trackingSince);
}

/** "N months in a row" for a closed cycle's locked type, counting back through closed cycles. */
async function inARowAt(db: DbOrTx, userId: string, s: SummaryRow, type: MoneyTypeKey) {
  const earlier = await db
    .select({ type: monthlySummaries.moneyType })
    .from(monthlySummaries)
    .where(and(eq(monthlySummaries.userId, userId), lt(monthlySummaries.cycleStart, s.cycleStart)))
    .orderBy(desc(monthlySummaries.cycleStart));
  let n = 1;
  for (const r of earlier) {
    if (r.type !== type) break;
    n += 1;
  }
  return n;
}

/**
 * The assessment behind a closed read's level: the last one a cycle close stored up to the moment
 * the summary was written (cycle-close runs it first, in the same transaction).
 */
async function closingAssessmentId(db: DbOrTx, userId: string, s: SummaryRow) {
  const [row] = await db
    .select({ id: assessments.id })
    .from(assessments)
    .where(
      and(
        eq(assessments.userId, userId),
        eq(assessments.trigger, 'cycle_close'),
        lte(assessments.createdAt, s.createdAt),
      ),
    )
    .orderBy(desc(assessments.createdAt), desc(assessments.id))
    .limit(1);
  return row?.id;
}

/**
 * GET /insights/monthly-read (PRD §8.9; engine-spec §13.7). A closed cycle's read comes from the
 * summary the cycle close stored: its report card and money type stay locked (CL 63), while Spent,
 * Biggest day, Top category and No-spend days are worked out again from the entries as they stand,
 * so the read matches Insights after late entries (§13.7 rule 5, PROPOSED (engine) G27). Without
 * `cycle`, or for the open cycle, it is "your month so far". A card appears only with data.
 */
export async function monthlyReadFor(
  deps: AppDeps,
  userId: string,
  start: string | undefined,
): Promise<MonthlyReadBody> {
  const { tracker, span, before, today } = await cycleOfQuery(deps, userId, start);
  const closed = today > span.end;
  const summary = closed ? await summaryFor(deps.db, userId, span.start) : null;
  const f = await cycleFacts(deps.db, userId, tracker, span, today);
  const trackingSince = tracker.trackingSince as LocalDate;
  const cards: Card[] = [];

  // 1. Headline: saving first, else the habit; never shame (SH §12.9; plan §5.2).
  const savedPaise = Math.max(0, summary?.savedPaise ?? f.deposits.net);
  const logged = daysLogged(f, trackingSince);
  if (savedPaise > 0 || logged > 0) {
    cards.push({
      kind: 'headline',
      savedPaise,
      goalName: savedPaise > 0 ? await topGoalName(deps.db, userId, span) : null,
      daysLogged: logged,
    });
  }

  // 2. Your month in numbers, recomputed from today's entries.
  if (f.totals.expenseCount > 0) {
    const top = Object.entries(f.totals.byCategory)
      .filter(([, v]) => v > 0)
      .sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))[0];
    cards.push({
      kind: 'numbers',
      spentPaise: f.totals.spentPaise,
      biggestDay: f.biggestDay,
      topCategory: (top?.[0] ?? null) as z.infer<typeof CategorySchema> | null,
      noSpendDays: f.noSpendDays.length,
      ...planCheck(f),
      rollCarriedPaise: summary?.rollCarriedPaise ?? null,
    });
  }

  // 3. Report card: locked on salary day; "building your baseline" before the 4th (CL 32).
  const reportCard = summary?.reportCard
    ? ReportCardSchema.parse(summary.reportCard)
    : reportCardBody(f.reportCard);
  const previous = before ? await summaryFor(deps.db, userId, before.start) : null;
  const previousCard = previous?.reportCard ? ReportCardSchema.parse(previous.reportCard) : null;
  cards.push({
    kind: 'report_card',
    reportCard,
    previousOverall: previousCard?.status === 'ready' ? previousCard.overall : null,
  });

  // 4. Money type: the locked type for a closed cycle (PRD §8.12 AC 3), only once unlocked.
  if (summary) {
    if (summary.moneyType) {
      cards.push({
        kind: 'money_type',
        moneyType: MoneyTypeCardSchema.parse({
          status: 'ready',
          type: summary.moneyType,
          also: summary.moneyTypeAlso,
          proof: summary.moneyTypeProof ?? {},
          inARow: await inARowAt(deps.db, userId, summary, summary.moneyType),
          soFar: false,
        }),
      });
    }
  } else {
    const card = moneyTypeCard(f, trackingSince);
    if (card.status === 'ready') cards.push({ kind: 'money_type', moneyType: card });
  }

  let levelRiseAssessmentId: string | undefined;
  // 5. Next month: the next milestone, and the level-up teaser when the level rose on salary day.
  if (await isQuizTaken(deps.db, userId)) {
    const assessment = await getAssessment(deps.db, userId);
    const from = summary?.identityBefore ?? null;
    const to = summary?.identityAfter ?? null;
    const rose = from && to && IDENTITY_KEYS.indexOf(to) > IDENTITY_KEYS.indexOf(from);
    cards.push({
      kind: 'next_month',
      next: assessment.next,
      levelChange: rose ? { from, to } : null,
    });
    if (rose && summary) {
      levelRiseAssessmentId = await closingAssessmentId(deps.db, userId, summary);
    }
  }

  return {
    cycle: { start: span.start, end: span.end },
    soFar: !closed,
    updatedWithLateEntries: summary?.updatedWithLateEntries ?? false,
    // A short first cycle: the tracker started after the cycle did. An open one counts up to today.
    ...(trackingSince > span.start ? { coveredDays: daysBetween(trackingSince, f.asOf) + 1 } : {}),
    ...(levelRiseAssessmentId ? { levelRiseAssessmentId } : {}),
    theme: summary?.theme ?? (await selectedTheme(deps.db, userId)),
    cards,
    createdAt: (summary?.createdAt ?? deps.clock.now()).toISOString(),
  };
}

/** GET /insights/monthly-reads: every stored read, newest first. */
export async function monthlyReadsFor(deps: AppDeps, userId: string) {
  return {
    reads: (await summaries(deps.db, userId)).map((s) => ({
      cycle: { start: s.cycleStart, end: s.cycleEnd },
      createdAt: s.createdAt.toISOString(),
    })),
  };
}
