import { describe, expect, it } from 'vitest';
import { createPostHogEraser } from '../../src/core/analytics-eraser';
import { readJobsConfig } from '../../src/core/env';
import { TEST_ENV } from '../support/config';

// E38 (owner, conflict log 107): account erasure also deletes the member's PostHog person and
// events. PostHog persons API, "bulk delete": POST /api/projects/:project_id/persons/bulk_delete/
// with distinct_ids and delete_events, a personal API key with person:write, 202 on success.
const USER = '0193a1b2-7c1a-7b3e-9f00-2a5b6c7d8e9f';

function fakeFetch(status = 202) {
  const calls: { url: string; init: RequestInit }[] = [];
  const fn = (async (input: string | URL | Request, init: RequestInit = {}) => {
    calls.push({ url: String(input), init });
    return new Response(JSON.stringify({ persons_queued_for_deletion: 1 }), { status });
  }) as typeof fetch;
  return { fn, calls };
}

describe('PostHog eraser', () => {
  it('is off (null) until both the personal API key and the project ID are set', () => {
    expect(createPostHogEraser({ host: 'https://eu.posthog.com' })).toBeNull();
    expect(createPostHogEraser({ host: 'https://eu.posthog.com', apiKey: 'phx_k' })).toBeNull();
    expect(createPostHogEraser({ host: 'https://eu.posthog.com', projectId: '123' })).toBeNull();
  });

  it("asks PostHog to delete the member's person, events and recordings by distinct ID", async () => {
    const f = fakeFetch();
    const erase = createPostHogEraser(
      { host: 'https://eu.posthog.com', projectId: '123', apiKey: 'phx_key' },
      f.fn,
    )!;
    await erase(USER);
    expect(f.calls).toHaveLength(1);
    const { url, init } = f.calls[0]!;
    expect(url).toBe('https://eu.posthog.com/api/projects/123/persons/bulk_delete/');
    expect(init.method).toBe('POST');
    expect((init.headers as Record<string, string>).authorization).toBe('Bearer phx_key');
    expect(JSON.parse(String(init.body))).toEqual({
      distinct_ids: [USER],
      delete_events: true,
      delete_recordings: true,
    });
  });

  it('throws on a non-2xx answer with the status only, never the key or the user', async () => {
    const erase = createPostHogEraser(
      { host: 'https://eu.posthog.com', projectId: '123', apiKey: 'phx_key' },
      fakeFetch(500).fn,
    )!;
    const err = await erase(USER).then(
      () => null,
      (e: Error) => e,
    );
    expect(err?.message).toBe('posthog: status 500');
  });
});

describe('jobs config for PostHog', () => {
  const base = {
    APP_ENV: 'staging',
    PHONE_HMAC_KEY: TEST_ENV.PHONE_HMAC_KEY,
    PHONE_ENCRYPTION_KEY: TEST_ENV.PHONE_ENCRYPTION_KEY,
  };

  it('reads the key, project and EU host, and treats UNSET as absent', () => {
    expect(readJobsConfig(base).posthog).toEqual({
      host: 'https://eu.posthog.com',
      projectId: undefined,
      apiKey: undefined,
    });
    expect(
      readJobsConfig({
        ...base,
        POSTHOG_PERSONAL_API_KEY: 'UNSET',
        POSTHOG_PROJECT_ID: '123',
        POSTHOG_HOST: 'https://eu.posthog.com',
      }).posthog,
    ).toEqual({ host: 'https://eu.posthog.com', projectId: '123', apiKey: undefined });
  });
});
