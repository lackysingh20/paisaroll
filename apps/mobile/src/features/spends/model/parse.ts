/** "Type it like a message" (PRD §6.9): the engine's rules parser, dated and checked for saving. */
import {
  addDays,
  CATEGORIES_V1,
  parseEntries,
  type CategoryId,
  type LocalDate,
  type SalaryDay,
} from '@paisaroll/engine';

import { allowedEntryDates } from './dates';

/** PROPOSED (PRD §6.9 "Limits"; WS8 brief "Ask, don't guess"): at most 10 items per message. */
export const MAX_ITEMS_PER_MESSAGE = 10;

export interface DraftItem {
  label: string;
  amountPaise: number;
  category: CategoryId;
  entryDate: LocalDate;
  /** The date is in the current cycle, or the one that just closed (CL 63). */
  dateOk: boolean;
  /** No word matched, so it's Other: the row asks the user to check (categories §9.1). */
  checkCategory: boolean;
}

export interface ParsedMessage {
  items: DraftItem[];
  /** Parts with no usable amount, as typed. */
  unparsed: string[];
  /** More than the limit were found; only the first ones are kept. */
  overLimit: boolean;
}

export function parseMessage(
  text: string,
  ctx: { today: LocalDate; salaryDay: SalaryDay },
): ParsedMessage {
  const { items, unparsed } = parseEntries(text);
  const allowed = new Set(allowedEntryDates(ctx.today, ctx.salaryDay));
  return {
    items: items.slice(0, MAX_ITEMS_PER_MESSAGE).map((item) => {
      const entryDate = addDays(ctx.today, item.dayOffset);
      return {
        label: item.label,
        amountPaise: item.amount,
        category: item.category,
        entryDate,
        dateOk: allowed.has(entryDate),
        checkCategory: item.category === CATEGORIES_V1.fallback_category,
      };
    }),
    unparsed,
    overLimit: items.length > MAX_ITEMS_PER_MESSAGE,
  };
}
