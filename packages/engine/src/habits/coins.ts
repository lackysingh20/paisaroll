/**
 * Coins (SH §13): earn rules, 200-a-day habit cap, 12-month FIFO expiry, balance from the ledger.
 * Coins have no cash value, can't be bought with money and are never linked to loans (CLAUDE.md
 * product rule 7). The balance is always computed from the ledger, never stored (SH §13.7).
 */
import { addDays, addMonths, monthKey, type LocalDate } from '../dates';

export interface CoinRule {
  coins: number;
  /** A habit reward: counts towards the daily cap (and Plus 2×, which is off in V1). */
  habit: boolean;
  /** Granted once per user. */
  once?: true;
  /** Granted once per ref (goal milestone, cycle, friend). */
  perRef?: true;
  /** Granted at most once a day. */
  perDay?: true;
  /** At most this many per calendar month. */
  perMonth?: number;
  /** A grant whose coins were all taken back no longer counts towards `perMonth`. */
  fullReversalFreesSlot?: true;
}

/**
 * V1 earn table: SH §13.3 without the credit-score check (Phase 2) and without Plus 2× (Plus off).
 * "Wants within 30%" becomes lifestyle_within_plan (master plan §2.3); its predicate awaits sign-off.
 * Refs: goal_milestone "goalId:25" (only the milestones `milestoneRewards` returns); goal_achieved
 * goal id; cycle rewards the cycle start; weekly_checkin the check-in week; referral the friend's
 * user id.
 */
export const COIN_RULES = {
  tracker_setup: { coins: 50, habit: false, once: true },
  first_goal: { coins: 25, habit: false, once: true },
  goal_milestone: { coins: 25, habit: false, perRef: true },
  goal_achieved: { coins: 250, habit: false, perRef: true, perMonth: 1 },
  streak_week: { coins: 20, habit: true },
  /**
   * The 8 a month count days whose coins stand: a day cleared under CL 70 frees its slot only when
   * all its coins were taken back (owner, 2026-12-10), so tapping, spending the coins and then
   * logging a spend frees nothing.
   */
  no_spend_day: { coins: 5, habit: true, perDay: true, perMonth: 8, fullReversalFreesSlot: true },
  lifestyle_within_plan: { coins: 50, habit: true, perRef: true },
  balance_fresh: { coins: 20, habit: true, perRef: true },
  /** PRD §9.6 rule 3, §9.9 (Proposed there); PROPOSED (engine-spec §12.4): a habit reward. */
  weekly_checkin: { coins: 10, habit: true, perRef: true },
  referral: { coins: 100, habit: false, perRef: true, perMonth: 5 },
} as const satisfies Record<string, CoinRule>;

export type CoinEarnReason = keyof typeof COIN_RULES;
export type CoinSpendReason = 'streak_freeze' | 'wrap_theme';

/** SH §13.4: at most 200 coins a day from habits. */
export const HABIT_DAILY_CAP = 200;
/** SH §13.1: coins expire 12 months after they are earned. */
export const COIN_EXPIRY_MONTHS = 12;

export type CoinEntry =
  | {
      id: string;
      type: 'earn';
      reason: CoinEarnReason;
      amount: number;
      on: LocalDate;
      expiresOn: LocalDate;
      ref?: string;
    }
  | { id: string; type: 'spend'; reason: CoinSpendReason; amount: number; on: LocalDate }
  | { id: string; type: 'expire'; reason: 'expiry'; amount: number; on: LocalDate; ref: string }
  | { id: string; type: 'reverse'; reason: 'reversal'; amount: number; on: LocalDate; ref: string };

export type CoinEarnEntry = Extract<CoinEntry, { type: 'earn' }>;

/** Append-only, in the order entries were made. Earn amounts are positive, the rest negative. */
export type CoinLedger = readonly CoinEntry[];

export function coinBalance(ledger: CoinLedger): number {
  return ledger.reduce((s, e) => s + e.amount, 0);
}

export interface CoinLot {
  id: string;
  remaining: number;
  expiresOn: LocalDate;
}

/**
 * What is left of each earn, oldest first. Spends take the oldest unexpired coins; expiry and
 * reversal take from their own lot only.
 */
export function coinLots(ledger: CoinLedger): CoinLot[] {
  const lots: CoinLot[] = [];
  const take = (want: number, on: LocalDate, own?: string): void => {
    for (const lot of lots) {
      if (want === 0) return;
      if (own === undefined ? lot.expiresOn <= on : lot.id !== own) continue;
      const t = Math.min(want, lot.remaining);
      lot.remaining -= t;
      want -= t;
    }
  };
  for (const e of ledger) {
    if (e.type === 'earn') lots.push({ id: e.id, remaining: e.amount, expiresOn: e.expiresOn });
    else take(-e.amount, e.on, e.type === 'spend' ? undefined : e.ref);
  }
  return lots;
}

function available(ledger: CoinLedger, on: LocalDate): number {
  return coinLots(ledger)
    .filter((l) => l.expiresOn > on)
    .reduce((s, l) => s + l.remaining, 0);
}

export type EarnLimit = 'once' | 'per_ref' | 'per_day' | 'per_month' | 'daily_cap';

/** Apply the earn rules: the coins to grant now (possibly fewer at the daily cap) and the entry. */
export function earn(
  ledger: CoinLedger,
  req: { reason: CoinEarnReason; on: LocalDate; id: string; ref?: string },
): { coins: number; entry: CoinEarnEntry | null; limit?: EarnLimit } {
  const rule: CoinRule = COIN_RULES[req.reason];
  if (rule.perRef && req.ref === undefined) throw new Error(`${req.reason} needs a ref`);
  const earns = ledger.filter((e) => e.type === 'earn');
  const same = earns.filter((e) => e.reason === req.reason);
  const none = (limit: EarnLimit) => ({ coins: 0, entry: null, limit });

  if (rule.once && same.length > 0) return none('once');
  if (rule.perRef && same.some((e) => e.ref === req.ref)) return none('per_ref');
  if (rule.perDay && same.some((e) => e.on === req.on)) return none('per_day');
  if (rule.perMonth !== undefined) {
    const takenBack = new Map<string, number>();
    for (const e of ledger)
      if (e.type === 'reverse') takenBack.set(e.ref, (takenBack.get(e.ref) ?? 0) - e.amount);
    const stands = (e: CoinEarnEntry) =>
      !rule.fullReversalFreesSlot || (takenBack.get(e.id) ?? 0) < e.amount;
    if (
      same.filter((e) => monthKey(e.on) === monthKey(req.on) && stands(e)).length >= rule.perMonth
    )
      return none('per_month');
  }

  let coins = rule.coins;
  if (rule.habit) {
    const today = earns
      .filter((e) => e.on === req.on && COIN_RULES[e.reason].habit)
      .reduce((s, e) => s + e.amount, 0);
    coins = Math.min(coins, Math.max(0, HABIT_DAILY_CAP - today));
    if (coins === 0) return none('daily_cap');
  }
  const entry: CoinEarnEntry = {
    id: req.id,
    type: 'earn',
    reason: req.reason,
    amount: coins,
    on: req.on,
    expiresOn: addMonths(req.on, COIN_EXPIRY_MONTHS),
    ...(req.ref === undefined ? {} : { ref: req.ref }),
  };
  return coins < rule.coins ? { coins, entry, limit: 'daily_cap' } : { coins, entry };
}

/** Spend coins on a PaisaRoll reward. Only unexpired coins count. */
export function spend(
  ledger: CoinLedger,
  req: { amount: number; on: LocalDate; id: string; reason: CoinSpendReason },
): { ok: true; entry: CoinEntry } | { ok: false; reason: 'insufficient_coins' } {
  if (!(Number.isSafeInteger(req.amount) && req.amount > 0))
    throw new RangeError(`coin amount must be a positive integer, got ${req.amount}`);
  if (req.amount > available(ledger, req.on)) return { ok: false, reason: 'insufficient_coins' };
  return {
    ok: true,
    entry: { id: req.id, type: 'spend', reason: req.reason, amount: -req.amount, on: req.on },
  };
}

/** The nightly expiry job: one entry for what is left of each lot whose expiry date has come. */
export function expireDue(
  ledger: CoinLedger,
  today: LocalDate,
  idFor: (lotId: string) => string,
): CoinEntry[] {
  return coinLots(ledger)
    .filter((l) => l.expiresOn <= today && l.remaining > 0)
    .map((l) => ({
      id: idFor(l.id),
      type: 'expire',
      reason: 'expiry',
      amount: -l.remaining,
      on: today,
      ref: l.id,
    }));
}

/** Coins expiring within `days` (for the 30-day push): the earliest date and the coins due then. */
export function expiringWithin(
  ledger: CoinLedger,
  today: LocalDate,
  days: number,
): { coins: number; on: LocalDate | null } {
  const until = addDays(today, days);
  const soon = coinLots(ledger).filter(
    (l) => l.remaining > 0 && l.expiresOn > today && l.expiresOn <= until,
  );
  if (soon.length === 0) return { coins: 0, on: null };
  const on = soon.reduce((m, l) => (l.expiresOn < m ? l.expiresOn : m), soon[0]!.expiresOn);
  return { coins: soon.filter((l) => l.expiresOn === on).reduce((s, l) => s + l.remaining, 0), on };
}

/**
 * Take back a reward (SH §13.4: goal deleted or target lowered within 30 days): only the coins of
 * that reward still unspent, so the balance never goes below zero (conflict log 34).
 */
export function reverse(
  ledger: CoinLedger,
  req: { earnId: string; on: LocalDate; id: string },
): { coins: number; entry: CoinEntry | null } {
  if (!ledger.some((x) => x.id === req.earnId && x.type === 'earn'))
    throw new Error(`no earn entry ${req.earnId}`);
  const coins = coinLots(ledger).find((l) => l.id === req.earnId)!.remaining;
  if (coins === 0) return { coins, entry: null };
  return {
    coins,
    entry: {
      id: req.id,
      type: 'reverse',
      reason: 'reversal',
      amount: -coins,
      on: req.on,
      ref: req.earnId,
    },
  };
}
