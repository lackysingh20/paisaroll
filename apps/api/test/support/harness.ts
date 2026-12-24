import type { RouteConfig } from '@hono/zod-openapi';
import { appRoutes } from '@paisaroll/contracts';
import { createDb, schema } from '@paisaroll/db';
import { sql } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';
import { afterAll, beforeEach, expect, inject } from 'vitest';
import type { z } from 'zod';
import { createApp } from '../../src/app';
import { buildDeps, type DeletionNotice } from '../../src/core/deps';
import type { ExportStore } from '../../src/core/storage';
import { createLogger } from '../../src/core/logger';
import { TestOtpSender } from '../../src/modules/auth/otp-sender';
import {
  TestAttestationVerifier,
  type AttestationVerifier,
} from '../../src/modules/devices/attestation';
import { FakeClock, logCapture, testConfig } from './config';
import { watchErrors } from './declared-errors';
import { watchBodies } from './exact-responses';
import { watchResponses } from './no-score';

export const DOC_VERSION = '2026-12-01';
export const REQUIRED_CONSENTS = [
  { type: 'terms_privacy' as const, documentVersion: DOC_VERSION },
  { type: 'account_updates' as const, documentVersion: DOC_VERSION },
];

/**
 * One app per test file over the shared Postgres container. Tables are emptied before each test
 * and the live config is seeded with consent versions (ADR 0200).
 */
export function useHarness(
  options: {
    attestation?: AttestationVerifier;
    env?: Record<string, string>;
    exportStore?: ExportStore | null;
    deletionNotice?: DeletionNotice;
    webCodeAnswerMs?: number;
  } = {},
) {
  const { db, pool } = createDb({ connectionString: inject('databaseUrl'), max: 4 });
  const clock = new FakeClock();
  const sender = new TestOtpSender('test');
  const logs = logCapture();
  const logger = createLogger({
    level: 'info',
    service: 'api',
    env: 'test',
    gcpProjectId: 'paisaroll-test',
    destination: logs.stream,
  });
  const deps = buildDeps({
    config: testConfig(options.env),
    db,
    logger,
    clock,
    otpSender: sender,
    attestation: options.attestation ?? new TestAttestationVerifier('test'),
    exportStore: options.exportStore ?? null,
    // The real wait only slows tests down; web-delete-hardening.test.ts sets one.
    webCodeAnswerMs: options.webCodeAnswerMs ?? 0,
    ...(options.deletionNotice ? { deletionNotice: options.deletionNotice } : {}),
  });
  const app = createApp(deps);
  watchResponses(app, 'openapi.json', inject('routeLog'));
  watchErrors(app, appRoutes);
  watchBodies(app, appRoutes);

  beforeEach(async () => {
    const { rows } = await pool.query<{ tablename: string }>(
      `select tablename from pg_tables where schemaname = 'public'`,
    );
    await pool.query(
      `truncate table ${rows.map((r) => `"${r.tablename}"`).join(', ')} restart identity cascade`,
    );
    await db.insert(schema.appConfig).values({
      version: 1,
      flags: { plusEnabled: false, partnerProductsEnabled: false },
      values: {
        'consent.terms_privacy.version': DOC_VERSION,
        'consent.account_updates.version': DOC_VERSION,
        'consent.marketing.version': DOC_VERSION,
        'consent.reminders.version': DOC_VERSION,
        'consent.analytics.version': DOC_VERSION,
        'consent.parser_improvement.version': DOC_VERSION,
      },
      minAndroidVersion: '1.0.0',
      minIosVersion: '1.0.0',
      publishedBy: 'test',
      reason: 'test seed',
      publishedAt: clock.now(),
    });
    clock.set('2026-12-06T04:30:00.000Z');
    sender.sent.length = 0;
    logs.lines.length = 0;
  });

  afterAll(async () => {
    await pool.end();
  });

  async function call(
    method: string,
    path: string,
    options: { body?: unknown; token?: string; ip?: string; headers?: Record<string, string> } = {},
  ) {
    const headers: Record<string, string> = { ...options.headers };
    if (options.body !== undefined) headers['content-type'] = 'application/json';
    if (options.token) headers.authorization = `Bearer ${options.token}`;
    // The load balancer appends "<client>, <lb>"; the client is the second-to-last hop.
    headers['x-forwarded-for'] = `${options.ip ?? '203.0.113.10'}, 35.191.0.1`;
    const res = await app.request(path, {
      method,
      headers,
      ...(options.body !== undefined ? { body: JSON.stringify(options.body) } : {}),
    });
    const text = await res.text();
    // Bodies are checked against contract schemas with expectContract; tests read fields freely.
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const body: any = text ? JSON.parse(text) : undefined;
    return { status: res.status, headers: res.headers, body };
  }

  async function sendOtp(
    phone: string,
    deviceId: string,
    extra: Record<string, unknown> = {},
    token?: string,
  ) {
    return call('POST', '/auth/otp/send', {
      body: { phone, deviceId, ...extra },
      ...(token ? { token } : {}),
    });
  }

  /** Signs a number in on an install; new users grant the required consents. */
  async function signIn(
    phone: string,
    options: {
      deviceId?: string;
      platform?: 'android' | 'ios';
      referralCode?: string;
      attestation?: string;
      consents?: unknown[];
    } = {},
  ) {
    const deviceId = options.deviceId ?? randomUUID();
    const sent = await sendOtp(phone, deviceId);
    expect(sent.status).toBe(202);
    const code = sender.lastCodeFor(phone)!;
    const platform = options.platform ?? 'android';
    const res = await call('POST', '/auth/otp/verify', {
      body: {
        otpRequestId: sent.body.otpRequestId,
        phone,
        code,
        device: {
          deviceId,
          platform,
          appVersion: '1.0.0',
          model: 'Pixel 7',
          osVersion: '16',
          ...(options.attestation
            ? {
                attestation: {
                  provider: platform === 'android' ? 'play_integrity' : 'app_attest',
                  token: options.attestation,
                },
              }
            : {}),
        },
        consents: options.consents ?? REQUIRED_CONSENTS,
        // Required of new users (consents.md §9); ignored for existing ones.
        ageConfirmed: true,
        ...(options.referralCode ? { referralCode: options.referralCode } : {}),
      },
    });
    expect(res.status).toBe(200);
    // Each sign-in moves time past the resend wait, so the next send for the number is allowed.
    clock.advance(31_000);
    return {
      ...(res.body as {
        tokens: { accessToken: string; refreshToken: string };
        user: { id: string; referralCode: string };
        isNewUser: boolean;
      }),
      deviceId,
    };
  }

  return { app, deps, db, pool, clock, sender, logs, call, sendOtp, signIn, sql };
}

/** Asserts the status and that the body parses with the contract schema with no extra fields. */
export function expectContract(
  res: { status: number; body: unknown },
  route: RouteConfig,
  status: number,
) {
  expect(res.status).toBe(status);
  const response = (
    route.responses as Record<number, { content?: Record<string, { schema: z.ZodType }> }>
  )[status];
  expect(response, `route ${route.path} declares no ${status} response`).toBeDefined();
  const schemaDef = response?.content?.['application/json']?.schema;
  if (!schemaDef) {
    expect(res.body).toBeUndefined();
    return;
  }
  const parsed = schemaDef.parse(res.body);
  // zod strips unknown keys, so equality proves nothing extra (such as a score) was sent.
  expect(parsed).toEqual(res.body);
}

export const uuid = () => randomUUID();
