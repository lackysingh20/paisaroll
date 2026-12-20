/**
 * Plan vs actual words and the small sums the Insights screens need (PRD §8; categories.md §4–§7).
 * The server computes the numbers; this only chooses which words describe them.
 */
import type { components } from '@/core/api';
import type { LocalEntry } from '@/core/outbox';

export type Bucket = components['schemas']['Bucket'];
export type Category = components['schemas']['Category'];
export type Summary = components['schemas']['InsightsSummary'];
export type Roll = NonNullable<Summary['roll']>;

export const BUCKETS: readonly Bucket[] = [
  'home_bills',
  'daily_needs',
  'family',
  'loans_emis',
  'lifestyle',
];

/** categories.md §4: the default map. */
export const DEFAULT_BUCKET: Record<Category, Bucket> = {
  food: 'daily_needs',
  eating_out: 'lifestyle',
  travel: 'daily_needs',
  shopping: 'lifestyle',
  bills: 'home_bills',
  rent: 'home_bills',
  family: 'family',
  emis: 'loans_emis',
  health: 'daily_needs',
  fun: 'lifestyle',
  other: 'lifestyle',
};
export const CATEGORIES = Object.keys(DEFAULT_BUCKET) as Category[];

export type BucketStatus =
  | { kind: 'within' }
  | { kind: 'noPlan' }
  | { kind: 'over'; paise: number; essentials: boolean }
  | { kind: 'rollCovered'; paise: number }
  | { kind: 'beyondRoll'; paise: number };

/** categories.md §6.3: one status in words per bucket; Lifestyle over plan uses the Roll (§7). */
export function bucketStatus(
  row: { bucket: Bucket; plannedPaise: number | null; actualPaise: number },
  roll: Roll | null,
): BucketStatus {
  if (row.plannedPaise === null) return { kind: 'noPlan' };
  if (row.actualPaise <= row.plannedPaise) return { kind: 'within' };
  const over = row.actualPaise - row.plannedPaise;
  if (row.bucket !== 'lifestyle') return { kind: 'over', paise: over, essentials: true };
  if (!roll) return { kind: 'over', paise: over, essentials: false };
  if (roll.beyondRollPaise > 0) return { kind: 'beyondRoll', paise: roll.beyondRollPaise };
  return { kind: 'rollCovered', paise: roll.usedPaise };
}

/** Whole percent from basis points, half-up, without the sign. */
export const pctFromBps = (bps: number) => Math.round(Math.abs(bps) / 100);

export function daysBetweenIso(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
}

export function addDaysIso(day: string, n: number): string {
  return new Date(Date.parse(`${day}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
}

/** The PUT body: every category that differs from the default (contract SetCategoryMapRequest). */
export function remapsFrom(map: Partial<Record<Category, Bucket>>) {
  return CATEGORIES.filter((c) => map[c] !== undefined && map[c] !== DEFAULT_BUCKET[c]).map(
    (category) => ({ category, bucket: map[category] as Bucket }),
  );
}

/** Spends per category in one bucket between two dates, biggest first. */
export function breakdown(
  entries: readonly Pick<LocalEntry, 'type' | 'category' | 'amountPaise' | 'entryDate'>[],
  map: Partial<Record<Category, Bucket>>,
  bucket: Bucket,
  range: { from: string; to: string },
): { category: Category; paise: number; count: number }[] {
  const out = new Map<Category, { category: Category; paise: number; count: number }>();
  for (const e of entries) {
    if (e.type !== 'expense' || !e.category) continue;
    if (e.entryDate < range.from || e.entryDate > range.to) continue;
    if ((map[e.category] ?? DEFAULT_BUCKET[e.category]) !== bucket) continue;
    const row = out.get(e.category) ?? { category: e.category, paise: 0, count: 0 };
    row.paise += e.amountPaise;
    row.count += 1;
    out.set(e.category, row);
  }
  return [...out.values()].sort((a, b) => b.paise - a.paise);
}

export type VsUsual = { kind: 'more' | 'less'; pct: number } | { kind: 'same' };

/**
 * PRD §8.3 "18% more than usual": this cycle's spend against the 3-cycle average, as a whole percent
 * of the usual, half up. No usual (not sent, or none spent): null, so the screen says nothing.
 */
export function vsUsual(paise: number, usualPaise: number | undefined): VsUsual | null {
  if (!usualPaise) return null;
  const pct = Math.round((Math.abs(paise - usualPaise) * 100) / usualPaise);
  if (pct === 0) return { kind: 'same' };
  return { kind: paise > usualPaise ? 'more' : 'less', pct };
}
