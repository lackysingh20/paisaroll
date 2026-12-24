import { schema } from '@paisaroll/db';
import { and, eq, gte, isNull, ne, or } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';
import { addMs } from '../../core/clock';
import { generateRefreshToken, hashRefreshToken } from '../../core/crypto';
import type { Tx } from '../../core/db';
import type { AppDeps } from '../../core/deps';
import { AppError, errors } from '../../core/errors';
import type { AuthContext } from '../../core/http';
import { ACCESS_TOKEN_TTL_SECONDS } from '../../core/jwt';
import { SESSION_POLICY } from '../../core/policy';
import { lockSessions } from '../devices/device-service';

const { sessions, devices, auditLog, users } = schema;

const REFRESH_TTL_SECONDS = SESSION_POLICY.refreshTtlMs / 1000;

/** Issues a refresh token (a new family unless one is given) and its access token. */
export async function createSession(
  deps: AppDeps,
  tx: Tx,
  input: { userId: string; deviceRowId: string; installId: string; familyId?: string; at: Date },
) {
  const refreshToken = generateRefreshToken();
  const [row] = await tx
    .insert(sessions)
    .values({
      familyId: input.familyId ?? randomUUID(),
      userId: input.userId,
      deviceId: input.deviceRowId,
      tokenHash: hashRefreshToken(refreshToken),
      createdAt: input.at,
      // Only a refresh has a token before it to retry; a sign-in needs no proof of receipt.
      confirmedAt: input.familyId ? null : input.at,
      expiresAt: addMs(input.at, SESSION_POLICY.refreshTtlMs),
    })
    .returning({ id: sessions.id });
  if (!row) throw new Error('session insert returned nothing');
  return {
    accessToken: deps.jwt.sign({ sub: input.userId, sid: row.id, did: input.installId }),
    accessTokenExpiresInSeconds: ACCESS_TOKEN_TTL_SECONDS,
    refreshToken,
    refreshTokenExpiresInSeconds: REFRESH_TTL_SECONDS,
  };
}

type Outcome<T> = { ok: true; value: T } | { ok: false; error: AppError };

/**
 * Rotates a refresh token. Presenting a token that was already rotated revokes the whole family
 * (RFC 9700 reuse detection): someone else may hold a copy.
 */
export async function refreshSession(
  deps: AppDeps,
  input: { refreshToken: string; deviceId: string },
) {
  const now = deps.clock.now();
  const tokenHash = hashRefreshToken(input.refreshToken);
  const outcome = await deps.db.transaction(
    async (tx): Promise<Outcome<Awaited<ReturnType<typeof createSession>>>> => {
      // `lockSessions`, by token: the member isn't known yet.
      await tx
        .select({ id: users.id })
        .from(users)
        .innerJoin(sessions, eq(sessions.userId, users.id))
        .where(eq(sessions.tokenHash, tokenHash))
        .for('no key update', { of: users });
      const [row] = await tx
        .select({
          id: sessions.id,
          familyId: sessions.familyId,
          userId: sessions.userId,
          deviceRowId: sessions.deviceId,
          expiresAt: sessions.expiresAt,
          rotatedAt: sessions.rotatedAt,
          revokedAt: sessions.revokedAt,
          revokedReason: sessions.revokedReason,
          installId: devices.installId,
          deviceActive: devices.active,
        })
        .from(sessions)
        .innerJoin(devices, eq(devices.id, sessions.deviceId))
        .where(eq(sessions.tokenHash, tokenHash))
        .for('update', { of: sessions })
        .limit(1);

      if (!row) return { ok: false, error: errors.refreshInvalid() };
      if (row.revokedAt) return { ok: false, error: errors.sessionRevoked(row.revokedReason) };
      if (row.rotatedAt && (await isLostResponseRetry(tx, row, input.deviceId, now))) {
        // auth-sessions §6: the app never got the answer. Plain hashes can't resend it, so the
        // unused successor is replaced by a fresh token in the same family.
        await tx
          .update(sessions)
          .set({ revokedAt: now, revokedReason: 'refresh_retry' })
          .where(
            and(
              eq(sessions.familyId, row.familyId),
              gte(sessions.createdAt, row.rotatedAt),
              isNull(sessions.rotatedAt),
              isNull(sessions.revokedAt),
            ),
          );
        await tx.update(devices).set({ lastSeenAt: now }).where(eq(devices.id, row.deviceRowId));
        const tokens = await createSession(deps, tx, {
          userId: row.userId,
          deviceRowId: row.deviceRowId,
          installId: row.installId,
          familyId: row.familyId,
          at: now,
        });
        deps.logger.info({ code: 'refresh_retry' }, 'refresh retried after a lost response');
        return { ok: true, value: tokens };
      }
      if (row.rotatedAt) {
        await tx
          .update(sessions)
          .set({ revokedAt: now, revokedReason: 'refresh_reused' })
          .where(and(eq(sessions.familyId, row.familyId), isNull(sessions.revokedAt)));
        await tx.insert(auditLog).values({
          at: now,
          actorType: 'system',
          actor: 'api',
          action: 'session.refresh_reused',
          targetUserId: row.userId,
          details: { familyId: row.familyId },
        });
        deps.logger.warn({ code: 'refresh_reused', user_id: row.userId }, 'refresh token reuse');
        return { ok: false, error: errors.refreshReused() };
      }
      if (row.expiresAt.getTime() <= now.getTime())
        return { ok: false, error: errors.refreshInvalid() };
      if (row.installId !== input.deviceId || !row.deviceActive) {
        return { ok: false, error: errors.refreshInvalid() };
      }

      await tx.update(sessions).set({ rotatedAt: now }).where(eq(sessions.id, row.id));
      await tx.update(devices).set({ lastSeenAt: now }).where(eq(devices.id, row.deviceRowId));
      const tokens = await createSession(deps, tx, {
        userId: row.userId,
        deviceRowId: row.deviceRowId,
        installId: row.installId,
        familyId: row.familyId,
        at: now,
      });
      return { ok: true, value: tokens };
    },
  );
  if (!outcome.ok) throw outcome.error;
  return outcome.value;
}

/**
 * A rotated token presented again is a retry, not reuse, when it comes from the same install on
 * its active device and no token issued after it has been used to refresh. Past the grace window it
 * must also be unexpired, and no access token issued after it may have been used (PROPOSED): then
 * the answer was lost, however long the phone was offline.
 */
async function isLostResponseRetry(
  tx: Tx,
  row: {
    id: string;
    familyId: string;
    expiresAt: Date;
    rotatedAt: Date | null;
    installId: string;
    deviceActive: boolean;
  },
  deviceId: string,
  now: Date,
): Promise<boolean> {
  if (!row.rotatedAt || row.installId !== deviceId || !row.deviceActive) return false;
  const late = now.getTime() - row.rotatedAt.getTime() > SESSION_POLICY.refreshRetryWindowMs;
  if (late && row.expiresAt.getTime() <= now.getTime()) return false;
  const [used] = await tx
    .select({ id: sessions.id })
    .from(sessions)
    // ">=" so a successor used in the same millisecond still counts: doubt means reuse.
    .where(
      and(
        eq(sessions.familyId, row.familyId),
        ne(sessions.id, row.id),
        late
          ? or(gte(sessions.rotatedAt, row.rotatedAt), gte(sessions.confirmedAt, row.rotatedAt))
          : gte(sessions.rotatedAt, row.rotatedAt),
      ),
    )
    .limit(1);
  return !used;
}

/** Signs out this device: revokes the session family, clears the push token, device inactive. */
export async function logout(deps: AppDeps, auth: AuthContext) {
  const now = deps.clock.now();
  await deps.db.transaction(async (tx) => {
    await lockSessions(tx, auth.userId);
    await tx
      .update(sessions)
      .set({ revokedAt: now, revokedReason: 'logout' })
      .where(and(eq(sessions.familyId, auth.familyId), isNull(sessions.revokedAt)));
    await tx
      .update(devices)
      .set({ expoPushToken: null, active: false })
      .where(eq(devices.id, auth.deviceRowId));
  });
  deps.logger.info({ code: 'logout' }, 'signed out');
}
