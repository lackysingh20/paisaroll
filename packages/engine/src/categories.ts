/**
 * Spend categories and their plan buckets (D4 as amended by CL 61, master plan §2.3), from
 * data/categories/v1. Users can move a category to another bucket; callers pass those remaps.
 */
import categoriesJson from '../../../data/categories/v1/categories.json';
import { paise, type Paise } from './money';

/** D4's ten plus Eating out (CL 61), in the contract's order (`Category` in packages/contracts). */
export const CATEGORY_IDS = [
  'food',
  'eating_out',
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
  categories: {
    id: CategoryId;
    label: string;
    bucket: BucketId;
    /** Matched in typed entries and in bank statements (the statement parser reads these). */
    keywords: string[];
    /**
     * Matched in typed entries only (conflict-log 107 J7): words that hit names on statements
     * ("RAMESH BHAI PATEL", "MAA TARA STORES") or restaurant names ("food").
     */
    keywords_typed_only?: string[];
  }[];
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
    m = new Map(
      dict.categories.flatMap((c) =>
        [...c.keywords, ...(c.keywords_typed_only ?? [])].map((k) => [k, c.id] as const),
      ),
    );
    keywordMaps.set(dict, m);
  }
  return m;
}

/**
 * The category of the first word (or two-word phrase) that is a dictionary keyword; otherwise the
 * fallback (Other).
 * PROPOSED (engine-spec §6.3 rule 4, G28): when the first keyword is Food and the words also hold
 * an Eating out keyword ("lunch from swiggy"), Eating out wins: a delivered meal is eating out (CL 61).
 */
export function categorize(
  words: readonly string[],
  dict: CategoryData = CATEGORIES_V1,
): CategoryId {
  const m = keywordMap(dict);
  // A two-word keyword ("school fees", categories.md §9.1) is tried before the word it starts with.
  const lower = words.map((w) => w.toLowerCase());
  const found = lower
    .map((w, i) => (i + 1 < lower.length ? m.get(`${w} ${lower[i + 1]}`) : undefined) ?? m.get(w))
    .filter((c) => c !== undefined);
  const first = found[0] ?? dict.fallback_category;
  return first === 'food' && found.includes('eating_out') ? 'eating_out' : first;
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
