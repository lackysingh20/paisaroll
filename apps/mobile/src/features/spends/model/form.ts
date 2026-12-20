/** P-Entry rules (PRD §6.8; SH §10.5). */
import { categorize, CATEGORIES_V1, CATEGORY_IDS, type CategoryId } from '@paisaroll/engine';

import type { LocalEntry } from '@/core/outbox';

/** ₹1–₹10,00,000 in paise (SH §10.5; offline-sync §5). */
export const MIN_ENTRY_PAISE = 100;
export const MAX_ENTRY_PAISE = 100_000_000;
export const NOTE_MAX = 40;
/** Digits accepted in the amount box: one more than ₹10,00,000 has, so "too large" can show. */
export const AMOUNT_MAX_DIGITS = 8;

/** Whole rupees typed into the box, as paise; null when empty. Non-digits are dropped. */
export function digitsToPaise(text: string): number | null {
  const digits = text.replace(/\D/g, '').slice(0, AMOUNT_MAX_DIGITS);
  return digits ? Number(digits) * 100 : null;
}

export type AmountError = 'required' | 'tooSmall' | 'tooLarge';

export function amountError(paise: number | null): AmountError | null {
  if (paise === null) return 'required';
  if (paise < MIN_ENTRY_PAISE) return 'tooSmall';
  if (paise > MAX_ENTRY_PAISE) return 'tooLarge';
  return null;
}

export function noteError(note: string): 'tooLong' | null {
  return note.length > NOTE_MAX ? 'tooLong' : null;
}

/** The dictionary's category for "What was it?" (categories §9), or null when no word matches. */
export function suggestCategory(note: string): CategoryId | null {
  const words = note
    .toLowerCase()
    .split(/\s+/)
    .map((w) => w.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, ''))
    .filter(Boolean);
  if (!words.length) return null;
  const found = categorize(words);
  return found === CATEGORIES_V1.fallback_category ? null : found;
}

/**
 * The spend category used most, ties in the contract order; null with no spends. P-Entry preselects
 * it, and a matched "What was it?" overrides it (components.md §12, PROPOSED).
 */
export function mostUsedCategory(entries: readonly LocalEntry[]): CategoryId | null {
  return entries.some((e) => e.type === 'expense' && e.category)
    ? topCategories(entries).top[0]!
    : null;
}

/**
 * The user's 5 most-used spend categories first, then the other 6 behind "More" (CL 61). Ties and
 * unused categories keep the contract's order.
 */
export function topCategories(entries: readonly LocalEntry[]): {
  top: CategoryId[];
  more: CategoryId[];
} {
  const uses = new Map<CategoryId, number>();
  for (const e of entries)
    if (e.type === 'expense' && e.category) uses.set(e.category, (uses.get(e.category) ?? 0) + 1);
  const ranked = [...CATEGORY_IDS].sort((a, b) => (uses.get(b) ?? 0) - (uses.get(a) ?? 0));
  return { top: ranked.slice(0, 5), more: ranked.slice(5) };
}
