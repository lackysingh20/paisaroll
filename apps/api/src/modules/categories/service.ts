import { Bucket as BucketSchema, Category as CategorySchema } from '@paisaroll/contracts';
import { schema } from '@paisaroll/db';
import {
  bucketOf,
  rollUp,
  type BucketRemaps,
  type CategoryId,
  type Paise,
} from '@paisaroll/engine';
import { and, eq, inArray } from 'drizzle-orm';
import type { z } from 'zod';
import type { DbOrTx, Tx } from '../../core/db';
import { errors } from '../../core/errors';

const { categoryRemaps, monthlySummaries } = schema;

export type Category = z.infer<typeof CategorySchema>;
export type Bucket = z.infer<typeof BucketSchema>;
/** A user's category → bucket overrides (categories.md §5). */
export type Remaps = Partial<Record<Category, Bucket>>;

/** All eleven categories in contract order (D4; conflict-log 61). */
export const CATEGORIES: readonly Category[] = CategorySchema.options;
const BUCKETS: readonly Bucket[] = BucketSchema.options;

/** The user's overrides as the engine takes them; the engine reads a remap before its own table. */
function engineRemaps(remaps: Remaps): BucketRemaps {
  return remaps as BucketRemaps;
}

export function defaultBucketOf(category: Category): Bucket {
  return bucketOf(category as CategoryId, engineRemaps({}));
}

export function bucketFor(category: Category, remaps: Remaps): Bucket {
  return bucketOf(category as CategoryId, engineRemaps(remaps));
}

/** Spend per bucket with the user's map (engine `rollUp`; every bucket present). */
export function rollUpByBucket(
  entries: readonly { category: Category; amount: number }[],
  remaps: Remaps,
): Record<Bucket, Paise> {
  return rollUp(
    entries.map((e) => ({ category: e.category as CategoryId, amount: e.amount as Paise })),
    engineRemaps(remaps),
  );
}

export async function getRemaps(db: DbOrTx, userId: string): Promise<Remaps> {
  const rows = await db
    .select({ category: categoryRemaps.category, bucket: categoryRemaps.bucket })
    .from(categoryRemaps)
    .where(eq(categoryRemaps.userId, userId));
  return Object.fromEntries(rows.map((r) => [r.category, r.bucket]));
}

/**
 * The map a cycle is read with (owner B3; categories.md §5 rule 3): a closed cycle keeps the one it
 * closed with, stored on its monthly summary; the open cycle, or one with no summary yet (at close
 * itself), uses today's.
 */
export async function remapsForCycle(
  db: DbOrTx,
  userId: string,
  cycleStart: string,
  open: boolean,
): Promise<Remaps> {
  if (!open) {
    const [row] = await db
      .select({ map: monthlySummaries.categoryMap })
      .from(monthlySummaries)
      .where(and(eq(monthlySummaries.userId, userId), eq(monthlySummaries.cycleStart, cycleStart)))
      .limit(1);
    if (row) return row.map as Remaps;
  }
  return getRemaps(db, userId);
}

/** `remapsForCycle` for many cycles in two reads (P-Bucket's Year view: up to 12 cycles). */
export async function remapsForCycles(
  db: DbOrTx,
  userId: string,
  cycles: readonly { start: string; open: boolean }[],
): Promise<Remaps[]> {
  const closed = cycles.filter((c) => !c.open).map((c) => c.start);
  const rows = closed.length
    ? await db
        .select({ start: monthlySummaries.cycleStart, map: monthlySummaries.categoryMap })
        .from(monthlySummaries)
        .where(
          and(eq(monthlySummaries.userId, userId), inArray(monthlySummaries.cycleStart, closed)),
        )
    : [];
  const kept = new Map(rows.map((r) => [r.start, r.map as Remaps]));
  const today = await getRemaps(db, userId);
  return cycles.map((c) => (c.open ? today : (kept.get(c.start) ?? today)));
}

/** Which categories are in each bucket under a map (every bucket present, contract order). */
export function bucketCategories(remaps: Remaps): Record<Bucket, Category[]> {
  const out = Object.fromEntries(BUCKETS.map((b) => [b, [] as Category[]])) as Record<
    Bucket,
    Category[]
  >;
  for (const category of CATEGORIES) out[bucketFor(category, remaps)].push(category);
  return out;
}

export function categoryMapBody(remaps: Remaps, effectiveFrom: string) {
  return {
    categories: CATEGORIES.map((category) => {
      const bucket = bucketFor(category, remaps);
      return { category, bucket, isDefault: bucket === defaultBucketOf(category) };
    }),
    effectiveFrom,
  };
}

/**
 * PUT /categories/map: the request lists every category that differs from the default; empty resets.
 * Only real differences are stored, so "absent" always means the default (categories.md §5).
 */
export async function replaceRemaps(
  tx: Tx,
  userId: string,
  remaps: readonly { category: Category; bucket: Bucket }[],
  at: Date,
): Promise<Remaps> {
  const seen = new Set<Category>();
  for (const r of remaps) {
    if (seen.has(r.category)) throw errors.invalidRequest();
    seen.add(r.category);
  }
  await tx.delete(categoryRemaps).where(eq(categoryRemaps.userId, userId));
  const changed = remaps.filter((r) => r.bucket !== defaultBucketOf(r.category));
  if (changed.length > 0) {
    await tx
      .insert(categoryRemaps)
      .values(
        changed.map((r) => ({ userId, category: r.category, bucket: r.bucket, updatedAt: at })),
      );
  }
  return Object.fromEntries(changed.map((r) => [r.category, r.bucket]));
}
