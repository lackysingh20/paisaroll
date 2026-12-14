import { useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { useId, useState } from 'react';
import { api, unwrap, type Schemas } from '../api/client';
import { can, useMe } from '../auth';
import { LoadMore, nextCursor } from '../components/paging';
import { Dialog, Empty, ErrorView, Loading, PageHeader } from '../components/ui';
import { formatDateTime } from '../format';

type Item = Schemas['AdminContentItem'];
type Kind = Item['kind'];

const KIND_LABEL: Record<Kind, string> = {
  faq: 'FAQ',
  insight: 'Insight copy',
  notification: 'Notification',
  legal: 'Disclaimer',
  template: 'Reason and next-step templates',
  system_gate: 'System-gate copy',
};

/** Consent notice texts (`consent.<type>`) change only after legal approval (consents §5). The api refuses them too. */
export const isConsentNotice = (key: string) => key.startsWith('consent.');

/**
 * A-09 (PRD §13.9): versioned copy. Each save is a new version. Draft, preview-before-publish and
 * roll back wait for their routes (CC-1 D). Consent notice texts are shown but not edited here.
 */
export function ContentScreen({ kind }: { kind: Kind | undefined }) {
  const id = useId();
  const me = useMe();
  const navigate = useNavigate();
  const [open, setOpen] = useState<Item | null>(null);
  const [notice, setNotice] = useState('');
  const list = useInfiniteQuery({
    queryKey: ['content', kind ?? 'all'],
    initialPageParam: undefined as string | undefined,
    getNextPageParam: nextCursor,
    queryFn: ({ pageParam }) =>
      unwrap(
        api.GET('/admin/content', {
          params: {
            query: {
              limit: 50,
              ...(kind ? { kind } : {}),
              ...(pageParam ? { cursor: pageParam } : {}),
            },
          },
        }),
      ),
  });
  const items = list.data?.pages.flatMap((p) => p.items) ?? [];

  return (
    <>
      <PageHeader title="Content">
        <p className="muted">
          FAQ, insight and notification copy, and disclaimers. Consent notices are not edited here.
        </p>
      </PageHeader>
      <p className="sr-only" role="status" aria-live="polite">
        {notice}
      </p>
      {notice ? <p className="notice">{notice}</p> : null}
      <div className="filters">
        <label htmlFor={`${id}-kind`}>Show</label>
        <select
          id={`${id}-kind`}
          value={kind ?? ''}
          onChange={(e) =>
            void navigate({
              to: '/content',
              search: { kind: (e.target.value || undefined) as Kind | undefined },
            })
          }
        >
          <option value="">All content</option>
          {(Object.keys(KIND_LABEL) as Kind[]).map((k) => (
            <option key={k} value={k}>
              {KIND_LABEL[k]}
            </option>
          ))}
        </select>
      </div>
      {list.isPending ? (
        <Loading />
      ) : list.isError ? (
        <ErrorView error={list.error} onRetry={() => void list.refetch()} />
      ) : items.length === 0 ? (
        <Empty>No content yet.</Empty>
      ) : (
        <>
          <table>
            <caption className="sr-only">Content items</caption>
            <thead>
              <tr>
                <th scope="col">Key</th>
                <th scope="col">Kind</th>
                <th scope="col">Language</th>
                <th scope="col">Version</th>
                <th scope="col">Updated</th>
              </tr>
            </thead>
            <tbody>
              {items.map((item) => (
                <tr key={`${item.key}/${item.locale}`}>
                  <td>
                    <button type="button" className="link" onClick={() => setOpen(item)}>
                      {item.key}
                    </button>
                  </td>
                  <td>{KIND_LABEL[item.kind]}</td>
                  <td>{item.locale === 'hi' ? 'Hindi' : 'English'}</td>
                  <td>{item.version}</td>
                  <td>
                    {formatDateTime(item.updatedAt)} by {item.updatedBy}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <LoadMore query={list} />
        </>
      )}
      <Dialog open={open !== null} title={open ? open.key : ''} onClose={() => setOpen(null)}>
        {open ? (
          <ContentEditor
            item={open}
            canEdit={can(me.role, 'admin') && !isConsentNotice(open.key)}
            onClose={() => setOpen(null)}
            onSaved={(saved) => setNotice(`Saved ${saved.key} as version ${saved.version}.`)}
          />
        ) : null}
      </Dialog>
    </>
  );
}

function ContentEditor({
  item,
  canEdit,
  onClose,
  onSaved,
}: {
  item: Item;
  canEdit: boolean;
  onClose: () => void;
  onSaved: (saved: Item) => void;
}) {
  const id = useId();
  const queryClient = useQueryClient();
  const [body, setBody] = useState(item.body);
  const save = useMutation({
    mutationFn: () =>
      unwrap(
        api.PUT('/admin/content/{key}', {
          params: { path: { key: item.key } },
          body: { locale: item.locale, kind: item.kind, body, baseVersion: item.version },
        }),
      ),
    onSuccess: (saved) => {
      void queryClient.invalidateQueries({ queryKey: ['content'] });
      onSaved(saved);
      onClose();
    },
  });
  const changed = body.trim() !== item.body.trim() && body.trim().length > 0;

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (changed) save.mutate();
      }}
    >
      <p className="muted">
        {KIND_LABEL[item.kind]} · {item.locale === 'hi' ? 'Hindi' : 'English'} · version{' '}
        {item.version}
      </p>
      {isConsentNotice(item.key) ? (
        <p className="muted">Consent notices change only after legal approval.</p>
      ) : null}
      {canEdit ? (
        <>
          <label htmlFor={`${id}-body`}>Text</label>
          <textarea
            id={`${id}-body`}
            rows={8}
            maxLength={5000}
            value={body}
            onChange={(e) => setBody(e.target.value)}
          />
        </>
      ) : null}
      <h3>Preview</h3>
      <p className="preview">{body}</p>
      {save.isError ? <ErrorView error={save.error} /> : null}
      <div className="dialog-actions">
        <button type="button" onClick={onClose}>
          {canEdit ? 'Cancel' : 'Close'}
        </button>
        {canEdit ? (
          <button type="submit" className="primary" disabled={!changed || save.isPending}>
            {save.isPending ? 'Saving…' : `Save as version ${item.version + 1}`}
          </button>
        ) : null}
      </div>
    </form>
  );
}
