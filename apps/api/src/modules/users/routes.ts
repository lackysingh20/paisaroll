import { changePhone, getMe, listMoments, markMomentSeen, updateMe } from '@paisaroll/contracts';
import { schema } from '@paisaroll/db';
import { eq } from 'drizzle-orm';
import { authOf } from '../../core/auth';
import { isUniqueViolation } from '../../core/db';
import type { AppDeps } from '../../core/deps';
import { errors } from '../../core/errors';
import type { Router } from '../../core/router';
import { checkCode, type Outcome } from '../auth/otp-service';
import { revokeSessions } from '../devices/device-service';
import { markNumberSeen } from '../privacy';
import { markSeen, seenMoments } from './moments';
import { findUserByPhoneHmac, getUser, loadMe, type UserRow } from './user-service';

const { users } = schema;

export function registerUserRoutes(app: Router, deps: AppDeps) {
  app.openapi(listMoments, async (c) => {
    return c.json({ seen: await seenMoments(deps.db, authOf(c).userId) }, 200);
  });

  app.openapi(markMomentSeen, async (c) => {
    const { moment } = c.req.valid('param');
    await markSeen(deps.db, authOf(c).userId, moment, deps.clock.now());
    return c.body(null, 204);
  });

  app.openapi(getMe, async (c) => {
    const user = await getUser(deps.db, authOf(c).userId);
    return c.json(await loadMe(deps.db, deps.phoneCipher, user), 200);
  });

  app.openapi(updateMe, async (c) => {
    const body = c.req.valid('json');
    const { userId } = authOf(c);
    const changes: Partial<Pick<UserRow, 'name' | 'email'>> = {};
    if (body.name !== undefined) changes.name = body.name.trim().replace(/\s+/g, ' ');
    if (body.email !== undefined) changes.email = body.email;
    if (Object.keys(changes).length > 0) {
      await deps.db
        .update(users)
        .set({ ...changes, updatedAt: deps.clock.now() })
        .where(eq(users.id, userId));
    }
    return c.json(await loadMe(deps.db, deps.phoneCipher, await getUser(deps.db, userId)), 200);
  });

  // A fresh OTP sent to the new number proves the user holds it (auth-sessions §7).
  app.openapi(changePhone, async (c) => {
    const body = c.req.valid('json');
    const auth = authOf(c);
    const now = deps.clock.now();
    const newHmac = deps.phoneHash(body.phone);
    let outcome: Outcome<UserRow>;
    try {
      outcome = await deps.db.transaction(async (tx): Promise<Outcome<UserRow>> => {
        const user = await getUser(tx, auth.userId);
        if (user.phoneHmac.equals(newHmac)) throw errors.samePhone();
        const check = await checkCode(deps, tx, {
          otpRequestId: body.otpRequestId,
          phoneHmac: newHmac,
          purpose: 'phone_change',
          code: body.code,
          installId: auth.installId,
        });
        if (!check.ok) return check;
        if (await findUserByPhoneHmac(tx, newHmac)) throw errors.phoneInUse();
        const [updated] = await tx
          .update(users)
          .set({
            phoneEnc: deps.phoneCipher.encrypt(body.phone),
            phoneHmac: newHmac,
            updatedAt: now,
          })
          .where(eq(users.id, auth.userId))
          .returning();
        await markNumberSeen(tx, user.phoneHmac, now);
        await revokeSessions(
          tx,
          { userId: auth.userId, exceptFamilyId: auth.familyId },
          'phone_changed',
          now,
        );
        return { ok: true, value: updated! };
      });
    } catch (err) {
      if (isUniqueViolation(err, 'users_phone_hmac_key')) throw errors.phoneInUse();
      throw err;
    }
    if (!outcome.ok) throw outcome.error;
    deps.logger.info({ code: 'phone_changed' }, 'phone number changed');
    return c.json(await loadMe(deps.db, deps.phoneCipher, outcome.value), 200);
  });
}
