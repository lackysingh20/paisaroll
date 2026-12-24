import { schema } from '@paisaroll/db';
import { and, eq, isNull, ne } from 'drizzle-orm';
import type { DbOrTx } from '../../core/db';
import { pageOfList, type PageRequest } from '../../core/paging';
import { scheduleNotification } from '../notifications/store';
import type { AttestationResult } from './attestation';

const { devices, sessions, users } = schema;

export interface DeviceInput {
  deviceId: string;
  platform: 'android' | 'ios';
  appVersion: string;
  osVersion?: string | undefined;
  model?: string | undefined;
}

/**
 * Serialises everything that makes or ends a member's sessions (auth-sessions.md §6). Take it before
 * touching their devices or sessions: a revoke can't see the session a refresh is still adding, and
 * that one would outlive it. NO KEY, so writes that only point at the member don't wait.
 */
export async function lockSessions(tx: DbOrTx, userId: string) {
  await tx.select({ id: users.id }).from(users).where(eq(users.id, userId)).for('no key update');
}

/**
 * Signing in makes this install the user's one active device (SH-BRD §4.4): every other device
 * goes inactive, and every live session of the user is revoked, including older ones on this
 * install. Each other device that had a live session gets N03, the new-phone security notice
 * (notifications §2.1), once per revoked session. Returns the device row id.
 */
export async function activateDevice(
  tx: DbOrTx,
  userId: string,
  device: DeviceInput,
  at: Date,
): Promise<string> {
  await lockSessions(tx, userId);
  const others = await tx
    .update(devices)
    .set({ active: false })
    .where(
      and(
        eq(devices.userId, userId),
        eq(devices.active, true),
        ne(devices.installId, device.deviceId),
      ),
    )
    .returning({ id: devices.id });

  for (const other of others) {
    const revoked = await revokeSessions(
      tx,
      { userId, deviceRowId: other.id },
      'signed_in_elsewhere',
      at,
    );
    // The device's newest session names the notice; older rotated ones are the same sign-in.
    const latest = revoked.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())[0];
    if (latest) {
      await scheduleNotification(tx, {
        userId,
        kind: 'N03',
        dedupeKey: `N03:${latest.id}`,
        scheduledFor: at,
        at,
      });
    }
  }
  await revokeSessions(tx, { userId }, 'signed_in_again', at);

  const fields = {
    platform: device.platform,
    model: device.model ?? null,
    osVersion: device.osVersion ?? null,
    appVersion: device.appVersion,
    active: true,
    lastSeenAt: at,
  };
  const [row] = await tx
    .insert(devices)
    .values({ userId, installId: device.deviceId, firstSeenAt: at, ...fields })
    .onConflictDoUpdate({ target: [devices.userId, devices.installId], set: fields })
    .returning({ id: devices.id });
  if (!row) throw new Error('device upsert returned nothing');
  return row.id;
}

/**
 * Revokes live sessions of a user, optionally only one device's or all but one family. Returns the
 * sessions it revoked.
 */
export async function revokeSessions(
  tx: DbOrTx,
  scope: { userId: string; deviceRowId?: string; exceptFamilyId?: string },
  reason: string,
  at: Date,
) {
  await lockSessions(tx, scope.userId);
  const conditions = [eq(sessions.userId, scope.userId), isNull(sessions.revokedAt)];
  if (scope.deviceRowId) conditions.push(eq(sessions.deviceId, scope.deviceRowId));
  if (scope.exceptFamilyId) conditions.push(ne(sessions.familyId, scope.exceptFamilyId));
  return tx
    .update(sessions)
    .set({ revokedAt: at, revokedReason: reason })
    .where(and(...conditions))
    .returning({ id: sessions.id, createdAt: sessions.createdAt });
}

export async function recordAttestation(
  db: DbOrTx,
  deviceRowId: string,
  result: AttestationResult,
  at: Date,
) {
  await db
    .update(devices)
    .set({ attestation: result, attestedAt: result === 'unverified' ? null : at })
    .where(eq(devices.id, deviceRowId));
}

const deviceBody = (d: typeof devices.$inferSelect) => ({
  deviceId: d.installId,
  platform: d.platform,
  model: d.model,
  appVersion: d.appVersion,
  lastSeenAt: d.lastSeenAt.toISOString(),
  active: d.active,
});

export async function listDevices(db: DbOrTx, userId: string) {
  const rows = await db.select().from(devices).where(eq(devices.userId, userId));
  return rows
    .sort((a, b) => b.lastSeenAt.getTime() - a.lastSeenAt.getTime() || a.id.localeCompare(b.id))
    .map(deviceBody);
}

/** GET /devices: the same list, a page at a time. */
export async function devicePage(db: DbOrTx, userId: string, page: PageRequest) {
  const all = await db.select().from(devices).where(eq(devices.userId, userId));
  const { rows, nextCursor } = pageOfList(all, page, ['desc', 'asc'], (d) => [
    d.lastSeenAt.toISOString(),
    d.id,
  ]);
  return { devices: rows.map(deviceBody), nextCursor };
}

export async function setPushToken(db: DbOrTx, deviceRowId: string, token: string | null) {
  await db.update(devices).set({ expoPushToken: token }).where(eq(devices.id, deviceRowId));
}

export async function getDevice(db: DbOrTx, deviceRowId: string) {
  const [row] = await db.select().from(devices).where(eq(devices.id, deviceRowId)).limit(1);
  return row ?? null;
}
