/**
 * P-StmtReview's rows and what Apply sends (PRD §6.15; owner 2026-12-12 and 2026-12-15, Q6 and Q19
 * statement rows). Only ticked rows are sent; past transactions are never stored as entries.
 */
import type { LocalDate } from '@paisaroll/engine';

import type { components } from '@/core/api';

import type { StatementPreview } from '../data/preview';

type ApplyRequest = components['schemas']['ApplyStatementRequest'];

export interface ReviewContext {
  /** The salary saved from the quiz or plan, or null. */
  savedSalaryPaise: number | null;
  /** Without a tracker, Apply sets it up from the salary and today's balance. */
  trackerSetUp: boolean;
  today: LocalDate;
}

export interface ReviewState {
  salaryOn: boolean;
  /** Each found bill by its key. */
  bills: Record<string, boolean>;
  /** The statement's closing balance as today's (only when it's recent). */
  balanceOn: boolean;
  /** "What's your balance today?" when the closing balance isn't recent. */
  balanceText: string;
  spendsOn: boolean;
  /** One per `thisCycleDebits` row. */
  spends: boolean[];
}

const DAY_MS = 86_400_000;
/** PRD §6.15: the closing balance counts as today's if the statement ended within 7 days. */
const RECENT_DAYS = 7;

export function balanceIsRecent(preview: StatementPreview, today: LocalDate): boolean {
  const closing = preview.found.closingBalance;
  if (!closing) return false;
  const days = (Date.parse(`${today}T00:00:00Z`) - Date.parse(`${closing.on}T00:00:00Z`)) / DAY_MS;
  return days >= 0 && days <= RECENT_DAYS;
}

export function initialReview(preview: StatementPreview, ctx: ReviewContext): ReviewState {
  const salary = preview.found.salary;
  return {
    salaryOn:
      salary !== null &&
      (ctx.savedSalaryPaise === null || ctx.savedSalaryPaise === salary.amountPaise),
    bills: Object.fromEntries(preview.found.bills.map((b) => [b.key, true])),
    balanceOn: balanceIsRecent(preview, ctx.today),
    balanceText: '',
    spendsOn: false,
    spends: preview.thisCycleDebits.map((d) => !d.likelyDuplicate),
  };
}

/** Rupees typed with or without grouping, in paise; null when empty or not a number. */
export function typedPaise(text: string): number | null {
  const digits = text.replace(/\D/g, '');
  return digits ? Number(digits) * 100 : null;
}

export type ApplyResult = { body: ApplyRequest } | { problem: 'setupNeeds' };

export function applyBody(
  preview: StatementPreview,
  state: ReviewState,
  ctx: ReviewContext,
): ApplyResult {
  const salary = state.salaryOn ? (preview.found.salary ?? undefined) : undefined;
  const closing = preview.found.closingBalance;
  const balancePaise =
    state.balanceOn && closing && balanceIsRecent(preview, ctx.today)
      ? closing.amountPaise
      : (typedPaise(state.balanceText) ?? undefined);
  if (!ctx.trackerSetUp && (!salary || balancePaise === undefined)) {
    return { problem: 'setupNeeds' };
  }
  const body: ApplyRequest = {
    ...(salary
      ? { salary: { amountPaise: salary.amountPaise, dayOfMonth: salary.dayOfMonth } }
      : {}),
    bills: preview.found.bills.filter((b) => state.bills[b.key]),
    ...(balancePaise !== undefined ? { balancePaise } : {}),
    spends: state.spendsOn
      ? preview.thisCycleDebits
          .filter((_, i) => state.spends[i])
          .map((d) => ({
            date: d.date,
            amountPaise: d.amountPaise,
            // The contract allows a null category; the generated type drops the null.
            category: d.category ?? 'other',
            note: d.description.slice(0, 40),
          }))
      : [],
  };
  return { body };
}
