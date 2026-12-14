import { schema } from '@paisaroll/db';
import { buyFreeze } from '@paisaroll/engine';
import { and, eq, isNull } from 'drizzle-orm';
import type { AppDeps } from '../../core/deps';
import {
  availableCoins,
  coinErrors,
  coinsNow,
  ledgerRows,
  spendByKey,
  spendCoins,
  toEngineLedger,
} from '../coins';
import { istToday } from '../tracker/dates';
import { lockUser } from '../tracker/lock';
import { streakNow } from './service';

const { streakFreezes } = schema;

/**
 * POST /streak/freezes (D6; PRD §9.5 rule 3): 50 coins, at most 2 held, coins only. A retry with
 * the same Idempotency-Key returns the state after the first purchase (api.md rule 8).
 */
export async function buyStreakFreeze(deps: AppDeps, userId: string, idempotencyKey: string) {
  return deps.db.transaction(async (tx) => {
    await lockUser(tx, userId);
    const prior = await spendByKey(tx, userId, idempotencyKey);
    if (prior && prior.reason !== 'streak_freeze') throw coinErrors.idempotencyKeyReused();
    if (!prior) {
      // Close any unclosed days first: a freeze they use is no longer held.
      const streak = await streakNow(tx, deps, userId);
      const held = await tx
        .select({ id: streakFreezes.id })
        .from(streakFreezes)
        .where(and(eq(streakFreezes.userId, userId), isNull(streakFreezes.usedForDay)));
      const today = istToday(deps.clock);
      const coins = availableCoins(toEngineLedger(await ledgerRows(tx, userId)), today);
      const res = buyFreeze(
        { current: streak.current, best: streak.best, freezesHeld: held.length },
        coins,
      );
      if (!res.ok) {
        throw res.reason === 'max_held'
          ? coinErrors.maxFreezesHeld()
          : coinErrors.insufficientCoins();
      }
      const spent = await spendCoins(tx, deps, userId, {
        coins: res.coins,
        reason: 'streak_freeze',
        on: today,
        idempotencyKey,
      });
      if (spent === null) throw coinErrors.insufficientCoins();
      await tx
        .insert(streakFreezes)
        .values({ userId, coinEntryId: spent, purchasedAt: deps.clock.now() });
    }
    return { streak: await streakNow(tx, deps, userId), coins: await coinsNow(tx, deps, userId) };
  });
}
