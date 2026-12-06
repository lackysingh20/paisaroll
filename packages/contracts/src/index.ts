import { buildDocument } from './openapi';
import * as account from './routes/account';
import * as auth from './routes/auth';
import * as billing from './routes/billing';
import * as platform from './routes/platform';
import * as privacy from './routes/privacy';

export * from './common';
export * from './routes/account';
export * from './routes/auth';
export * from './routes/billing';
export * from './routes/platform';
export * from './routes/privacy';
export { CONTRACTS_VERSION } from './openapi';

/** Every route of the app API (api.paisaroll.com), in document order. */
export const appRoutes = [
  platform.getHealth,
  platform.getConfig,
  auth.sendOtp,
  auth.verifyOtp,
  auth.refreshTokens,
  auth.logout,
  account.getMe,
  account.updateMe,
  account.changePhone,
  account.listConsents,
  account.setConsent,
  account.listDevices,
  account.registerPushToken,
  privacy.requestExport,
  privacy.getExport,
  privacy.requestDeletion,
  privacy.cancelDeletion,
  billing.getEntitlements,
  billing.revenuecatWebhook,
] as const;

export function buildAppOpenApiDocument() {
  return buildDocument({
    title: 'PaisaRoll API',
    description:
      'App API for the PaisaRoll Android and iOS app. Money is integer paise. ' +
      'No response ever carries the internal score, weights, thresholds or a numeric level.',
    server: 'https://api.paisaroll.com',
    routes: appRoutes,
    securitySchemes: {
      bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' },
    },
  });
}
