import { getCategoryMap, getTrackerSummary, setCategoryMap } from '@paisaroll/contracts';
import { schema } from '@paisaroll/db';
import { eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { expectContract, useHarness } from '../../support/harness';
import { insertEntry, newUser, rs, setUpTracker, takeQuiz, type User } from './helpers';

const h = useHarness();

/** D4 and conflict-log 61: the eleven categories and their default buckets. */
const DEFAULTS = {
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
} as const;

type Row = { category: string; bucket: string; isDefault: boolean };

const mapOf = async (u: User) => {
  const res = await u.as('GET', '/categories/map');
  expectContract(res, getCategoryMap, 200);
  return res.body;
};

describe('category map (categories.md §5)', () => {
  it('starts with every category in its default bucket, eating out in lifestyle', async () => {
    const u = await newUser(h);
    const map = await mapOf(u);
    // Before tracker setup the map applies from today.
    expect(map.effectiveFrom).toBe('2026-12-06');
    expect(map.categories).toHaveLength(11);
    for (const c of map.categories) {
      expect(c).toEqual({
        category: c.category,
        bucket: DEFAULTS[c.category as keyof typeof DEFAULTS],
        isDefault: true,
      });
    }
  });

  it('stores only real changes, applies them from the current cycle, and resets', async () => {
    const u = await newUser(h);
    await takeQuiz(u);
    await setUpTracker(u);
    const res = await u.as('PUT', '/categories/map', {
      remaps: [
        { category: 'food', bucket: 'lifestyle' },
        { category: 'shopping', bucket: 'lifestyle' }, // already the default
      ],
    });
    expectContract(res, setCategoryMap, 200);
    expect(res.body.effectiveFrom).toBe('2026-12-01');
    const byCategory = Object.fromEntries(res.body.categories.map((c: Row) => [c.category, c]));
    expect(byCategory.food).toEqual({ category: 'food', bucket: 'lifestyle', isDefault: false });
    expect(byCategory.shopping).toEqual({
      category: 'shopping',
      bucket: 'lifestyle',
      isDefault: true,
    });
    const rows = await h.db
      .select()
      .from(schema.categoryRemaps)
      .where(eq(schema.categoryRemaps.userId, u.id));
    expect(rows.map((r) => r.category)).toEqual(['food']);
    expect(await mapOf(u)).toEqual(res.body);

    // Food now counts against lifestyle on the money card.
    h.clock.advance(60_000);
    await insertEntry(h, u.id, {
      amountPaise: rs(1_000),
      category: 'food',
      entryDate: '2026-12-06',
    });
    const summary = await u.as('GET', '/tracker/summary');
    expectContract(summary, getTrackerSummary, 200);
    expect(summary.body.lifestyleLeftPaise).toBe(rs(7_500 - 1_000));

    const reset = await u.as('PUT', '/categories/map', { remaps: [] });
    expectContract(reset, setCategoryMap, 200);
    expect(reset.body.categories.every((c: Row) => c.isDefault)).toBe(true);
    const after = await u.as('GET', '/tracker/summary');
    expect(after.body.lifestyleLeftPaise).toBe(rs(7_500));
  });

  it('rejects a category listed twice', async () => {
    const u = await newUser(h);
    const res = await u.as('PUT', '/categories/map', {
      remaps: [
        { category: 'food', bucket: 'lifestyle' },
        { category: 'food', bucket: 'family' },
      ],
    });
    expectContract(res, setCategoryMap, 400);
    expect(res.body.error.code).toBe('invalid_request');
    expect((await mapOf(u)).categories.every((c: Row) => c.isDefault)).toBe(true);
  });

  it("keeps each user's map to themselves", async () => {
    const a = await newUser(h);
    const b = await newUser(h);
    await a.as('PUT', '/categories/map', { remaps: [{ category: 'rent', bucket: 'family' }] });
    expect((await mapOf(b)).categories.every((c: Row) => c.isDefault)).toBe(true);
  });
});
