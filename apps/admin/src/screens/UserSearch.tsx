import { useQuery } from '@tanstack/react-query';
import { Link, useNavigate } from '@tanstack/react-router';
import { useId, useRef, useState } from 'react';
import { api, unwrap } from '../api/client';
import { Empty, ErrorView, Loading, PageHeader } from '../components/ui';
import { formatDate } from '../format';
import { STATUS_LABEL } from './labels';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** "98765 43210", "+91 98765-43210" or "098765 43210" → "+919876543210"; anything else → null. */
export function normalisePhone(input: string): string | null {
  const digits = input.replace(/[\s()-]/g, '').replace(/^(\+91|0)/, '');
  return /^[6-9]\d{9}$/.test(digits) ? `+91${digits}` : null;
}

/** An invite code as the app gives it out (8 characters, no 0, 1, I or O); any case. */
const INVITE_CODE = /^[2-9A-HJ-NP-Z]{8}$/;

type Query = { phone: string } | { inviteCode: string };

/**
 * A-01 (PRD §13.2): exact match on the full mobile number or an invite code, or open a user by ID.
 * There is no partial search. The query goes in a POST body (CC-1 F), so the number never reaches
 * request logs, and it stays in this screen's memory only: never in the address bar.
 */
export function UserSearch() {
  const id = useId();
  const navigate = useNavigate();
  const [input, setInput] = useState('');
  const [query, setQuery] = useState<Query | null>(null);
  const [invalid, setInvalid] = useState(false);
  const field = useRef<HTMLInputElement>(null);

  const search = useQuery({
    queryKey: ['user-search', query],
    queryFn: () => unwrap(api.POST('/admin/users/search', { body: query! })),
    enabled: query !== null,
    gcTime: 0,
  });

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const value = input.trim();
    if (UUID.test(value)) {
      void navigate({ to: '/users/$id', params: { id: value.toLowerCase() } });
      return;
    }
    const phone = normalisePhone(value);
    const code = value.toUpperCase();
    const next = phone ? { phone } : INVITE_CODE.test(code) ? { inviteCode: code } : null;
    setInvalid(next === null);
    if (next === null) field.current?.focus();
    setQuery(next);
  }

  return (
    <>
      <PageHeader title="Find a user" />
      <form className="search" onSubmit={submit} noValidate>
        <label htmlFor={`${id}-q`}>Mobile number, user ID or invite code</label>
        <div className="row">
          <input
            ref={field}
            id={`${id}-q`}
            type="search"
            inputMode="tel"
            autoComplete="off"
            value={input}
            aria-invalid={invalid}
            aria-describedby={`${id}-hint`}
            onChange={(e) => setInput(e.target.value)}
          />
          <button type="submit" className="primary">
            Search
          </button>
        </div>
        <p id={`${id}-hint`} className={invalid ? 'field-error' : 'hint'}>
          {invalid
            ? 'Enter all 10 digits of an Indian mobile number, a user ID or an 8-character invite code.'
            : 'All 10 digits of the number. Partial numbers are not searched.'}
        </p>
      </form>

      <section aria-label="Results" aria-live="polite">
        {query === null ? null : search.isPending ? (
          <Loading label="Searching…" />
        ) : search.isError ? (
          <ErrorView error={search.error} onRetry={() => void search.refetch()} />
        ) : search.data.users.length === 0 ? (
          <Empty>
            {'phone' in query ? 'No user with that number.' : 'No user with that invite code.'}
          </Empty>
        ) : (
          <table>
            <caption className="sr-only">Matching user</caption>
            <thead>
              <tr>
                <th scope="col">Mobile</th>
                <th scope="col">Initials</th>
                <th scope="col">Joined</th>
                <th scope="col">Status</th>
              </tr>
            </thead>
            <tbody>
              {search.data.users.map((u) => (
                <tr key={u.id}>
                  <td>
                    <Link to="/users/$id" params={{ id: u.id }}>
                      {u.phoneMasked}
                    </Link>
                  </td>
                  <td>{u.nameInitials ?? '—'}</td>
                  <td>{formatDate(u.createdAt)}</td>
                  <td>{STATUS_LABEL[u.status]}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </>
  );
}
