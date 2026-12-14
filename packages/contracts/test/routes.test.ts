import type { RouteConfig } from '@hono/zod-openapi';
import { describe, expect, it } from 'vitest';
import { appRoutes } from '../src';

/** The routes a waiting account may still call (retention.md §7.5; WS-2 C1). */
const OPEN_DURING_DELETION_WAIT = ['getMe', 'cancelDeletion', 'logout'];

describe('403 on secured app routes (WS-2 C1)', () => {
  const routes = appRoutes as readonly RouteConfig[];

  it('is declared by every secured route a waiting account is refused', () => {
    const missing = routes
      .filter((r) => r.security?.length && !OPEN_DURING_DELETION_WAIT.includes(r.operationId!))
      .filter((r) => !(403 in r.responses))
      .map((r) => r.operationId);
    expect(missing).toEqual([]);
  });

  it('is declared by POST /auth/otp/send, which refuses a waiting account', () => {
    const send = routes.find((r) => r.operationId === 'sendOtp');
    expect(send && 403 in send.responses).toBe(true);
  });
});
