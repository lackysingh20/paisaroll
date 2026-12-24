/**
 * Account erasure also deletes the member's analytics (owner, conflict log 107 E38; retention.md
 * §7.4). PostHog Cloud EU; the app identifies a member by their user ID (`distinct_id`). PostHog's
 * persons API "bulk delete" queues the person, their events and recordings for deletion and
 * answers 202. Needs a personal API key with `person:write`. `fetch` only, no client library.
 */
export type AnalyticsEraser = (userId: string) => Promise<void>;

const TIMEOUT_MS = 10_000;

/** Null, so erasure skips it, until both the personal API key and the project ID are set. */
export function createPostHogEraser(
  config: { host: string; projectId?: string | undefined; apiKey?: string | undefined },
  fetchFn: typeof fetch = fetch,
): AnalyticsEraser | null {
  const { host, projectId, apiKey } = config;
  if (!projectId || !apiKey) return null;
  const url = `${host.replace(/\/+$/, '')}/api/projects/${encodeURIComponent(projectId)}/persons/bulk_delete/`;
  return async (userId) => {
    const res = await fetchFn(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({
        distinct_ids: [userId],
        delete_events: true,
        delete_recordings: true,
      }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    // Status only: PostHog's error body could echo the request.
    if (!res.ok) throw new Error(`posthog: status ${res.status}`);
  };
}
