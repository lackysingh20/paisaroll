import { schema } from '@paisaroll/db';
import { eq } from 'drizzle-orm';
import type { DbOrTx } from '../../core/db';

const { notificationPrefs } = schema;

/** notifications.md §1.3 and the schema defaults. The 21:00 time is Proposed (SH §14.1). */
export const DEFAULT_PREFS = {
  daily: true,
  dailyTime: '21:00',
  bills: true,
  salaryDay: true,
  checkin: true,
  goalsLevels: true,
  coinsInvites: true,
};

export type Prefs = typeof DEFAULT_PREFS;

export async function prefsOf(db: DbOrTx, userId: string): Promise<Prefs> {
  const [row] = await db
    .select()
    .from(notificationPrefs)
    .where(eq(notificationPrefs.userId, userId))
    .limit(1);
  if (!row) return { ...DEFAULT_PREFS };
  return {
    daily: row.daily,
    // Postgres returns "21:00:00"; the contract's time is "21:00".
    dailyTime: row.dailyTime.slice(0, 5),
    bills: row.bills,
    salaryDay: row.salaryDay,
    checkin: row.checkin,
    goalsLevels: row.goalsLevels,
    coinsInvites: row.coinsInvites,
  };
}

export async function savePrefs(db: DbOrTx, userId: string, prefs: Prefs, at: Date) {
  await db
    .insert(notificationPrefs)
    .values({ userId, ...prefs, updatedAt: at })
    .onConflictDoUpdate({ target: notificationPrefs.userId, set: { ...prefs, updatedAt: at } });
  return prefsOf(db, userId);
}
