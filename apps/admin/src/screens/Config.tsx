import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useId, useState } from 'react';
import { api, unwrap, type Schemas } from '../api/client';
import { can, useMe } from '../auth';
import {
  ErrorView,
  Loading,
  PageHeader,
  ReasonField,
  reasonText,
  type ReasonValue,
} from '../components/ui';
import { formatDateTime } from '../format';

type Config = Schemas['AdminConfigVersion'];
type Value = string | number | boolean;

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

/** What publishing the draft would change, for the diff confirm (PRD §13.8). */
export function diffConfig(live: Config, draft: Draft): { changes: Change[]; invalid: string[] } {
  const changes: Change[] = [];
  const invalid: string[] = [];
  for (const [key, on] of Object.entries(draft.flags)) {
    if (live.flags[key] !== on)
      changes.push({ key, from: String(live.flags[key]), to: String(on) });
  }
  for (const [key, text] of Object.entries(draft.values)) {
    const before = live.values[key]!;
    const after = typed(before, text);
    if (after === null) invalid.push(key);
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
            <button type="button" className="primary" onClick={() => setDraft(toDraft(live))}>
              Edit
            </button>
          ) : null}
        </>
      )}
    </>
  );
}

function ConfigTables({ live }: { live: Config }) {
  return (
    <>
      <table>
        <caption>Feature flags</caption>
        <thead>
          <tr>
            <th scope="col">Flag</th>
            <th scope="col">State</th>
          </tr>
        </thead>
        <tbody>
          {Object.entries(live.flags).map(([key, on]) => (
            <tr key={key}>
              <td className="mono">{key}</td>
              <td>{on ? 'On' : 'Off'}</td>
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
  const { changes, invalid } = diffConfig(live, draft);
  const text = reasonText(reason);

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

  if (confirming) {
    return (
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (text) publish.mutate();
        }}
      >
        <h2>Review changes</h2>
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
          <button type="submit" className="primary" disabled={!text || publish.isPending}>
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
        {Object.entries(draft.flags).map(([key, on]) => (
          <label key={key} className="check">
            <input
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
          const set = (v: string) => onChange({ ...draft, values: { ...draft.values, [key]: v } });
          return (
            <div key={key} className="field">
              <label htmlFor={fieldId} className="mono">
                {key}
              </label>
              {isLockedKey(key) ? (
                <p id={fieldId} className="muted">
                  {text} (locked)
                </p>
              ) : typeof original === 'boolean' ? (
                <select id={fieldId} value={text} onChange={(e) => set(e.target.value)}>
                  <option value="true">true</option>
                  <option value="false">false</option>
                </select>
              ) : (
                <input
                  id={fieldId}
                  inputMode={typeof original === 'number' ? 'decimal' : 'text'}
                  value={text}
                  aria-invalid={invalid.includes(key)}
                  onChange={(e) => set(e.target.value)}
                />
              )}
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
              onChange={(e) => onChange({ ...draft, [platform]: e.target.value.trim() })}
            />
          </div>
        ))}
      </fieldset>
      {invalid.length > 0 ? (
        <p className="field-error" role="alert">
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
