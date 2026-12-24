import type { ApplyStatementRequest, StatementPreview } from '@paisaroll/contracts';
import { schema } from '@paisaroll/db';
import { addDays, cycleOf, entryDateStatus, type LocalDate } from '@paisaroll/engine';
import { and, between, desc, eq } from 'drizzle-orm';
import type { z } from 'zod';
import type { DbOrTx, Tx } from '../../core/db';
import type { AppDeps } from '../../core/deps';
import { AppError, errors } from '../../core/errors';
import { enforceLimit } from '../../core/rate-limit';
import { createStatementBills, deleteStatementBills } from '../bills';
import { consentVersions } from '../config/config-service';
import { applyLateEntries } from '../cycle-close/late';
import { checkGrantVersions, recordConsents } from '../consents/consent-service';
import { clearNoSpendMark, deleteStatementEntries, insertStatementEntries } from '../entries';
import {
  changeSalary,
  changeSalaryDay,
  cycleAt,
  getTrackerRow,
  setBalance,
  setUpTracker,
  type TrackerRow,
} from '../tracker';
import { istToday } from '../tracker/dates';
import { lockUser } from '../tracker/lock';
import { statementErrors } from './errors';
import { looksLikePdf, parseStatement, type ParsedStatement } from './parser';
import { STATEMENT_POLICY } from './policy';

const { statements, entries } = schema;
type StatementRow = typeof statements.$inferSelect;
type Preview = z.infer<typeof StatementPreview>;
type ApplyBody = z.infer<typeof ApplyStatementRequest>;

/** What is kept of a parsed statement (CL 47, owner 2026-12-12): the pattern, never transactions. */
interface KeptPattern {
  pattern: Preview['pattern'];
  warnings: Preview['warnings'];
  /** The found bills' keys, so Apply takes only bills this statement found. */
  billKeys: string[];
}

function patternOf(r: ParsedStatement): Preview['pattern'] {
  return {
    averageMonthlySpendPaise: r.pattern.average_monthly_debit_paise,
    monthlyTotals: r.pattern.monthly_totals.map((m) => ({
      month: m.month,
      spentPaise: m.debit_paise,
      partial: m.partial,
    })),
    topCategories: r.pattern.top_categories.map((t) => ({
      category: t.category,
      amountPaise: t.amount_paise,
      percent: t.percent,
    })),
    usualByCategory: r.pattern.average_by_category.map((a) => ({
      category: a.category,
      amountPaise: a.amount_paise,
    })),
  };
}

/**
 * This cycle's spend debits for the optional "Also add this cycle's spends" row (PRD §6.15,
 * Proposed). The cycle is the tracker's, else the statement's salary day's; with neither, none.
 * Not stored.
 */
async function thisCycleDebits(
  db: DbOrTx,
  userId: string,
  r: ParsedStatement,
  tracker: TrackerRow | null,
  today: LocalDate,
): Promise<Preview['thisCycleDebits']> {
  const salaryDay = tracker?.salaryDay ?? r.salary?.day_of_month;
  if (salaryDay === undefined) return [];
  const start = tracker ? cycleAt(tracker, today).start : cycleOf(today, salaryDay).start;
  const debits = r.transactions.filter(
    (t) => t.direction === 'debit' && t.kind === 'spend' && t.date >= start && t.date <= today,
  );
  if (debits.length === 0) return [];
  const near = STATEMENT_POLICY.duplicateWithinDays;
  const logged = await db
    .select({ on: entries.entryDate, amount: entries.amountPaise })
    .from(entries)
    .where(
      and(
        eq(entries.userId, userId),
        eq(entries.type, 'expense'),
        eq(entries.deleted, false),
        between(entries.entryDate, addDays(start, -near), addDays(today, near)),
      ),
    );
  return debits.map((t) => ({
    date: t.date,
    amountPaise: t.amount_paise,
    category: t.category,
    description: t.description_masked,
    likelyDuplicate: logged.some(
      (e) =>
        e.amount === t.amount_paise &&
        e.on >= addDays(t.date as LocalDate, -near) &&
        e.on <= addDays(t.date as LocalDate, near),
    ),
  }));
}

/**
 * POST /statements (PRD §6.13–6.14; consents §4.5). Checks the tick, the size and that it is a
 * PDF first; refusals there don't count toward the 5 a day. Every parse attempt counts, failures included (owner
 * 2026-12-12). Each attempt stores its own `statement_processing` grant and an audit row.
 */
export async function uploadStatement(
  deps: AppDeps,
  userId: string,
  input: {
    file: Blob;
    password?: string;
    consentDocumentVersion: string;
    locale: 'en' | 'hi';
    requestId: string;
    context: { installId: string | null; appVersion: string | null; ip: string | null };
  },
): Promise<Preview> {
  checkGrantVersions(
    [{ type: 'statement_processing', documentVersion: input.consentDocumentVersion }],
    await consentVersions(deps.db),
    400,
  );
  if (input.file.size > STATEMENT_POLICY.maxBytes) throw statementErrors.tooLarge();
  if (!(await looksLikePdf(input.file))) {
    throw statementErrors.parser('not_pdf', 'Please upload your statement as a PDF.');
  }
  await enforceLimit(deps.db, deps.clock, `statement-upload:${userId}`, {
    limit: STATEMENT_POLICY.uploadsPerDay,
    window: 'ist-day',
  });

  const now = deps.clock.now();
  const [grant] = await recordConsents(
    deps.db,
    userId,
    [
      {
        type: 'statement_processing',
        status: 'granted',
        documentVersion: input.consentDocumentVersion,
        locale: input.locale,
      },
    ],
    { ...input.context, at: now, actor: 'user', surface: 'app', requestId: input.requestId },
  );
  // The PDF was only ever in memory; it leaves when the parse returns (retention.md §5 rule 4).
  const failed = (failureCode: string, fileDeletedAt: Date) =>
    deps.db.insert(statements).values({
      userId,
      consentId: grant!.id,
      status: 'failed',
      failureCode,
      uploadedAt: now,
      fileDeletedAt,
    });

  const today = istToday(deps.clock);
  let outcome;
  try {
    outcome = await parseStatement(deps, {
      file: input.file,
      ...(input.password === undefined ? {} : { password: input.password }),
      today,
      requestId: input.requestId,
    });
  } catch (err) {
    if (err instanceof AppError) await failed('parser_unavailable', deps.clock.now());
    throw err;
  }
  const fileDeletedAt = deps.clock.now();
  if (!outcome.ok) {
    await failed(outcome.code, fileDeletedAt);
    throw statementErrors.parser(outcome.code, outcome.message);
  }

  const r = outcome.result;
  const pattern = patternOf(r);
  const kept: KeptPattern = {
    pattern,
    warnings: r.warnings,
    billKeys: r.bills.map((b) => b.key),
  };
  const [row] = await deps.db
    .insert(statements)
    .values({
      userId,
      consentId: grant!.id,
      bank: r.bank,
      periodFrom: r.period.from,
      periodTo: r.period.to,
      monthsCovered: r.months_covered,
      transactionCount: r.transactions.length,
      status: 'parsed',
      pattern: kept as unknown as Record<string, unknown>,
      uploadedAt: now,
      fileDeletedAt,
    })
    .returning({ id: statements.id });
  const tracker = await getTrackerRow(deps.db, userId);
  return {
    statementId: row!.id,
    bank: r.bank,
    period: r.period,
    monthsCovered: r.months_covered,
    warnings: r.warnings,
    pattern,
    found: {
      salary: r.salary && { amountPaise: r.salary.amount_paise, dayOfMonth: r.salary.day_of_month },
      bills: r.bills.map((b) => ({
        key: b.key,
        name: b.name,
        amountPaise: b.amount_paise,
        dayOfMonth: b.day_of_month,
        category: b.category,
      })),
      closingBalance:
        r.closing_balance_paise === null
          ? null
          : { amountPaise: r.closing_balance_paise, on: r.period.to },
    },
    thisCycleDebits: await thisCycleDebits(deps.db, userId, r, tracker, today),
  };
}

async function ownStatement(db: DbOrTx, userId: string, id: string): Promise<StatementRow> {
  const [row] = await db
    .select()
    .from(statements)
    .where(and(eq(statements.id, id), eq(statements.userId, userId)))
    .limit(1);
  if (!row) throw errors.notFound();
  return row;
}

/** Sets up the tracker from the statement, or applies the ticked salary and balance to it. */
async function applyMoney(tx: Tx, deps: AppDeps, userId: string, body: ApplyBody) {
  const tracker = await getTrackerRow(tx, userId);
  if (!tracker) {
    // Owner 2026-12-12: Apply sets up the tracker when there is none (J10 "set up from your statement").
    if (!body.salary || body.balancePaise === undefined) {
      throw statementErrors.setupNeedsSalaryAndBalance();
    }
    const setup = {
      salaryDay: body.salary.dayOfMonth,
      salaryPaise: body.salary.amountPaise,
      balancePaise: body.balancePaise,
    };
    await setUpTracker(tx, deps, userId, setup, 'statement');
    return (await getTrackerRow(tx, userId))!;
  }
  if (body.salary) {
    await changeSalary(tx, deps, userId, body.salary.amountPaise, 'statement');
    await changeSalaryDay(tx, deps, tracker, body.salary.dayOfMonth);
  }
  if (body.balancePaise !== undefined) {
    await setBalance(tx, deps, userId, body.balancePaise, 'statement');
  }
  return tracker;
}

/**
 * POST /statements/{id}/apply (PRD §6.15; J10): only the ticked items, all or nothing, once. The
 * plan is not changed beyond what a salary change already does. Bills must be ones this statement
 * found; spends must be inside the entry-date window (CL 63) and clear their day's no-spend mark
 * (CL 70).
 */
export async function applyStatement(deps: AppDeps, userId: string, id: string, body: ApplyBody) {
  return deps.db.transaction(async (tx) => {
    await lockUser(tx, userId);
    const row = await ownStatement(tx, userId, id);
    if (row.status === 'failed') throw errors.notFound();
    if (row.status !== 'parsed') throw statementErrors.alreadyApplied();
    const keys = new Set((row.pattern as unknown as KeptPattern).billKeys);
    if (body.bills.some((b) => !keys.has(b.key))) throw statementErrors.notOffered();

    const tracker = await applyMoney(tx, deps, userId, body);
    const today = istToday(deps.clock);
    for (const s of body.spends) {
      const window = entryDateStatus(s.date as LocalDate, today, tracker.salaryDay);
      if (window === 'entry_date_in_future' || window === 'cycle_closed') {
        throw statementErrors.notOffered();
      }
    }
    const now = deps.clock.now();
    await createStatementBills(tx, deps, userId, id, body.bills);
    await insertStatementEntries(tx, {
      userId,
      statementId: id,
      at: now,
      spends: body.spends.map((s) => ({ ...s, date: s.date as LocalDate })),
    });
    for (const day of new Set(body.spends.map((s) => s.date))) {
      await clearNoSpendMark(tx, deps, userId, day, now);
    }
    await applyLateEntries(
      tx,
      deps,
      userId,
      body.spends
        .map((s) => s.date)
        .filter((d) => entryDateStatus(d as LocalDate, today, tracker.salaryDay) === 'late_closed'),
    );
    await tx
      .update(statements)
      .set({ status: 'applied', appliedAt: now })
      .where(eq(statements.id, id));
    return {
      salary: body.salary !== undefined,
      bills: body.bills.length,
      balance: body.balancePaise !== undefined,
      spends: body.spends.length,
    };
  });
}

/** GET /statements: "Statements you shared" (consents §4.8), newest first. */
export async function listStatements(deps: AppDeps, userId: string) {
  const rows = await deps.db
    .select()
    .from(statements)
    .where(eq(statements.userId, userId))
    .orderBy(desc(statements.uploadedAt), desc(statements.id));
  return {
    statements: rows.map((r) => ({
      id: r.id,
      bank: r.bank as 'HDFC' | 'SBI' | 'ICICI' | 'AXIS' | 'KOTAK' | 'OTHER' | null,
      uploadedAt: r.uploadedAt.toISOString(),
      period: r.periodFrom && r.periodTo ? { from: r.periodFrom, to: r.periodTo } : null,
      status: r.status,
    })),
  };
}

/**
 * DELETE /statements/{id}/data (consents §4.9, §7): deletes the bills and spends the statement
 * created; the audit row (bank, months, count) stays until account deletion. Salary and balance
 * changes it made stay: they are the user's own answers now (Proposed). Repeats are no-ops. Spends
 * dated in the cycle just closed re-run `applyLateEntries` while the window is open (CL 83).
 */
export async function deleteStatementData(deps: AppDeps, userId: string, id: string) {
  await deps.db.transaction(async (tx) => {
    await lockUser(tx, userId);
    const row = await ownStatement(tx, userId, id);
    if (row.status === 'failed' || row.status === 'data_deleted') return;
    const now = deps.clock.now();
    await deleteStatementBills(tx, deps, userId, id);
    const dates = await deleteStatementEntries(tx, userId, id, now);
    // CL 83: inside the late-entry window the closed cycle is worked out again; after it, the
    // closed cycle is final and only the live balance moves.
    const tracker = await getTrackerRow(tx, userId);
    if (tracker) {
      const today = istToday(deps.clock);
      await applyLateEntries(
        tx,
        deps,
        userId,
        dates.filter(
          (d) => entryDateStatus(d as LocalDate, today, tracker.salaryDay) === 'late_closed',
        ),
      );
    }
    await tx
      .update(statements)
      .set({ status: 'data_deleted', dataDeletedAt: now })
      .where(eq(statements.id, id));
  });
}
