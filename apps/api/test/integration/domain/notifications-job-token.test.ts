import { afterEach, beforeEach, describe, expect, inject, it, vi } from 'vitest';
import { runJob } from '../../../src/jobs/run';
import { scheduleNotification } from '../../../src/modules/notifications';
import { TEST_ENV } from '../../support/config';
import { DOC_VERSION, useHarness } from '../../support/harness';
import { newUser } from './helpers';

// Expo push with access-token security on (security.md §3; plan §6): the live sender must send the
// `expo-access-token` secret, which Terraform gives the jobs as EXPO_ACCESS_TOKEN.
const h = useHarness();
const TOKEN = 'expo-access-token-for-test-only';

beforeEach(() => {
  const db = new URL(inject('databaseUrl'));
  const env: Record<string, string> = {
    ...TEST_ENV,
    APP_ENV: 'local',
    EXTERNAL_PROVIDERS: 'live',
    EXPO_ACCESS_TOKEN: TOKEN,
    DB_HOST: db.hostname,
    DB_PORT: db.port,
    DB_NAME: db.pathname.slice(1),
    DB_USER: decodeURIComponent(db.username),
    DB_PASSWORD: decodeURIComponent(db.password),
    DB_SSL: 'disable',
    LOG_LEVEL: 'fatal',
  };
  for (const [k, v] of Object.entries(env)) vi.stubEnv(k, v);
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.useRealTimers();
  process.exitCode = undefined;
});

describe('the notifications-dispatch job with live push', () => {
  it("sends Expo the jobs' EXPO_ACCESS_TOKEN", async () => {
    // Midday IST, outside quiet hours, so the job sends now. Only Date is faked.
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-23T06:30:00Z') });
    const u = await newUser(h);
    await u.as('PUT', '/consents/reminders', { status: 'granted', documentVersion: DOC_VERSION });
    await u.as('PUT', '/devices/push-token', { expoPushToken: 'ExponentPushToken[token]' });
    const dueAt = new Date(Date.now() - 3_600_000);
    await scheduleNotification(h.db, {
      userId: u.id,
      kind: 'N18',
      dedupeKey: 'N18:token',
      scheduledFor: dueAt,
      at: dueAt,
    });
    const auth: (string | undefined)[] = [];
    vi.stubGlobal('fetch', (async (input: string | URL | Request, init: RequestInit = {}) => {
      auth.push((init.headers as Record<string, string>).authorization);
      const body = JSON.parse(String(init.body)) as unknown[];
      return Response.json({ data: body.map((_, i) => ({ status: 'ok', id: `ticket-${i}` })) });
    }) as typeof fetch);

    await runJob('notifications-dispatch');

    expect(auth.length).toBeGreaterThan(0);
    expect(auth.every((a) => a === `Bearer ${TOKEN}`)).toBe(true);
  });
});
