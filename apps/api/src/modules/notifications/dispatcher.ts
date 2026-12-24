import type { LocalDate } from '@paisaroll/engine';
import { istDate, type Clock } from '../../core/clock';
import type { Db, Tx } from '../../core/db';
import type { PhoneCipher } from '../../core/crypto';
import { errorFields, type Logger } from '../../core/logger';
import type { SmsSender } from '../../core/sms';
import { PUSH_COPY, defOf, isKind, type Kind } from './catalogue';
import { logUserFailed } from '../tracker';
import { deliverDeletionNotice } from './deletion-notice';
import type { PushMessage, PushSender } from './push';
import { removeDeadToken } from './receipts';
import { fill, paramsFor } from './params';
import { scheduleFriendJoinedPushes } from './producers';
import { decide, deferralsOf, hasRupeeAmount, variantAfter, variantFor } from './rules';
import {
  defer,
  dueRows,
  dueUserIds,
  lastVariant,
  lockRecipient,
  markNotSent,
  markSent,
  postpone,
  setKind,
  recipientOf,
  revokedSessionDevice,
  sentBefore,
  type NotificationRow,
  type PushTarget,
} from './store';

export interface DispatchDeps {
  db: Db;
  clock: Clock;
  logger: Logger;
  phoneCipher: PhoneCipher;
  smsSender: SmsSender;
  push: PushSender;
}

export interface DispatchSummary {
  sent: number;
  skipped: number;
  /** Held over quiet hours. */
  waiting: number;
  deferred: number;
  failed: number;
  /** Failures of the push or SMS service itself (the job exits 1 on these). */
  providerErrors: number;
  /** Users whose messages couldn't be planned or saved; left out when there are none. */
  usersFailed?: number;
}

interface Outgoing {
  row: NotificationRow;
  message: PushMessage;
  variant: string;
}

/**
 * The `notifications-dispatch` job's body (notifications §4.1): every due message, one user at a
 * time under the user's send lock, through the rules in `rules.ts`. A message is sent at most once:
 * it leaves `scheduled` in the same transaction, so a second run finds nothing to do. Provider
 * failures are recorded as failed, not retried.
 */
export async function dispatchDue(deps: DispatchDeps): Promise<DispatchSummary> {
  const now = deps.clock.now();
  const summary = noneYet();
  // N18 has no job of its own: friends who just joined are planned here, then sent below.
  let usersFailed = (await scheduleFriendJoinedPushes(deps)).failed ?? 0;
  for (const userId of await dueUserIds(deps.db, now)) {
    // Not `eachUser`: its lock would hold up the user's sync while the push service answers.
    try {
      const own = noneYet();
      await deps.db.transaction((tx) => dispatchUser(tx, deps, userId, now, own));
      for (const k of Object.keys(own) as (keyof typeof own)[]) summary[k] += own[k];
    } catch (err) {
      usersFailed += 1;
      logUserFailed(deps.logger, 'notifications-dispatch', userId, err);
    }
  }
  return usersFailed ? { ...summary, usersFailed } : summary;
}

const noneYet = () => ({
  sent: 0,
  skipped: 0,
  waiting: 0,
  deferred: 0,
  failed: 0,
  providerErrors: 0,
});

async function dispatchUser(
  tx: Tx,
  deps: DispatchDeps,
  userId: string,
  now: Date,
  summary: DispatchSummary,
) {
  await lockRecipient(tx, userId);
  const rows = await dueRows(tx, userId, now);
  const ready: (NotificationRow & { kind: Kind })[] = [];
  for (const row of rows) {
    const reason = !isKind(row.kind)
      ? 'unknown_kind'
      : defOf(row.kind).channel === 'push' && !PUSH_COPY[row.kind]
        ? 'no_copy'
        : null;
    if (reason) {
      await markNotSent(tx, row.id, 'failed', reason);
      summary.failed += 1;
    } else {
      ready.push(row as NotificationRow & { kind: Kind });
    }
  }
  if (ready.length === 0) return;

  const { recipient, device } = await recipientOf(tx, userId, now);
  const byId = new Map(ready.map((r) => [r.id, r]));
  const decisions = decide(
    now,
    recipient,
    ready.map((r) => ({
      id: r.id,
      kind: r.kind,
      scheduledFor: r.scheduledFor,
      deferrals: deferralsOf(r.dedupeKey),
    })),
  );

  const outgoing: Outgoing[] = [];
  const pickedThisRun = new Map<Kind, number>();
  for (const d of decisions) {
    const row = byId.get(d.id)!;
    if (d.action === 'skip') {
      await markNotSent(tx, row.id, 'skipped', d.reason);
      summary.skipped += 1;
    } else if (d.action === 'wait') {
      await postpone(tx, row.id, d.until);
      summary.waiting += 1;
    } else if (d.action === 'defer') {
      await defer(tx, row, d.until, now);
      summary.deferred += 1;
    } else if (row.kind === 'N05') {
      const delivery = await deliverDeletionNotice(tx, deps, row, now);
      if (delivery.status === 'sent') summary.sent += 1;
      else if (delivery.status === 'skipped') summary.skipped += 1;
      else {
        summary.failed += 1;
        summary.providerErrors += 1;
        logProviderError(deps.logger, 'sms', delivery.error);
      }
    } else if (defOf(row.kind).to === 'revoked_device') {
      // N03: its own push, to the old device rather than the active one.
      const target = await revokedSessionDevice(tx, userId, row.dedupeKey.split(/[:#]/)[1]);
      if (!target) {
        await markNotSent(tx, row.id, 'skipped', 'no_device');
        summary.skipped += 1;
        continue;
      }
      const built = buildPush(
        row,
        target,
        {
          sent: await sentBefore(tx, userId, row.kind),
          last: await lastVariant(tx, userId, row.kind),
        },
        {},
      );
      if (built && built !== 'missing_param') {
        await sendPushes(tx, deps, [built], target, now, summary);
      } else {
        await markNotSent(
          tx,
          row.id,
          'failed',
          built === null ? 'amount_in_text' : 'missing_param',
        );
        summary.failed += 1;
      }
    } else {
      const found = await paramsFor(tx, row, now, istDate(now) as LocalDate);
      if (found === null) {
        await markNotSent(tx, row.id, 'skipped', 'not_relevant');
        summary.skipped += 1;
        continue;
      }
      // The salary-day push is N09 or N10 as things stand at send time; the row follows.
      const { kind: sendAs, ...params } = found;
      const toSend = sendAs && isKind(sendAs) ? { ...row, kind: sendAs } : row;
      if (toSend.kind !== row.kind) await setKind(tx, row.id, toSend.kind);
      const picked = pickedThisRun.get(toSend.kind) ?? 0;
      pickedThisRun.set(toSend.kind, picked + 1);
      const built = buildPush(
        toSend,
        device!,
        {
          sent: (await sentBefore(tx, userId, toSend.kind)) + picked,
          // A second of the kind in this run follows the count, as the first isn't recorded yet.
          last: picked === 0 ? await lastVariant(tx, userId, toSend.kind) : null,
        },
        params,
      );
      if (built === 'missing_param') {
        await markNotSent(tx, row.id, 'failed', 'missing_param');
        summary.failed += 1;
      } else if (built) outgoing.push(built);
      else {
        await markNotSent(tx, row.id, 'failed', 'amount_in_text');
        summary.failed += 1;
        deps.logger.error(
          { code: 'notification_amount_in_text', notification_id: toSend.kind },
          'push text with a rupee amount refused',
        );
      }
    }
  }
  if (outgoing.length > 0) await sendPushes(tx, deps, outgoing, device!, now, summary);
}

/** The next copy variant (G6), refused if it carries a rupee amount (G1, G2). */
function buildPush(
  row: NotificationRow & { kind: Kind },
  device: PushTarget,
  turn: { sent: number; last: string | null },
  params: Record<string, string>,
) {
  const base = PUSH_COPY[row.kind]!;
  const alternate = params.copy === undefined ? undefined : base.alternates?.[params.copy];
  const copy = alternate ?? base;
  // After the variant last sent (G4); by count where none was recorded.
  const start =
    variantAfter(turn.last, alternate ? params.copy : undefined, copy.variants.length) ??
    variantFor(turn.sent, copy.variants.length);
  // The variant in turn, or the next one whose placeholders can all be filled.
  let index = start;
  let body: string | null = null;
  for (let i = 0; i < copy.variants.length && body === null; i += 1) {
    index = (start + i) % copy.variants.length;
    body = fill(copy.variants[index]!, params);
  }
  const title = copy.title === undefined ? undefined : fill(copy.title, params);
  const url = fill(copy.deepLink, params);
  if (body === null || title === null || url === null) return 'missing_param' as const;
  // G2: checked after filling, so a bill name the user typed with an amount is refused too.
  if (hasRupeeAmount(body) || (title !== undefined && hasRupeeAmount(title))) {
    return null;
  }
  const variant = alternate ? `${params.copy}_v${index + 1}` : `v${index + 1}`;
  return {
    row,
    variant,
    message: {
      to: device.token,
      ...(title !== undefined ? { title } : {}),
      body,
      data: { url, kind: row.kind, variant },
    },
  };
}

async function sendPushes(
  tx: Tx,
  deps: DispatchDeps,
  outgoing: Outgoing[],
  device: PushTarget,
  now: Date,
  summary: DispatchSummary,
) {
  let tickets;
  try {
    tickets = await deps.push.send(outgoing.map((o) => o.message));
  } catch (err) {
    for (const o of outgoing) await markNotSent(tx, o.row.id, 'failed', 'provider_error');
    summary.failed += outgoing.length;
    summary.providerErrors += 1;
    logProviderError(deps.logger, 'push', err);
    return;
  }
  for (const [i, o] of outgoing.entries()) {
    const ticket = tickets[i]!;
    if (ticket.status === 'ok') {
      await markSent(tx, o.row.id, now, o.variant);
      summary.sent += 1;
      deps.logger.info(
        {
          code: 'notification_sent',
          user_id: o.row.userId,
          notification_id: o.row.kind,
          class: defOf(o.row.kind as Kind).class.toLowerCase(),
          channel: 'push',
          variant: o.variant,
          deferred: deferralsOf(o.row.dedupeKey) > 0 || o.row.scheduledFor > o.row.createdAt,
        },
        'notification sent',
      );
    } else if (ticket.error === 'DeviceNotRegistered') {
      await markNotSent(tx, o.row.id, 'failed', 'device_not_registered');
      summary.failed += 1;
      await removeDeadToken(tx, device);
    } else {
      await markNotSent(tx, o.row.id, 'failed', 'provider_error');
      summary.failed += 1;
      summary.providerErrors += 1;
      deps.logger.error(
        { code: 'push_ticket_error', notification_id: o.row.kind, error: ticket.error },
        'push ticket error',
      );
    }
  }
}

function logProviderError(logger: Logger, channel: 'push' | 'sms', err: unknown) {
  logger.error(
    { code: 'notification_provider_error', channel, ...errorFields(err) },
    'notification provider failed',
  );
}
