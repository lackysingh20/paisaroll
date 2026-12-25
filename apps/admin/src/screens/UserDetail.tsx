import { useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useCanGoBack, useNavigate } from '@tanstack/react-router';
import { useEffect, useRef, useState } from 'react';
import { api, unwrap, type Schemas } from '../api/client';
import { can, IfRole, useMe } from '../auth';
import { LoadMore, nextCursor } from '../components/paging';
import { Empty, ErrorView, Loading, PageHeader } from '../components/ui';
import { formatCount, formatDate, formatDateTime } from '../format';
import {
  COIN_REASON_LABEL,
  CONSENT_LABEL,
  PRIVACY_KIND_LABEL,
  PRIVACY_STATUS_LABEL,
  REFERRAL_FLAG_LABEL,
  STATUS_LABEL,
  USER_REFERRAL_STATUS_LABEL,
} from './labels';
import {
  CoinAdjustDialog,
  ReasonActionDialog,
  REVEAL_FIELD_LABEL,
  RevealDialog,
  WithdrawConsentDialog,
  type RevealField,
} from './user-dialogs';

type User = Schemas['AdminUserDetail'];
/** Values revealed on this screen, each with the moment it is masked again. Never cached or stored. */
type Revealed = Partial<Record<RevealField, { value: string | null; until: Date }>>;
export type DetailTab =
  | 'profile'
  | 'devices'
  | 'consents'
  | 'tracker'
  | 'coins'
  | 'referrals'
  | 'notifications'
  | 'privacy';

/** PROPOSED (PRD §13.3; WS-10 open question 3): how long revealed values stay on screen. */
export const REVEAL_MS = 5 * 60_000;

const TABS: { id: DetailTab; label: string }[] = [
  { id: 'profile', label: 'Profile' },
  { id: 'devices', label: 'Sessions & devices' },
  { id: 'consents', label: 'Consents' },
  { id: 'tracker', label: 'Tracker' },
  { id: 'coins', label: 'Coins' },
  { id: 'referrals', label: 'Referrals' },
  { id: 'notifications', label: 'Notifications' },
  { id: 'privacy', label: 'Privacy requests' },
];

type DialogName = 'revoke' | 'unlock' | 'coins';

export const userQuery = (id: string) => ({
  queryKey: ['user', id],
  queryFn: () => unwrap(api.GET('/admin/users/{id}', { params: { path: { id } } })),
});

/**
 * A-02 (PRD §13.3): the masked support view, with the tracker summary, coin ledger, referrals and
 * notifications log tabs (CC-1 C). Nothing here shows an amount, an entry or a score.
 */
export function UserDetail({ id, tab }: { id: string; tab: DetailTab }) {
  const me = useMe();
  const queryClient = useQueryClient();
  const user = useQuery(userQuery(id));
  const [dialog, setDialog] = useState<DialogName | null>(null);
  const [revealing, setRevealing] = useState<RevealField | null>(null);
  const [revealed, setRevealed] = useState<Revealed>({});
  const [notice, setNotice] = useState('');
  const panel = useRef<HTMLElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const fromAnotherPage = useCanGoBack();
  const loaded = user.data !== undefined;

  // The link that opened this member is gone, so focus would stay at the top of the page. Someone
  // who has moved on while it loaded keeps their place.
  useEffect(() => {
    if (fromAnotherPage && loaded && document.activeElement === document.body) {
      heading.current?.focus();
    }
  }, [fromAnotherPage, loaded]);

  // A revealed value replaces its Reveal button, so there is no opener for focus to return to.
  useEffect(() => {
    if (revealing === null && document.activeElement === document.body) {
      if (Object.keys(revealed).length > 0) panel.current?.focus();
    }
  }, [revealing, revealed]);

  // Each field is masked again REVEAL_MS after its own reveal.
  useEffect(() => {
    const times = Object.values(revealed).map((r) => r.until.getTime());
    if (times.length === 0) return;
    const timer = setTimeout(
      () =>
        setRevealed((current) =>
          Object.fromEntries(
            Object.entries(current).filter(([, r]) => r.until.getTime() > Date.now()),
          ),
        ),
      Math.min(...times) - Date.now(),
    );
    return () => clearTimeout(timer);
  }, [revealed]);

  // Recording a withdrawal takes away the button it was opened from.
  useEffect(() => {
    if (notice && document.activeElement === document.body) panel.current?.focus();
  }, [notice, user.dataUpdatedAt]);

  if (user.isPending) return <Loading />;
  if (user.isError) return <ErrorView error={user.error} onRetry={() => void user.refetch()} />;
  const u = user.data;
  const refresh = () => queryClient.invalidateQueries({ queryKey: ['user', id] });
  const close = () => setDialog(null);

  return (
    <>
      <PageHeader title={`User ${u.phoneMasked}`} headingRef={heading}>
        <p className="muted">
          {STATUS_LABEL[u.status]} · joined {formatDate(u.createdAt)} ·{' '}
          <Link to="/audit" search={{ targetUserId: u.id }}>
            Audit log for this user
          </Link>
        </p>
      </PageHeader>
      <p className="sr-only" role="status" aria-live="polite">
        {notice}
      </p>
      {notice ? <p className="notice">{notice}</p> : null}

      <Tabs current={tab} userId={id} />
      <section
        ref={panel}
        role="tabpanel"
        id={`panel-${tab}`}
        aria-labelledby={`tab-${tab}`}
        tabIndex={0}
        className="panel"
      >
        {tab === 'profile' ? (
          <Profile
            user={u}
            revealed={revealed}
            onReveal={can(me.role, 'support') ? setRevealing : undefined}
            onHide={() => {
              setRevealed({});
              panel.current?.focus();
            }}
          />
        ) : tab === 'devices' ? (
          <Devices
            user={u}
            onRevoke={() => setDialog('revoke')}
            onUnlock={() => setDialog('unlock')}
          />
        ) : tab === 'consents' ? (
          <Consents
            user={u}
            onWithdrawn={(label) => {
              setNotice(`Withdrawal recorded: ${label}.`);
              void refresh();
            }}
          />
        ) : tab === 'coins' ? (
          <Coins user={u} onAdjust={() => setDialog('coins')} />
        ) : tab === 'referrals' ? (
          <Referrals userId={u.id} />
        ) : tab === 'tracker' ? (
          <Tracker userId={u.id} />
        ) : tab === 'notifications' ? (
          <Notifications userId={u.id} />
        ) : (
          <PrivacyRequests user={u} />
        )}
      </section>

      <RevealDialog
        userId={id}
        field={revealing}
        onClose={() => setRevealing(null)}
        onRevealed={(field, contact) =>
          setRevealed((current) => ({
            ...current,
            [field]: { value: contact[field] ?? null, until: new Date(Date.now() + REVEAL_MS) },
          }))
        }
      />
      <ReasonActionDialog
        title="Sign out everywhere"
        description="The user is signed out on every device and must sign in again with a code."
        confirmLabel="Sign out everywhere"
        danger
        open={dialog === 'revoke'}
        onClose={close}
        onDone={() => {
          setNotice('Signed out on every device.');
          void refresh();
        }}
        run={(reason) =>
          unwrap(
            api.POST('/admin/users/{id}/sessions/revoke', {
              params: { path: { id } },
              body: { reason },
            }),
          )
        }
      />
      <ReasonActionDialog
        title="Unlock OTP"
        description="Clears the 15-minute lock after wrong codes, so the user can try again now."
        confirmLabel="Unlock"
        open={dialog === 'unlock'}
        onClose={close}
        onDone={() => {
          setNotice('OTP unlocked.');
          void refresh();
        }}
        run={(reason) =>
          unwrap(
            api.POST('/admin/users/{id}/otp/unlock', {
              params: { path: { id } },
              body: { reason },
            }),
          )
        }
      />
      <CoinAdjustDialog
        userId={id}
        balance={u.coinBalance}
        open={dialog === 'coins'}
        onClose={close}
        onDone={(balance) => {
          setNotice(`Coins adjusted. New balance: ${formatCount(balance)}.`);
          void refresh();
        }}
      />
    </>
  );
}

/** WAI-ARIA tabs: arrow keys, Home and End move between tabs; the tab is kept in the URL. */
function Tabs({ current, userId }: { current: DetailTab; userId: string }) {
  const navigate = useNavigate();
  const refs = useRef<Partial<Record<DetailTab, HTMLButtonElement | null>>>({});
  const select = (tab: DetailTab, focus = false) => {
    void navigate({ to: '/users/$id', params: { id: userId }, search: { tab }, replace: true });
    if (focus) refs.current[tab]?.focus();
  };
  const onKeyDown = (e: React.KeyboardEvent) => {
    const i = TABS.findIndex((t) => t.id === current);
    const next =
      e.key === 'ArrowRight'
        ? (i + 1) % TABS.length
        : e.key === 'ArrowLeft'
          ? (i - 1 + TABS.length) % TABS.length
          : e.key === 'Home'
            ? 0
            : e.key === 'End'
              ? TABS.length - 1
              : null;
    if (next === null) return;
    e.preventDefault();
    select(TABS[next]!.id, true);
  };
  return (
    <div role="tablist" aria-label="User details" className="tabs" onKeyDown={onKeyDown}>
      {TABS.map((t) => (
        <button
          key={t.id}
          ref={(el) => {
            refs.current[t.id] = el;
          }}
          type="button"
          role="tab"
          id={`tab-${t.id}`}
          aria-selected={t.id === current}
          aria-controls={`panel-${t.id}`}
          tabIndex={t.id === current ? 0 : -1}
          onClick={() => select(t.id)}
        >
          {t.label}
        </button>
      ))}
    </div>
  );
}

function Profile({
  user,
  revealed,
  onReveal,
  onHide,
}: {
  user: User;
  revealed: Revealed;
  onReveal: ((field: RevealField) => void) | undefined;
  onHide: () => void;
}) {
  const masked: Record<RevealField, string | null> = {
    phone: user.phoneMasked,
    name: user.nameInitials,
    email: user.emailMasked,
  };
  const canReveal = onReveal && user.status !== 'deleted';
  const shown = Object.values(revealed);
  const row = (field: RevealField, label: string) => {
    const r = revealed[field];
    return (
      <>
        <dt>{label}</dt>
        <dd>
          {r ? (r.value ?? '—') : (masked[field] ?? '—')}
          {!r && canReveal && masked[field] !== null ? (
            <>
              {' '}
              <button
                type="button"
                className="link"
                aria-label={`Reveal ${REVEAL_FIELD_LABEL[field]}`}
                onClick={() => onReveal(field)}
              >
                Reveal
              </button>
            </>
          ) : null}
        </dd>
      </>
    );
  };
  return (
    <>
      <dl className="facts">
        {row('phone', 'Mobile')}
        {row('name', 'Name')}
        {row('email', 'Email')}
        <dt>Status</dt>
        <dd>{STATUS_LABEL[user.status]}</dd>
        <dt>Joined</dt>
        <dd>{formatDateTime(user.createdAt)}</dd>
      </dl>
      {shown.length > 0 ? (
        <p className="notice">
          Shown until{' '}
          {formatDateTime(new Date(Math.max(...shown.map((r) => r.until.getTime()))).toISOString())}
          .{' '}
          <button type="button" onClick={onHide}>
            Hide now
          </button>
        </p>
      ) : null}
    </>
  );
}

function Devices({
  user,
  onRevoke,
  onUnlock,
}: {
  user: User;
  onRevoke: () => void;
  onUnlock: () => void;
}) {
  return (
    <>
      <p>
        {user.otpLockedUntil
          ? `OTP locked until ${formatDateTime(user.otpLockedUntil)} after wrong codes.`
          : 'OTP is not locked.'}
      </p>
      <IfRole role="support">
        <div className="actions">
          <button type="button" className="danger" onClick={onRevoke}>
            Sign out everywhere
          </button>
          <button type="button" onClick={onUnlock}>
            Unlock OTP
          </button>
        </div>
      </IfRole>
      {user.devices.length === 0 ? (
        <Empty>No devices.</Empty>
      ) : (
        <table>
          <caption>Devices</caption>
          <thead>
            <tr>
              <th scope="col">Platform</th>
              <th scope="col">App version</th>
              <th scope="col">Last seen</th>
              <th scope="col">Signed in here</th>
            </tr>
          </thead>
          <tbody>
            {user.devices.map((d, i) => (
              <tr key={i}>
                <td>{d.platform === 'ios' ? 'iOS' : 'Android'}</td>
                <td>{d.appVersion}</td>
                <td>{formatDateTime(d.lastSeenAt)}</td>
                <td>{d.active ? 'Yes' : 'No'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </>
  );
}

/** Ended only by deleting the account (consents §4.9), or asked on every upload; the api refuses them. */
const NOT_WITHDRAWABLE: readonly Schemas['ConsentType'][] = [
  'terms_privacy',
  'account_updates',
  'statement_processing',
];

function Consents({ user, onWithdrawn }: { user: User; onWithdrawn: (label: string) => void }) {
  const me = useMe();
  const [withdrawing, setWithdrawing] = useState<Schemas['ConsentType'] | null>(null);
  const canWithdraw = can(me.role, 'support');
  return (
    <>
      <p className="muted">
        Staff can see consent but never give it for a user. Support can record a withdrawal the user
        asked for.
      </p>
      {user.consents.length === 0 ? (
        <Empty>No consent answers yet.</Empty>
      ) : (
        <table>
          <caption>Current consent</caption>
          <thead>
            <tr>
              <th scope="col">Purpose</th>
              <th scope="col">State</th>
              <th scope="col">Since</th>
              {canWithdraw ? <th scope="col">Withdraw</th> : null}
            </tr>
          </thead>
          <tbody>
            {user.consents.map((c) => (
              <tr key={c.type}>
                <td>{CONSENT_LABEL[c.type]}</td>
                <td>{c.status === 'granted' ? 'Given' : 'Withdrawn'}</td>
                <td>{formatDateTime(c.updatedAt)}</td>
                {canWithdraw ? (
                  <td>
                    {c.status === 'granted' && !NOT_WITHDRAWABLE.includes(c.type) ? (
                      <button
                        type="button"
                        aria-label={`Record withdrawal: ${CONSENT_LABEL[c.type]}`}
                        onClick={() => setWithdrawing(c.type)}
                      >
                        Record withdrawal
                      </button>
                    ) : null}
                  </td>
                ) : null}
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <WithdrawConsentDialog
        userId={user.id}
        type={withdrawing}
        label={withdrawing ? CONSENT_LABEL[withdrawing] : ''}
        onClose={() => setWithdrawing(null)}
        onDone={() => onWithdrawn(withdrawing ? CONSENT_LABEL[withdrawing] : '')}
      />
    </>
  );
}

function Coins({ user, onAdjust }: { user: User; onAdjust: () => void }) {
  return (
    <>
      <p>
        Balance: <strong>{formatCount(user.coinBalance)} coins</strong>. Coins have no cash value.
      </p>
      <IfRole role="admin">
        <button type="button" onClick={onAdjust}>
          Adjust coins
        </button>
      </IfRole>
      <CoinLedger userId={user.id} />
    </>
  );
}

/** "staff:<id>" → "Staff" with a link to their audit entries; the rest in words. */
function actorLabel(actor: string) {
  if (actor.startsWith('staff:')) {
    return (
      <Link to="/audit" search={{ actor: actor.slice('staff:'.length) }}>
        Staff
      </Link>
    );
  }
  return actor === 'user' ? 'User' : 'PaisaRoll';
}

/** The coin ledger (PRD §13.3), newest first. Coins have no cash value. */
function CoinLedger({ userId }: { userId: string }) {
  const ledger = useInfiniteQuery({
    queryKey: ['user', userId, 'coins'],
    initialPageParam: undefined as string | undefined,
    getNextPageParam: nextCursor,
    queryFn: ({ pageParam }) =>
      unwrap(
        api.GET('/admin/users/{id}/coins', {
          params: {
            path: { id: userId },
            query: { limit: 25, ...(pageParam ? { cursor: pageParam } : {}) },
          },
        }),
      ),
  });
  if (ledger.isPending) return <Loading />;
  if (ledger.isError && !ledger.isFetchNextPageError) {
    return <ErrorView error={ledger.error} onRetry={() => void ledger.refetch()} />;
  }
  const items = ledger.data.pages.flatMap((p) => p.items);
  if (items.length === 0) return <Empty>No coin entries yet.</Empty>;
  return (
    <>
      <table>
        <caption>Coin ledger, newest first</caption>
        <thead>
          <tr>
            <th scope="col">Day</th>
            <th scope="col">Entry</th>
            <th scope="col">Coins</th>
            <th scope="col">Expires</th>
            <th scope="col">By</th>
          </tr>
        </thead>
        <tbody>
          {items.map((e) => (
            <tr key={e.id}>
              <td>{formatDate(e.on)}</td>
              <td>{COIN_REASON_LABEL[e.reason] ?? e.reason}</td>
              <td>{e.coins > 0 ? `+${formatCount(e.coins)}` : formatCount(e.coins)}</td>
              <td>{e.expiresOn ? formatDate(e.expiresOn) : '—'}</td>
              <td>{actorLabel(e.actor)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <LoadMore query={ledger} />
    </>
  );
}

/** Referrals as referrer and as friend (PRD §13.3): statuses and signals, never the other person. */
function Referrals({ userId }: { userId: string }) {
  const list = useInfiniteQuery({
    queryKey: ['user', userId, 'referrals'],
    initialPageParam: undefined as string | undefined,
    getNextPageParam: nextCursor,
    queryFn: ({ pageParam }) =>
      unwrap(
        api.GET('/admin/users/{id}/referrals', {
          params: {
            path: { id: userId },
            query: { limit: 25, ...(pageParam ? { cursor: pageParam } : {}) },
          },
        }),
      ),
  });
  if (list.isPending) return <Loading />;
  if (list.isError && !list.isFetchNextPageError) {
    return <ErrorView error={list.error} onRetry={() => void list.refetch()} />;
  }
  const items = list.data.pages.flatMap((p) => p.items);
  if (items.length === 0) return <Empty>No referrals.</Empty>;
  return (
    <>
      <table>
        <caption>Referrals, newest first</caption>
        <thead>
          <tr>
            <th scope="col">As</th>
            <th scope="col">Status</th>
            <th scope="col">Signals</th>
            <th scope="col">Started</th>
          </tr>
        </thead>
        <tbody>
          {items.map((r) => (
            <tr key={r.id}>
              <td>{r.side === 'referrer' ? 'Invited a friend' : 'Was invited'}</td>
              <td>
                {USER_REFERRAL_STATUS_LABEL[r.status]}
                {r.status === 'pending_review' ? (
                  <>
                    {' '}
                    <Link to="/referrals/review">Referral review</Link>
                  </>
                ) : null}
              </td>
              <td>
                {r.flags.length === 0
                  ? 'None'
                  : r.flags.map((f) => REFERRAL_FLAG_LABEL[f]).join(', ')}
              </td>
              <td>{formatDateTime(r.createdAt)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <LoadMore query={list} />
    </>
  );
}

const OUTDATED_LABEL: Record<
  NonNullable<Schemas['AdminUserTracker']['balanceOutdated']>,
  string
> = {
  salary_not_credited: 'Outdated: salary not logged yet this cycle',
  stale: 'Outdated: not updated for a while',
};

/** The tracker summary (PRD §13.3): cycle, freshness, streak and counts; never amounts or notes. */
function Tracker({ userId }: { userId: string }) {
  const tracker = useQuery({
    queryKey: ['user', userId, 'tracker'],
    queryFn: () =>
      unwrap(api.GET('/admin/users/{id}/tracker', { params: { path: { id: userId } } })),
  });
  if (tracker.isPending) return <Loading />;
  if (tracker.isError) {
    return <ErrorView error={tracker.error} onRetry={() => void tracker.refetch()} />;
  }
  const t = tracker.data;
  return (
    <dl className="facts">
      <dt>Current cycle</dt>
      <dd>
        {t.cycleStart && t.cycleEnd
          ? `${formatDate(t.cycleStart)} – ${formatDate(t.cycleEnd)}`
          : 'Tracker not set up yet.'}
      </dd>
      <dt>Balance</dt>
      <dd>
        {t.balanceUpdatedAt
          ? `${t.balanceOutdated ? OUTDATED_LABEL[t.balanceOutdated] : 'Up to date'} · last entered ${formatDateTime(t.balanceUpdatedAt)}`
          : '—'}
      </dd>
      <dt>Logging streak</dt>
      <dd>{`${formatCount(t.streak.current)} days (best ${formatCount(t.streak.best)})`}</dd>
      <dt>Last entry</dt>
      <dd>{t.lastEntryOn ? formatDate(t.lastEntryOn) : 'No entries yet.'}</dd>
      <dt>Entries</dt>
      <dd>{`${formatCount(t.entryCounts.total)} in total, ${formatCount(t.entryCounts.last30Days)} in the last 30 days`}</dd>
      <dt>Last sync</dt>
      <dd>{t.lastSyncAt ? formatDateTime(t.lastSyncAt) : 'No sync in the last 90 days.'}</dd>
    </dl>
  );
}

const CHANNEL_LABEL: Record<Schemas['AdminUserNotification']['channel'], string> = {
  push: 'Push',
  sms: 'SMS',
  whatsapp: 'WhatsApp',
};
const NOTIFICATION_STATUS_LABEL: Record<Schemas['AdminUserNotification']['status'], string> = {
  scheduled: 'Planned',
  sent: 'Sent',
  skipped: 'Not sent',
  failed: 'Failed',
};

/** The notifications log (PRD §13.3), newest first: catalogue code and outcome, never the text. */
function Notifications({ userId }: { userId: string }) {
  const log = useInfiniteQuery({
    queryKey: ['user', userId, 'notifications'],
    initialPageParam: undefined as string | undefined,
    getNextPageParam: nextCursor,
    queryFn: ({ pageParam }) =>
      unwrap(
        api.GET('/admin/users/{id}/notifications', {
          params: {
            path: { id: userId },
            query: { limit: 25, ...(pageParam ? { cursor: pageParam } : {}) },
          },
        }),
      ),
  });
  if (log.isPending) return <Loading />;
  if (log.isError && !log.isFetchNextPageError)
    return <ErrorView error={log.error} onRetry={() => void log.refetch()} />;
  const items = log.data.pages.flatMap((p) => p.items);
  if (items.length === 0) return <Empty>No notifications planned or sent.</Empty>;
  return (
    <>
      <table>
        <caption>Notifications, newest first</caption>
        <thead>
          <tr>
            <th scope="col">Code</th>
            <th scope="col">Channel</th>
            <th scope="col">Status</th>
            <th scope="col">Planned for</th>
            <th scope="col">Sent</th>
          </tr>
        </thead>
        <tbody>
          {items.map((n) => (
            <tr key={n.id}>
              <td>{n.kind}</td>
              <td>{CHANNEL_LABEL[n.channel]}</td>
              <td>
                {n.skipReason
                  ? `${NOTIFICATION_STATUS_LABEL[n.status]}: ${n.skipReason}`
                  : NOTIFICATION_STATUS_LABEL[n.status]}
              </td>
              <td>{formatDateTime(n.scheduledFor)}</td>
              <td>{n.sentAt ? formatDateTime(n.sentAt) : '—'}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <LoadMore query={log} />
    </>
  );
}

function PrivacyRequests({ user }: { user: User }) {
  if (user.privacyRequests.length === 0) return <Empty>No export or deletion requests.</Empty>;
  return (
    <table>
      <caption>Export and deletion requests</caption>
      <thead>
        <tr>
          <th scope="col">Request</th>
          <th scope="col">Status</th>
          <th scope="col">Requested</th>
        </tr>
      </thead>
      <tbody>
        {user.privacyRequests.map((r) => (
          <tr key={r.id}>
            <td>{PRIVACY_KIND_LABEL[r.kind]}</td>
            <td>{PRIVACY_STATUS_LABEL[r.status] ?? r.status}</td>
            <td>{formatDateTime(r.requestedAt)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
