import { useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { useId, useRef, useState } from 'react';
import { api, unwrap, type Schemas } from '../api/client';
import { can, useMe } from '../auth';
import { LoadMore, nextCursor } from '../components/paging';
import {
  Dialog,
  Empty,
  ErrorView,
  Loading,
  PageHeader,
  ReasonField,
  reasonText,
  type ReasonValue,
  useFocusOnShow,
  useKeepFocus,
} from '../components/ui';
import { formatDate, formatDateTime } from '../format';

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

const STATUS_LABEL: Record<Item['status'], string> = {
  draft: 'Draft',
  published: 'Live',
  retired: 'Retired',
};
const CONTENT_REASONS = ['Copy review', 'Legal sign-off', 'Fix', 'Other'];

/** Consent notice texts (`consent.<type>`) change only after legal approval (consents §5). The api refuses them too. */
export const isConsentNotice = (key: string) => key.startsWith('consent.');

/**
 * A-09 (PRD §13.9): versioned copy. Draft → preview → publish → roll back. Support and admin save
 * drafts; admins publish and roll back. Consent notice texts are shown but not edited here.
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
      ) : list.isError && !list.isFetchNextPageError ? (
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
                <th scope="col">Status</th>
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
                  <td>{STATUS_LABEL[item.status]}</td>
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
            canEdit={can(me.role, 'support') && !isConsentNotice(open.key)}
            canPublish={can(me.role, 'admin') && !isConsentNotice(open.key)}
            onClose={() => setOpen(null)}
            onDone={setNotice}
          />
        ) : null}
      </Dialog>
    </>
  );
}

function ContentEditor({
  item,
  canEdit,
  canPublish,
  onClose,
  onDone,
}: {
  item: Item;
  canEdit: boolean;
  canPublish: boolean;
  onClose: () => void;
  onDone: (notice: string) => void;
}) {
  const id = useId();
  const queryClient = useQueryClient();
  const [body, setBody] = useState(item.body);
  const finish = (notice: string) => {
    void queryClient.invalidateQueries({ queryKey: ['content'] });
    onDone(notice);
    onClose();
  };
  const save = useMutation({
    mutationFn: () =>
      unwrap(
        api.PUT('/admin/content/{key}', {
          params: { path: { key: item.key } },
          body: { locale: item.locale, kind: item.kind, body, baseVersion: item.version },
        }),
      ),
    onSuccess: (saved) => finish(`Saved ${saved.key} as version ${saved.version}.`),
  });
  const changed = body.trim() !== item.body.trim() && body.trim().length > 0;

  const submit = useKeepFocus(save.isPending);
  return (
    <>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (changed) save.mutate();
        }}
      >
        <p className="muted">
          {KIND_LABEL[item.kind]} · {item.locale === 'hi' ? 'Hindi' : 'English'} · version{' '}
          {item.version} · {STATUS_LABEL[item.status]}
          {item.legalSignoffOn ? ` · legal sign-off ${formatDate(item.legalSignoffOn)}` : ''}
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
              aria-describedby={`${id}-draft`}
              onChange={(e) => setBody(e.target.value)}
            />
            <p id={`${id}-draft`} className="hint">
              A save is a draft: nothing goes live until an admin publishes it.
            </p>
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
            <button
              ref={submit}
              type="submit"
              className="primary"
              disabled={!changed || save.isPending}
            >
              {save.isPending ? 'Saving…' : `Save as version ${item.version + 1}`}
            </button>
          ) : null}
        </div>
      </form>
      {canPublish && item.status === 'draft' && !changed ? (
        <PublishForm item={item} onDone={finish} />
      ) : null}
      <History item={item} canRollBack={canPublish} onDone={finish} />
    </>
  );
}

/** Admin: makes the draft live. A disclaimer needs the day counsel signed it off. */
function PublishForm({ item, onDone }: { item: Item; onDone: (notice: string) => void }) {
  const id = useId();
  const [reason, setReason] = useState<ReasonValue>({ kind: CONTENT_REASONS[0]!, note: '' });
  const [signoff, setSignoff] = useState('');
  const text = reasonText(reason);
  const legal = item.kind === 'legal';
  const ready = !!text && (!legal || /^\d{4}-\d{2}-\d{2}$/.test(signoff));
  const publish = useMutation({
    mutationFn: () =>
      unwrap(
        api.POST('/admin/content/{key}/publish', {
          params: { path: { key: item.key } },
          body: {
            locale: item.locale,
            version: item.version,
            reason: text!,
            ...(legal ? { legalSignoffOn: signoff } : {}),
          },
        }),
      ),
    onSuccess: (live) => onDone(`Published ${live.key} version ${live.version}.`),
  });
  const submit = useKeepFocus(publish.isPending);
  return (
    <form
      aria-labelledby={`${id}-title`}
      onSubmit={(e) => {
        e.preventDefault();
        if (ready) publish.mutate();
      }}
    >
      <h3 id={`${id}-title`}>Publish version {item.version}</h3>
      <p className="hint">It goes live in the app and replaces the version live now.</p>
      {legal ? (
        <>
          <label htmlFor={`${id}-signoff`}>Legal sign-off date</label>
          <input
            id={`${id}-signoff`}
            type="date"
            value={signoff}
            onChange={(e) => setSignoff(e.target.value)}
          />
        </>
      ) : null}
      <ReasonField value={reason} onChange={setReason} kinds={CONTENT_REASONS} />
      {publish.isError ? <ErrorView error={publish.error} /> : null}
      <div className="dialog-actions">
        <button
          ref={submit}
          type="submit"
          className="primary"
          disabled={!ready || publish.isPending}
        >
          {publish.isPending ? 'Publishing…' : `Publish version ${item.version}`}
        </button>
      </div>
    </form>
  );
}

/** Every version, newest first. Admins can roll back to a version that was live before. */
function History({
  item,
  canRollBack,
  onDone,
}: {
  item: Item;
  canRollBack: boolean;
  onDone: (notice: string) => void;
}) {
  const [target, setTarget] = useState<Item | null>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const form = useFocusOnShow<HTMLFormElement>(target);
  const [reason, setReason] = useState<ReasonValue>({ kind: 'Fix', note: '' });
  const text = reasonText(reason);
  const history = useInfiniteQuery({
    queryKey: ['content', 'versions', item.key, item.locale],
    initialPageParam: undefined as string | undefined,
    getNextPageParam: nextCursor,
    queryFn: ({ pageParam }) =>
      unwrap(
        api.GET('/admin/content/{key}/versions', {
          params: {
            path: { key: item.key },
            query: { locale: item.locale, limit: 25, ...(pageParam ? { cursor: pageParam } : {}) },
          },
        }),
      ),
  });
  const rollBack = useMutation({
    mutationFn: (to: Item) =>
      unwrap(
        api.POST('/admin/content/{key}/rollback', {
          params: { path: { key: item.key } },
          body: { locale: item.locale, toVersion: to.version, reason: text! },
        }),
      ),
    onSuccess: (live) =>
      onDone(`Rolled back ${live.key}: version ${live.version} is live with older text.`),
  });
  const submit = useKeepFocus(rollBack.isPending);
  return (
    <section aria-label="Version history">
      <h3>History</h3>
      {history.isPending ? (
        <Loading />
      ) : history.isError && !history.isFetchNextPageError ? (
        <ErrorView error={history.error} onRetry={() => void history.refetch()} />
      ) : (
        <>
          <table>
            <caption className="sr-only">Versions, newest first</caption>
            <thead>
              <tr>
                <th scope="col">Version</th>
                <th scope="col">Status</th>
                <th scope="col">Saved</th>
                {canRollBack ? <th scope="col">Roll back</th> : null}
              </tr>
            </thead>
            <tbody>
              {history.data.pages
                .flatMap((p) => p.items)
                .map((v) => (
                  <tr key={v.version}>
                    <td>{v.version}</td>
                    <td>{STATUS_LABEL[v.status]}</td>
                    <td>
                      {formatDateTime(v.updatedAt)} by {v.updatedBy}
                    </td>
                    {canRollBack ? (
                      <td>
                        {v.status === 'retired' ? (
                          <button
                            type="button"
                            onClick={(e) => {
                              opener.current = e.currentTarget;
                              setTarget(v);
                            }}
                          >
                            Roll back to version {v.version}
                          </button>
                        ) : null}
                      </td>
                    ) : null}
                  </tr>
                ))}
            </tbody>
          </table>
          <LoadMore query={history} />
        </>
      )}
      {target ? (
        <form
          ref={form}
          tabIndex={-1}
          aria-label={`Roll back to version ${target.version}`}
          onSubmit={(e) => {
            e.preventDefault();
            if (text) rollBack.mutate(target);
          }}
        >
          <p>Version {target.version}&apos;s text goes live again as a new version:</p>
          <p className="preview">{target.body}</p>
          <ReasonField value={reason} onChange={setReason} kinds={CONTENT_REASONS} />
          {rollBack.isError ? <ErrorView error={rollBack.error} /> : null}
          <div className="dialog-actions">
            <button
              type="button"
              onClick={() => {
                setTarget(null);
                opener.current?.focus();
              }}
            >
              Cancel
            </button>
            <button
              ref={submit}
              type="submit"
              className="primary"
              disabled={!text || rollBack.isPending}
            >
              {rollBack.isPending ? 'Rolling back…' : `Roll back to version ${target.version}`}
            </button>
          </div>
        </form>
      ) : null}
    </section>
  );
}
