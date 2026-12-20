import { istDate } from '../../core/clock';
import type { Tx } from '../../core/db';
import type { AppDeps } from '../../core/deps';
import type { Logger } from '../../core/logger';
import { sendSms, SmsNotConfiguredError } from '../../core/sms';
import { pendingDeletion } from '../privacy';
import { inQuietHours, quietHoursEnd, shortDate } from './rules';
import {
  lockRecipient,
  markNotSent,
  markSent,
  scheduleNotification,
  type NotificationRow,
} from './store';

/** N05's dedupe key (WS-6 N05 row): one notice per deletion request. */
export function deletionNoticeKey(scheduledFor: Date) {
  return `N05:${scheduledFor.toISOString()}`;
}

type SmsDeps = Pick<AppDeps, 'phoneCipher' | 'smsSender'> & { logger: Logger };

export type Delivery =
  { status: 'sent' } | { status: 'skipped' } | { status: 'failed'; error: unknown };

/**
 * Sends a due N05 row, if its deletion is still the one waiting (a deletion cancelled, or asked
 * again, overnight skips it), and while the SMS template isn't configured (inert, skipped).
 * `{date}` is the erasure day (retention.md §7.5), copy-style §8.
 */
export async function deliverDeletionNotice(
  tx: Tx,
  deps: SmsDeps,
  row: NotificationRow,
  now: Date,
): Promise<Delivery> {
  const pending = await pendingDeletion(tx, row.userId);
  if (!pending || deletionNoticeKey(pending.scheduledFor) !== row.dedupeKey) {
    await markNotSent(tx, row.id, 'skipped', 'not_relevant');
    return { status: 'skipped' };
  }
  try {
    await sendSms(
      { db: tx, phoneCipher: deps.phoneCipher, smsSender: deps.smsSender },
      {
        userId: row.userId,
        template: 'deletion_notice',
        vars: { date: shortDate(istDate(pending.scheduledFor), istDate(now)) },
      },
    );
  } catch (error) {
    if (error instanceof SmsNotConfiguredError) {
      // Inert until the DLT template id is set (Q3 option a): skipped, not a provider failure.
      await markNotSent(tx, row.id, 'skipped', 'sms_not_configured');
      deps.logger.warn(
        { code: 'notification_sms_inert', user_id: row.userId, notification_id: 'N05' },
        'SMS template not configured; notice not sent',
      );
      return { status: 'skipped' };
    }
    await markNotSent(tx, row.id, 'failed', 'provider_error');
    return { status: 'failed', error };
  }
  await markSent(tx, row.id, now);
  deps.logger.info(
    {
      code: 'notification_sent',
      user_id: row.userId,
      notification_id: 'N05',
      class: 't',
      channel: 'sms',
      variant: null,
      deferred: row.scheduledFor.getTime() > row.createdAt.getTime(),
    },
    'notification sent',
  );
  return { status: 'sent' };
}

/**
 * N05, the deletion notice (notifications §2.1), as agreed with WS2: WS2's deletion start calls it
 * after commit (`deps.deletionNotice`). Outside quiet hours it goes at once through WS2's
 * `sendSms`; in quiet hours it is due at the next 8 am and the dispatcher sends it then. A failed
 * send stays recorded as failed and is thrown, so the caller logs it.
 */
export async function sendDeletionNotice(
  deps: Pick<AppDeps, 'db' | 'clock'> & SmsDeps,
  userId: string,
  { scheduledFor }: { scheduledFor: Date },
) {
  const now = deps.clock.now();
  const quiet = inQuietHours(now);
  const delivery = await deps.db.transaction(async (tx) => {
    await lockRecipient(tx, userId);
    const row = await scheduleNotification(tx, {
      userId,
      kind: 'N05',
      dedupeKey: deletionNoticeKey(scheduledFor),
      scheduledFor: quiet ? quietHoursEnd(now) : now,
      at: now,
    });
    if (!row || quiet) return null;
    return deliverDeletionNotice(tx, deps, row, now);
  });
  if (delivery?.status === 'failed') throw delivery.error;
}
