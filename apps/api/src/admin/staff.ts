import { schema } from '@paisaroll/db';
import { and, eq, isNull, sql } from 'drizzle-orm';
import type { MiddlewareHandler } from 'hono';
import { errors } from '../core/errors';
import { writeAudit } from './audit';
import type { AdminDeps } from './deps';
import { adminErrors, staffOf, type AdminEnv, type StaffContext } from './http';
import { IAP_HEADER, type IapIdentity } from './iap';
import { hasRole } from './roles';

const { staffUsers } = schema;
type StaffRow = typeof staffUsers.$inferSelect;

const toContext = (row: StaffRow): StaffContext => ({
  id: row.id,
  email: row.email,
  role: row.role,
});

/**
 * Maps a verified IAP identity to a staff member (auth-sessions §8). Looked up by `sub`, the
 * stable Google account ID. On first sign-in, a row added by email with no `sub` yet is bound to
 * this `sub` (PROPOSED), and the binding is audited. Unknown, inactive, or an email already bound
 * to another Google account → 403.
 */
export async function resolveStaff(
  deps: AdminDeps,
  identity: IapIdentity,
  requestId: string,
): Promise<StaffContext> {
  const findBySub = async () => {
    const [row] = await deps.db
      .select()
      .from(staffUsers)
      .where(eq(staffUsers.sub, identity.sub))
      .limit(1);
    if (row && !row.active) throw adminErrors.forbidden();
    return row ? toContext(row) : null;
  };

  const known = await findBySub();
  if (known) return known;

  const bound = await deps.db.transaction(async (tx) => {
    const [row] = await tx
      .update(staffUsers)
      .set({ sub: identity.sub })
      .where(
        and(
          sql`lower(${staffUsers.email}) = lower(${identity.email})`,
          isNull(staffUsers.sub),
          eq(staffUsers.active, true),
        ),
      )
      .returning();
    if (!row) return null;
    const staff = toContext(row);
    await writeAudit(tx, {
      staff,
      action: 'staff.bind',
      requestId,
      at: deps.clock.now(),
      reason: 'First sign-in through IAP',
    });
    return staff;
  });
  if (bound) {
    deps.logger.info({ code: 'staff_bound' }, 'staff account bound at first sign-in');
    return bound;
  }
  // A concurrent first request may have bound it a moment ago.
  const raced = await findBySub();
  if (raced) return raced;
  throw adminErrors.forbidden();
}

/**
 * Runs before every `/admin/*` route: verifies IAP's signed header and resolves the staff member
 * once per request. A missing or bad assertion is 401; a valid one for someone who isn't active
 * staff is 403.
 */
export function authenticateStaff(deps: AdminDeps): MiddlewareHandler<AdminEnv> {
  return async (c, next) => {
    if (!c.get('staff')) {
      const assertion = c.req.header(IAP_HEADER);
      if (!assertion) throw errors.unauthorized();
      const identity = await deps.iap.verify(assertion);
      c.set('staff', await resolveStaff(deps, identity, c.get('requestId')));
    }
    await next();
  };
}

/** Refuses the request unless the staff member's role is at least `role`. */
export function requireRole(role: StaffContext['role']): MiddlewareHandler<AdminEnv> {
  return async (c, next) => {
    if (!hasRole(staffOf(c), role)) throw adminErrors.forbidden();
    await next();
  };
}
