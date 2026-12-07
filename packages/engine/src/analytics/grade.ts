/**
 * Report card (SH §12.8): each category against the user's own 3-cycle average, an overall grade
 * weighted by spend, and "fix one thing". The first grade needs 3 full cycles (conflict log 32).
 */
import { CATEGORY_IDS, type CategoryId } from '../categories';
import type { LocalDate } from '../dates';
import { paise, type Paise } from '../money';
import { GRADE_CONFIG } from './config';
import { samePoint, total, type CycleExpense, type CycleSpan, type PastCycle } from './cycle';

export type CategoryGrade = 'A' | 'B' | 'C' | 'D';
export type OverallGrade = (typeof GRADE_CONFIG.overallBands)[number]['letter'] | 'D';

export type ReportCard =
  | { status: 'building_baseline'; cyclesLeft: number }
  | {
      status: 'ready';
      /** Mid-cycle: "so far", compared with earlier cycles at the same point. */
      soFar: boolean;
      overall: OverallGrade;
      categories: { category: CategoryId; grade: CategoryGrade; spent: Paise }[];
      /** The worst-graded category with the largest spend; null when every category is A. */
      fixOne: CategoryId | null;
    };

/** Spend-weighted average of points, mapped to the PROPOSED letter bands. No spend: A. */
export function overallGrade(items: readonly { points: number; weight: number }[]): OverallGrade {
  const w = items.reduce((s, i) => s + i.weight, 0);
  if (w === 0) return 'A';
  const p = items.reduce((s, i) => s + i.points * i.weight, 0);
  return GRADE_CONFIG.overallBands.find((b) => p * 100 >= b.min * w)?.letter ?? 'D';
}

export function reportCard(x: {
  cycle: CycleSpan;
  asOf: LocalDate;
  expenses: readonly Pick<CycleExpense, 'amount' | 'on' | 'category'>[];
  /** The user's earlier full cycles, oldest first. */
  previous: readonly PastCycle[];
}): ReportCard {
  const g = GRADE_CONFIG;
  if (x.previous.length < g.cycles)
    return { status: 'building_baseline', cyclesLeft: g.cycles - x.previous.length };
  const usual = x.previous.slice(-g.cycles).map((p) => samePoint(p, x.cycle, x.asOf));
  const now = x.expenses.filter((e) => e.on >= x.cycle.start && e.on <= x.asOf);

  const categories: { category: CategoryId; grade: CategoryGrade; spent: Paise }[] = [];
  for (const category of CATEGORY_IDS) {
    const sum = total(usual.flat().filter((e) => e.category === category));
    if (sum === 0) continue; // no usual spend: not graded
    const spent = total(now.filter((e) => e.category === category));
    const over = (spent * g.cycles - sum) * 10_000;
    const grade = g.categoryBands.find((b) => over <= b.maxOverBps * sum)?.letter ?? 'D';
    categories.push({ category, grade, spent: paise(spent) });
  }

  const worst = categories.reduce<(typeof categories)[number] | null>(
    (w, c) =>
      c.grade !== 'A' && (!w || c.grade > w.grade || (c.grade === w.grade && c.spent > w.spent))
        ? c
        : w,
    null,
  );
  return {
    status: 'ready',
    soFar: x.asOf < x.cycle.end,
    overall: overallGrade(categories.map((c) => ({ points: g.points[c.grade], weight: c.spent }))),
    categories,
    fixOne: worst?.category ?? null,
  };
}
