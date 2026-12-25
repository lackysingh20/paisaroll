import {
  applyStatement as applyStatementRoute,
  deleteStatementData as deleteStatementDataRoute,
  listStatements as listStatementsRoute,
  uploadStatement as uploadStatementRoute,
} from '@paisaroll/contracts';
import type { MiddlewareHandler } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { authOf } from '../../core/auth';
import type { AppDeps } from '../../core/deps';
import { errors } from '../../core/errors';
import type { HonoEnv } from '../../core/http';
import { pageOfList } from '../../core/paging';
import type { Router } from '../../core/router';
import { getDevice } from '../devices/device-service';
import { statementErrors } from './errors';
import { STATEMENT_POLICY } from './policy';
import { applyStatement, deleteStatementData, listStatements, uploadStatement } from './service';

/**
 * One upload at a time per member, on each instance: each holds up to 10 MB here and a process in
 * the parser until it is answered, and the ones refused before parsing don't count toward the 5 a
 * day. The app only ever sends one.
 */
function oneUploadAtATime(): MiddlewareHandler<HonoEnv> {
  const uploading = new Set<string>();
  return async (c, next) => {
    const { userId } = authOf(c);
    if (uploading.has(userId)) throw errors.rateLimited(STATEMENT_POLICY.busyRetrySeconds);
    uploading.add(userId);
    try {
      await next();
    } finally {
      uploading.delete(userId);
    }
  };
}

/** Statements are online only (offline-sync.md §1). */
export function registerStatementRoutes(app: Router, deps: AppDeps) {
  app.on('POST', '/statements', oneUploadAtATime());
  // Stop reading a request that is far too big, before it is held in memory (statement-parser.md).
  app.use(
    '/statements',
    bodyLimit({
      maxSize: STATEMENT_POLICY.maxRequestBytes,
      onError: () => {
        throw statementErrors.tooLarge();
      },
    }),
  );
  app.openapi(
    uploadStatementRoute,
    async (c) => {
      const auth = authOf(c);
      const form = c.req.valid('form');
      const device = await getDevice(deps.db, auth.deviceRowId);
      const preview = await uploadStatement(deps, auth.userId, {
        file: form.file,
        ...(form.password === undefined ? {} : { password: form.password }),
        consentDocumentVersion: form.consentDocumentVersion,
        locale: form.locale,
        requestId: c.get('requestId'),
        context: {
          installId: auth.installId,
          appVersion: device?.appVersion ?? null,
          ip: c.get('clientIp'),
        },
      });
      return c.json(preview, 200);
    },
    // Without the statement tick the answer is consent_required (consents §4.5), not a bad request.
    (result) => {
      if (result.success) return;
      const noTick = result.error.issues.some((i) => i.path[0] === 'consentDocumentVersion');
      throw noTick ? statementErrors.consentRequired() : errors.invalidRequest();
    },
  );

  app.openapi(applyStatementRoute, async (c) => {
    const { id } = c.req.valid('param');
    return c.json(await applyStatement(deps, authOf(c).userId, id, c.req.valid('json')), 200);
  });

  app.openapi(listStatementsRoute, async (c) => {
    const { statements } = await listStatements(deps, authOf(c).userId);
    const { rows, nextCursor } = pageOfList(
      statements,
      c.req.valid('query'),
      ['desc', 'desc'],
      (s) => [s.uploadedAt, s.id],
    );
    return c.json({ statements: rows, nextCursor }, 200);
  });

  app.openapi(deleteStatementDataRoute, async (c) => {
    await deleteStatementData(deps, authOf(c).userId, c.req.valid('param').id);
    return c.body(null, 204);
  });
}
