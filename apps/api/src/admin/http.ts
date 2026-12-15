import { OpenAPIHono } from '@hono/zod-openapi';
import type { StaffRole } from '@paisaroll/contracts/admin';
import type { z } from '@hono/zod-openapi';
import type { Context } from 'hono';
import { AppError, errors } from '../core/errors';
import type { HonoEnv } from '../core/http';

/** The signed-in staff member, set once per request by `authenticateStaff`. */
export interface StaffContext {
  /** `staff_users.id`. The audit log records this, never the email. */
  id: string;
  email: string;
  role: z.infer<typeof StaffRole>;
}

export interface AdminEnv {
  Variables: HonoEnv['Variables'] & { staff: StaffContext | undefined };
}

/** An admin router whose request-validation failures use the contracts' ErrorResponse shape. */
export function createAdminRouter() {
  return new OpenAPIHono<AdminEnv>({
    defaultHook: (result, c) => {
      if (!result.success) {
        const err = errors.invalidRequest();
        const requestId = c.get('requestId');
        return c.json(
          { error: { code: err.code, message: err.message, ...(requestId ? { requestId } : {}) } },
          400,
        );
      }
    },
  });
}

export type AdminRouter = ReturnType<typeof createAdminRouter>;

/** Not in `core/errors.ts` (WS2's). Every code is in the contract's `ErrorCode` (CC-1 F). */
export const adminErrors = {
  forbidden: () => new AppError(403, 'forbidden', "You don't have access to this."),
  versionConflict: () =>
    new AppError(409, 'version_conflict', 'Someone changed this first. Reload to see the latest.'),
  referralNotPending: () =>
    new AppError(
      409,
      'referral_not_pending',
      'This referral was already decided. Reload to see it.',
    ),
  staffExists: () =>
    new AppError(409, 'staff_exists', 'Someone with this email is already on the staff list.'),
  lastAdmin: () =>
    new AppError(409, 'last_admin', 'This would leave no active admin. Add another admin first.'),
};

/** The caller on an admin route. The middleware guarantees it is set. */
export function staffOf(c: Context<AdminEnv>): StaffContext {
  const staff = c.get('staff');
  if (!staff) throw errors.unauthorized();
  return staff;
}
