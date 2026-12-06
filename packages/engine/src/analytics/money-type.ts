/**
 * Money type (SH §12.7): 15 types, each with a qualify rule and a strength; the selection steps pick
 * one. Re-based on PaisaRoll buckets (R5–R7, R11–R13). Strengths stay internal.
 */
import { BUCKET_IDS, bucketOf, type BucketRemaps, type CategoryId } from '../categories';
import { addDays, dayOfWeek, daysBetween, type LocalDate } from '../dates';
import { vsUsual } from '../insights';
import { paise, roundDivHalfUp, type Paise } from '../money';
import type { BucketHealthResult } from './buckets';
import { FIXED_BUCKETS, MONEY_TYPE_CONFIG as C } from './config';
import { samePoint, total, type CycleExpense, type CycleSpan, type PastCycle } from './cycle';

export const MONEY_TYPES = [
  { key: 'super_saver', group: 'saving' },
  { key: 'on_track_saver', group: 'saving' },
  { key: 'comeback_kid', group: 'saving' },
  { key: 'weekend_spender', group: 'when' },
  { key: 'payday_splurger', group: 'when' },
  { key: 'night_owl', group: 'when' },
  { key: 'early_spender', group: 'when' },
  { key: 'foodie', group: 'what' },
  { key: 'shopaholic', group: 'what' },
  { key: 'traveller', group: 'what' },
  { key: 'auto_pay_fan', group: 'what' },
  { key: 'little_by_little', group: 'how' },
  { key: 'big_ticket', group: 'how' },
  { key: 'steady_planner', group: 'how' },
  { key: 'balanced', group: 'fallback' },
] as const;

export type MoneyTypeKey = (typeof MONEY_TYPES)[number]['key'];
type Group = (typeof MONEY_TYPES)[number]['group'];

/** Step 5: on equal strength, Saving > How > When > What. */
const GROUP_ORDER: Record<Group, number> = { saving: 0, how: 1, when: 2, what: 3, fallback: 4 };
const groupOf = (k: MoneyTypeKey): Group => MONEY_TYPES.find((t) => t.key === k)!.group;
const indexOf = (k: MoneyTypeKey): number => MONEY_TYPES.findIndex((t) => t.key === k);

export interface MoneyTypeInput {
  cycle: CycleSpan;
  /** The last day with data: today, or the cycle's end once it has closed. */
  asOf: LocalDate;
  /** The day the user started tracking. */
  trackingSince: LocalDate;
  expenses: readonly CycleExpense[];
  remaps?: BucketRemaps;
  /** Planned saving (Emergency + Investing, R2), goal deposits this cycle and their dates. */
  saving: { planned: Paise | null; deposited: Paise; depositDates: readonly LocalDate[] };
  /** From bucketHealth; null without a quiz plan. */
  health: BucketHealthResult | null;
  /** Earlier full cycles, oldest first (Comeback Kid). */
  previous: readonly PastCycle[];
  /** The types of earlier closed cycles, oldest first (step 4). */
  previousTypes: readonly MoneyTypeKey[];
}

/** The facts behind the proof line: amounts in paise, shares in basis points, counts. */
export type MoneyTypeProof = Readonly<Record<string, number>>;

export type MoneyTypeResult =
  | { status: 'locked' }
  | {
      status: 'ready';
      type: MoneyTypeKey;
      /** Step 7: the next-best type from a different group, in small text. */
      also: MoneyTypeKey | null;
      proof: MoneyTypeProof;
      /** Cycles in a row with this type, counting this one ("3 months in a row"). */
      inARow: number;
      /** Mid-cycle: "so far this month", can change. */
      soFar: boolean;
    };

export interface MoneyTypeInternal {
  strengths: Partial<Record<MoneyTypeKey, number>>;
}

interface Found {
  key: MoneyTypeKey;
  strength: number;
  proof: MoneyTypeProof;
}

const bps = (part: number, whole: number) => roundDivHalfUp(part * 10_000, whole);

function qualifying(x: MoneyTypeInput, from: LocalDate, asOf: LocalDate, exps: CycleExpense[]) {
  const found: Found[] = [];
  const add = (key: MoneyTypeKey, ratio: number, proof: MoneyTypeProof) =>
    found.push({ key, strength: Math.min(ratio, C.strengthCap), proof });
  const bucket = (e: CycleExpense) => bucketOf(e.category, x.remaps);
  const spend = total(exps);
  const variable = exps.filter((e) => !FIXED_BUCKETS.includes(bucket(e)));
  const varSpend = total(variable);
  const fromStart = from === x.cycle.start;
  const days = daysBetween(from, asOf) + 1;

  // Saving
  const { planned, deposited, depositDates } = x.saving;
  if (planned !== null && planned > 0 && deposited * 10_000 >= planned * C.superSaverBps)
    add('super_saver', deposited / planned, { deposited, planned });

  const weeks = Math.floor(days / 7);
  const onTime = Array.from({ length: weeks }, (_, k) => addDays(from, 7 * k)).filter((ws) =>
    depositDates.some((d) => d >= ws && d <= addDays(ws, 6)),
  ).length;
  if (weeks > 0 && onTime === weeks) add('on_track_saver', 1, { weeks, onTime });

  const usual = vsUsual(
    paise(spend),
    x.previous.map((p) => paise(total(samePoint(p, x.cycle, asOf)))),
  );
  if (usual && -usual.changeBps >= C.comebackDropBps)
    add('comeback_kid', -usual.changeBps / C.comebackDropBps, { changeBps: usual.changeBps });

  // When
  const isWeekend = (d: LocalDate) => dayOfWeek(d) % 6 === 0;
  const allDays = Array.from({ length: days }, (_, i) => addDays(from, i));
  const nEnd = allDays.filter(isWeekend).length;
  const nDay = days - nEnd;
  const wkEnd = total(variable.filter((e) => isWeekend(e.on)));
  const wkDay = varSpend - wkEnd;
  if (wkDay > 0 && wkEnd * nDay * 10_000 >= C.weekendRatioBps * wkDay * nEnd)
    add('weekend_spender', (wkEnd * nDay * 10_000) / (wkDay * nEnd * C.weekendRatioBps), {
      ratioTenths: roundDivHalfUp(wkEnd * nDay * 10, wkDay * nEnd),
    });

  const life = exps.filter((e) => bucket(e) === 'lifestyle');
  const lifeSpend = total(life);
  const payday = total(life.filter((e) => daysBetween(x.cycle.start, e.on) < C.paydayDays));
  if (fromStart && lifeSpend > 0 && payday * 10_000 >= C.paydayShareBps * lifeSpend)
    add('payday_splurger', (payday * 10_000) / (lifeSpend * C.paydayShareBps), {
      shareBps: bps(payday, lifeSpend),
    });

  const timed = exps.filter((e) => e.hour !== undefined);
  const late = timed.filter((e) => e.hour! >= C.nightFromHour).length;
  if (timed.length >= C.minExpenses && late * 10_000 >= C.nightShareBps * timed.length)
    add('night_owl', (late * 10_000) / (timed.length * C.nightShareBps), {
      shareBps: bps(late, timed.length),
    });

  const first = total(variable.filter((e) => e.on <= addDays(x.cycle.start, C.earlyDays - 1)));
  const last = total(variable.filter((e) => e.on >= addDays(asOf, 1 - C.earlyDays)));
  if (fromStart && first > 0 && last * 10_000 <= C.earlyLastMaxBps * first)
    add('early_spender', (first * C.earlyLastMaxBps) / (last * 10_000), {
      first: paise(first),
      last: paise(last),
    });

  // What
  const share = (key: MoneyTypeKey, category: CategoryId, min: number) => {
    const a = total(exps.filter((e) => e.category === category));
    if (spend > 0 && a * 10_000 >= min * spend)
      add(key, (a * 10_000) / (spend * min), { amount: a, shareBps: bps(a, spend) });
  };
  share('foodie', 'food', C.foodieBps);
  share('shopaholic', 'shopping', C.shopaholicBps);
  share('traveller', 'travel', C.travellerBps);

  const subs = exps.filter((e) => e.subscription);
  const subSpend = total(subs);
  if (
    subs.length >= C.autoPayCount ||
    (spend > 0 && subSpend * 10_000 >= C.autoPayShareBps * spend)
  )
    add('auto_pay_fan', subs.length / C.autoPayCount, { count: subs.length, amount: subSpend });

  // How
  const small = exps.filter((e) => e.amount < C.smallUnder);
  if (small.length >= C.smallCount)
    add('little_by_little', small.length / C.smallCount, {
      count: small.length,
      amount: total(small),
    });

  const big = variable.reduce((m, e) => Math.max(m, e.amount), 0);
  if (varSpend > 0 && big * 10_000 >= C.bigTicketBps * varSpend)
    add('big_ticket', (big * 10_000) / (varSpend * C.bigTicketBps), {
      amount: big,
      shareBps: bps(big, varSpend),
    });

  if (x.health) {
    const planned = BUCKET_IDS.map((b) => x.health!.buckets[b]).filter((h) => h !== 'unavailable');
    const saved = x.health.saved;
    if (
      planned.length > 0 &&
      planned.every((h) => h === 'healthy') &&
      saved !== 'okay' &&
      saved !== 'low'
    )
      add('steady_planner', 1, {});
  }
  return found;
}

export function moneyType(x: MoneyTypeInput): {
  result: MoneyTypeResult;
  internal: MoneyTypeInternal;
} {
  const from = x.trackingSince > x.cycle.start ? x.trackingSince : x.cycle.start;
  const asOf = x.asOf < x.cycle.end ? x.asOf : x.cycle.end;
  const exps = x.expenses.filter((e) => e.on >= from && e.on <= asOf);
  // Step 1
  if (exps.length < C.minExpenses || daysBetween(from, asOf) + 1 < C.minDays)
    return { result: { status: 'locked' }, internal: { strengths: {} } };

  // Steps 2 and 5
  const found = qualifying(x, from, asOf, exps).sort(
    (a, b) =>
      b.strength - a.strength ||
      GROUP_ORDER[groupOf(a.key)] - GROUP_ORDER[groupOf(b.key)] ||
      indexOf(a.key) - indexOf(b.key),
  );
  const strengths = Object.fromEntries(found.map((f) => [f.key, f.strength]));
  const inARow = (k: MoneyTypeKey) => {
    let n = 1;
    for (let i = x.previousTypes.length - 1; i >= 0 && x.previousTypes[i] === k; i--) n++;
    return n;
  };

  // Step 6
  let win: Found = found[0] ?? { key: 'balanced', strength: 0, proof: {} };
  // Step 3
  const saving = found.find((f) => groupOf(f.key) === 'saving');
  if (saving && saving.strength * 10_000 >= win.strength * C.savingWithinBps) win = saving;
  // Step 4
  if (inARow(win.key) >= 3) {
    const second = found.find((f) => f !== win);
    if (second && second.strength * 10_000 >= win.strength * C.repeatSecondBps) win = second;
  }
  // Step 7
  const also = found.find((f) => f !== win && groupOf(f.key) !== groupOf(win.key))?.key ?? null;

  return {
    result: {
      status: 'ready',
      type: win.key,
      also,
      proof: win.proof,
      inARow: inARow(win.key),
      soFar: asOf < x.cycle.end,
    },
    internal: { strengths },
  };
}
