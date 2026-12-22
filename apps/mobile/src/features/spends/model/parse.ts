/** "Type it like a message" (PRD §6.9): the engine's rules parser, dated and checked for saving. */
import {
  addDays,
  CATEGORIES_V1,
  parseEntries,
  type CategoryId,
  type LocalDate,
  type ParsedItem,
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

/** A part with no usable amount: everything but the amount, which the user fills in (VO2). */
export interface MissingItem extends Omit<DraftItem, 'amountPaise'> {
  /** As typed. */
  part: string;
}

export interface ParsedMessage {
  items: DraftItem[];
  missing: MissingItem[];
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
  const draft = (item: ParsedItem) => {
    const entryDate = addDays(ctx.today, item.dayOffset);
    return {
      label: item.label,
      category: item.category,
      entryDate,
      dateOk: allowed.has(entryDate),
      checkCategory: item.category === CATEGORIES_V1.fallback_category,
    };
  };
  const kept = items.slice(0, MAX_ITEMS_PER_MESSAGE);
  return {
    items: kept.map((item) => ({ ...draft(item), amountPaise: item.amount })),
    missing: readWithoutAmount(text, unparsed)
      .slice(0, MAX_ITEMS_PER_MESSAGE - kept.length)
      .map(({ part, item }) => ({ ...draft(item), part })),
    unparsed,
    overLimit: items.length + unparsed.length > MAX_ITEMS_PER_MESSAGE,
  };
}

/**
 * The engine's reading of each part it couldn't use, for its words, category and day. The part is
 * read again where it stands, because a day word carries on to later parts, with any unusable
 * number swapped for a stand-in amount that is thrown away.
 */
function readWithoutAmount(text: string, unparsed: readonly string[]) {
  let from = 0;
  return unparsed.flatMap((part) => {
    const at = text.indexOf(part, from);
    from = at + part.length;
    const words = part.replace(/[\d.,]*\d[\d.,]*k?/gi, ' ');
    const item = parseEntries(`${text.slice(0, at)} ${words} 1`).items.at(-1);
    return item ? [{ part, item }] : [];
  });
}
