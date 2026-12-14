import { queryOptions, useSuspenseQuery } from '@tanstack/react-query';
import { api, unwrap, type StaffRole } from './api/client';

const RANK: Record<StaffRole, number> = { viewer: 0, support: 1, admin: 2 };

/**
 * The console hides what a role can't do, and admin-api still refuses it (roles.ts there).
 * Roles are cumulative: support can do everything viewer can, admin everything support can.
 */
export const can = (role: StaffRole, needed: StaffRole) => RANK[role] >= RANK[needed];

export const meQuery = queryOptions({
  queryKey: ['me'],
  queryFn: () => unwrap(api.GET('/admin/me')),
  staleTime: 5 * 60_000,
});

/** The signed-in staff member. The root route loads it before any screen renders. */
export function useMe() {
  return useSuspenseQuery(meQuery).data;
}

/** Shows `children` only to staff with at least `role`. */
export function IfRole({ role, children }: { role: StaffRole; children: React.ReactNode }) {
  const me = useMe();
  return can(me.role, role) ? <>{children}</> : null;
}
