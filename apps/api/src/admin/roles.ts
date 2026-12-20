import type { RouteConfig } from '@hono/zod-openapi';
import type { StaffContext } from './http';

type Role = StaffContext['role'];

/** Roles are cumulative: support can do everything viewer can, admin everything support can. */
const RANK: Record<Role, number> = { viewer: 0, support: 1, admin: 2 };

export function hasRole(staff: Pick<StaffContext, 'role'>, needed: Role): boolean {
  return RANK[staff.role] >= RANK[needed];
}

/**
 * The lowest role each admin operation needs (auth-sessions §8 split, PRD §13.1; PROPOSED, WS10
 * owns the final mapping). Coins and config publish are admin-only until the owner decides (WS-10
 * status, open question 1). A content save is a draft since CC-1 D, which support may edit (PRD
 * §13.1 "edit drafts"; the contract's "support or admin"); publishing and roll back stay admin.
 */
export const MIN_ROLE: Readonly<Record<string, Role>> = {
  adminGetMe: 'viewer',
  adminSearchUsers: 'viewer',
  adminGetUser: 'viewer',
  adminRevealUser: 'support',
  adminRevokeSessions: 'support',
  adminUnlockOtp: 'support',
  adminListPrivacyRequests: 'viewer',
  adminAdjustCoins: 'admin',
  adminListReferralReviews: 'viewer',
  adminDecideReferral: 'support',
  adminGetConfig: 'viewer',
  adminPublishConfig: 'admin',
  adminListContent: 'viewer',
  adminPutContent: 'support',
  adminListAudit: 'viewer',
  adminFindUser: 'viewer',
  adminGetUserTracker: 'viewer',
  adminListUserCoins: 'viewer',
  adminListUserReferrals: 'viewer',
  adminListUserNotifications: 'viewer',
  adminWithdrawConsent: 'support',
  adminRetryPrivacyRequest: 'support',
  adminListPrivacyNotes: 'support',
  adminAddPrivacyNote: 'support',
  adminListConfigVersions: 'viewer',
  adminGetConfigSchema: 'viewer',
  adminListConfigKeyHistory: 'viewer',
  adminPublishContent: 'admin',
  adminRollbackContent: 'admin',
  adminListContentVersions: 'viewer',
  adminExportAudit: 'admin',
  adminListStaff: 'admin',
  adminCreateStaff: 'admin',
  adminUpdateStaff: 'admin',
};

/** Fails at start-up when a secured route has no role, so a new operation can't ship unguarded. */
export function minRoleFor(route: RouteConfig): Role {
  const role = route.operationId ? MIN_ROLE[route.operationId] : undefined;
  if (!role) throw new Error(`admin route ${route.method} ${route.path} has no role in MIN_ROLE`);
  return role;
}
