import { listConsents, setConsent } from '@paisaroll/contracts';
import { authOf } from '../../core/auth';
import type { AppDeps } from '../../core/deps';
import { errors } from '../../core/errors';
import type { Router } from '../../core/router';
import { consentVersions, liveConfig } from '../config/config-service';
import { getDevice } from '../devices/device-service';
import {
  checkGrantVersions,
  currentConsents,
  recordConsents,
  toConsentDto,
} from './consent-service';

export function registerConsentRoutes(app: Router, deps: AppDeps) {
  app.openapi(listConsents, async (c) => {
    const rows = await currentConsents(deps.db, authOf(c).userId);
    return c.json({ consents: rows.map(toConsentDto) }, 200);
  });

  // Withdrawing is as easy as giving (DPDP); each change is a new ledger row.
  app.openapi(setConsent, async (c) => {
    const { type } = c.req.valid('param');
    const body = c.req.valid('json');
    const auth = authOf(c);

    if (type === 'statement_processing') {
      throw errors.consentNotChangeable('This is asked each time you upload a statement.');
    }
    if (type === 'credit_bureau' || type === 'lender_sharing') {
      const config = await liveConfig(deps.db);
      if (config?.flags.partnerProductsEnabled !== true) {
        throw errors.consentNotChangeable("This isn't available yet.");
      }
    }
    if (type === 'terms_privacy' && body.status === 'withdrawn') {
      throw errors.consentNotChangeable(
        'To stop using PaisaRoll, you can delete your account from Settings.',
      );
    }
    if (body.status === 'granted') {
      checkGrantVersions(
        [{ type, documentVersion: body.documentVersion }],
        await consentVersions(deps.db),
        409,
      );
    }

    const device = await getDevice(deps.db, auth.deviceRowId);
    const [row] = await recordConsents(deps.db, auth.userId, [{ type, ...body }], {
      installId: auth.installId,
      appVersion: device?.appVersion ?? null,
      ip: c.get('clientIp'),
      at: deps.clock.now(),
      actor: 'user',
      surface: 'app',
      requestId: c.get('requestId'),
    });
    deps.logger.info({ code: 'consent_changed', type, status: body.status }, 'consent changed');
    return c.json(toConsentDto(row!), 200);
  });
}
