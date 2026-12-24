import { listDevices } from '@paisaroll/contracts';
import { schema } from '@paisaroll/db';
import { and, eq, isNull } from 'drizzle-orm';
import { afterEach, describe, expect, it } from 'vitest';
import { useAdminHarness } from '../support/admin-harness';
import { expectContract, uuid } from '../support/harness';

// auth-sessions.md §5–§7: a member's devices, signing out of one or all of them, a stolen refresh
// token, and a device that is gone.
const PHONE = '+919876543210';
const h = useAdminHarness();

type Member = Awaited<ReturnType<typeof h.signIn>>;

const refresh = (refreshToken: string, deviceId: string) =>
  h.call('POST', '/auth/refresh', { body: { refreshToken, deviceId } });
const me = (accessToken: string) => h.call('GET', '/me', { token: accessToken });

/** Sessions of the user that nobody has revoked and whose token hasn't been swapped. */
const liveSessions = (userId: string) =>
  h.db
    .select({ id: schema.sessions.id })
    .from(schema.sessions)
    .where(
      and(
        eq(schema.sessions.userId, userId),
        isNull(schema.sessions.revokedAt),
        isNull(schema.sessions.rotatedAt),
      ),
    );

describe('the device list', () => {
  it('shows the devices and nothing that could act for one', async () => {
    const old = await h.signIn(PHONE);
    const now = await h.signIn(PHONE);
    const res = await h.call('GET', '/devices', { token: now.tokens.accessToken });
    expectContract(res, listDevices, 200);
    expect(
      res.body.devices.map((d: { deviceId: string; active: boolean }) => [d.deviceId, d.active]),
    ).toEqual([
      [now.deviceId, true],
      [old.deviceId, false],
    ]);
    const text = JSON.stringify(res.body);
    for (const secret of [old.tokens.refreshToken, now.tokens.refreshToken, 'pushToken', 'hash']) {
      expect(text).not.toContain(secret);
    }
  });
});

describe('signing out', () => {
  it('ends every token of the sign-in, older ones included, and leaves other members alone', async () => {
    const other = await h.signIn('+919811111111');
    const m = await h.signIn(PHONE);
    const next = await refresh(m.tokens.refreshToken, m.deviceId);
    expect((await h.call('POST', '/auth/logout', { token: next.body.accessToken })).status).toBe(
      204,
    );

    for (const token of [m.tokens.accessToken, next.body.accessToken]) {
      expect((await me(token)).body.error.code).toBe('session_revoked');
    }
    for (const token of [m.tokens.refreshToken, next.body.refreshToken]) {
      expect((await refresh(token, m.deviceId)).status).toBe(401);
    }
    expect((await me(other.tokens.accessToken)).status).toBe(200);
  });

  it('by support ends every device; a new sign-in then works', async () => {
    await h.signIn(PHONE);
    const m = await h.signIn(PHONE);
    await h.adminCall('POST', `/admin/users/${m.user.id}/sessions/revoke`, {
      as: await h.addStaff('support'),
      body: { reason: 'Member reported a stolen phone' },
    });
    expect(await liveSessions(m.user.id)).toEqual([]);
    expect((await refresh(m.tokens.refreshToken, m.deviceId)).status).toBe(401);

    const again = await h.signIn(PHONE, { deviceId: m.deviceId });
    expect((await me(again.tokens.accessToken)).status).toBe(200);
  });
});

describe('a device that is gone', () => {
  it('its tokens are refused, not an error, and it leaves the list', async () => {
    const gone = await h.signIn(PHONE);
    const now = await h.signIn(PHONE);
    // What the retention purge does to a device switched off and unseen for 90 days.
    await h.db.delete(schema.devices).where(eq(schema.devices.installId, gone.deviceId));

    const call = await me(gone.tokens.accessToken);
    expect([call.status, call.body.error.code]).toEqual([401, 'unauthorized']);
    const refreshed = await refresh(gone.tokens.refreshToken, gone.deviceId);
    expect([refreshed.status, refreshed.body.error.code]).toEqual([401, 'refresh_invalid']);
    const list = await h.call('GET', '/devices', { token: now.tokens.accessToken });
    expect(list.body.devices).toHaveLength(1);
  });
});

// A refresh that is running while the sessions are revoked creates its new session in a
// transaction the revocation can't see. That session must not survive it.
describe('a refresh running while the sessions are revoked', () => {
  /** Holds each new session open for a moment before its transaction commits. */
  async function slowNewSessions() {
    await h.pool.query(`
      create function test_slow_session() returns trigger language plpgsql as
        $$ begin perform pg_sleep(0.4); return new; end $$;
      create trigger test_slow_session after insert on sessions
        for each row execute function test_slow_session();`);
  }
  afterEach(async () => {
    await h.pool.query('drop function if exists test_slow_session cascade');
  });

  /** Starts a refresh, and `revoke` while its new session is written but not committed. */
  async function race(m: Member, refreshToken: string, revoke: () => Promise<unknown>) {
    const running = refresh(refreshToken, m.deviceId);
    await new Promise((r) => setTimeout(r, 150));
    await revoke();
    return running;
  }

  it('theft detection ends it: the stolen family is dead', async () => {
    const m = await h.signIn(PHONE);
    const second = await refresh(m.tokens.refreshToken, m.deviceId);
    h.clock.advance(61_000);
    await slowNewSessions();
    const third = await race(m, second.body.refreshToken, async () => {
      const reuse = await refresh(m.tokens.refreshToken, m.deviceId);
      expect(reuse.body.error.code).toBe('refresh_reused');
    });
    expect(await liveSessions(m.user.id)).toEqual([]);
    expect((await me(third.body.accessToken)).status).toBe(401);
  });

  it('signing out ends it', async () => {
    const m = await h.signIn(PHONE);
    await slowNewSessions();
    const next = await race(m, m.tokens.refreshToken, () =>
      h.call('POST', '/auth/logout', { token: m.tokens.accessToken }),
    );
    expect(await liveSessions(m.user.id)).toEqual([]);
    expect((await me(next.body.accessToken)).status).toBe(401);
  });

  it('support signing the member out ends it', async () => {
    const m = await h.signIn(PHONE);
    const support = await h.addStaff('support');
    await slowNewSessions();
    const next = await race(m, m.tokens.refreshToken, () =>
      h.adminCall('POST', `/admin/users/${m.user.id}/sessions/revoke`, {
        as: support,
        body: { reason: 'Member reported a stolen phone' },
      }),
    );
    expect(await liveSessions(m.user.id)).toEqual([]);
    expect((await me(next.body.accessToken)).status).toBe(401);
  });

  it.each([
    ['another phone', () => uuid()],
    ['the same phone', (m: Member) => m.deviceId],
  ])('signing in on %s ends it, and only the new sign-in lives', async (_name, device) => {
    const m = await h.signIn(PHONE);
    await slowNewSessions();
    const next = await race(m, m.tokens.refreshToken, async () => {
      const again = await h.signIn(PHONE, { deviceId: device(m) });
      expect((await me(again.tokens.accessToken)).status).toBe(200);
    });
    expect(await liveSessions(m.user.id)).toHaveLength(1);
    expect((await me(next.body.accessToken)).status).toBe(401);
  });
});
