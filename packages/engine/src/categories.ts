/**
 * Spend categories and their plan buckets (D4, master plan §2.3), from data/categories/v1.
 * Users can move a category to another bucket; callers pass those remaps.
 */
import categoriesJson from '../../../data/categories/v1/categories.json';
import { paise, type Paise } from './money';

export const CATEGORY_IDS = [
  'food',
  'travel',
  'shopping',
  'bills',
  'rent',
  'family',
  'emis',
  'health',
  'fun',
  'other',
] as const;
export type CategoryId = (typeof CATEGORY_IDS)[number];

export const BUCKET_IDS = [
  'home_bills',
  'daily_needs',
  'family',
  'loans_emis',
  'lifestyle',
] as const;
export type BucketId = (typeof BUCKET_IDS)[number];

export interface CategoryData {
  version: string;
  fallback_category: CategoryId;
  buckets: { id: BucketId; label: string; plan_line: 'essentials' | 'lifestyle' }[];
  categories: { id: CategoryId; label: string; bucket: BucketId; keywords: string[] }[];
}

export const CATEGORIES_V1 = categoriesJson as CategoryData;

/** A user's category → bucket overrides. */
export type BucketRemaps = Partial<Record<CategoryId, BucketId>>;

export function bucketOf(
  category: CategoryId,
  remaps: BucketRemaps = {},
  dict: CategoryData = CATEGORIES_V1,
): BucketId {
  return remaps[category] ?? dict.categories.find((c) => c.id === category)!.bucket;
}

const keywordMaps = new WeakMap<CategoryData, Map<string, CategoryId>>();
function keywordMap(dict: CategoryData): Map<string, CategoryId> {
  let m = keywordMaps.get(dict);
  if (!m) {
    m = new Map(dict.categories.flatMap((c) => c.keywords.map((k) => [k, c.id] as const)));
    keywordMaps.set(dict, m);
  }
  return m;
}

/** The category of the first word that is a dictionary keyword; otherwise the fallback (Other). */
export function categorize(
  words: readonly string[],
  dict: CategoryData = CATEGORIES_V1,
): CategoryId {
  const m = keywordMap(dict);
  for (const w of words) {
    const c = m.get(w.toLowerCase());
    if (c) return c;
  }
  return dict.fallback_category;
}

/** Spend per bucket, honouring remaps. Every bucket is present. */
export function rollUp(
  entries: readonly { category: CategoryId; amount: Paise }[],
  remaps: BucketRemaps = {},
  dict: CategoryData = CATEGORIES_V1,
): Record<BucketId, Paise> {
  const out = Object.fromEntries(BUCKET_IDS.map((b) => [b, 0])) as Record<BucketId, number>;
  for (const e of entries) out[bucketOf(e.category, remaps, dict)] += e.amount;
  return Object.fromEntries(BUCKET_IDS.map((b) => [b, paise(out[b])])) as Record<BucketId, Paise>;
}
