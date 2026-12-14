import {
  getStaffMe,
  getUser,
  revealUser,
  revokeSessions,
  searchUsers,
  unlockOtp,
} from '@paisaroll/contracts/admin';
import { schema } from '@paisaroll/db';
import { eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { istToday } from '../../src/modules/tracker';
import { scoreLikeKeys, useAdminHarness } from '../support/admin-harness';
import { expectContract, REQUIRED_CONSENTS, uuid } from '../support/harness';

const h = useAdminHarness();
const PHONE = '+919876543210';
const REASON = 'Support ticket 4821: user cannot sign in';

/** A signed-up user with a name and email (set through the app API). */
async function member(phone = PHONE) {
  const signed = await h.signIn(phone);
  await h.call('PATCH', '/me', {
    token: signed.tokens.accessToken,
    body: { name: 'Asha Rao', email: 'asha.rao@gmail.com' },
  });
  return signed;
}

function noPersonalData(value: unknown) {
  const text = JSON.stringify(value);
  expect(text).not.toContain('9876543210');
  expect(text).not.toContain('Asha');
  expect(text).not.toContain('asha.rao');
}

describe('GET /admin/me', () => {
  it('returns the staff member and role', async () => {
    const staff = await h.addStaff('support');
    const res = await h.adminCall('GET', '/admin/me', { as: staff });
    expectContract(res, getStaffMe, 200);
    expect(res.body).toEqual({ id: staff.id, email: staff.email, role: 'support' });
  });
});

describe('A-01 GET /admin/users/search', () => {
  it('finds a user by the full number and shows only masked values', async () => {
    const m = await member();
    const viewer = await h.addStaff('viewer');
    const res = await h.adminCall('GET', `/admin/users/search?phone=${encodeURIComponent(PHONE)}`, {
      as: viewer,
    });
    expectContract(res, searchUsers, 200);
    expect(res.body.users).toEqual([
      {
        id: m.user.id,
        phoneMasked: '+91 ••••• ••210',
        nameInitials: 'AR',
        createdAt: expect.any(String),
        status: 'active',
      },
    ]);
    noPersonalData(res.body);
  });

  it('returns an empty list for a number with no account', async () => {
    const viewer = await h.addStaff('viewer');
    const res = await h.adminCall('GET', '/admin/users/search?phone=%2B919000000000', {
      as: viewer,
    });
    expectContract(res, searchUsers, 200);
    expect(res.body).toEqual({ users: [] });
  });

  it('has no partial search: a short or malformed number is refused', async () => {
    await member();
    const viewer = await h.addStaff('viewer');
    for (const phone of ['543210', '9876543210', '%2B91987654321', '%2B91%25']) {
      const res = await h.adminCall('GET', `/admin/users/search?phone=${phone}`, { as: viewer });
      expect(res.status, phone).toBe(400);
    }
  });

  it('writes nothing to the audit log (reads are not audited)', async () => {
    await member();
    const viewer = await h.addStaff('viewer');
    await h.adminCall('GET', `/admin/users/search?phone=${encodeURIComponent(PHONE)}`, {
      as: viewer,
    });
    expect(await h.auditRows()).toHaveLength(0);
  });
});

describe('A-02 GET /admin/users/{id}', () => {
  it('shows the masked support view with consents, devices and coins', async () => {
    const m = await member();
    const viewer = await h.addStaff('viewer');
    const res = await h.adminCall('GET', `/admin/users/${m.user.id}`, { as: viewer });
    expectContract(res, getUser, 200);
    expect(res.body).toMatchObject({
      id: m.user.id,
      phoneMasked: '+91 ••••• ••210',
      nameInitials: 'AR',
      emailMasked: 'a•••@g•••.com',
      status: 'active',
      otpLockedUntil: null,
      coinBalance: 0,
      privacyRequests: [],
      devices: [{ platform: 'android', appVersion: '1.0.0', active: true, liveSessions: 1 }],
    });
    expect(res.body.consents.map((c: { type: string }) => c.type).sort()).toEqual(
      REQUIRED_CONSENTS.map((c) => c.type).sort(),
    );
    noPersonalData(res.body);
    expect(scoreLikeKeys(res.body)).toEqual([]);
  });

  it('sums the coin ledger for the balance', async () => {
    const m = await member();
    const today = '2026-12-06';
    await h.db.insert(schema.coinLedger).values([
      {
        userId: m.user.id,
        type: 'earn',
        reason: 'referral',
        coins: 100,
        on: today,
        expiresOn: '2027-12-06',
        createdAt: new Date('2026-12-06T04:00:00Z'),
      },
      {
        userId: m.user.id,
        type: 'spend',
        reason: 'streak_freeze',
        coins: -30,
        on: today,
        createdAt: new Date('2026-12-06T05:00:00Z'),
      },
    ]);
    const viewer = await h.addStaff('viewer');
    const res = await h.adminCall('GET', `/admin/users/${m.user.id}`, { as: viewer });
    expect(res.body.coinBalance).toBe(70);
  });

  it('shows the balance the member sees: expired coins are not counted', async () => {
    const m = await member();
    const today = istToday(h.clock);
    await h.db.insert(schema.coinLedger).values([
      {
        userId: m.user.id,
        type: 'earn',
        reason: 'tracker_setup',
        coins: 50,
        on: '2025-01-01',
        expiresOn: '2026-01-01',
      },
      {
        userId: m.user.id,
        type: 'earn',
        reason: 'referral',
        coins: 100,
        on: today,
        expiresOn: '2099-01-01',
      },
    ]);
    const viewer = await h.addStaff('viewer');
    const res = await h.adminCall('GET', `/admin/users/${m.user.id}`, { as: viewer });
    expect(res.body.coinBalance).toBe(100);
  });

  it('masks a deleted account without showing any digits', async () => {
    const m = await member();
    await h.db
      .update(schema.users)
      .set({ status: 'deleted', name: null, email: null })
      .where(eq(schema.users.id, m.user.id));
    const viewer = await h.addStaff('viewer');
    const res = await h.adminCall('GET', `/admin/users/${m.user.id}`, { as: viewer });
    expectContract(res, getUser, 200);
    expect(res.body).toMatchObject({
      phoneMasked: '+91 ••••• •••',
      nameInitials: null,
      emailMasked: null,
      status: 'deleted',
    });
  });

  it('answers 404 for an unknown id and 400 for a malformed one', async () => {
    const viewer = await h.addStaff('viewer');
    expect((await h.adminCall('GET', `/admin/users/${uuid()}`, { as: viewer })).status).toBe(404);
    expect((await h.adminCall('GET', '/admin/users/not-a-uuid', { as: viewer })).status).toBe(400);
  });
});

describe('A-03 POST /admin/users/{id}/reveal', () => {
  it('reveals contact details to support and writes exactly one audit row', async () => {
    const m = await member();
    const support = await h.addStaff('support');
    const res = await h.adminCall('POST', `/admin/users/${m.user.id}/reveal`, {
      as: support,
      body: { reason: REASON },
    });
    expectContract(res, revealUser, 200);
    expect(res.body).toEqual({ phone: PHONE, email: 'asha.rao@gmail.com', name: 'Asha Rao' });

    const rows = await h.auditRows();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      actorType: 'staff',
      actor: support.id,
      action: 'user.reveal',
      targetUserId: m.user.id,
      reason: REASON,
    });
    expect(rows[0]!.details).toEqual({
      requestId: res.headers.get('x-request-id'),
      fields: 'phone,email,name',
    });
    noPersonalData(rows[0]);
  });

  it('refuses a reveal without a reason, or with a too-short one, and logs nothing', async () => {
    const m = await member();
    const support = await h.addStaff('support');
    for (const body of [{}, { reason: '' }, { reason: 'because' }]) {
      const res = await h.adminCall('POST', `/admin/users/${m.user.id}/reveal`, {
        as: support,
        body,
      });
      expect(res.status, JSON.stringify(body)).toBe(400);
    }
    expect(await h.auditRows()).toHaveLength(0);
  });

  it('has nothing to reveal for a deleted account or an unknown id', async () => {
    const m = await member();
    await h.db
      .update(schema.users)
      .set({ status: 'deleted' })
      .where(eq(schema.users.id, m.user.id));
    const admin = await h.addStaff('admin');
    for (const id of [m.user.id, uuid()]) {
      const res = await h.adminCall('POST', `/admin/users/${id}/reveal`, {
        as: admin,
        body: { reason: REASON },
      });
      expect(res.status).toBe(404);
    }
    expect(await h.auditRows()).toHaveLength(0);
  });

  it('keeps the phone number, name, email and assertion out of the logs', async () => {
    const m = await member();
    const support = await h.addStaff('support');
    h.logs.lines.length = 0;
    const assertion = h.iap.assertion(support, h.nowSeconds());
    await h.adminCall('POST', `/admin/users/${m.user.id}/reveal`, {
      assertion,
      body: { reason: REASON },
    });
    const text = h.logs.lines.join('\n');
    expect(h.logs.lines.length).toBeGreaterThan(0);
    expect(text).not.toContain('9876543210');
    expect(text).not.toContain('Asha');
    expect(text).not.toContain('asha.rao');
    expect(text).not.toContain(assertion);
  });
});

describe('A-04 POST /admin/users/{id}/sessions/revoke', () => {
  it('signs the user out everywhere and writes one audit row', async () => {
    const m = await member();
    expect((await h.call('GET', '/me', { token: m.tokens.accessToken })).status).toBe(200);
    const support = await h.addStaff('support');

    const res = await h.adminCall('POST', `/admin/users/${m.user.id}/sessions/revoke`, {
      as: support,
      body: { reason: REASON },
    });
    expectContract(res, revokeSessions, 204);
    const detail = await h.adminCall('GET', `/admin/users/${m.user.id}`, { as: support });
    expect(detail.body.devices.map((d: { liveSessions: number }) => d.liveSessions)).toEqual([0]);

    const me = await h.call('GET', '/me', { token: m.tokens.accessToken });
    expect(me.status).toBe(401);
    expect(me.body.error.code).toBe('session_revoked');
    const refreshed = await h.call('POST', '/auth/refresh', {
      body: { refreshToken: m.tokens.refreshToken, deviceId: m.deviceId },
    });
    expect(refreshed.status).toBe(401);

    const rows = await h.auditRows();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      actor: support.id,
      action: 'user.sessions.revoke',
      targetUserId: m.user.id,
      reason: REASON,
    });
  });

  it('answers 404 for an unknown user and writes nothing', async () => {
    const support = await h.addStaff('support');
    const res = await h.adminCall('POST', `/admin/users/${uuid()}/sessions/revoke`, {
      as: support,
      body: { reason: REASON },
    });
    expect(res.status).toBe(404);
    expect(await h.auditRows()).toHaveLength(0);
  });

  it('needs a reason', async () => {
    const m = await member();
    const support = await h.addStaff('support');
    const res = await h.adminCall('POST', `/admin/users/${m.user.id}/sessions/revoke`, {
      as: support,
      body: {},
    });
    expect(res.status).toBe(400);
    expect((await h.call('GET', '/me', { token: m.tokens.accessToken })).status).toBe(200);
  });
});

describe('A-04 POST /admin/users/{id}/otp/unlock', () => {
  const wrongCode = (code: string) => (code === '000000' ? '000001' : '000000');

  async function verify(otpRequestId: string, code: string, deviceId: string) {
    return h.call('POST', '/auth/otp/verify', {
      body: {
        otpRequestId,
        phone: PHONE,
        code,
        device: { deviceId, platform: 'android', appVersion: '1.0.0' },
        consents: REQUIRED_CONSENTS,
      },
    });
  }

  it('clears a lock so the next wrong code is just wrong, and writes one audit row', async () => {
    const m = await member();
    const sent = await h.sendOtp(PHONE, m.deviceId);
    const wrong = wrongCode(h.sender.lastCodeFor(PHONE)!);
    for (let i = 0; i < 2; i += 1) await verify(sent.body.otpRequestId, wrong, m.deviceId);
    expect((await verify(sent.body.otpRequestId, wrong, m.deviceId)).status).toBe(423);

    const support = await h.addStaff('support');
    const before = await h.adminCall('GET', `/admin/users/${m.user.id}`, { as: support });
    expect(before.body.otpLockedUntil).not.toBeNull();

    const res = await h.adminCall('POST', `/admin/users/${m.user.id}/otp/unlock`, {
      as: support,
      body: { reason: REASON },
    });
    expectContract(res, unlockOtp, 204);
    const after = await h.adminCall('GET', `/admin/users/${m.user.id}`, { as: support });
    expect(after.body.otpLockedUntil).toBeNull();

    h.clock.advance(31_000);
    const again = await h.sendOtp(PHONE, m.deviceId);
    expect(again.status).toBe(202);
    const code = h.sender.lastCodeFor(PHONE)!;
    const oneWrong = await verify(again.body.otpRequestId, wrongCode(code), m.deviceId);
    expect(oneWrong.body.error.code).toBe('otp_invalid');
    expect((await verify(again.body.otpRequestId, code, m.deviceId)).status).toBe(200);

    const rows = await h.auditRows('user.otp.unlock');
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ actor: support.id, targetUserId: m.user.id, reason: REASON });
    expect(rows[0]!.details).toMatchObject({ wasLocked: true });
    noPersonalData(rows[0]);
  });

  it('is harmless on a number that is not locked, and still audited', async () => {
    const m = await member();
    const support = await h.addStaff('support');
    const res = await h.adminCall('POST', `/admin/users/${m.user.id}/otp/unlock`, {
      as: support,
      body: { reason: REASON },
    });
    expect(res.status).toBe(204);
    const rows = await h.auditRows('user.otp.unlock');
    expect(rows).toHaveLength(1);
    expect(rows[0]!.details).toMatchObject({ wasLocked: false });
  });
});
