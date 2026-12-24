import type { CoinBalance as CoinBalanceSchema } from '@paisaroll/contracts';
import { schema } from '@paisaroll/db';
import {
  addMonths,
  COIN_EXPIRY_MONTHS,
  COIN_RULES,
  coinLots,
  earn,
  expireDue,
  reverse,
  spend,
  type CoinEarnReason,
  type CoinEntry,
  type CoinSpendReason,
  type LocalDate,
} from '@paisaroll/engine';
import { and, asc, eq, lte, notExists, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { randomUUID } from 'node:crypto';
import type { z } from 'zod';
import type { DbOrTx, Tx } from '../../core/db';
import type { AppDeps } from '../../core/deps';
import { istToday } from '../tracker/dates';
import { eachUser } from '../tracker/each-user';
import { lockUser } from '../tracker/lock';

const { coinLedger, users } = schema;
export type LedgerRow = typeof coinLedger.$inferSelect;
type CoinBalanceBody = z.infer<typeof CoinBalanceSchema>;

/** The ledger in the order entries were made (SH §13.7); the balance is always computed from it. */
export async function ledgerRows(db: DbOrTx, userId: string): Promise<LedgerRow[]> {
  return db
    .select()
    .from(coinLedger)
    .where(eq(coinLedger.userId, userId))
    .orderBy(asc(coinLedger.createdAt), asc(coinLedger.id));
}

/**
 * Ledger rows in the engine's shape. Reasons the engine doesn't type (support adjustments) are
 * still earns, spends or reversals and count the same way in lots and balances.
 */
export function toEngineLedger(rows: readonly LedgerRow[]): CoinEntry[] {
  return rows.map(
    (r) =>
      ({
        id: r.id,
        type: r.type,
        reason: r.reason,
        amount: r.coins,
        on: r.on,
        ...(r.expiresOn ? { expiresOn: r.expiresOn } : {}),
        ...(r.ref ? { ref: r.ref } : r.reversesId ? { ref: r.reversesId } : {}),
      }) as CoinEntry,
  );
}

/** Coins that can be spent today: what is left of every lot not yet expired (SH §13.1). */
export function availableCoins(ledger: readonly CoinEntry[], today: LocalDate): number {
  return coinLots(ledger)
    .filter((l) => l.expiresOn > today)
    .reduce((s, l) => s + l.remaining, 0);
}

/**
 * The time for a new ledger row: after the user's last row, so `createdAt` order is the order the
 * rows were made even within one millisecond, and an earn always comes before what takes from it.
 * The caller holds the user lock.
 */
function nextStamp(rows: readonly LedgerRow[], now: Date): Date {
  const last = rows.at(-1)?.createdAt.getTime() ?? 0;
  return new Date(Math.max(now.getTime(), last + 1));
}

export interface AwardInput {
  reason: CoinEarnReason;
  on: LocalDate;
  /** goal, cycle or friend for per-ref rules (engine COIN_RULES). */
  ref?: string;
  /** Unique per user, reason and period (offline-sync §10), so replays can't double-award. */
  awardKey: string;
}

/**
 * Grants an earn rule through the engine (limits, the 200-a-day habit cap) and records it once.
 * Takes the user lock, so concurrent awards see each other. Returns the coins granted (0 if none).
 */
export async function award(
  tx: Tx,
  deps: Pick<AppDeps, 'clock'>,
  userId: string,
  input: AwardInput,
) {
  await lockUser(tx, userId);
  const rows = await ledgerRows(tx, userId);
  const ledger = toEngineLedger(rows).filter((e) => e.type !== 'earn' || e.reason in COIN_RULES);
  const id = randomUUID();
  const res = earn(ledger, {
    reason: input.reason,
    on: input.on,
    id,
    ...(input.ref === undefined ? {} : { ref: input.ref }),
  });
  if (!res.entry) return { coins: 0, id: null };
  const inserted = await tx
    .insert(coinLedger)
    .values({
      id,
      userId,
      type: 'earn',
      reason: input.reason,
      coins: res.coins,
      on: input.on,
      expiresOn: res.entry.expiresOn,
      ref: input.ref ?? null,
      awardKey: input.awardKey,
      createdAt: nextStamp(rows, deps.clock.now()),
    })
    .onConflictDoNothing()
    .returning({ id: coinLedger.id });
  return inserted.length ? { coins: res.coins, id } : { coins: 0, id: null };
}

/**
 * Takes back rewards under CL 34 (engine `reverse`), in order: only what is left of each one's own
 * lot, so the balance never goes below zero. `awardKey` makes each happen once. One read and one
 * write, however many there are.
 */
export async function reverseEarns(
  tx: Tx,
  deps: AppDeps,
  userId: string,
  inputs: readonly { earnId: string; on: LocalDate; detail: string | null; awardKey: string }[],
) {
  if (inputs.length === 0) return;
  await lockUser(tx, userId);
  const rows = await ledgerRows(tx, userId);
  const made = new Set(rows.map((r) => r.awardKey));
  const ledger = toEngineLedger(rows);
  const first = nextStamp(rows, deps.clock.now()).getTime();
  const reversals: (typeof coinLedger.$inferInsert)[] = [];
  for (const input of inputs) {
    if (made.has(input.awardKey)) continue;
    const id = randomUUID();
    const res = reverse(ledger, { earnId: input.earnId, on: input.on, id });
    if (!res.entry) continue;
    ledger.push(res.entry);
    reversals.push({
      id,
      userId,
      type: 'reverse',
      reason: 'reversal',
      coins: res.entry.amount,
      on: input.on,
      reversesId: input.earnId,
      detail: input.detail,
      awardKey: input.awardKey,
      createdAt: new Date(first + reversals.length),
    });
  }
  if (reversals.length > 0) await tx.insert(coinLedger).values(reversals).onConflictDoNothing();
}

/** The coin spend made with this Idempotency-Key, if any (api.md rule 8). */
export async function spendByKey(
  db: DbOrTx,
  userId: string,
  idempotencyKey: string,
): Promise<LedgerRow | null> {
  const [row] = await db
    .select()
    .from(coinLedger)
    .where(and(eq(coinLedger.userId, userId), eq(coinLedger.idempotencyKey, idempotencyKey)))
    .limit(1);
  return row ?? null;
}

/**
 * Spends coins on a PaisaRoll reward (engine `spend`: unexpired coins only, oldest lots first).
 * Returns the ledger row id, or null when there aren't enough coins. Coins are never bought or paid
 * out (product rule 7). Takes the user lock.
 */
export async function spendCoins(
  tx: Tx,
  deps: AppDeps,
  userId: string,
  input: { coins: number; reason: CoinSpendReason; on: LocalDate; idempotencyKey: string },
): Promise<string | null> {
  await lockUser(tx, userId);
  const rows = await ledgerRows(tx, userId);
  const id = randomUUID();
  const res = spend(toEngineLedger(rows), {
    amount: input.coins,
    on: input.on,
    id,
    reason: input.reason,
  });
  if (!res.ok) return null;
  await tx.insert(coinLedger).values({
    id,
    userId,
    type: 'spend',
    reason: input.reason,
    coins: res.entry.amount,
    on: input.on,
    actor: 'user',
    idempotencyKey: input.idempotencyKey,
    createdAt: nextStamp(rows, deps.clock.now()),
  });
  return id;
}

/** The staff adjustment made with this Idempotency-Key, for any member (security §8). */
export async function adjustmentByKey(
  db: DbOrTx,
  idempotencyKey: string,
): Promise<LedgerRow | null> {
  const [row] = await db
    .select()
    .from(coinLedger)
    .where(
      and(
        eq(coinLedger.idempotencyKey, idempotencyKey),
        eq(coinLedger.reason, 'support_adjustment'),
      ),
    )
    .limit(1);
  return row ?? null;
}

/**
 * A staff coin adjustment (PRD §13.6; WS-10 request R-5, owner 2026-12-15). A grant is an earn
 * that expires 12 months later like every earn, outside the 200-a-day habit cap. A removal takes
 * from the oldest unexpired coins first, as a spend does, and is refused (null) when it is more
 * than the member can spend, so the balance never goes below zero. Coins have no cash value
 * (product rule 7). Takes the user lock. Returns the ledger row id.
 */
export async function adjustCoins(
  tx: Tx,
  deps: Pick<AppDeps, 'clock'>,
  userId: string,
  input: { coins: number; on: LocalDate; actor: `staff:${string}`; idempotencyKey: string },
): Promise<string | null> {
  if (!Number.isSafeInteger(input.coins) || input.coins === 0)
    throw new RangeError(`coin adjustment must be a non-zero integer, got ${input.coins}`);
  await lockUser(tx, userId);
  const rows = await ledgerRows(tx, userId);
  if (input.coins < 0 && -input.coins > availableCoins(toEngineLedger(rows), input.on)) return null;
  const id = randomUUID();
  await tx.insert(coinLedger).values({
    id,
    userId,
    type: input.coins > 0 ? 'earn' : 'spend',
    reason: 'support_adjustment',
    coins: input.coins,
    on: input.on,
    expiresOn: input.coins > 0 ? addMonths(input.on, COIN_EXPIRY_MONTHS) : null,
    detail: 'support',
    actor: input.actor,
    idempotencyKey: input.idempotencyKey,
    createdAt: nextStamp(rows, deps.clock.now()),
  });
  return id;
}

/** The contract's CoinBalance. `tasks` are the live ways to earn (PRD §9.2). */
export function coinBalanceBody(
  rows: readonly LedgerRow[],
  today: LocalDate,
  tasks: CoinBalanceBody['tasks'],
): CoinBalanceBody {
  const ledger = toEngineLedger(rows);
  const live = coinLots(ledger).filter((l) => l.remaining > 0 && l.expiresOn > today);
  const first = live.reduce<string | null>(
    (m, l) => (m === null || l.expiresOn < m ? l.expiresOn : m),
    null,
  );
  return {
    balance: Math.max(0, availableCoins(ledger, today)),
    nextExpiry:
      first === null
        ? null
        : {
            coins: live.filter((l) => l.expiresOn === first).reduce((s, l) => s + l.remaining, 0),
            on: first,
          },
    tasks,
  };
}

/**
 * Job `coin-expiry` (02:00 IST; SH §13.1): an `expire` row for what is left of each lot whose expiry
 * date has come (engine `expireDue`), for users not waiting for deletion. Idempotent: the award key
 * is the lot, and a lot already expired has nothing left.
 */
export async function expireCoins(deps: Pick<AppDeps, 'db' | 'clock' | 'logger'>, atOnce = 1) {
  const today = istToday(deps.clock);
  // Without the lots expired on an earlier night: else, after a year, this is everybody every night.
  const expiry = alias(coinLedger, 'expiry');
  const alreadyExpired = deps.db
    .select({ id: expiry.id })
    .from(expiry)
    .where(
      and(
        eq(expiry.userId, coinLedger.userId),
        eq(expiry.awardKey, sql`'expiry:' || ${coinLedger.id}`),
      ),
    );
  const owners = await deps.db
    .selectDistinct({ userId: coinLedger.userId })
    .from(coinLedger)
    .innerJoin(users, eq(users.id, coinLedger.userId))
    .where(
      and(
        eq(coinLedger.type, 'earn'),
        lte(coinLedger.expiresOn, today),
        eq(users.status, 'active'),
        notExists(alreadyExpired),
      ),
    )
    .orderBy(asc(coinLedger.userId));
  let expired = 0;
  const failed = await eachUser(
    deps,
    'coin-expiry',
    owners.map((o) => o.userId),
    async (tx, userId) => {
      const rows = await ledgerRows(tx, userId);
      const due = expireDue(toEngineLedger(rows), today, () => randomUUID());
      let stamp = nextStamp(rows, deps.clock.now());
      let n = 0;
      for (const e of due) {
        if (e.type !== 'expire') continue;
        const inserted = await tx
          .insert(coinLedger)
          .values({
            id: e.id,
            userId,
            type: 'expire',
            reason: 'expiry',
            coins: e.amount,
            on: today,
            ref: e.ref,
            awardKey: `expiry:${e.ref}`,
            createdAt: stamp,
          })
          .onConflictDoNothing()
          .returning({ id: coinLedger.id });
        n += inserted.length;
        stamp = new Date(stamp.getTime() + 1);
      }
      return n;
    },
    (n) => {
      expired += n;
    },
    atOnce,
  );
  return { users: owners.length, expired, ...failed };
}

/** Coins left in lots that expire on `day` (for N17). */
export function coinsExpiringOn(rows: readonly LedgerRow[], day: LocalDate) {
  return coinLots(toEngineLedger(rows))
    .filter((l) => l.expiresOn === day)
    .reduce((s, l) => s + l.remaining, 0);
}
