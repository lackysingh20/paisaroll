import { Category as CategorySchema, type Bucket as BucketSchema } from '@paisaroll/contracts';
import { schema } from '@paisaroll/db';
import {
  bucketOf,
  rollUp,
  type BucketRemaps,
  type CategoryId,
  type Paise,
} from '@paisaroll/engine';
import { eq } from 'drizzle-orm';
import type { z } from 'zod';
import type { DbOrTx, Tx } from '../../core/db';
import { errors } from '../../core/errors';
import { pendingDefaultBuckets } from '../entries/engine-pending';

const { categoryRemaps } = schema;

export type Category = z.infer<typeof CategorySchema>;
export type Bucket = z.infer<typeof BucketSchema>;
/** A user's category → bucket overrides (categories.md §5). */
export type Remaps = Partial<Record<Category, Bucket>>;

/** All eleven categories in contract order (D4; conflict-log 61). */
export const CATEGORIES: readonly Category[] = CategorySchema.options;

/**
 * Remaps the engine can use as they are: the user's overrides on top of the defaults the engine
 * doesn't list yet (entries/engine-pending.ts). The engine reads a remap before its own table.
 */
function engineRemaps(remaps: Remaps): BucketRemaps {
  return { ...pendingDefaultBuckets(), ...remaps } as BucketRemaps;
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
