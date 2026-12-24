/**
 * The money card on the phone (PRD §6.18 rule 11): the server's summary wins, and entries saved on
 * this phone since it was fetched are applied on top, so a spend saved offline updates ₹ a day at
 * once (PRD §6.19 AC2). Edits and deletes of older entries show once they sync and the summary is
 * fetched again.
 */
import { bucketOf, daysBetween, localDate, type LocalDate } from '@paisaroll/engine';

import type { components } from '@/core/api';

import type { LocalEntry } from '@/core/outbox';

export type TrackerSummary = components['schemas']['TrackerSummary'];

export interface LocalSummary {
  balancePaise: number;
  leftPaise: number;
  perDayPaise: number;
  /** Today included. */
  daysToSalary: number;
  spentPaise: number;
  incomePaise: number;
  /**
   * Lifestyle plan + Roll available − lifestyle spent, floored at ₹0; null without a quiz plan
   * (PRD §6.6 row 2, Proposed). Uses the default buckets until the user's category map is synced.
   */
  lifestyleLeftPaise: number | null;
  /** Lifestyle spend beyond the Roll (D5); 0 when none. */
  beyondRollPaise: number;
  /** The balance is ₹0 or less: show "Update your balance" (PRD §6.2; SH §10.7). */
  updateBalance: boolean;
}

/** Below this, a difference with the server's clock is taken for the request's own time. */
const CLOCK_MARGIN_MS = 2 * 60_000;

/**
 * The server's summary with its times on this phone's clock (offline-sync §9: device clocks can be
 * wrong). Entries carry the phone's save time, so against the server's `asOf` a phone that is fast
 * would count a synced spend twice, and one that is slow would leave a waiting spend out.
 * `askedAt` is the phone's time when it asked.
 */
export function onPhoneClock(summary: TrackerSummary, askedAt: number): TrackerSummary {
  const skew = askedAt - Date.parse(summary.asOf);
  const wrong = Math.abs(skew) > CLOCK_MARGIN_MS;
  if (!wrong) return summary;
  const moved = (at: string) => new Date(Date.parse(at) + skew).toISOString();
  return {
    ...summary,
    asOf: moved(summary.asOf),
    balanceUpdatedAt: moved(summary.balanceUpdatedAt),
  };
}

export function localSummary(
  summary: TrackerSummary,
  entries: readonly LocalEntry[],
  today: LocalDate,
): LocalSummary {
  const asOf = Date.parse(summary.asOf);
  const { start, end } = summary.cycle;
  let delta = 0;
  // An investment leaves the balance but not what's left until salary: the server knows how much of
  // the planned Investing it covers (PRD §6.18 rules 2 and 5; PROPOSED until it syncs).
  let invested = 0;
  let spent = summary.spentPaise;
  let income = summary.incomePaise;
  // The server's lifestyle room, before it was floored at ₹0.
  let lifestyle =
    summary.lifestyleLeftPaise === null
      ? null
      : summary.lifestyleLeftPaise - summary.beyondRollPaise;
  for (const e of entries) {
    // Rejected entries never reached the server's totals; older ones are already in them.
    if (e.syncState === 'rejected' || e.occurredAt <= asOf) continue;
    const inCycle = e.entryDate >= start && e.entryDate <= end;
    if (e.type === 'expense') {
      delta -= e.amountPaise;
      if (inCycle) spent += e.amountPaise;
      if (inCycle && lifestyle !== null && e.category && bucketOf(e.category) === 'lifestyle')
        lifestyle -= e.amountPaise;
    } else if (e.type === 'income') {
      delta += e.amountPaise;
      if (inCycle) income += e.amountPaise;
      // A refund gives its category's room back (categories §8.3, PROPOSED).
      if (
        inCycle &&
        lifestyle !== null &&
        e.incomeKind === 'refund' &&
        e.category &&
        bucketOf(e.category) === 'lifestyle'
      )
        lifestyle += e.amountPaise;
    } else if (e.type === 'investment') {
      invested += e.amountPaise;
    }
  }
  const left = summary.leftUntilSalaryPaise + delta;
  // Offline, this copy can be from a cycle that has ended: never divide by 0 or fewer days.
  const daysToSalary = Math.max(1, daysBetween(today, localDate(summary.cycle.nextSalaryDate)));
  return {
    balancePaise: summary.balancePaise + delta - invested,
    leftPaise: left,
    perDayPaise: left < 0 ? 0 : Math.floor(left / daysToSalary),
    daysToSalary,
    spentPaise: spent,
    incomePaise: income,
    lifestyleLeftPaise: lifestyle === null ? null : Math.max(lifestyle, 0),
    beyondRollPaise: lifestyle === null ? 0 : Math.max(-lifestyle, 0),
    updateBalance: summary.balancePaise + delta - invested <= 0,
  };
}
