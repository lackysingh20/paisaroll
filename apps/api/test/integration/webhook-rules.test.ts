import { revenuecatWebhook } from '@paisaroll/contracts';
import { schema } from '@paisaroll/db';
import { sql } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import { expectContract, useHarness } from '../support/harness';

/**
 * The purchase webhook (RevenueCat): who may call it, repeats, order, unknown products, and product
 * rule 7: coins can't be bought with money. Events are recorded and not processed until the
 * subscriber adapter exists (Q4), with Plus off or on.
 */
const SECRET = 'Bearer rc-webhook-secret-for-tests-only';
const h = useHarness({ env: { REVENUECAT_WEBHOOK_SECRET: SECRET } });

const send = (event: Record<string, unknown>, authorization: string = SECRET) =>
  h.call('POST', '/webhooks/revenuecat', { body: { event }, headers: { authorization } });
const recorded = () =>
  h.db.select().from(schema.webhookEvents).orderBy(schema.webhookEvents.eventId);

/** Every row of every table but the webhook's own, as text. */
async function everythingElse() {
  const { rows } = await h.pool.query<{ t: string }>(
    `select tablename as t from pg_tables where schemaname = 'public' order by 1`,
  );
  const out: Record<string, string[]> = {};
  for (const { t } of rows)
    if (t !== 'webhook_events')
      out[t] = (await h.pool.query<{ r: string }>(`select x::text as r from "${t}" x`)).rows
        .map((r) => r.r)
        .sort();
  return out;
}

let userId: string;
beforeEach(async () => {
  userId = (await h.signIn('+919876543210')).user.id;
});

describe('who may call it', () => {
  it.each([
    ['the secret without its scheme', SECRET.replace('Bearer ', '')],
    ['another case', SECRET.toLowerCase().replace('bearer', 'BEARER')],
    ['the start of it', SECRET.slice(0, -1)],
    ['it and more', `${SECRET}x`],
    ['an empty header', ''],
    ["a member's own token", 'MEMBER'],
  ])('%s is refused, and nothing is recorded', async (_, value) => {
    const token = (await h.signIn('+919876543211')).tokens.accessToken;
    const res = await send({ id: 'e1' }, value === 'MEMBER' ? `Bearer ${token}` : value);
    expectContract(res, revenuecatWebhook, 401);
    expect(await recorded()).toEqual([]);
  });

  it.each([[{}], [{ event: {} }], [{ event: { id: 7 } }], [{ event: { id: 'x'.repeat(201) } }]])(
    'a body with no usable event id is a 400: %j',
    async (body) => {
      const res = await h.call('POST', '/webhooks/revenuecat', {
        body,
        headers: { authorization: SECRET },
      });
      expectContract(res, revenuecatWebhook, 400);
      expect(await recorded()).toEqual([]);
    },
  );
});

describe('retries and order', () => {
  it('five deliveries of one event at once: all answered 200, recorded once, first time kept', async () => {
    const all = await Promise.all(Array.from({ length: 5 }, () => send({ id: 'e1' })));
    for (const res of all) expectContract(res, revenuecatWebhook, 200);
    const [first] = await recorded();
    h.clock.advance(80 * 60_000); // RevenueCat's last retry
    // A retry is known by its id alone, even if the rest of it changed.
    expect((await send({ id: 'e1', type: 'RENEWAL' })).status).toBe(200);
    expect(await recorded()).toEqual([first]);
  });

  it('an expiry that arrives before its purchase: both kept, neither acted on', async () => {
    const before = await everythingElse();
    const at = h.clock.now().getTime();
    const base = { app_user_id: userId, product_id: 'plus_monthly' };
    await send({ ...base, id: 'late', type: 'EXPIRATION', event_timestamp_ms: at });
    await send({ ...base, id: 'early', type: 'INITIAL_PURCHASE', event_timestamp_ms: at - 1000 });
    expect(await recorded()).toMatchObject([
      { eventId: 'early', processedAt: null },
      { eventId: 'late', processedAt: null },
    ]);
    expect(await everythingElse()).toEqual(before);
  });
});

/** RevenueCat's event types, and one it doesn't have yet. */
const TYPES = [
  'TEST',
  'INITIAL_PURCHASE',
  'RENEWAL',
  'CANCELLATION',
  'UNCANCELLATION',
  'NON_RENEWING_PURCHASE',
  'SUBSCRIPTION_PAUSED',
  'EXPIRATION',
  'BILLING_ISSUE',
  'PRODUCT_CHANGE',
  'TRANSFER',
  'SUBSCRIPTION_EXTENDED',
  'TEMPORARY_ENTITLEMENT_GRANT',
  'VIRTUAL_CURRENCY_TRANSACTION',
  'SOMETHING_NEW',
];

describe('money never buys coins (product rule 7)', () => {
  // A coin pack, a freeze or a theme sold in a store, and a product nobody set up.
  const products = [
    'plus_monthly',
    'coins_500',
    'streak_freeze',
    'theme_midnight',
    'unknown',
    null,
  ];

  it.each([false, true])(
    'with Plus on = %s, no event of any type for any product changes anything a member has',
    async (plusEnabled) => {
      await h.db.execute(
        sql`update app_config set flags = flags || ${JSON.stringify({ plusEnabled })}::jsonb`,
      );
      const before = await everythingElse();
      for (const type of TYPES)
        for (const product_id of products) {
          const res = await send({
            id: `${type}/${product_id}`,
            type,
            product_id,
            app_user_id: userId,
            price_in_purchased_currency: 99,
            currency: 'INR',
            // RevenueCat's own virtual currency, which must never become PaisaRoll coins.
            adjustments: [{ amount: 500, currency: { code: 'COINS' } }],
          });
          expectContract(res, revenuecatWebhook, 200);
        }
      expect(await recorded()).toHaveLength(TYPES.length * products.length);
      expect(await everythingElse()).toEqual(before);
    },
  );

  it('an event for someone who has no account is accepted and recorded, so it is not sent again', async () => {
    const res = await send({ id: 'e1', type: 'RENEWAL', app_user_id: '$RCAnonymousID:1' });
    expectContract(res, revenuecatWebhook, 200);
    expect(await recorded()).toHaveLength(1);
  });

  it('no way of earning or spending coins is named for a purchase with money', () => {
    const reasons = schema.coinReason.enumValues as readonly string[];
    expect(reasons.length).toBeGreaterThan(0);
    expect(
      reasons.filter((r) => /plus|store|iap|revenuecat|paid|subscription|bought/i.test(r)),
    ).toEqual([]);
  });
});
