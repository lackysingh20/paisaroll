import { getMe, logout, refreshTokens } from '@paisaroll/contracts';
import { describe, expect, it } from 'vitest';
import { expectContract, useHarness } from '../support/harness';

// auth-sessions §5, §6 and §10: `session_revoked` carries a `reason` the app can word the sign-in
// prompt by (`endedOnAnotherPhone`). Only two reasons are sent: `signed_in_elsewhere` (one active
// device) and `refresh_reused` (reuse detection revoked the family).
const h = useHarness();
const PHONE = '+919876543210';

describe('session_revoked reason', () => {
  it('signed_in_elsewhere after a sign-in on another phone, on any call and on refresh', async () => {
    const old = await h.signIn(PHONE);
    await h.signIn(PHONE, { consents: [] });

    const stale = await h.call('GET', '/me', { token: old.tokens.accessToken });
    expectContract(stale, getMe, 401);
    expect(stale.body.error).toMatchObject({
      code: 'session_revoked',
      reason: 'signed_in_elsewhere',
    });
    const staleRefresh = await h.call('POST', '/auth/refresh', {
      body: { refreshToken: old.tokens.refreshToken, deviceId: old.deviceId },
    });
    expectContract(staleRefresh, refreshTokens, 401);
    expect(staleRefresh.body.error).toMatchObject({
      code: 'session_revoked',
      reason: 'signed_in_elsewhere',
    });
  });

  it('refresh_reused for the family reuse detection revoked', async () => {
    const me = await h.signIn(PHONE);
    const rotated = await h.call('POST', '/auth/refresh', {
      body: { refreshToken: me.tokens.refreshToken, deviceId: me.deviceId },
    });
    await h.call('GET', '/me', { token: rotated.body.accessToken });
    h.clock.advance(61_000);
    const reuse = await h.call('POST', '/auth/refresh', {
      body: { refreshToken: me.tokens.refreshToken, deviceId: me.deviceId },
    });
    expect(reuse.body.error.code).toBe('refresh_reused');

    const after = await h.call('POST', '/auth/refresh', {
      body: { refreshToken: rotated.body.refreshToken, deviceId: me.deviceId },
    });
    expectContract(after, refreshTokens, 401);
    expect(after.body.error).toMatchObject({ code: 'session_revoked', reason: 'refresh_reused' });
    const call = await h.call('GET', '/me', { token: rotated.body.accessToken });
    expectContract(call, getMe, 401);
    expect(call.body.error).toMatchObject({ code: 'session_revoked', reason: 'refresh_reused' });
  });

  it('no reason for other revocations (logout, the same phone signing in again)', async () => {
    const me = await h.signIn(PHONE);
    expectContract(
      await h.call('POST', '/auth/logout', { token: me.tokens.accessToken }),
      logout,
      204,
    );
    const res = await h.call('POST', '/auth/refresh', {
      body: { refreshToken: me.tokens.refreshToken, deviceId: me.deviceId },
    });
    expect(res.body.error.code).toBe('session_revoked');
    expect(res.body.error).not.toHaveProperty('reason');

    const first = await h.signIn(PHONE, { deviceId: me.deviceId, consents: [] });
    await h.signIn(PHONE, { deviceId: me.deviceId, consents: [] });
    const again = await h.call('GET', '/me', { token: first.tokens.accessToken });
    expect(again.body.error.code).toBe('session_revoked');
    expect(again.body.error).not.toHaveProperty('reason');
  });
});
