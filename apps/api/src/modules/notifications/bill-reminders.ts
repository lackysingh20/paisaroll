import { schema } from '@paisaroll/db';
import { addDays, type LocalDate } from '@paisaroll/engine';
import { asc, eq } from 'drizzle-orm';
import type { AppDeps } from '../../core/deps';
import { billsDueOn } from '../bills';
import { istToday } from '../tracker';
import { planEach } from './producers';
import { scheduleNotification } from './store';

const { bills, users } = schema;

/** N07 is sent 2 days before the due date (notifications §2.2; SH §11.4). */
const AHEAD_DAYS = 2;

/**
 * Job `bill-reminders` (10:00 IST, notifications §2.2): N08 for each unpaid bill due today and N07
 * for each due in 2 days, for users not waiting for deletion. The dispatcher fills the name and
 * date when it sends, and drops one whose bill was paid, skipped or deleted by then (G5).
 * Idempotent: the dedupe key is the kind, the bill and the due date.
 */
export async function scheduleBillReminders(
  deps: Pick<AppDeps, 'db' | 'clock' | 'logger'>,
  atOnce = 1,
) {
  const today = istToday(deps.clock);
  const ahead = addDays(today, AHEAD_DAYS);
  const now = deps.clock.now();
  const owners = await deps.db
    .selectDistinct({ userId: bills.userId })
    .from(bills)
    .innerJoin(users, eq(users.id, bills.userId))
    .where(eq(users.status, 'active'))
    .orderBy(asc(bills.userId));
  return planEach(
    deps,
    'bill-reminders',
    owners.map((o) => o.userId),
    async (tx, userId) => {
      let scheduled = 0;
      const plan = async (kind: 'N07' | 'N08', day: LocalDate) => {
        for (const b of await billsDueOn(tx, userId, day)) {
          const row = await scheduleNotification(tx, {
            userId,
            kind,
            dedupeKey: `${kind}:${b.id}:${day}`,
            scheduledFor: now,
            at: now,
          });
          if (row) scheduled += 1;
        }
      };
      await plan('N08', today);
      await plan('N07', ahead);
      return scheduled;
    },
    atOnce,
  );
}
