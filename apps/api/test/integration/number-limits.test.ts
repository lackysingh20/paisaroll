import { beforeEach, describe, expect, it } from 'vitest';
import { useAdminHarness } from '../support/admin-harness';
import { ev, istDay, nextPhone, answers } from './domain/helpers';

/**
 * A number the database can't hold is a bad request (400), not a server error (500). The maximums
 * are in packages/contracts; packages/contracts/test/limits.test.ts checks that every field has one.
 */
const h = useAdminHarness();
const HUGE = Number.MAX_SAFE_INTEGER;
const ID = '0193a1b2-7c1a-7b3e-9f00-2a5b6c7d8e9f';
const REASON = 'Checking the number limits';

describe('member api', () => {
  let member: Awaited<ReturnType<typeof h.signIn>>;
  beforeEach(async () => {
    member = await h.signIn(nextPhone());
  });
  const call = (method: string, path: string, body: unknown) =>
    h.call(method, path, {
      token: member.tokens.accessToken,
      body,
      headers: { 'idempotency-key': ID },
    });

  it('PUT /profile/financial: an amount and a version', async () => {
    const huge = { ...answers(), salary: { status: 'known', value: HUGE } };
    const body = { source: 'quiz', answers: huge, baseVersion: null };
    expect((await call('PUT', '/profile/financial', body)).status).toBe(400);
    const versioned = { source: 'quiz', answers: answers(), baseVersion: HUGE };
    expect((await call('PUT', '/profile/financial', versioned)).status).toBe(400);
  });

  it('POST /goals/{id}/deposits: the amount', async () => {
    const goal = await call('POST', '/goals', {
      kind: 'custom',
      tile: 'trip',
      name: 'Goa',
      targetPaise: 1_000_000,
      targetDate: '2027-06-01',
    });
    expect(goal.status).toBe(201);
    const res = await call('POST', `/goals/${goal.body.id}/deposits`, {
      direction: 'deposit',
      amountPaise: HUGE,
      depositDate: istDay(h.clock.now()),
    });
    expect(res.status).toBe(400);
  });

  it('POST /entries: the version an edit is based on', async () => {
    const event = { ...ev.create(h, {}), op: 'entry.update', payload: {}, baseVersion: HUGE };
    const res = await call('POST', '/entries', {
      deviceId: member.deviceId,
      clientTime: h.clock.now().toISOString(),
      outboxOldestAgeSec: 0,
      events: [event],
    });
    // One bad change is refused on its own (conflict-log 107 G9), so the batch itself is a 200.
    expect([res.status, res.body.results?.[0]?.code]).toEqual([200, 'invalid_entry']);
  });
});

describe('admin api', () => {
  it.each([
    [
      'POST',
      '/admin/coins/adjust',
      { userId: ID, coins: HUGE, reasonCode: 'goodwill', reason: REASON },
    ],
    ['POST', '/admin/content/faq.a/publish', { locale: 'en', version: HUGE, reason: REASON }],
    ['POST', '/admin/content/faq.a/rollback', { locale: 'en', toVersion: HUGE, reason: REASON }],
  ])('%s %s', async (method, path, body) => {
    const as = await h.addStaff('admin');
    const res = await h.adminCall(method, path, { as, body, headers: { 'idempotency-key': ID } });
    expect(res.status).toBe(400);
  });

  it('POST /admin/coins/adjust: more coins than the column holds, for a real member', async () => {
    const as = await h.addStaff('admin');
    const member = await h.signIn(nextPhone());
    const res = await h.adminCall('POST', '/admin/coins/adjust', {
      as,
      body: {
        userId: member.user.id,
        coins: 3_000_000_000,
        reasonCode: 'goodwill',
        reason: REASON,
      },
      headers: { 'idempotency-key': ID },
    });
    expect(res.status).toBe(400);
  });
});
