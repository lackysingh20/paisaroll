import type { RouteConfig } from '@hono/zod-openapi';
import {
  addPrivacyNote,
  adjustCoins,
  adminRoutes,
  createStaff,
  decideReferral,
  exportAudit,
  findUser,
  getAdminConfig,
  getConfigSchema,
  getStaffMe,
  getUser,
  getUserTracker,
  listAudit,
  listConfigKeyHistory,
  listConfigVersions,
  listContent,
  listContentVersions,
  listPrivacyNotes,
  listPrivacyRequests,
  listReferralReviews,
  listStaff,
  listUserCoins,
  listUserNotifications,
  listUserReferrals,
  publishConfig,
  publishContent,
  putContent,
  retryPrivacyRequest,
  revealUser,
  revokeSessions,
  rollbackContent,
  searchUsers,
  unlockOtp,
  updateStaff,
  withdrawConsent,
} from '@paisaroll/contracts/admin';
import type { Context } from 'hono';
import { HOUR_MS, istDate } from '../core/clock';
import { limitBody } from '../core/http';
import { ADMIN_LIMITS } from '../core/policy';
import { enforceLimit } from '../core/rate-limit';
import { honoPath } from '../core/router';
import * as audit from './audit';
import * as configService from './config';
import * as contentService from './content';
import type { AdminDeps } from './deps';
import { refuseCrossSiteWrites } from './guards';
import { createAdminRouter, staffOf, type AdminEnv } from './http';
import * as privacy from './privacy';
import * as referrals from './referrals';
import { minRoleFor } from './roles';
import * as staffService from './staff';
import { authenticateStaff, requireRole } from './staff';
import * as userTabs from './user-tabs';
import * as usersService from './users';

/**
 * Every `/admin/*` route of admin-api (admin contract). IAP is verified and the staff member
 * resolved before anything else; then each operation checks its role. Operations without a handler
 * yet still get both guards, so they answer 401/403 like the rest.
 *
 * Mounted by `createAdminApp` (app.ts) after `requestContext` and `onError`.
 */
export function createAdminRoutes(deps: AdminDeps) {
  const app = createAdminRouter();
  app.use('/admin/*', authenticateStaff(deps));
  app.use('/admin/*', refuseCrossSiteWrites());
  app.use('/admin/*', limitBody());
  for (const route of adminRoutes as readonly RouteConfig[]) {
    if (!route.security?.length) continue;
    app.on(route.method.toUpperCase(), honoPath(route.path), requireRole(minRoleFor(route)));
  }

  app.openapi(getStaffMe, (c) => {
    const { id, email, role } = staffOf(c);
    return c.json({ id, email, role }, 200);
  });

  // Registered before `getUser`, whose `/admin/users/{id}` would otherwise match "search".
  app.openapi(searchUsers, async (c) => {
    return c.json(await usersService.searchByPhone(deps, c.req.valid('query').phone), 200);
  });

  app.openapi(findUser, async (c) => {
    return c.json(await usersService.findUsers(deps, c.req.valid('json')), 200);
  });

  app.openapi(getUser, async (c) => {
    return c.json(await usersService.userDetail(deps, c.req.valid('param').id), 200);
  });

  app.openapi(listUserCoins, async (c) => {
    const { id } = c.req.valid('param');
    return c.json(await userTabs.listUserCoins(deps, id, c.req.valid('query')), 200);
  });

  app.openapi(getUserTracker, async (c) => {
    return c.json(await userTabs.userTracker(deps, c.req.valid('param').id), 200);
  });

  app.openapi(listUserNotifications, async (c) => {
    const { id } = c.req.valid('param');
    return c.json(await userTabs.listUserNotifications(deps, id, c.req.valid('query')), 200);
  });

  app.openapi(listUserReferrals, async (c) => {
    const { id } = c.req.valid('param');
    return c.json(await userTabs.listUserReferrals(deps, id, c.req.valid('query')), 200);
  });

  const actionOf = (c: Context<AdminEnv>, reason: string) => ({
    staff: staffOf(c),
    reason,
    requestId: c.get('requestId'),
  });

  app.openapi(revealUser, async (c) => {
    // Counted before the reveal, refused or not, so a burst can't outrun it (CL 107 H2).
    await enforceLimit(deps.db, deps.clock, `admin-reveal:${staffOf(c).id}`, {
      limit: ADMIN_LIMITS.revealsPerStaffPerHour,
      windowMs: HOUR_MS,
    });
    const { id } = c.req.valid('param');
    const { reason, ...request } = c.req.valid('json');
    return c.json(await usersService.revealContact(deps, id, request, actionOf(c, reason)), 200);
  });

  app.openapi(revokeSessions, async (c) => {
    const { id } = c.req.valid('param');
    await usersService.revokeAllSessions(deps, id, actionOf(c, c.req.valid('json').reason));
    return c.body(null, 204);
  });

  app.openapi(unlockOtp, async (c) => {
    const { id } = c.req.valid('param');
    await usersService.unlockOtp(deps, id, actionOf(c, c.req.valid('json').reason));
    return c.body(null, 204);
  });

  app.openapi(adjustCoins, async (c) => {
    const result = await usersService.adjustMemberCoins(
      deps,
      c.req.valid('json'),
      c.req.valid('header')['idempotency-key'],
      { staff: staffOf(c), requestId: c.get('requestId') },
    );
    return c.json(result, 200);
  });

  app.openapi(listPrivacyRequests, async (c) => {
    return c.json(await privacy.listPrivacyRequests(deps, c.req.valid('query')), 200);
  });

  app.openapi(retryPrivacyRequest, async (c) => {
    const { id } = c.req.valid('param');
    const { reason } = c.req.valid('json');
    return c.json(await privacy.retryPrivacyRequest(deps, id, actionOf(c, reason)), 200);
  });

  app.openapi(listReferralReviews, async (c) => {
    return c.json(await referrals.listReferralReviews(deps, c.req.valid('query')), 200);
  });

  app.openapi(decideReferral, async (c) => {
    const { id } = c.req.valid('param');
    const { decision, reason } = c.req.valid('json');
    return c.json(await referrals.decideReferral(deps, id, decision, actionOf(c, reason)), 200);
  });

  app.openapi(listPrivacyNotes, async (c) => {
    const { id } = c.req.valid('param');
    return c.json(await privacy.listPrivacyNotes(deps, id, c.req.valid('query')), 200);
  });

  app.openapi(addPrivacyNote, async (c) => {
    const { id } = c.req.valid('param');
    const note = await privacy.addPrivacyNote(deps, id, c.req.valid('json').note, {
      staff: staffOf(c),
      requestId: c.get('requestId'),
    });
    return c.json(note, 201);
  });

  app.openapi(withdrawConsent, async (c) => {
    const { id, type } = c.req.valid('param');
    const { reason, ticketRef } = c.req.valid('json');
    await privacy.withdrawConsent(deps, id, type, ticketRef, actionOf(c, reason));
    return c.body(null, 204);
  });

  app.openapi(getAdminConfig, async (c) => {
    return c.json(await configService.getConfig(deps), 200);
  });

  app.openapi(publishConfig, async (c) => {
    const { reason, ...draft } = c.req.valid('json');
    return c.json(await configService.publishConfig(deps, draft, actionOf(c, reason)), 200);
  });

  app.openapi(listConfigVersions, async (c) => {
    return c.json(await configService.listConfigVersions(deps, c.req.valid('query')), 200);
  });

  app.openapi(getConfigSchema, (c) => c.json(configService.configSchema(), 200));

  app.openapi(listConfigKeyHistory, async (c) => {
    const { key } = c.req.valid('param');
    return c.json(await configService.listConfigKeyHistory(deps, key, c.req.valid('query')), 200);
  });

  app.openapi(listContent, async (c) => {
    return c.json(await contentService.listContent(deps, c.req.valid('query')), 200);
  });

  app.openapi(putContent, async (c) => {
    const { key } = c.req.valid('param');
    const saved = await contentService.saveContent(deps, key, c.req.valid('json'), {
      staff: staffOf(c),
      requestId: c.get('requestId'),
    });
    return c.json(saved, 200);
  });

  app.openapi(publishContent, async (c) => {
    const { key } = c.req.valid('param');
    const { reason, ...input } = c.req.valid('json');
    return c.json(await contentService.publishContent(deps, key, input, actionOf(c, reason)), 200);
  });

  app.openapi(rollbackContent, async (c) => {
    const { key } = c.req.valid('param');
    const { reason, ...input } = c.req.valid('json');
    return c.json(await contentService.rollbackContent(deps, key, input, actionOf(c, reason)), 200);
  });

  app.openapi(listContentVersions, async (c) => {
    const { key } = c.req.valid('param');
    return c.json(await contentService.listContentVersions(deps, key, c.req.valid('query')), 200);
  });

  app.openapi(listAudit, async (c) => {
    return c.json(await audit.listAudit(deps, c.req.valid('query')), 200);
  });

  app.openapi(exportAudit, async (c) => {
    const csv = await audit.exportAudit(deps, c.req.valid('query'), {
      staff: staffOf(c),
      requestId: c.get('requestId'),
    });
    // The IST calendar day (apps/api CLAUDE.md), not the UTC one.
    const day = istDate(deps.clock.now());
    return c.body(csv, 200, {
      'content-type': 'text/csv; charset=utf-8',
      'content-disposition': `attachment; filename="paisaroll-audit-${day}.csv"`,
    });
  });

  app.openapi(listStaff, async (c) => {
    return c.json(await staffService.listStaff(deps, c.req.valid('query')), 200);
  });

  app.openapi(createStaff, async (c) => {
    const { reason, ...body } = c.req.valid('json');
    return c.json(await staffService.createStaff(deps, body, actionOf(c, reason)), 201);
  });

  app.openapi(updateStaff, async (c) => {
    const { id } = c.req.valid('param');
    const { reason, ...change } = c.req.valid('json');
    return c.json(await staffService.updateStaff(deps, id, change, actionOf(c, reason)), 200);
  });

  return app;
}
