import { schema } from '@paisaroll/db';
import { describe, expect, it } from 'vitest';
import { useHarness, uuid } from '../support/harness';

/**
 * PROPOSED (auth-sessions.md §6): a refresh whose answer never reached the phone. Until the new
 * token pair has been used, the previous token is a retry, however long the phone was offline.
 */
const h = useHarness();
const PHONE = '+919876543210';
const HOUR = 3_600_000;
const DAY = 24 * HOUR;

const refresh = (refreshToken: string, deviceId: string) =>
  h.call('POST', '/auth/refresh', { body: { refreshToken, deviceId } });
const me = (token: string) => h.call('GET', '/me', { token });
const outcome = (res: { status: number; body?: { error?: { code: string } } }) =>
  res.body?.error?.code ?? res.status;

describe('a lost refresh answer, then a long time offline', () => {
  it.each([
    ['61 seconds', 61_000],
    ['8 hours', 8 * HOUR],
    ['29 days', 29 * DAY],
  ])('stays signed in after %s', async (_name, offline) => {
    const member = await h.signIn(PHONE);
    await me(member.tokens.accessToken);
    const lost = await refresh(member.tokens.refreshToken, member.deviceId);
    expect(lost.status).toBe(200);
    h.clock.advance(offline);

    const retry = await refresh(member.tokens.refreshToken, member.deviceId);
    expect(outcome(retry)).toBe(200);
    expect(outcome(await me(retry.body.accessToken))).toBe(200);
    // The pair nobody received is dead, and nobody was alerted.
    expect(outcome(await refresh(lost.body.refreshToken, member.deviceId))).toBe('session_revoked');
    expect(await h.db.select().from(schema.auditLog)).toHaveLength(0);
  });

  it('survives losing the answer again and again', async () => {
    const member = await h.signIn(PHONE);
    for (let i = 0; i < 3; i++) {
      expect(outcome(await refresh(member.tokens.refreshToken, member.deviceId))).toBe(200);
      h.clock.advance(HOUR);
    }
  });
});

describe('what is still theft', () => {
  it('the previous token, once the new access token has been used', async () => {
    const member = await h.signIn(PHONE);
    const next = await refresh(member.tokens.refreshToken, member.deviceId);
    expect(outcome(await me(next.body.accessToken))).toBe(200);
    h.clock.advance(61_000);
    expect(outcome(await refresh(member.tokens.refreshToken, member.deviceId))).toBe(
      'refresh_reused',
    );
    expect(outcome(await refresh(next.body.refreshToken, member.deviceId))).toBe('session_revoked');
    expect(await h.db.select().from(schema.auditLog)).toHaveLength(1);
  });

  it('a thief who retried it first: the member’s own retry ends the session for both', async () => {
    const member = await h.signIn(PHONE);
    await refresh(member.tokens.refreshToken, member.deviceId);
    h.clock.advance(HOUR);
    const thief = await refresh(member.tokens.refreshToken, member.deviceId);
    expect(outcome(await me(thief.body.accessToken))).toBe(200);
    expect(outcome(await refresh(member.tokens.refreshToken, member.deviceId))).toBe(
      'refresh_reused',
    );
    expect(outcome(await me(thief.body.accessToken))).toBe('session_revoked');
    expect(await h.db.select().from(schema.auditLog)).toHaveLength(1);
  });

  it('any token but the previous one', async () => {
    const member = await h.signIn(PHONE);
    const second = await refresh(member.tokens.refreshToken, member.deviceId);
    // Never used on a route, but refreshing with it proves the phone has it.
    await refresh(second.body.refreshToken, member.deviceId);
    h.clock.advance(HOUR);
    expect(outcome(await refresh(member.tokens.refreshToken, member.deviceId))).toBe(
      'refresh_reused',
    );
  });

  it('the previous token from another phone', async () => {
    const member = await h.signIn(PHONE);
    await refresh(member.tokens.refreshToken, member.deviceId);
    h.clock.advance(HOUR);
    expect(outcome(await refresh(member.tokens.refreshToken, uuid()))).toBe('refresh_reused');
  });

  it('the previous token after its own 30 days', async () => {
    const member = await h.signIn(PHONE);
    await refresh(member.tokens.refreshToken, member.deviceId);
    h.clock.advance(30 * DAY);
    expect(outcome(await refresh(member.tokens.refreshToken, member.deviceId))).toBe(
      'refresh_reused',
    );
  });

  it('nothing after a sign-out: a lost answer does not bring the session back', async () => {
    const member = await h.signIn(PHONE);
    await refresh(member.tokens.refreshToken, member.deviceId);
    await h.signIn(PHONE); // another phone
    h.clock.advance(HOUR);
    expect(outcome(await refresh(member.tokens.refreshToken, member.deviceId))).not.toBe(200);
  });
});
