import { countFunnelStep, listMoments, markMomentSeen } from '@paisaroll/contracts';
import { schema } from '@paisaroll/db';
import { describe, expect, it } from 'vitest';
import { expectContract, useHarness } from '../support/harness';

const h = useHarness();

describe('one-time moments (/me/moments)', () => {
  it('starts empty, records a moment once, and lists moments in the order seen', async () => {
    const me = await h.signIn('+919876543210');
    const token = me.tokens.accessToken;
    expectContract(await h.call('GET', '/me/moments', { token }), listMoments, 200);
    expect((await h.call('GET', '/me/moments', { token })).body).toEqual({ seen: [] });

    const first = await h.call('PUT', '/me/moments/money_type_reveal', { token });
    expectContract(first, markMomentSeen, 204);
    h.clock.advance(1000);
    await h.call('PUT', '/me/moments/analytics_card', { token });
    h.clock.advance(1000);
    // Idempotent: a repeat keeps the first time.
    expect((await h.call('PUT', '/me/moments/money_type_reveal', { token })).status).toBe(204);

    const list = await h.call('GET', '/me/moments', { token });
    expectContract(list, listMoments, 200);
    expect(list.body.seen).toEqual(['money_type_reveal', 'analytics_card']);
    expect(await h.db.select().from(schema.userMoments)).toHaveLength(2);
  });

  it('survives a new phone: moments belong to the account', async () => {
    const old = await h.signIn('+919876543210');
    await h.call('PUT', '/me/moments/freeze_intro', { token: old.tokens.accessToken });
    const fresh = await h.signIn('+919876543210', { consents: [] });
    const list = await h.call('GET', '/me/moments', { token: fresh.tokens.accessToken });
    expect(list.body.seen).toEqual(['freeze_intro']);
  });

  it('refuses an unknown moment', async () => {
    const me = await h.signIn('+919876543210');
    const res = await h.call('PUT', '/me/moments/surprise', { token: me.tokens.accessToken });
    expectContract(res, markMomentSeen, 400);
  });

  it("never shows or changes another user's moments (IDOR)", async () => {
    const a = await h.signIn('+919876543210');
    const b = await h.signIn('+919811111111');
    await h.call('PUT', '/me/moments/invite_prompt', { token: a.tokens.accessToken });
    const bList = await h.call('GET', '/me/moments', { token: b.tokens.accessToken });
    expect(bList.body.seen).toEqual([]);
    await h.call('PUT', '/me/moments/first_checkin', { token: b.tokens.accessToken });
    const aList = await h.call('GET', '/me/moments', { token: a.tokens.accessToken });
    expect(aList.body.seen).toEqual(['invite_prompt']);
  });
});

describe('anonymous funnel counters (POST /metrics/funnel)', () => {
  // The harness clock starts at 10:00 IST on 6 Dec 2026.
  it('counts a step per IST day with no user, device or IP stored', async () => {
    for (let i = 0; i < 3; i++) {
      const res = await h.call('POST', '/metrics/funnel', {
        body: { step: 'quiz_started', day: '2026-12-06' },
        ip: `198.51.100.${i + 1}`,
      });
      expectContract(res, countFunnelStep, 204);
    }
    await h.call('POST', '/metrics/funnel', { body: { step: 'reveal_viewed', day: '2026-12-06' } });
    const rows = await h.db.select().from(schema.funnelCounters);
    expect(rows.sort((x, y) => x.step.localeCompare(y.step))).toEqual([
      { day: '2026-12-06', step: 'quiz_started', count: 3 },
      { day: '2026-12-06', step: 'reveal_viewed', count: 1 },
    ]);
    // The counter table has nowhere to put an IP; the limiter keeps only a keyed hash.
    const limits = await h.db.select().from(schema.rateLimits);
    expect(JSON.stringify(limits)).not.toContain('198.51.100');
  });

  it('accepts today and yesterday in IST, nothing older or later', async () => {
    h.clock.set('2026-12-06T18:29:00.000Z'); // 23:59 IST on 6 Dec
    const send = (day: string) =>
      h.call('POST', '/metrics/funnel', { body: { step: 'intro_viewed', day } });
    expect((await send('2026-12-06')).status).toBe(204);
    expect((await send('2026-12-05')).status).toBe(204);
    const old = await send('2026-12-04');
    expectContract(old, countFunnelStep, 400);
    expect(old.body.error.code).toBe('invalid_request');
    expect((await send('2026-12-07')).status).toBe(400);
    h.clock.set('2026-12-06T18:30:00.000Z'); // 00:00 IST on 7 Dec
    expect((await send('2026-12-07')).status).toBe(204);
    expect((await send('2026-12-05')).status).toBe(400);
  });

  it('refuses unknown steps, impossible dates and extra fields such as a user or device id', async () => {
    const bad = [
      { step: 'quiz_secret', day: '2026-12-06' },
      { step: 'quiz_started', day: '2026-02-30' },
      { step: 'quiz_started', day: '2026-12-06', deviceId: '0193a1b2-7c1a-7b3e-9f00-2a5b6c7d8e9f' },
    ];
    for (const body of bad) {
      const res = await h.call('POST', '/metrics/funnel', { body });
      expectContract(res, countFunnelStep, 400);
    }
    expect(await h.db.select().from(schema.funnelCounters)).toHaveLength(0);
  });

  it('limits each IP to 300 counts in 10 minutes (PROPOSED)', async () => {
    const send = () =>
      h.call('POST', '/metrics/funnel', {
        body: { step: 'quiz_started', day: '2026-12-06' },
        ip: '198.51.100.7',
      });
    for (let i = 0; i < 300; i++) expect((await send()).status).toBe(204);
    const over = await send();
    expectContract(over, countFunnelStep, 429);
    expect(over.body.error.code).toBe('rate_limited');
    const other = await h.call('POST', '/metrics/funnel', {
      body: { step: 'quiz_started', day: '2026-12-06' },
      ip: '198.51.100.8',
    });
    expect(other.status).toBe(204);
  });

  it('needs no token and ignores one', async () => {
    const res = await h.call('POST', '/metrics/funnel', {
      body: { step: 'intro_completed', day: '2026-12-06' },
      token: 'not-a-token',
    });
    expect(res.status).toBe(204);
  });
});
