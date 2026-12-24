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
  type NotSentReason,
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

/** Pushes to one device whose attempt is saved, ready to go. */
interface ClaimedPushes {
  outgoing: Outgoing[];
  device: PushTarget;
}

/**
 * The `notifications-dispatch` job's body (notifications §4.1): every due message, one user at a
 * time under the user's send lock, through the rules in `rules.ts`. A push is sent at most once: its
 * row is saved as sent before the push service is called, so whatever fails afterwards, a later run
 * finds nothing to do. A crash between the two loses that push rather than sending it twice.
 * Provider failures are then recorded as failed, not retried. `atOnce` users go side by side, so the
 * push service's answer for one doesn't hold up the rest.
 */
export async function dispatchDue(deps: DispatchDeps, atOnce = 1): Promise<DispatchSummary> {
  const summary = noneYet();
  // N18 has no job of its own: friends who just joined are planned here, then sent below.
  let usersFailed = (await scheduleFriendJoinedPushes(deps)).failed ?? 0;
  const left = (await dueUserIds(deps.db, deps.clock.now())).values();
  const takeNext = async () => {
    for (const userId of left) {
      // Not `eachUser`: its lock would hold up the user's sync while the push service answers.
      try {
        const own = noneYet();
        // Read for each user: a long run may reach quiet hours.
        const now = deps.clock.now();
        const claimed = await deps.db.transaction((tx) => dispatchUser(tx, deps, userId, now, own));
        for (const k of Object.keys(own) as (keyof typeof own)[]) summary[k] += own[k];
        await sendPushes(deps, claimed, summary);
      } catch (err) {
        usersFailed += 1;
        logUserFailed(deps.logger, 'notifications-dispatch', userId, err);
      }
    }
  };
  await Promise.all(Array.from({ length: atOnce }, takeNext));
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

/** Applies the rules to one user's due messages and claims the pushes that may go. */
async function dispatchUser(
  tx: Tx,
  deps: DispatchDeps,
  userId: string,
  now: Date,
  summary: DispatchSummary,
): Promise<ClaimedPushes[]> {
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
  if (ready.length === 0) return [];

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

  const claimed: ClaimedPushes[] = [];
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
        claimed.push(await claim(tx, [built], target, now));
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
  if (outgoing.length > 0) claimed.push(await claim(tx, outgoing, device!, now));
  return claimed;
}

/** Records the attempt: from here on no other run sends these, and they count towards the cap. */
async function claim(
  tx: Tx,
  outgoing: Outgoing[],
  device: PushTarget,
  now: Date,
): Promise<ClaimedPushes> {
  for (const o of outgoing) await markSent(tx, o.row.id, now, o.variant);
  return { outgoing, device };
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

/** Sends what was claimed, then records the ones that didn't go. */
async function sendPushes(deps: DispatchDeps, claimed: ClaimedPushes[], summary: DispatchSummary) {
  const notSent: { id: string; reason: NotSentReason }[] = [];
  const deadTokens: PushTarget[] = [];
  let providerErrors = 0;
  for (const { outgoing, device } of claimed) {
    let tickets;
    try {
      tickets = await deps.push.send(outgoing.map((o) => o.message));
    } catch (err) {
      for (const o of outgoing) notSent.push({ id: o.row.id, reason: 'provider_error' });
      providerErrors += 1;
      logProviderError(deps.logger, 'push', err);
      continue;
    }
    for (const [i, o] of outgoing.entries()) {
      const ticket = tickets[i]!;
      if (ticket.status === 'ok') {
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
        notSent.push({ id: o.row.id, reason: 'device_not_registered' });
        deadTokens.push(device);
      } else {
        notSent.push({ id: o.row.id, reason: 'provider_error' });
        providerErrors += 1;
        deps.logger.error(
          { code: 'push_ticket_error', notification_id: o.row.kind, error: ticket.error },
          'push ticket error',
        );
      }
    }
  }
  // Counted before the save, so the job still reports the push service when the save fails too.
  summary.providerErrors += providerErrors;
  if (notSent.length === 0) return;
  await deps.db.transaction(async (tx) => {
    for (const n of notSent) await markNotSent(tx, n.id, 'failed', n.reason);
    for (const device of deadTokens) await removeDeadToken(tx, device);
  });
  summary.failed += notSent.length;
}

function logProviderError(logger: Logger, channel: 'push' | 'sms', err: unknown) {
  logger.error(
    { code: 'notification_provider_error', channel, ...errorFields(err) },
    'notification provider failed',
  );
}
