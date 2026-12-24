import { schema } from '@paisaroll/db';
import { addMonths, type LocalDate } from '@paisaroll/engine';
import { eq, sql } from 'drizzle-orm';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { TEST_ENV } from '../../support/config';
import { useHarness } from '../../support/harness';
import { istDay, newUser, setUpTracker, takeQuiz } from './helpers';

// e2e/fixtures/age-account.mjs, stage `paid-referral`, run as the nightly runs it: its SQL on the real
// schema, then what the api answers, which is what j09-referral/02-inviter-list.yaml looks for.
const h = useHarness();
const FIXTURE = fileURLToPath(
  new URL('../../../../../e2e/fixtures/age-account.mjs', import.meta.url),
);

type User = Awaited<ReturnType<typeof newUser>>;

async function age(stage: string, u: User) {
  const out = execFileSync(process.execPath, [FIXTURE, stage, u.phone], {
    encoding: 'utf8',
    env: { ...process.env, PHONE_HMAC_KEY: TEST_ENV.PHONE_HMAC_KEY },
  });
  await h.db.execute(sql.raw(out));
}

/** J2's user with a friend's coins held for review, as "J4 held referral coins" leaves them. */
async function inviter() {
  h.clock.set(new Date().toISOString()); // the fixture's SQL uses the database's own now()
  const u = await newUser(h);
  await takeQuiz(u);
  await setUpTracker(u);
  await newUser(h); // any other account of the run stands in for the friend
  await age('held-referral', u);
  return u;
}

const referralsOf = async (u: User) => (await u.as('GET', '/referrals')).body;

describe('age-account.mjs: paid-referral (J9, the inviter’s list)', () => {
  it('the held friend becomes a rewarded one, once', async () => {
    const u = await inviter();
    expect((await referralsOf(u)).counts).toEqual({
      joined: 1,
      finishingSetup: 1,
      rewarded: 0,
      notEligible: 0,
    });

    await age('paid-referral', u);

    expect(await referralsOf(u)).toMatchObject({
      counts: { joined: 1, finishingSetup: 0, rewarded: 1, notEligible: 0 },
      rewardedThisMonth: 1,
    });
  });

  it('the 100 coins move from pending into the balance, with the ledger row the api writes', async () => {
    const u = await inviter();
    const before = (await u.as('GET', '/coins')).body;
    expect(before.pendingCoins).toBe(100);

    await age('paid-referral', u);

    const after = (await u.as('GET', '/coins')).body;
    expect(after.balance).toBe(before.balance + 100);
    expect(after).not.toHaveProperty('pendingCoins'); // left out when nothing is held
    const [referral] = await h.db
      .select()
      .from(schema.referrals)
      .where(eq(schema.referrals.referrerId, u.id));
    const [coins] = await h.db
      .select()
      .from(schema.coinLedger)
      .where(eq(schema.coinLedger.id, referral!.coinEntryId!));
    const today = istDay(new Date()) as LocalDate;
    expect(coins).toMatchObject({
      type: 'earn',
      reason: 'referral',
      coins: 100,
      on: today,
      expiresOn: addMonths(today, 12),
      ref: referral!.id,
      awardKey: `referral:${referral!.id}`,
    });
  });

  it('with no referral held it is an error, not a silent no-op', async () => {
    const u = await newUser(h);
    const failure = await age('paid-referral', u).then(
      () => null,
      (e: Error) => String(e.cause ?? e),
    );
    expect(failure).toContain('no held referral');
  });
});
