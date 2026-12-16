import { schema } from '@paisaroll/db';
import { randomBytes } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { DAY_MS, HOUR_MS } from '../../src/core/clock';
import { purgeExpired } from '../../src/modules/privacy/purge';
import { useHarness } from '../support/harness';

// retention.md §3.1 and §12: otp_requests after 30 days; sessions 30 days after expiry or
// revocation; otp_lockouts 1 day after locked_until; rate_limits 1 day after the window ends.
const h = useHarness();

const ago = (ms: number) => new Date(h.clock.now().getTime() - ms);
const hmac = () => randomBytes(32);

describe('retention purge', () => {
  it('deletes OTP requests older than 30 days and keeps newer ones', async () => {
    const otp = (createdAt: Date) => ({
      phoneHmac: hmac(),
      purpose: 'login' as const,
      channel: 'sms' as const,
      codeHash: hmac(),
      createdAt,
      expiresAt: createdAt,
    });
    await h.db.insert(schema.otpRequests).values([otp(ago(31 * DAY_MS)), otp(ago(29 * DAY_MS))]);
    const res = await purgeExpired(h.deps);
    expect(res.otpRequests).toBe(1);
    const left = await h.db.select().from(schema.otpRequests);
    expect(left.map((r) => r.createdAt)).toEqual([ago(29 * DAY_MS)]);
  });

  it('deletes sessions 30 days after they expired or were revoked, and keeps the rest', async () => {
    await h.signIn('+919876543210');
    const [live] = await h.db.select().from(schema.sessions);
    const copy = (extra: Partial<typeof schema.sessions.$inferInsert>) => ({
      familyId: live!.familyId,
      userId: live!.userId,
      deviceId: live!.deviceId,
      tokenHash: hmac(),
      expiresAt: live!.expiresAt,
      ...extra,
    });
    await h.db
      .insert(schema.sessions)
      .values([
        copy({ expiresAt: ago(31 * DAY_MS), revokedReason: 'expired-31' }),
        copy({ expiresAt: ago(29 * DAY_MS), revokedReason: 'expired-29' }),
        copy({ revokedAt: ago(31 * DAY_MS), revokedReason: 'revoked-31' }),
        copy({ revokedAt: ago(29 * DAY_MS), revokedReason: 'revoked-29' }),
      ]);
    const res = await purgeExpired(h.deps);
    expect(res.sessions).toBe(2);
    const left = await h.db.select().from(schema.sessions);
    expect(left.map((s) => s.revokedReason).sort()).toEqual(
      ['expired-29', 'revoked-29', null].sort(),
    );
  });

  it('deletes OTP lockouts a day after they ended', async () => {
    await h.db.insert(schema.otpLockouts).values([
      { phoneHmac: hmac(), lockedUntil: ago(25 * HOUR_MS) },
      { phoneHmac: hmac(), lockedUntil: ago(23 * HOUR_MS) },
    ]);
    const res = await purgeExpired(h.deps);
    expect(res.otpLockouts).toBe(1);
    const left = await h.db.select().from(schema.otpLockouts);
    expect(left.map((r) => r.lockedUntil)).toEqual([ago(23 * HOUR_MS)]);
  });

  it('deletes rate-limit windows a day after the longest window could have ended', async () => {
    // The longest window is one day, so a window that started 49 hours ago ended at least 25 hours ago.
    await h.db.insert(schema.rateLimits).values([
      { key: 'old', windowStart: ago(49 * HOUR_MS), count: 3 },
      { key: 'recent', windowStart: ago(47 * HOUR_MS), count: 3 },
    ]);
    const res = await purgeExpired(h.deps);
    expect(res.rateLimits).toBe(1);
    const left = await h.db.select().from(schema.rateLimits);
    expect(left.map((r) => r.key)).toEqual(['recent']);
  });

  it('a second run deletes nothing', async () => {
    await h.db
      .insert(schema.rateLimits)
      .values({ key: 'old', windowStart: ago(3 * DAY_MS), count: 1 });
    await purgeExpired(h.deps);
    expect(await purgeExpired(h.deps)).toEqual({
      otpRequests: 0,
      sessions: 0,
      otpLockouts: 0,
      rateLimits: 0,
    });
  });
});
