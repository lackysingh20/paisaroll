import { useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useId, useState } from 'react';
import { api, unwrap, type Schemas, type StaffRole } from '../api/client';
import { IfRole, useMe } from '../auth';
import { LoadMore, nextCursor } from '../components/paging';
import {
  Dialog,
  Empty,
  ErrorView,
  Loading,
  PageHeader,
  ReasonField,
  reasonText,
  useKeepFocus,
  type ReasonValue,
} from '../components/ui';
import { formatDate } from '../format';

type StaffUser = Schemas['AdminStaffUser'];

const ROLE_LABEL: Record<StaffRole, string> = {
  viewer: 'Viewer',
  support: 'Support',
  admin: 'Admin',
};
const ROLES = Object.keys(ROLE_LABEL) as StaffRole[];
const STAFF_REASONS = ['New joiner', 'Role change', 'Leaving', 'Other'];

/**
 * A-11 (PRD §13.11): who can use the console, and with which role. Admin only (the api refuses
 * everyone else). This list sets roles; the Google sign-in allow-list itself is WS4's Terraform.
 */
export function StaffScreen() {
  const me = useMe();
  const [editing, setEditing] = useState<StaffUser | null>(null);
  const [notice, setNotice] = useState('');
  const list = useInfiniteQuery({
    queryKey: ['staff'],
    initialPageParam: undefined as string | undefined,
    getNextPageParam: nextCursor,
    queryFn: ({ pageParam }) =>
      unwrap(
        api.GET('/admin/staff', {
          params: { query: { limit: 25, ...(pageParam ? { cursor: pageParam } : {}) } },
        }),
      ),
  });
  const items = list.data?.pages.flatMap((p) => p.items) ?? [];

  return (
    <>
      <PageHeader title="Staff and roles">
        <p className="muted">
          Roles in this console. People also need to be on the Google sign-in allow-list, which is
          managed separately by the infrastructure team.
        </p>
      </PageHeader>
      <p className="sr-only" role="status" aria-live="polite">
        {notice}
      </p>
      {notice ? <p className="notice">{notice}</p> : null}
      {list.isPending ? (
        <Loading />
      ) : list.isError && !list.isFetchNextPageError ? (
        <ErrorView error={list.error} onRetry={() => void list.refetch()} />
      ) : items.length === 0 ? (
        <Empty>No staff yet.</Empty>
      ) : (
        <>
          <table>
            <caption className="sr-only">Staff members</caption>
            <thead>
              <tr>
                <th scope="col">Email</th>
                <th scope="col">Role</th>
                <th scope="col">Access</th>
                <th scope="col">Signed in</th>
                <th scope="col">Added</th>
                <th scope="col">Change</th>
              </tr>
            </thead>
            <tbody>
              {items.map((s) => (
                <tr key={s.id}>
                  <td>{s.email}</td>
                  <td>{ROLE_LABEL[s.role]}</td>
                  <td>{s.active ? 'Active' : 'Switched off'}</td>
                  <td>{s.signedIn ? 'Yes' : 'Not yet'}</td>
                  <td>
                    {formatDate(s.createdAt)} by {s.createdBy}
                  </td>
                  <td>
                    {s.id === me.id ? (
                      <span className="muted">You</span>
                    ) : (
                      <button
                        type="button"
                        aria-label={`Change ${s.email}`}
                        onClick={() => setEditing(s)}
                      >
                        Change
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <LoadMore query={list} />
        </>
      )}
      <IfRole role="admin">
        <AddStaffForm onAdded={(s) => setNotice(`Added ${s.email} as ${ROLE_LABEL[s.role]}.`)} />
      </IfRole>
      <Dialog
        open={editing !== null}
        title={editing ? `Change ${editing.email}` : ''}
        onClose={() => setEditing(null)}
      >
        {editing ? (
          <EditStaffForm
            staff={editing}
            onClose={() => setEditing(null)}
            onDone={(s) => setNotice(`Saved changes to ${s.email}.`)}
          />
        ) : null}
      </Dialog>
    </>
  );
}

function AddStaffForm({ onAdded }: { onAdded: (staff: StaffUser) => void }) {
  const id = useId();
  const queryClient = useQueryClient();
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<StaffRole>('viewer');
  const [reason, setReason] = useState<ReasonValue>({ kind: STAFF_REASONS[0]!, note: '' });
  const text = reasonText(reason);
  const valid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
  const add = useMutation({
    mutationFn: () =>
      unwrap(api.POST('/admin/staff', { body: { email: email.trim(), role, reason: text! } })),
    onSuccess: (staff) => {
      void queryClient.invalidateQueries({ queryKey: ['staff'] });
      setEmail('');
      setReason({ kind: STAFF_REASONS[0]!, note: '' });
      onAdded(staff);
    },
  });
  const submit = useKeepFocus(add.isPending);
  return (
    <form
      className="panel"
      aria-labelledby={`${id}-title`}
      onSubmit={(e) => {
        e.preventDefault();
        if (valid && text) add.mutate();
      }}
    >
      <h2 id={`${id}-title`}>Add a staff member</h2>
      <label htmlFor={`${id}-email`}>Google account email</label>
      <input
        id={`${id}-email`}
        type="email"
        autoComplete="off"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
      />
      <label htmlFor={`${id}-role`}>Role</label>
      <select id={`${id}-role`} value={role} onChange={(e) => setRole(e.target.value as StaffRole)}>
        {ROLES.map((r) => (
          <option key={r} value={r}>
            {ROLE_LABEL[r]}
          </option>
        ))}
      </select>
      <ReasonField value={reason} onChange={setReason} kinds={STAFF_REASONS} />
      {add.isError ? <ErrorView error={add.error} /> : null}
      <button
        ref={submit}
        type="submit"
        className="primary"
        disabled={!valid || !text || add.isPending}
      >
        {add.isPending ? 'Adding…' : 'Add staff member'}
      </button>
    </form>
  );
}

function EditStaffForm({
  staff,
  onClose,
  onDone,
}: {
  staff: StaffUser;
  onClose: () => void;
  onDone: (staff: StaffUser) => void;
}) {
  const id = useId();
  const queryClient = useQueryClient();
  const [role, setRole] = useState<StaffRole>(staff.role);
  const [active, setActive] = useState(staff.active);
  const [reason, setReason] = useState<ReasonValue>({ kind: 'Role change', note: '' });
  const text = reasonText(reason);
  const changed = role !== staff.role || active !== staff.active;
  const save = useMutation({
    mutationFn: () =>
      unwrap(
        api.PATCH('/admin/staff/{id}', {
          params: { path: { id: staff.id } },
          body: {
            ...(role !== staff.role ? { role } : {}),
            ...(active !== staff.active ? { active } : {}),
            reason: text!,
          },
        }),
      ),
    onSuccess: (saved) => {
      void queryClient.invalidateQueries({ queryKey: ['staff'] });
      onDone(saved);
      onClose();
    },
  });
  const submit = useKeepFocus(save.isPending);
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (changed && text) save.mutate();
      }}
    >
      <label htmlFor={`${id}-role`}>Role</label>
      <select id={`${id}-role`} value={role} onChange={(e) => setRole(e.target.value as StaffRole)}>
        {ROLES.map((r) => (
          <option key={r} value={r}>
            {ROLE_LABEL[r]}
          </option>
        ))}
      </select>
      <label className="check">
        <input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} />
        Can use the console
      </label>
      {!active && staff.active ? (
        <p className="hint">They lose access to the console as soon as you save.</p>
      ) : null}
      <ReasonField value={reason} onChange={setReason} kinds={STAFF_REASONS} />
      {save.isError ? <ErrorView error={save.error} /> : null}
      <div className="dialog-actions">
        <button type="button" onClick={onClose}>
          Cancel
        </button>
        <button
          ref={submit}
          type="submit"
          className="primary"
          disabled={!changed || !text || save.isPending}
        >
          {save.isPending ? 'Saving…' : 'Save'}
        </button>
      </div>
    </form>
  );
}
