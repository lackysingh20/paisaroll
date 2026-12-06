import { buildDocument } from '../openapi';
import { getHealth } from '../routes/platform';
import * as admin from './routes';

export * from './routes';

/** Every route of admin-api (admin.paisaroll.com), in document order. */
export const adminRoutes = [
  getHealth,
  admin.getStaffMe,
  admin.searchUsers,
  admin.getUser,
  admin.revealUser,
  admin.revokeSessions,
  admin.unlockOtp,
  admin.listPrivacyRequests,
  admin.adjustCoins,
  admin.listReferralReviews,
  admin.decideReferral,
  admin.getAdminConfig,
  admin.publishConfig,
  admin.listContent,
  admin.putContent,
  admin.listAudit,
] as const;

export function buildAdminOpenApiDocument() {
  return buildDocument({
    title: 'PaisaRoll admin API',
    description:
      'Internal support and operations API behind Identity-Aware Proxy. Every write and every reveal ' +
      'of personal data is audit-logged.',
    server: 'https://admin.paisaroll.com',
    routes: adminRoutes,
    securitySchemes: {
      iap: {
        type: 'apiKey',
        in: 'header',
        name: 'x-goog-iap-jwt-assertion',
        description: "IAP's signed JWT, verified against Google's keys and the expected audience.",
      },
    },
  });
}
