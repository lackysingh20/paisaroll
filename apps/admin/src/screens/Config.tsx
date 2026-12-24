import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useId, useState } from 'react';
import { api, unwrap, type Schemas } from '../api/client';
import { can, useMe } from '../auth';
import { LoadMore, nextCursor } from '../components/paging';
import {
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
import { formatCount, formatDateTime } from '../format';

type Config = Schemas['AdminConfigVersion'];
type Spec = Schemas['AdminConfigKeySpec'];
type Value = string | number | boolean;

const ROLE_PLURAL: Record<Schemas['StaffRole'], string> = {
  viewer: 'Viewers',
  support: 'Support staff',
  admin: 'Admins',
};

/** A key's spec in words (PRD §13.8 "defaults, allowed ranges"): what it is, its range, who edits it. */
export function specHelp(spec: Spec): string {
  const unit = spec.unit ? ` ${spec.unit}` : '';
  const { min, max } = spec;
  const range =
    spec.type !== 'integer'
      ? null
      : min !== undefined && max !== undefined
        ? `Whole number, ${formatCount(min)} to ${formatCount(max)}${unit}.`
        : min !== undefined
          ? `Whole number, at least ${formatCount(min)}${unit}.`
          : max !== undefined
            ? `Whole number, at most ${formatCount(max)}${unit}.`
            : `Whole number${unit ? ` of${unit}` : ''}.`;
  const who =
    spec.editRole === null
      ? 'No one can change it here.'
      : `${ROLE_PLURAL[spec.editRole]} can change it.`;
  return [spec.description, range, who].filter(Boolean).join(' ');
}

/** A key's default (PRD §13.8), in the words the tables use for its live value. */
const defaultText = (spec: Spec) =>
  `Default: ${spec.section === 'flags' ? (spec.default ? 'On' : 'Off') : String(spec.default)}`;

/** Whether a typed value fits its spec's range or pattern (the server checks the same). */
function fitsSpec(spec: Spec | undefined, value: Value): boolean {
  if (!spec) return true;
  if (spec.type === 'integer') {
    return (
      typeof value === 'number' &&
      Number.isInteger(value) &&
      (spec.min === undefined || value >= spec.min) &&
      (spec.max === undefined || value <= spec.max)
    );
  }
  if (spec.type === 'string' && spec.pattern) {
    // `spec.pattern` comes from the server's own key specs (a contract constant), not from staff input.
    // nosemgrep: javascript.lang.security.audit.detect-non-literal-regexp.detect-non-literal-regexp
    return typeof value === 'string' && new RegExp(spec.pattern).test(value);
  }
  return true;
}

const configSchemaQuery = {
  queryKey: ['config', 'schema'],
  queryFn: () => unwrap(api.GET('/admin/config/schema')),
  retry: false,
  staleTime: Infinity,
};

/** The specs by key, once loaded; the screen works without them (help text only appears). */
function useSpecs(): Map<string, Spec> {
  const schema = useQuery(configSchemaQuery);
  return new Map((schema.data?.keys ?? []).map((k) => [k.key, k]));
}

/**
 * PROPOSED (WS-10 open question 8): keys this editor shows but won't change. Consent notice
 * versions follow legal approval (consents §5), and bumping `sync_epoch` makes every phone
 * resync (offline-sync §13). Keys used in money maths aren't in remote config at all (PRD §13.8).
 */
export const isLockedKey = (key: string) => key.startsWith('consent.') || key === 'sync_epoch';

const VERSION = /^\d+\.\d+\.\d+$/;

interface Draft {
  flags: Record<string, boolean>;
  values: Record<string, string>;
  android: string;
  ios: string;
}

const toDraft = (c: Config): Draft => ({
  flags: { ...c.flags },
  values: Object.fromEntries(Object.entries(c.values).map(([k, v]) => [k, String(v)])),
  android: c.minSupportedAppVersion.android,
  ios: c.minSupportedAppVersion.ios,
});

/** A draft value back in its key's type, or null when it isn't valid for that type. */
function typed(original: Value, text: string): Value | null {
  if (typeof original === 'boolean') return text === 'true';
  if (typeof original === 'number') {
    return text.trim() !== '' && Number.isFinite(Number(text)) ? Number(text) : null;
  }
  return text;
}

export interface Change {
  key: string;
  from: string;
  to: string;
}

/**
 * What publishing the draft would change, for the diff confirm (PRD §13.8). With the key specs, a
 * value outside its range or format is invalid too.
 */
export function diffConfig(
  live: Config,
  draft: Draft,
  specs: readonly Spec[] = [],
): { changes: Change[]; invalid: string[] } {
  const changes: Change[] = [];
  const invalid: string[] = [];
  for (const [key, on] of Object.entries(draft.flags)) {
    if (live.flags[key] !== on)
      changes.push({ key, from: String(live.flags[key]), to: String(on) });
  }
  for (const [key, text] of Object.entries(draft.values)) {
    const before = live.values[key]!;
    const after = typed(before, text);
    const spec = specs.find((s) => s.key === key && s.section === 'values');
    if (after === null || (after !== before && !fitsSpec(spec, after))) invalid.push(key);
    else if (after !== before) changes.push({ key, from: String(before), to: String(after) });
  }
  for (const platform of ['android', 'ios'] as const) {
    const to = draft[platform];
    if (!VERSION.test(to)) invalid.push(`minSupportedAppVersion.${platform}`);
    else if (to !== live.minSupportedAppVersion[platform]) {
      changes.push({
        key: `minSupportedAppVersion.${platform}`,
        from: live.minSupportedAppVersion[platform],
        to,
      });
    }
  }
  return { changes, invalid };
}

/** A-08 (PRD §13.8): the live remote config; admins publish a new version with a reason. */
export function ConfigScreen() {
  const me = useMe();
  const config = useQuery({
    queryKey: ['config'],
    queryFn: () => unwrap(api.GET('/admin/config')),
  });
  const [draft, setDraft] = useState<Draft | null>(null);
  const [notice, setNotice] = useState('');
  // Back from the editor: Edit takes focus. Not when the page first opens.
  const [edited, setEdited] = useState(false);
  const editButton = useFocusOnShow<HTMLButtonElement>(edited && draft === null);

  if (config.isPending) return <Loading />;
  if (config.isError) {
    return <ErrorView error={config.error} onRetry={() => void config.refetch()} />;
  }
  const live = config.data;

  return (
    <>
      <PageHeader title="Config and flags">
        <p className="muted">
          Version {live.version}, published {formatDateTime(live.publishedAt)} by {live.publishedBy}
          .
        </p>
      </PageHeader>
      <p className="sr-only" role="status" aria-live="polite">
        {notice}
      </p>
      {notice ? <p className="notice">{notice}</p> : null}
      {draft ? (
        <Editor
          live={live}
          draft={draft}
          onChange={setDraft}
          onCancel={() => setDraft(null)}
          onPublished={(version) => {
            setDraft(null);
            setNotice(`Published version ${version}.`);
          }}
        />
      ) : (
        <>
          <ConfigTables live={live} />
          {can(me.role, 'admin') ? (
            <button
              type="button"
              className="primary"
              ref={editButton}
              onClick={() => {
                setEdited(true);
                setDraft(toDraft(live));
              }}
            >
              Edit
            </button>
          ) : null}
        </>
      )}
    </>
  );
}

/** A key's help text and, when opened, its change history (PRD §13.8). */
function About({ name, spec }: { name: string; spec: Spec | undefined }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      {spec ? (
        <>
          <p className="hint">{specHelp(spec)}</p>
          <p className="hint">{defaultText(spec)}</p>
        </>
      ) : null}
      <details onToggle={(e) => setOpen(e.currentTarget.open)}>
        <summary>{`Change history: ${name}`}</summary>
        {open ? <KeyHistory name={name} /> : null}
      </details>
    </>
  );
}

/** One key's changes, newest first, from the audit log: who, when, old → new and why. */
function KeyHistory({ name }: { name: string }) {
  const history = useInfiniteQuery({
    queryKey: ['config', 'history', name],
    initialPageParam: undefined as string | undefined,
    getNextPageParam: nextCursor,
    queryFn: ({ pageParam }) =>
      unwrap(
        api.GET('/admin/config/keys/{key}/history', {
          params: {
            path: { key: name },
            query: { limit: 10, ...(pageParam ? { cursor: pageParam } : {}) },
          },
        }),
      ),
  });
  if (history.isPending) return <Loading />;
  if (history.isError && !history.isFetchNextPageError) {
    return <ErrorView error={history.error} onRetry={() => void history.refetch()} />;
  }
  const items = history.data.pages.flatMap((p) => p.items);
  if (items.length === 0) return <Empty>No changes since the first version.</Empty>;
  return (
    <>
      <ul aria-label={`Changes to ${name}`} className="history">
        {items.map((c) => (
          <li key={c.version}>
            {`${formatDateTime(c.at)} · ${c.by} · ${String(c.from)} → ${String(c.to)} · version ${c.version}`}
            {c.reason ? <span className="muted">{` · ${c.reason}`}</span> : null}
          </li>
        ))}
      </ul>
      <LoadMore query={history} />
    </>
  );
}

function ConfigTables({ live }: { live: Config }) {
  const specs = useSpecs();
  return (
    <>
      <table>
        <caption>Feature flags</caption>
        <thead>
          <tr>
            <th scope="col">Flag</th>
            <th scope="col">State</th>
            <th scope="col">About</th>
          </tr>
        </thead>
        <tbody>
          {Object.entries(live.flags).map(([key, on]) => (
            <tr key={key}>
              <td className="mono">{key}</td>
              <td>{on ? 'On' : 'Off'}</td>
              <td>
                <About name={key} spec={specs.get(key)} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <table>
        <caption>Values</caption>
        <thead>
          <tr>
            <th scope="col">Key</th>
            <th scope="col">Value</th>
            <th scope="col">Type</th>
            <th scope="col">About</th>
          </tr>
        </thead>
        <tbody>
          {Object.entries(live.values).map(([key, value]) => (
            <tr key={key}>
              <td>
                <span className="mono">{key}</span>
                {isLockedKey(key) ? (
                  <>
                    {' '}
                    <span className="pill">Locked</span>
                  </>
                ) : null}
              </td>
              <td>{String(value)}</td>
              <td>{typeof value}</td>
              <td>
                <About name={key} spec={specs.get(key)} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <p>
        Oldest supported app: Android {live.minSupportedAppVersion.android}, iOS{' '}
        {live.minSupportedAppVersion.ios}.
      </p>
    </>
  );
}

function Editor({
  live,
  draft,
  onChange,
  onCancel,
  onPublished,
}: {
  live: Config;
  draft: Draft;
  onChange: (d: Draft) => void;
  onCancel: () => void;
  onPublished: (version: number) => void;
}) {
  const id = useId();
  const queryClient = useQueryClient();
  const [confirming, setConfirming] = useState(false);
  const [reason, setReason] = useState<ReasonValue>({ kind: 'Other', note: '' });
  const specs = useSpecs();
  const { changes, invalid } = diffConfig(live, draft, [...specs.values()]);
  const text = reasonText(reason);
  const errorId = `${id}-invalid`;
  // Each view takes focus as it replaces the other.
  const reviewTitle = useFocusOnShow<HTMLHeadingElement>(confirming);
  const firstFlag = useFocusOnShow<HTMLInputElement>(!confirming);

  const publish = useMutation({
    mutationFn: () => {
      const values: Record<string, Value> = {};
      for (const [k, v] of Object.entries(draft.values)) values[k] = typed(live.values[k]!, v)!;
      return unwrap(
        api.PUT('/admin/config', {
          body: {
            baseVersion: live.version,
            flags: draft.flags,
            values,
            minSupportedAppVersion: { android: draft.android, ios: draft.ios },
            reason: text!,
          },
        }),
      );
    },
    onSuccess: (next) => {
      queryClient.setQueryData(['config'], next);
      onPublished(next.version);
    },
  });

  const submit = useKeepFocus(publish.isPending);
  if (confirming) {
    return (
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (text) publish.mutate();
        }}
      >
        <h2 ref={reviewTitle} tabIndex={-1}>
          Review changes
        </h2>
        <table>
          <caption className="sr-only">Changes to publish</caption>
          <thead>
            <tr>
              <th scope="col">Key</th>
              <th scope="col">Now</th>
              <th scope="col">After publishing</th>
            </tr>
          </thead>
          <tbody>
            {changes.map((c) => (
              <tr key={c.key}>
                <td className="mono">{c.key}</td>
                <td>{c.from}</td>
                <td>
                  <strong>{c.to}</strong>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <ReasonField
          value={reason}
          onChange={setReason}
          kinds={['Release', 'Incident', 'Experiment', 'Other']}
        />
        {publish.isError ? <ErrorView error={publish.error} /> : null}
        <div className="dialog-actions">
          <button type="button" onClick={() => setConfirming(false)}>
            Back to editing
          </button>
          <button
            ref={submit}
            type="submit"
            className="primary"
            disabled={!text || publish.isPending}
          >
            {publish.isPending ? 'Publishing…' : `Publish version ${live.version + 1}`}
          </button>
        </div>
      </form>
    );
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (changes.length > 0 && invalid.length === 0) setConfirming(true);
      }}
    >
      <fieldset>
        <legend>Feature flags</legend>
        {Object.entries(draft.flags).map(([key, on], i) => (
          <label key={key} className="check">
            <input
              ref={i === 0 ? firstFlag : undefined}
              type="checkbox"
              checked={on}
              onChange={(e) =>
                onChange({ ...draft, flags: { ...draft.flags, [key]: e.target.checked } })
              }
            />
            <span className="mono">{key}</span>
          </label>
        ))}
      </fieldset>
      <fieldset>
        <legend>Values</legend>
        {Object.entries(draft.values).map(([key, text]) => {
          const original = live.values[key]!;
          const fieldId = `${id}-${key}`;
          const spec = specs.get(key);
          const helpId = spec ? `${fieldId}-help` : undefined;
          const set = (v: string) => onChange({ ...draft, values: { ...draft.values, [key]: v } });
          return (
            <div key={key} className="field">
              {isLockedKey(key) ? (
                <span className="label mono">{key}</span>
              ) : (
                <label htmlFor={fieldId} className="mono">
                  {key}
                </label>
              )}
              {isLockedKey(key) ? (
                <p className="muted">{text} (locked)</p>
              ) : typeof original === 'boolean' ? (
                <select
                  id={fieldId}
                  value={text}
                  aria-describedby={helpId}
                  onChange={(e) => set(e.target.value)}
                >
                  <option value="true">true</option>
                  <option value="false">false</option>
                </select>
              ) : (
                <input
                  id={fieldId}
                  inputMode={typeof original === 'number' ? 'decimal' : 'text'}
                  value={text}
                  aria-invalid={invalid.includes(key)}
                  aria-describedby={
                    [helpId, invalid.includes(key) ? errorId : undefined]
                      .filter(Boolean)
                      .join(' ') || undefined
                  }
                  onChange={(e) => set(e.target.value)}
                />
              )}
              {spec ? (
                <div id={helpId}>
                  <p className="hint">{specHelp(spec)}</p>
                  <p className="hint">{defaultText(spec)}</p>
                </div>
              ) : null}
            </div>
          );
        })}
      </fieldset>
      <fieldset>
        <legend>Oldest supported app version</legend>
        {(['android', 'ios'] as const).map((platform) => (
          <div key={platform} className="field">
            <label htmlFor={`${id}-${platform}`}>{platform === 'ios' ? 'iOS' : 'Android'}</label>
            <input
              id={`${id}-${platform}`}
              value={draft[platform]}
              aria-invalid={invalid.includes(`minSupportedAppVersion.${platform}`)}
              aria-describedby={
                invalid.includes(`minSupportedAppVersion.${platform}`) ? errorId : undefined
              }
              onChange={(e) => onChange({ ...draft, [platform]: e.target.value.trim() })}
            />
          </div>
        ))}
      </fieldset>
      {invalid.length > 0 ? (
        <p id={errorId} className="field-error" role="alert">
          Check these values: {invalid.join(', ')}.
        </p>
      ) : null}
      <div className="dialog-actions">
        <button type="button" onClick={onCancel}>
          Cancel
        </button>
        <button
          type="submit"
          className="primary"
          disabled={changes.length === 0 || invalid.length > 0}
        >
          Review {changes.length} change{changes.length === 1 ? '' : 's'}
        </button>
      </div>
    </form>
  );
}
