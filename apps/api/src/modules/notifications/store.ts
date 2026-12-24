import { schema } from '@paisaroll/db';
import { and, asc, count, desc, eq, gt, gte, inArray, lt, lte, sql } from 'drizzle-orm';
import { DAY_MS, istDayStart } from '../../core/clock';
import type { DbOrTx, Tx } from '../../core/db';
import { currentConsents } from '../consents/consent-service';
import { CATALOGUE, defOf, type Kind } from './catalogue';
import { prefsOf } from './prefs';
import { deferralsOf, deferredKey, type Recipient, type SkipReason } from './rules';

const { notifications, users, devices, sessions } = schema;

export type NotificationRow = typeof notifications.$inferSelect;

/** Why a row didn't go, stored in `skip_reason` for skipped and failed rows. */
export type NotSentReason =
  | SkipReason
  /** No longer true when due (G3 "if still relevant"; G5). */
  | 'not_relevant'
  /** Lost on the cap; a `#d<n>` copy carries it on (§1.2). */
  | 'deferred'
  | 'unknown_kind'
  | 'no_copy'
  | 'amount_in_text'
  /** A `{name}` in the copy had no value (`params.ts`). */
  | 'missing_param'
  | 'device_not_registered'
  /** The SMS provider has no DLT template id for it yet (N05 inert, Q3). */
  | 'sms_not_configured'
  | 'provider_error';

/**
 * Admin A-02 notifications tab (WS-10 R-8; added by WS10 for the admin console, a read only): one
 * user's rows newest first, keyset-paged on (created_at, id). `createdAtKey` is the timestamp as
 * Postgres text, so the cursor keeps microseconds. No message text exists to leak: the table holds
 * the catalogue kind, never the copy.
 */
export async function notificationRowsOf(
  db: DbOrTx,
  userId: string,
  page: { limit: number; before?: { createdAtKey: string; id: string } },
) {
  return db
    .select({
      id: notifications.id,
      kind: notifications.kind,
      channel: notifications.channel,
      status: notifications.status,
      createdAt: notifications.createdAt,
      createdAtKey: sql<string>`${notifications.createdAt}::text`,
      scheduledFor: notifications.scheduledFor,
      sentAt: notifications.sentAt,
      skipReason: notifications.skipReason,
    })
    .from(notifications)
    .where(
      and(
        eq(notifications.userId, userId),
        page.before
          ? sql`(${notifications.createdAt}, ${notifications.id}) < (${page.before.createdAtKey}::timestamptz, ${page.before.id}::uuid)`
          : undefined,
      ),
    )
    .orderBy(desc(notifications.createdAt), desc(notifications.id))
    .limit(page.limit);
}

const kindsWhere = (test: (k: Kind) => boolean) => (Object.keys(CATALOGUE) as Kind[]).filter(test);
const CLASS_N = kindsWhere((k) => defOf(k).class === 'N');
const SALARY_DAY = kindsWhere((k) => defOf(k).rank === 1);

/**
 * For producers: plans one message. `dedupeKey` is the kind and its target, with the period for
 * messages that repeat (for example `N07:<bill id>:<due date>`); the same key for the same user
 * is never planned twice, so a re-run job returns null.
 */
export async function scheduleNotification(
  db: DbOrTx,
  input: { userId: string; kind: Kind; dedupeKey: string; scheduledFor: Date; at: Date },
): Promise<NotificationRow | null> {
  const [row] = await db
    .insert(notifications)
    .values({
      userId: input.userId,
      kind: input.kind,
      channel: defOf(input.kind).channel,
      dedupeKey: input.dedupeKey,
      scheduledFor: input.scheduledFor,
      createdAt: input.at,
    })
    .onConflictDoNothing({ target: [notifications.userId, notifications.dedupeKey] })
    .returning();
  return row ?? null;
}

/** `scheduleNotification` for many users in one insert. Returns how many were planned now. */
export async function scheduleForAll(
  db: DbOrTx,
  userIds: readonly string[],
  input: { kind: Kind; dedupeKey: string; scheduledFor: Date; at: Date },
): Promise<number> {
  const rows = await db
    .insert(notifications)
    .values(
      userIds.map((userId) => ({
        userId,
        kind: input.kind,
        channel: defOf(input.kind).channel,
        dedupeKey: input.dedupeKey,
        scheduledFor: input.scheduledFor,
        createdAt: input.at,
      })),
    )
    .onConflictDoNothing({ target: [notifications.userId, notifications.dedupeKey] })
    .returning({ id: notifications.id });
  return rows.length;
}

/**
 * Serialises sending for one user, so two overlapping dispatcher runs can't both spend the day's
 * slots. Its own key, apart from the WS6 write lock (`tracker/lock.ts`), so a slow push call
 * never holds up the user's sync.
 */
export async function lockRecipient(tx: Tx, userId: string) {
  await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${userId}, 7))`);
}

export async function dueUserIds(db: DbOrTx, now: Date): Promise<string[]> {
  const rows = await db
    .selectDistinct({ userId: notifications.userId })
    .from(notifications)
    .where(and(eq(notifications.status, 'scheduled'), lte(notifications.scheduledFor, now)));
  return rows.map((r) => r.userId);
}

export async function dueRows(tx: Tx, userId: string, now: Date) {
  return tx
    .select()
    .from(notifications)
    .where(
      and(
        eq(notifications.userId, userId),
        // As text, so Postgres starts from the user. Just after the nudges are planned its row counts
        // are out of date, and it would read everybody's due messages for each user.
        sql`${notifications.status}::text = 'scheduled'`,
        lte(notifications.scheduledFor, now),
      ),
    )
    .orderBy(asc(notifications.scheduledFor), asc(notifications.id));
}

export interface PushTarget {
  deviceRowId: string;
  token: string;
}

/** What the rules need to know about a user, and where a push would go. */
export async function recipientOf(
  tx: Tx,
  userId: string,
  now: Date,
): Promise<{ recipient: Recipient; device: PushTarget | null }> {
  const dayStart = istDayStart(now);
  const dayEnd = new Date(dayStart.getTime() + DAY_MS);
  const [user] = await tx
    .select({ status: users.status })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);
  const consents = await currentConsents(tx, userId);
  const prefs = await prefsOf(tx, userId);
  const [device] = await tx
    .select({ id: devices.id, token: devices.expoPushToken })
    .from(devices)
    .where(and(eq(devices.userId, userId), eq(devices.active, true)))
    .limit(1);
  const [sent] = await tx
    .select({ n: count() })
    .from(notifications)
    .where(
      and(
        eq(notifications.userId, userId),
        eq(notifications.status, 'sent'),
        eq(notifications.channel, 'push'),
        inArray(notifications.kind, CLASS_N),
        gte(notifications.sentAt, dayStart),
        lt(notifications.sentAt, dayEnd),
      ),
    );
  const [salaryDay] = await tx
    .select({ n: count() })
    .from(notifications)
    .where(
      and(
        eq(notifications.userId, userId),
        eq(notifications.status, 'scheduled'),
        inArray(notifications.kind, SALARY_DAY),
        gt(notifications.scheduledFor, now),
        lt(notifications.scheduledFor, dayEnd),
      ),
    );
  const pushTarget = device?.token ? { deviceRowId: device.id, token: device.token } : null;
  return {
    recipient: {
      status: user?.status ?? 'deleted',
      remindersConsent: consents.some((c) => c.type === 'reminders' && c.status === 'granted'),
      switches: {
        bills: prefs.bills,
        salaryDay: prefs.salaryDay,
        daily: prefs.daily,
        checkin: prefs.checkin,
        goalsLevels: prefs.goalsLevels,
        coinsInvites: prefs.coinsInvites,
      },
      hasPushDevice: pushTarget !== null,
      classNSentToday: sent?.n ?? 0,
      salaryDayPushLaterToday: (salaryDay?.n ?? 0) > 0,
    },
    device: pushTarget,
  };
}

/** N03's target: the push token of the device the revoked session was on, if it has one. */
export async function revokedSessionDevice(
  tx: Tx,
  userId: string,
  sessionId: string | undefined,
): Promise<PushTarget | null> {
  if (!sessionId) return null;
  const [row] = await tx
    .select({ id: devices.id, token: devices.expoPushToken })
    .from(sessions)
    .innerJoin(devices, eq(devices.id, sessions.deviceId))
    .where(and(eq(sessions.id, sessionId), eq(sessions.userId, userId)))
    .limit(1);
  return row?.token ? { deviceRowId: row.id, token: row.token } : null;
}

/** Earlier sends of a kind to the user, for variant rotation (G6). */
export async function sentBefore(tx: Tx, userId: string, kind: Kind) {
  const [row] = await tx
    .select({ n: count() })
    .from(notifications)
    .where(
      and(
        eq(notifications.userId, userId),
        eq(notifications.kind, kind),
        eq(notifications.status, 'sent'),
      ),
    );
  return row?.n ?? 0;
}

/**
 * The variant last sent of a kind to the user (G4); null if none was recorded, or if two went out
 * in the same run (same `sentAt`), where the order between them isn't known and the count decides.
 */
export async function lastVariant(tx: Tx, userId: string, kind: Kind) {
  const [row, next] = await tx
    .select({ variant: notifications.variant, sentAt: notifications.sentAt })
    .from(notifications)
    .where(
      and(
        eq(notifications.userId, userId),
        eq(notifications.kind, kind),
        eq(notifications.status, 'sent'),
      ),
    )
    .orderBy(desc(notifications.sentAt))
    .limit(2);
  if (row && next && row.sentAt?.getTime() === next.sentAt?.getTime()) return null;
  return row?.variant ?? null;
}

/** A push is marked before it goes (`dispatcher.ts`). `variant`: its copy (G4); null for an SMS. */
export async function markSent(tx: Tx, id: string, at: Date, variant: string | null = null) {
  await tx
    .update(notifications)
    .set({ status: 'sent', sentAt: at, skipReason: null, variant })
    .where(eq(notifications.id, id));
}

/** Also undoes the claim of a push that didn't go: no send time or variant is kept for it. */
export async function markNotSent(
  tx: Tx,
  id: string,
  status: 'skipped' | 'failed',
  reason: NotSentReason,
) {
  await tx
    .update(notifications)
    .set({ status, skipReason: reason, sentAt: null, variant: null })
    .where(eq(notifications.id, id));
}

/** Quiet hours: the same row goes later (G3). */
export async function postpone(tx: Tx, id: string, until: Date) {
  await tx.update(notifications).set({ scheduledFor: until }).where(eq(notifications.id, id));
}

/** Lost on the cap: this row is skipped and a `#d<n>` copy is planned for `until` (§1.2). */
export async function defer(tx: Tx, row: NotificationRow, until: Date, at: Date) {
  await markNotSent(tx, row.id, 'skipped', 'deferred');
  await tx
    .insert(notifications)
    .values({
      userId: row.userId,
      kind: row.kind,
      channel: row.channel,
      dedupeKey: deferredKey(row.dedupeKey, deferralsOf(row.dedupeKey) + 1),
      scheduledFor: until,
      createdAt: at,
    })
    .onConflictDoNothing({ target: [notifications.userId, notifications.dedupeKey] });
}

/** The salary-day push sent as the other of N09 and N10 (`params.ts`). */
export async function setKind(tx: Tx, id: string, kind: Kind) {
  await tx.update(notifications).set({ kind }).where(eq(notifications.id, id));
}
