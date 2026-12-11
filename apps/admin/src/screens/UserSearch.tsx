import { useQuery } from '@tanstack/react-query';
import { Link, useNavigate } from '@tanstack/react-router';
import { useId, useState } from 'react';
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

/**
 * A-01 (PRD §13.2): exact match on the full mobile number, or open a user by ID. There is no
 * partial search. The number stays in this screen's memory only: never in the address bar.
 */
export function UserSearch() {
  const id = useId();
  const navigate = useNavigate();
  const [input, setInput] = useState('');
  const [phone, setPhone] = useState<string | null>(null);
  const [invalid, setInvalid] = useState(false);

  const search = useQuery({
    queryKey: ['user-search', phone],
    queryFn: () => unwrap(api.GET('/admin/users/search', { params: { query: { phone: phone! } } })),
    enabled: phone !== null,
    gcTime: 0,
  });

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const value = input.trim();
    if (UUID.test(value)) {
      void navigate({ to: '/users/$id', params: { id: value.toLowerCase() } });
      return;
    }
    const normalised = normalisePhone(value);
    setInvalid(normalised === null);
    setPhone(normalised);
  }

  return (
    <>
      <PageHeader title="Find a user" />
      <form className="search" onSubmit={submit} noValidate>
        <label htmlFor={`${id}-q`}>Full mobile number or user ID</label>
        <div className="row">
          <input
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
            ? 'Enter all 10 digits of an Indian mobile number, or a user ID.'
            : 'All 10 digits. Partial numbers are not searched.'}
        </p>
      </form>

      <section aria-label="Results" aria-live="polite">
        {phone === null ? null : search.isPending ? (
          <Loading label="Searching…" />
        ) : search.isError ? (
          <ErrorView error={search.error} onRetry={() => void search.refetch()} />
        ) : search.data.users.length === 0 ? (
          <Empty>No user with that number.</Empty>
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
