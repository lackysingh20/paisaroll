import {
  cancelDeletion as cancelDeletionRoute,
  getExport as getExportRoute,
  requestDeletion as requestDeletionRoute,
  requestExport as requestExportRoute,
  requestWebDeletion,
  sendWebDeletionOtp,
} from '@paisaroll/contracts';
import { cors } from 'hono/cors';
import { setTimeout as wait } from 'node:timers/promises';
import { authOf } from '../../core/auth';
import type { AppDeps } from '../../core/deps';
import { errors } from '../../core/errors';
import { dataOnly } from '../../core/http';
import { AUTH_LIMITS } from '../../core/policy';
import { enforceLimit } from '../../core/rate-limit';
import type { Router } from '../../core/router';
import { checkCode, issueOtp, type Outcome } from '../auth/otp-service';
import { findUserByPhoneHmac, getUser } from '../users/user-service';
import {
  afterDeletionStarted,
  cancelDeletion,
  startDeletion,
  toDeletionDto,
  type PrivacyRequestRow,
} from './deletion-service';
import { getOwnExport, startExport, toExportDto } from './export-service';

type Started = Awaited<ReturnType<typeof startDeletion>>;

/** The web deletion page, paisaroll.com/delete-account (website-setup.md §5). */
const WEB_ORIGIN = 'https://paisaroll.com';

export function registerPrivacyRoutes(app: Router, deps: AppDeps) {
  app.openapi(requestDeletionRoute, async (c) => {
    const auth = authOf(c);
    const body = c.req.valid('json');
    const at = deps.clock.now();
    const outcome = await deps.db.transaction(async (tx): Promise<Outcome<Started>> => {
      const user = await getUser(tx, auth.userId);
      const check = await checkCode(deps, tx, {
        otpRequestId: body.otpRequestId,
        phoneHmac: user.phoneHmac,
        purpose: 'delete',
        code: body.code,
        installId: auth.installId,
      });
      if (!check.ok) return check;
      const started = await startDeletion(tx, auth.userId, {
        surface: 'app',
        reason: 'user',
        requestId: c.get('requestId'),
        at,
      });
      return { ok: true, value: started };
    });
    if (!outcome.ok) throw outcome.error;
    await afterDeletionStarted(deps, outcome.value, 'app', 'user');
    return c.json(toDeletionDto(outcome.value.row), 202);
  });

  app.openapi(requestExportRoute, async (c) => {
    const auth = authOf(c);
    const body = c.req.valid('json');
    const at = deps.clock.now();
    const outcome = await deps.db.transaction(async (tx): Promise<Outcome<PrivacyRequestRow>> => {
      const user = await getUser(tx, auth.userId);
      const check = await checkCode(deps, tx, {
        otpRequestId: body.otpRequestId,
        phoneHmac: user.phoneHmac,
        purpose: 'export',
        code: body.code,
        installId: auth.installId,
      });
      if (!check.ok) return check;
      const row = await startExport(tx, auth.userId, { at, requestId: c.get('requestId') });
      return { ok: true, value: row };
    });
    if (!outcome.ok) throw outcome.error;
    return c.json(await toExportDto(deps, outcome.value), 202);
  });

  app.openapi(getExportRoute, async (c) => {
    const row = await getOwnExport(deps.db, authOf(c).userId, c.req.valid('param').id);
    return c.json(await toExportDto(deps, row), 200);
  });

  app.openapi(cancelDeletionRoute, async (c) => {
    const row = await cancelDeletion(deps, authOf(c).userId, c.get('requestId'));
    return c.json(toDeletionDto(row), 200);
  });

  // Browsers may call only the web routes, and only from the website. CORS alone stops another site
  // reading the answer, not sending the request, so its page could spend codes from its visitors'
  // addresses. A caller that sends no Origin isn't a web page.
  app.use('/web/*', dataOnly, async (c, next) => {
    const origin = c.req.header('origin');
    if (c.req.method !== 'OPTIONS' && origin !== undefined && origin !== WEB_ORIGIN) {
      throw errors.invalidRequest();
    }
    await next();
  });
  app.use(
    '/web/*',
    cors({ origin: WEB_ORIGIN, allowMethods: ['POST'], allowHeaders: ['content-type'] }),
  );

  // The same answer whether or not the number has an account; a code goes out only if it has.
  // The OTP row is written either way, so limits and lockouts apply to every number alike. The answer
  // waits a fixed time from the start, so a send that is slow or fails doesn't show.
  app.openapi(sendWebDeletionOtp, async (c) => {
    const answerTime = wait(deps.webCodeAnswerMs);
    const { phone } = c.req.valid('json');
    const phoneHmac = deps.phoneHash(phone);
    const user = await findUserByPhoneHmac(deps.db, phoneHmac);
    const result = await issueOtp(
      deps,
      {
        phone,
        phoneHmac,
        purpose: 'delete',
        channel: 'sms',
        installId: null,
        deliver: !!user,
        inBackground: true,
      },
      { ip: c.get('clientIp') },
    );
    await answerTime;
    return c.json(result, 202);
  });

  app.openapi(requestWebDeletion, async (c) => {
    const body = c.req.valid('json');
    const ip = c.get('clientIp');
    if (ip) {
      await enforceLimit(
        deps.db,
        deps.clock,
        `verify:ip:${deps.keyHash(ip)}`,
        AUTH_LIMITS.verifyPerIp,
      );
    }
    const phoneHmac = deps.phoneHash(body.phone);
    const at = deps.clock.now();
    const outcome = await deps.db.transaction(async (tx): Promise<Outcome<Started>> => {
      // installId null: only a code sent by the web page works here, never one sent to the app.
      const check = await checkCode(deps, tx, {
        otpRequestId: body.otpRequestId,
        phoneHmac,
        purpose: 'delete',
        code: body.code,
        installId: null,
      });
      if (!check.ok) return check;
      const user = await findUserByPhoneHmac(tx, phoneHmac);
      // No code was sent for a number with no account, so a match can only be a guess.
      if (!user) return { ok: false, error: errors.otpExpired() };
      const started = await startDeletion(tx, user.id, {
        surface: 'web',
        reason: 'user',
        requestId: c.get('requestId'),
        at,
      });
      return { ok: true, value: started };
    });
    if (!outcome.ok) throw outcome.error;
    await afterDeletionStarted(deps, outcome.value, 'web', 'user');
    return c.json(toDeletionDto(outcome.value.row), 202);
  });
}
