import type { listCoinHistory, listPendingCoins } from '@paisaroll/contracts';
import { schema } from '@paisaroll/db';
import { addDays, COIN_RULES, type LocalDate } from '@paisaroll/engine';
import { and, count, desc, eq, sql } from 'drizzle-orm';
import { istDate } from '../../core/clock';
import { z } from 'zod';
import type { DbOrTx, Tx } from '../../core/db';
import type { AppDeps } from '../../core/deps';
import { errors } from '../../core/errors';
import { REFERRAL_POLICY } from '../../core/policy';
import { streakNow } from '../streaks';
import { istToday } from '../tracker/dates';
import { coinBalanceBody, ledgerRows, toEngineLedger } from './ledger';
import { coinTasks } from './tasks';

const { coinLedger, referrals } = schema;
type PendingBody = z.infer<
  (typeof listPendingCoins)['responses'][200]['content']['application/json']['schema']
>;
type HistoryBody = z.infer<
  (typeof listCoinHistory)['responses'][200]['content']['application/json']['schema']
>;

/**
 * The contract's CoinBalance with live tasks (PRD §9.2). Closes any unclosed streak days first, so
 * the weekly coins they earn are in the balance; pass `streak` when the caller has just closed them.
 * The caller holds the user lock.
 */
export async function coinsNow(
  tx: Tx,
  deps: AppDeps,
  userId: string,
  streak?: Awaited<ReturnType<typeof streakNow>>,
) {
  const { current } = streak ?? (await streakNow(tx, deps, userId));
  const rows = await ledgerRows(tx, userId);
  const today = istToday(deps.clock);
  const tasks = coinTasks({ ledger: toEngineLedger(rows), today, streakCurrent: current });
  const pending = await pendingCoins(tx, userId);
  // Sent only when there is something pending: absent means none (the field is optional).
  return {
    ...coinBalanceBody(rows, today, tasks),
    ...(pending > 0 ? { pendingCoins: pending } : {}),
  };
}

/**
 * Coins earned but not yet credited (PRD §9.2 "+N pending"): 100 for each referral held for review
 * (PRD §9.8; A-07 decides). PROPOSED: only held referrals count. A friend still finishing setup has
 * earned nothing yet, and an approval past the monthly cap is never paid (RF-3).
 */
async function pendingCoins(db: DbOrTx, userId: string) {
  const [row] = await db
    .select({ n: count() })
    .from(referrals)
    .where(and(eq(referrals.referrerId, userId), eq(referrals.status, 'pending_review')));
  return (row?.n ?? 0) * COIN_RULES.referral.coins;
}

/**
 * GET /coins/pending: the referrals behind `pendingCoins`, one item each, newest first, with the
 * day each was held and when a decision is expected (`REFERRAL_POLICY`, PROPOSED). Never the
 * friend.
 */
export async function pendingCoinItems(
  db: DbOrTx,
  userId: string,
  today: LocalDate,
): Promise<PendingBody> {
  const rows = await db
    .select({ id: referrals.id, createdAt: referrals.createdAt })
    .from(referrals)
    .where(and(eq(referrals.referrerId, userId), eq(referrals.status, 'pending_review')))
    .orderBy(desc(referrals.createdAt), desc(referrals.id));
  return {
    items: rows.map((r) => {
      const heldOn = istDate(r.createdAt) as LocalDate;
      const due = addDays(heldOn, REFERRAL_POLICY.reviewDays);
      return {
        id: r.id,
        reason: 'referral' as const,
        coins: COIN_RULES.referral.coins,
        heldOn,
        expectedOn: due < today ? today : due,
      };
    }),
  };
}

/** Opaque history cursor: the last row shown. Postgres compares it at full precision. */
const HistoryCursor = z.object({ i: z.uuid() });

/** GET /coins/history (PRD §9.3; SH §13.7): every ledger row, newest first. */
export async function coinHistory(
  db: DbOrTx,
  userId: string,
  query: { cursor?: string | undefined; limit: number },
): Promise<HistoryBody> {
  let after: string | null = null;
  if (query.cursor !== undefined) {
    try {
      after = HistoryCursor.parse(
        JSON.parse(Buffer.from(query.cursor, 'base64url').toString('utf8')),
      ).i;
    } catch {
      throw errors.invalidRequest();
    }
  }
  const rows = await db
    .select()
    .from(coinLedger)
    .where(
      and(
        eq(coinLedger.userId, userId),
        after === null
          ? undefined
          : sql`(${coinLedger.createdAt}, ${coinLedger.id}) < (select c.created_at, c.id from coin_ledger c where c.id = ${after} and c.user_id = ${userId})`,
      ),
    )
    .orderBy(desc(coinLedger.createdAt), desc(coinLedger.id))
    .limit(query.limit + 1);
  const page = rows.slice(0, query.limit);
  const last = page.at(-1);
  return {
    entries: page.map((r) => ({
      id: r.id,
      type: r.type,
      reason: r.reason,
      coins: r.coins,
      on: r.on,
      expiresOn: r.expiresOn,
      detail: r.detail as HistoryBody['entries'][number]['detail'],
    })),
    nextCursor:
      rows.length > query.limit && last
        ? Buffer.from(JSON.stringify({ i: last.id })).toString('base64url')
        : null,
  };
}
