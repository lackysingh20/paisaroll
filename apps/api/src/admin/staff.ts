import { schema } from '@paisaroll/db';
import { and, asc, eq, isNull, sql } from 'drizzle-orm';
import type { MiddlewareHandler } from 'hono';
import { isUniqueViolation } from '../core/db';
import { errors } from '../core/errors';
import { pageOfList, type PageRequest } from '../core/paging';
import { writeAudit } from './audit';
import type { AdminDeps } from './deps';
import { adminErrors, staffOf, type AdminEnv, type StaffContext } from './http';
import { IAP_HEADER, type IapIdentity } from './iap';
import { hasRole } from './roles';
import type { StaffAction } from './users';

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

// ---- A-11 staff and roles (PRD §13.11; auth-sessions §8) ----
// These manage `staff_users` only. The IAP allow-list stays in WS4's Terraform: removing someone
// there ends their access at the edge, switching them off here ends it in admin-api.

const toStaffUser = (row: StaffRow) => ({
  id: row.id,
  email: row.email,
  role: row.role,
  active: row.active,
  signedIn: row.sub !== null,
  createdAt: row.createdAt.toISOString(),
  createdBy: row.createdBy,
});

/** A-11: every staff member, oldest first. The Google `sub` itself is never returned. */
export async function listStaff(deps: AdminDeps, page: PageRequest) {
  const all = await deps.db.select().from(staffUsers);
  const { rows, nextCursor } = pageOfList(all, page, ['asc', 'asc'], (s) => [
    s.createdAt.toISOString(),
    s.id,
  ]);
  return { items: rows.map(toStaffUser), nextCursor };
}

/**
 * A-11: adds a staff member by email; their `sub` is bound at first sign-in (`resolveStaff`).
 * The email is unique regardless of case (409 `staff_exists`). The audit row names the new staff
 * ID, never the email: the audit log holds no personal data.
 */
export async function createStaff(
  deps: AdminDeps,
  body: { email: string; role: StaffRow['role'] },
  action: StaffAction,
) {
  try {
    return await deps.db.transaction(async (tx) => {
      const now = deps.clock.now();
      const [row] = await tx
        .insert(staffUsers)
        .values({
          email: body.email,
          role: body.role,
          active: true,
          createdAt: now,
          createdBy: action.staff.email,
        })
        .returning();
      if (!row) throw new Error('staff insert returned nothing');
      await writeAudit(tx, {
        ...action,
        action: 'staff.create',
        at: now,
        details: { staffId: row.id, role: row.role },
      });
      return toStaffUser(row);
    });
  } catch (err) {
    if (isUniqueViolation(err, 'staff_users_email_key')) throw adminErrors.staffExists();
    throw err;
  }
}

/**
 * A-11: changes someone's role or switches them off or on. Staff can't change their own row
 * (403). Every active admin row is locked first, so two admins demoting each other at once can't
 * both succeed: a change that would leave no active admin is 409 `last_admin`.
 */
export async function updateStaff(
  deps: AdminDeps,
  id: string,
  change: { role?: StaffRow['role'] | undefined; active?: boolean | undefined },
  action: StaffAction,
) {
  if (change.role === undefined && change.active === undefined) throw errors.invalidRequest();
  return deps.db.transaction(async (tx) => {
    const admins = await tx
      .select({ id: staffUsers.id })
      .from(staffUsers)
      .where(and(eq(staffUsers.role, 'admin'), eq(staffUsers.active, true)))
      .orderBy(asc(staffUsers.id))
      .for('update');
    const [row] = await tx.select().from(staffUsers).where(eq(staffUsers.id, id)).for('update');
    if (!row) throw errors.notFound();
    // Compare the stored ids: the caller may write a UUID in capitals.
    if (row.id === action.staff.id) throw adminErrors.forbidden();
    const role = change.role ?? row.role;
    const active = change.active ?? row.active;
    const left =
      admins.filter((a) => a.id !== row.id).length + (role === 'admin' && active ? 1 : 0);
    if (left === 0) throw adminErrors.lastAdmin();
    // Switching off starts the 3-year retention clock (retention.md §3.1); switching on stops it.
    const deactivatedAt =
      active === row.active ? row.deactivatedAt : active ? null : deps.clock.now();
    const [updated] = await tx
      .update(staffUsers)
      .set({ role, active, deactivatedAt })
      .where(eq(staffUsers.id, id))
      .returning();
    await writeAudit(tx, {
      ...action,
      action: 'staff.update',
      at: deps.clock.now(),
      details: {
        staffId: row.id,
        role,
        active,
        previousRole: row.role,
        previousActive: row.active,
      },
    });
    return toStaffUser(updated!);
  });
}
