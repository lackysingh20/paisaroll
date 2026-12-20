import { CATEGORY_IDS } from '@paisaroll/engine';

import type { LocalEntry } from '@/core/outbox';
import {
  amountError,
  digitsToPaise,
  mostUsedCategory,
  noteError,
  suggestCategory,
  topCategories,
} from './form';

describe('digitsToPaise', () => {
  it('keeps digits only and returns paise, or null when empty', () => {
    expect(digitsToPaise('')).toBeNull();
    expect(digitsToPaise('2,50')).toBe(25_000);
    expect(digitsToPaise('₹1,00,000')).toBe(10_000_000);
  });
});

describe('amountError (₹1–₹10,00,000, SH §10.5)', () => {
  it('needs an amount within range', () => {
    expect(amountError(null)).toBe('required');
    expect(amountError(0)).toBe('tooSmall');
    expect(amountError(100)).toBeNull();
    expect(amountError(100_000_000)).toBeNull();
    expect(amountError(100_000_100)).toBe('tooLarge');
  });
});

describe('noteError', () => {
  it('allows at most 40 characters', () => {
    expect(noteError('a'.repeat(40))).toBeNull();
    expect(noteError('a'.repeat(41))).toBe('tooLong');
  });
});

describe('suggestCategory', () => {
  it('uses the keyword dictionary, Eating out over Food (CL 61)', () => {
    expect(suggestCategory('Swiggy')).toBe('eating_out');
    expect(suggestCategory('auto to office')).toBe('travel');
  });

  it('suggests nothing when no word matches, rather than Other', () => {
    expect(suggestCategory('xyz')).toBeNull();
    expect(suggestCategory('  ')).toBeNull();
  });
});

const expense = (category: LocalEntry['category'], i: number): LocalEntry => ({
  id: `e${i}`,
  type: 'expense',
  amountPaise: 100,
  category,
  incomeKind: null,
  note: null,
  entryDate: '2026-12-05',
  source: 'manual',
  occurredAt: i,
  syncState: 'synced',
  rejectCode: null,
});

describe('topCategories (CL 61)', () => {
  it('puts the 5 most-used first, ties in the contract order, then the rest', () => {
    const entries = [
      expense('fun', 1),
      expense('fun', 2),
      expense('travel', 3),
      expense('rent', 4),
      expense('rent', 5),
      expense('rent', 6),
    ];
    const { top, more } = topCategories(entries);
    expect(top).toEqual(['rent', 'fun', 'travel', 'food', 'eating_out']);
    expect([...top, ...more].sort()).toEqual([...CATEGORY_IDS].sort());
    expect(more).toHaveLength(6);
  });

  it('ignores income', () => {
    const income = { ...expense(null, 9), type: 'income' as const, incomeKind: 'bonus' as const };
    expect(topCategories([income]).top).toEqual(CATEGORY_IDS.slice(0, 5));
  });
});

// components.md §12 (PROPOSED): the most-used category is preselected on P-Entry.
describe('mostUsedCategory', () => {
  it('is the spend category used most, ties in the contract order', () => {
    expect(mostUsedCategory([expense('fun', 1), expense('rent', 2), expense('rent', 3)])).toBe(
      'rent',
    );
    expect(mostUsedCategory([expense('fun', 1), expense('travel', 2)])).toBe('travel');
  });

  it('is null with no spends, so a new user picks one themselves', () => {
    expect(mostUsedCategory([])).toBeNull();
  });
});
