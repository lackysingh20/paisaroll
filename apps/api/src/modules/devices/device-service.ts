import { schema } from '@paisaroll/db';
import { and, asc, eq, isNull, ne } from 'drizzle-orm';
import type { DbOrTx } from '../../core/db';
import { scheduleNotification } from '../notifications/store';
import type { AttestationResult } from './attestation';

const { devices, sessions } = schema;

export interface DeviceInput {
  deviceId: string;
  platform: 'android' | 'ios';
  appVersion: string;
  osVersion?: string | undefined;
  model?: string | undefined;
}

/**
 * Makes refreshes and revocations of a user's sessions take turns. A refresh writes its new session
 * in a transaction a revocation can't see, so without this the new session would outlive it. Lock
 * the devices before any session row, always in this order.
 */
export async function lockDevices(tx: DbOrTx, scope: { userId: string } | { deviceRowId: string }) {
  await tx
    .select({ id: devices.id })
    .from(devices)
    .where('userId' in scope ? eq(devices.userId, scope.userId) : eq(devices.id, scope.deviceRowId))
    .orderBy(asc(devices.id))
    .for('no key update');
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
  await lockDevices(tx, { userId });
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
 * sessions it revoked. Call it in a transaction.
 */
export async function revokeSessions(
  tx: DbOrTx,
  scope: { userId: string; deviceRowId?: string; exceptFamilyId?: string },
  reason: string,
  at: Date,
) {
  await lockDevices(tx, { userId: scope.userId });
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

export async function listDevices(db: DbOrTx, userId: string) {
  const rows = await db.select().from(devices).where(eq(devices.userId, userId));
  return rows
    .sort((a, b) => b.lastSeenAt.getTime() - a.lastSeenAt.getTime() || a.id.localeCompare(b.id))
    .map((d) => ({
      deviceId: d.installId,
      platform: d.platform,
      model: d.model,
      appVersion: d.appVersion,
      lastSeenAt: d.lastSeenAt.toISOString(),
      active: d.active,
    }));
}

export async function setPushToken(db: DbOrTx, deviceRowId: string, token: string | null) {
  await db.update(devices).set({ expoPushToken: token }).where(eq(devices.id, deviceRowId));
}

export async function getDevice(db: DbOrTx, deviceRowId: string) {
  const [row] = await db.select().from(devices).where(eq(devices.id, deviceRowId)).limit(1);
  return row ?? null;
}
