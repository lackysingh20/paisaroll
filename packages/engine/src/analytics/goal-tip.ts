/** Goal tip (SH §12.6, R8): cut 2 typical top-Lifestyle spends a week and save them instead. */
import { CATEGORY_IDS, bucketOf, type BucketRemaps, type CategoryId } from '../categories';
import { addDays, type LocalDate } from '../dates';
import { paise, type Paise } from '../money';
import { GOAL_TIP_CONFIG, INSIGHT_MIN_EXPENSES } from './config';

export interface GoalTip {
  category: CategoryId;
  /** PROPOSED: the median spend in that category this cycle. */
  typical: Paise;
  /** Added to monthly saving: 2 typical spends × 52 weeks ÷ 12, to the rupee, at most the cycle's spend. */
  perMonth: Paise;
  /** When the goal is met at today's monthly saving; null if nothing is saved monthly yet. */
  oldDate: LocalDate | null;
  newDate: LocalDate;
}

/**
 * R8 PROPOSED: the top Lifestyle-bucket category; shown only if the goal comes 2 weeks or more
 * sooner. Days to the goal = what is left × 30 ÷ monthly saving, rounded up.
 */
export function goalTip(x: {
  expenses: readonly { amount: Paise; category: CategoryId }[];
  remaps?: BucketRemaps;
  goal: { target: Paise; saved: Paise };
  monthlySaving: Paise;
  today: LocalDate;
}): GoalTip | null {
  const left = x.goal.target - x.goal.saved;
  if (x.expenses.length < INSIGHT_MIN_EXPENSES || left <= 0) return null;

  const life = x.expenses.filter((e) => bucketOf(e.category, x.remaps) === 'lifestyle');
  const spentOn = (c: CategoryId) => life.filter((e) => e.category === c);
  const sum = (c: CategoryId) => spentOn(c).reduce((s, e) => s + e.amount, 0);
  const top = CATEGORY_IDS.reduce<CategoryId | null>(
    (t, c) => (sum(c) > (t === null ? 0 : sum(t)) ? c : t),
    null,
  );
  if (top === null) return null;

  const amounts = spentOn(top)
    .map((e) => e.amount as number)
    .sort((a, b) => a - b);
  const mid = amounts.length >> 1;
  const typical =
    amounts.length % 2 ? amounts[mid]! : Math.floor((amounts[mid - 1]! + amounts[mid]!) / 2);
  const toRupee = (n: number) => Math.floor(n / 100) * 100;
  const perMonth = Math.min(
    toRupee((typical * GOAL_TIP_CONFIG.cutsPerWeek * 52) / 12),
    toRupee(sum(top)),
  );
  if (perMonth === 0) return null;

  const daysAt = (monthly: number) => Math.ceil((left * 30) / monthly);
  const newDays = daysAt(x.monthlySaving + perMonth);
  const oldDays = x.monthlySaving > 0 ? daysAt(x.monthlySaving) : null;
  if (oldDays !== null && oldDays - newDays < GOAL_TIP_CONFIG.minDaysEarlier) return null;
  return {
    category: top,
    typical: paise(typical),
    perMonth: paise(perMonth),
    oldDate: oldDays === null ? null : addDays(x.today, oldDays),
    newDate: addDays(x.today, newDays),
  };
}
