/**
 * The insight pool (prd-v1.md §8.11; engine-spec §13.2–13.3). Each candidate carries a strength:
 * how far past its own line it is (engine-spec §19 G9, PROPOSED): category jump ÷ 15%, no-spend days
 * ÷ last cycle's, biggest day ÷ the average spend day, days of work ÷ 1 day, vs usual ÷ 15%.
 * Saving news sorts first (PRD §8.11 rule 4), then strength.
 */
import type { Insight as InsightSchema, InsightKey } from '@paisaroll/contracts';
import {
  addDays,
  bucketOf,
  daysBetween,
  daysOfWork,
  roundDivHalfUp,
  vsUsual,
  type CategoryId,
  type CycleExpense,
  type LocalDate,
  type Paise,
} from '@paisaroll/engine';
import type { z } from 'zod';
import { INSIGHT_POLICY } from '../../core/policy';
import type { CycleFacts } from './facts';

type InsightBody = z.infer<typeof InsightSchema>;
type Key = z.infer<typeof InsightKey>;

export interface Candidate extends InsightBody {
  key: Key;
  strength: number;
  /** Saving news: shown ahead of the rest. */
  good: boolean;
}

/** PROPOSED: the order of the pools, used to break ties (the PRD's own listing order). */
const ORDER: readonly Key[] = [
  'days_of_work',
  'goal_share',
  'vs_usual',
  'merchant_group',
  'biggest_day',
  'category_jump',
  'no_spend_days',
  'subscriptions',
  'goal_tip',
  'days_to_salary',
  'streak_progress',
  'roll_left',
  'next_bill',
  'goal_progress',
  'emergency_progress',
];

/** Tile keys (engine-spec §13.3 rule 1); goal share is a Home insight only. */
const TILE_KEYS = new Set<Key>([
  'merchant_group',
  'biggest_day',
  'category_jump',
  'no_spend_days',
  'subscriptions',
  'days_of_work',
  'vs_usual',
]);

export function ranked(candidates: readonly Candidate[]): Candidate[] {
  return [...candidates].sort(
    (a, b) =>
      Number(b.good) - Number(a.good) ||
      b.strength - a.strength ||
      ORDER.indexOf(a.key) - ORDER.indexOf(b.key),
  );
}

export function body(c: Candidate): InsightBody {
  return { key: c.key, values: c.values, filter: c.filter };
}

const sum = (xs: readonly CycleExpense[]) => xs.reduce((s, e) => s + e.amount, 0);

function byCategory(xs: readonly CycleExpense[]) {
  const out = new Map<CategoryId, number>();
  for (const e of xs) out.set(e.category, (out.get(e.category) ?? 0) + e.amount);
  return out;
}

/** The top category by spend; the first in contract order on a tie. */
function topCategory(xs: readonly CycleExpense[]): [CategoryId, number] | null {
  let top: [CategoryId, number] | null = null;
  for (const [c, s] of byCategory(xs)) if (!top || s > top[1]) top = [c, s];
  return top;
}

export interface PoolExtras {
  salary: Paise | null;
  /** "No spend today" days standing in the cycle before; null in the first cycle. */
  noSpendLastCycle: number | null;
  /** The goal the goal share is read against: the oldest active custom goal. */
  goal: { name: string; targetPaise: number } | null;
}

/**
 * The main pool for a cycle as it stands (needs 10 spends: the caller checks). Merchant group and
 * subscriptions need merchant names, which entries don't store yet, so they are never candidates.
 * "Usual" compares the same number of days into each of the 3 earlier full cycles (PROPOSED: a
 * cycle half-way through is not compared with whole cycles).
 */
export function mainPool(f: CycleFacts, x: PoolExtras): Candidate[] {
  const out: Candidate[] = [];
  const spent = sum(f.expenses);
  const days = daysBetween(f.span.start, f.asOf) + 1;
  const usual =
    f.previous.length >= INSIGHT_POLICY.usualCycles
      ? f.previous
          .slice(-INSIGHT_POLICY.usualCycles)
          .map((p) => p.expenses.filter((e) => e.on <= addDays(p.start, days - 1)))
      : null;

  if (usual) {
    const vs = vsUsual(
      spent as Paise,
      usual.map((u) => sum(u) as Paise),
    );
    if (vs && vs.changeBps !== 0) {
      out.push({
        key: 'vs_usual',
        values: { changeBps: vs.changeBps },
        filter: null,
        strength: Math.abs(vs.changeBps) / INSIGHT_POLICY.categoryJumpBps,
        good: vs.changeBps < 0,
      });
    }
    let jump: Candidate | null = null;
    for (const [category, now] of byCategory(f.expenses)) {
      const before = usual.reduce((s, u) => s + (byCategory(u).get(category) ?? 0), 0);
      if (before === 0) continue;
      const changeBps = roundDivHalfUp((now * usual.length - before) * 10_000, before);
      if (changeBps < INSIGHT_POLICY.categoryJumpBps) continue;
      const strength = changeBps / INSIGHT_POLICY.categoryJumpBps;
      if (!jump || strength > jump.strength) {
        jump = {
          key: 'category_jump',
          values: { category, changeBps },
          filter: { category },
          strength,
          good: false,
        };
      }
    }
    if (jump) out.push(jump);
  }

  const spendDays = new Set(f.expenses.map((e) => e.on)).size;
  if (f.biggestDay && spendDays >= 2) {
    out.push({
      key: 'biggest_day',
      values: { date: f.biggestDay.date, spentPaise: f.biggestDay.spentPaise },
      filter: null,
      strength: (f.biggestDay.spentPaise * spendDays) / spent,
      good: false,
    });
  }

  const n = f.noSpendDays.length;
  if (n > 0) {
    out.push({
      key: 'no_spend_days',
      values: { n },
      filter: null,
      strength: x.noSpendLastCycle ? n / x.noSpendLastCycle : n,
      good: true,
    });
  }

  const top = topCategory(f.expenses);
  if (top && x.salary) {
    const work = daysOfWork(top[1] as Paise, x.salary);
    if (work && work.tenths > 0) {
      out.push({
        key: 'days_of_work',
        values: { category: top[0], tenths: work.tenths },
        filter: { category: top[0] },
        strength: work.tenths / 10,
        good: false,
      });
    }
  }
  return out;
}

/** The pool Home draws from once there are 10 spends: the tiles' pool and the goal share. */
export function homePool(f: CycleFacts, x: PoolExtras): Candidate[] {
  const out = mainPool(f, x);
  const life = f.expenses.filter((e) => bucketOf(e.category, f.remaps) === 'lifestyle');
  const top = topCategory(life);
  if (top && x.goal) {
    // engine-spec §13.2: whole percent, half-up (PROPOSED). The top Lifestyle category's spend
    // as a share of the goal (PROPOSED: SH names the formula, not which amount).
    const pct = roundDivHalfUp(top[1] * 100, x.goal.targetPaise);
    if (pct > 0) {
      out.push({
        key: 'goal_share',
        values: { category: top[0], pct, goal: x.goal.name },
        filter: { category: top[0] },
        strength: pct / 100,
        good: false,
      });
    }
  }
  return out;
}

/** Tiles: the top two, never one shown as a tile in the cycle before (SH §12.6). */
export function pickTiles(pool: readonly Candidate[], shownLastCycle: ReadonlySet<string>) {
  return ranked(pool.filter((c) => TILE_KEYS.has(c.key) && !shownLastCycle.has(c.key))).slice(0, 2);
}

/**
 * Home: one a day, never yesterday's; an insight shown in the last 7 days rests (cooldown) unless
 * nothing else is left (PROPOSED). Today's pick stays for the day.
 */
export function pickToday(
  pool: readonly Candidate[],
  shown: readonly { key: string; on: LocalDate }[],
  today: LocalDate,
): Candidate | null {
  const order = ranked(pool);
  const todays = shown.find((s) => s.on === today);
  if (todays) {
    const same = order.find((c) => c.key === todays.key);
    if (same) return same;
  }
  const yesterday = new Set(shown.filter((s) => s.on === addDays(today, -1)).map((s) => s.key));
  const resting = new Set(
    shown
      .filter((s) => s.on < today && s.on >= addDays(today, -INSIGHT_POLICY.cooldownDays))
      .map((s) => s.key),
  );
  const open = order.filter((c) => !yesterday.has(c.key));
  return open.find((c) => !resting.has(c.key)) ?? open[0] ?? null;
}
