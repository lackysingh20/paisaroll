import { useQueryClient, type QueryClient } from '@tanstack/react-query';
import {
  createRootRouteWithContext,
  createRoute,
  createRouter,
  Link,
  Outlet,
  redirect,
  type RouterHistory,
} from '@tanstack/react-router';
import { ApiError, type StaffRole } from './api/client';
import { can, meQuery, useMe } from './auth';
import { ErrorView, Loading } from './components/ui';
import { AuditLog, IST_DAY, type AuditSearch } from './screens/AuditLog';
import { ConfigScreen } from './screens/Config';
import { ContentScreen } from './screens/Content';
import { PRIVACY_STATUSES, PrivacyQueue, type PrivacyStatus } from './screens/PrivacyQueue';
import { ReferralReview } from './screens/ReferralReview';
import { StaffScreen } from './screens/Staff';
import { UserDetail, type DetailTab } from './screens/UserDetail';
import { UserSearch } from './screens/UserSearch';

interface RouterContext {
  queryClient: QueryClient;
}

const ROLE_LABEL: Record<StaffRole, string> = {
  viewer: 'Viewer',
  support: 'Support',
  admin: 'Admin',
};

const NAV: readonly { to: string; label: string; role: StaffRole }[] = [
  { to: '/users', label: 'Users', role: 'viewer' },
  { to: '/privacy-requests', label: 'Privacy requests', role: 'viewer' },
  { to: '/referrals/review', label: 'Referrals', role: 'viewer' },
  { to: '/config', label: 'Config', role: 'viewer' },
  { to: '/content', label: 'Content', role: 'viewer' },
  { to: '/audit', label: 'Audit log', role: 'viewer' },
  { to: '/staff', label: 'Staff', role: 'admin' },
];

function Layout() {
  const me = useMe();
  return (
    <>
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <header className="topbar">
        <span className="brand">PaisaRoll admin</span>
        <nav aria-label="Main">
          <ul>
            {NAV.filter((item) => can(me.role, item.role)).map((item) => (
              <li key={item.to}>
                <Link to={item.to} activeProps={{ className: 'active', 'aria-current': 'page' }}>
                  {item.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <p className="who">
          {me.email} <span className="badge">{ROLE_LABEL[me.role]}</span>
        </p>
      </header>
      <main id="main" tabIndex={-1}>
        <Outlet />
      </main>
      <footer className="footer">
        Internal tool. Every change and every reveal is recorded in the audit log.
      </footer>
    </>
  );
}

/** Shown when the sign-in itself fails: an expired IAP session (401) or someone who isn't staff. */
function SignInError({ error }: { error: unknown }) {
  const notStaff = error instanceof ApiError && error.status === 403;
  return (
    <main id="main" className="signin-error">
      <h1>PaisaRoll admin</h1>
      {notStaff ? (
        <p role="alert">
          This Google account isn&apos;t set up for the admin console. Ask an admin to add you.
        </p>
      ) : (
        <ErrorView error={error} onRetry={() => window.location.reload()} />
      )}
    </main>
  );
}

const rootRoute = createRootRouteWithContext<RouterContext>()({
  // Every screen needs the staff member and their role first (admin-api `GET /admin/me`).
  beforeLoad: async ({ context }) => {
    await context.queryClient.ensureQueryData(meQuery);
  },
  component: Layout,
  pendingComponent: () => (
    <main id="main">
      <Loading />
    </main>
  ),
  errorComponent: SignInError,
  notFoundComponent: () => <p className="state">Page not found.</p>,
});

const indexRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/',
  beforeLoad: () => {
    throw redirect({ to: '/users' });
  },
});

const str = (v: unknown) => (typeof v === 'string' && v ? v : undefined);
/** Every page's error boundary. The answer that broke the page is dropped, so a retry asks again. */
function RouteError({ error, reset }: { error: unknown; reset: () => void }) {
  const queryClient = useQueryClient();
  const retry = () => {
    queryClient.removeQueries({ predicate: (q) => q.queryKey[0] !== meQuery.queryKey[0] });
    reset();
  };
  return <ErrorView error={error} onRetry={retry} />;
}

const usersRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/users',
  component: UserSearch,
});

const TABS: readonly DetailTab[] = [
  'profile',
  'devices',
  'consents',
  'tracker',
  'coins',
  'referrals',
  'notifications',
  'privacy',
];
const userRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/users/$id',
  validateSearch: (s: Record<string, unknown>): { tab?: DetailTab } => {
    const tab = TABS.find((t) => t === s.tab);
    return tab ? { tab } : {};
  },
  component: function UserRoute() {
    const { id } = userRoute.useParams();
    const { tab } = userRoute.useSearch();
    return <UserDetail id={id} tab={tab ?? 'profile'} />;
  },
});

const privacyRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/privacy-requests',
  validateSearch: (
    s: Record<string, unknown>,
  ): { kind?: 'export' | 'delete'; status?: PrivacyStatus } => {
    const status = PRIVACY_STATUSES.find((v) => v === s.status);
    return {
      ...(s.kind === 'export' || s.kind === 'delete' ? { kind: s.kind } : {}),
      ...(status ? { status } : {}),
    };
  },
  component: function PrivacyRoute() {
    const { kind, status } = privacyRoute.useSearch();
    return <PrivacyQueue kind={kind} status={status} />;
  },
});

const referralsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/referrals/review',
  component: ReferralReview,
});

const configRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/config',
  component: ConfigScreen,
});

const CONTENT_KINDS = [
  'faq',
  'insight',
  'notification',
  'legal',
  'template',
  'system_gate',
] as const;
const contentRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/content',
  validateSearch: (s: Record<string, unknown>): { kind?: (typeof CONTENT_KINDS)[number] } => {
    const kind = CONTENT_KINDS.find((k) => k === s.kind);
    return kind ? { kind } : {};
  },
  component: function ContentRoute() {
    return <ContentScreen kind={contentRoute.useSearch().kind} />;
  },
});

const auditRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/audit',
  validateSearch: (s: Record<string, unknown>): AuditSearch => {
    const day = (v: unknown) => {
      const d = str(v);
      return d && IST_DAY.test(d) ? d : undefined;
    };
    const found = {
      targetUserId: str(s.targetUserId),
      actor: str(s.actor),
      action: str(s.action),
      from: day(s.from),
      to: day(s.to),
    };
    return Object.fromEntries(Object.entries(found).filter(([, v]) => v)) as AuditSearch;
  },
  component: function AuditRoute() {
    return <AuditLog search={auditRoute.useSearch()} />;
  },
});

const staffRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/staff',
  component: StaffScreen,
});

const routeTree = rootRoute.addChildren([
  indexRoute,
  usersRoute,
  userRoute,
  privacyRoute,
  referralsRoute,
  configRoute,
  contentRoute,
  auditRoute,
  staffRoute,
]);

export function createAppRouter(queryClient: QueryClient, history?: RouterHistory) {
  return createRouter({
    routeTree,
    context: { queryClient },
    ...(history ? { history } : {}),
    defaultPreload: false,
    defaultErrorComponent: RouteError,
  });
}

declare module '@tanstack/react-router' {
  interface Register {
    router: ReturnType<typeof createAppRouter>;
  }
}
