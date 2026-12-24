import { sql } from 'drizzle-orm';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { closeCycles, creditSalaries } from '../../../src/modules/cycle-close';
import { TEST_ENV } from '../../support/config';
import { useHarness } from '../../support/harness';
import { ev, expense, newUser, push, rs, setUpTracker, takeQuiz } from './helpers';

// e2e/fixtures/age-account.mjs, stage `no-fund`, run as the nightly runs it: its SQL on the real schema
// and the real jobs, then what the api answers, which is what prd-gap/15 looks for on P-Goals.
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

/** J2's user where the nightly runs the stage: an emergency-fund goal, and the A Grade month to close. */
async function beforeTheClose() {
  h.clock.set(new Date().toISOString()); // the fixture's SQL uses the database's own now()
  const u = await newUser(h);
  await takeQuiz(u, { self: 'no', family: 0 });
  await setUpTracker(u);
  await push(h, u, [ev.create(h, expense(h, rs(250)))]);
  expect((await u.as('POST', '/goals', { kind: 'emergency' })).status).toBe(201);
  await age('a-grade', u);
  return u;
}

async function closeCycle() {
  h.clock.advance(60_000); // the jobs run some time after the stage
  await creditSalaries(h.deps);
  return closeCycles(h.deps);
}

const goalsOf = async (u: User) => (await u.as('GET', '/goals')).body.goals;

describe('age-account.mjs: no-fund (PRD gaps D1 and D4)', () => {
  it('no emergency-fund goal, and only the fund holds The Strategist back, on a provisional result', async () => {
    const u = await beforeTheClose();
    expect(await goalsOf(u)).toHaveLength(1);

    await age('no-fund', u);
    expect(await closeCycle()).toMatchObject({ closed: 1 });

    expect(await goalsOf(u)).toEqual([]);
    const a = (await u.as('GET', '/assessment')).body;
    expect(a).toMatchObject({ identity: 'grinder', provisional: true });
    expect(a.next).toMatchObject({ next: 'strategist', kind: 'clear_caps' });
    expect(a.next.actions).toEqual([
      expect.objectContaining({ cap: 'ef1', confirm: false, amountPaise: rs(60_000) }),
    ]);
  });

  it('starting the fund from the card works, so the flows after it find one', async () => {
    const u = await beforeTheClose();
    await age('no-fund', u);
    await closeCycle();
    const res = await u.as('POST', '/goals', { kind: 'emergency' });
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ kind: 'emergency', targetPaise: rs(60_000), savedPaise: 0 });
  });

  it('the A Grade badge is still awarded by the same close', async () => {
    const u = await beforeTheClose();
    await age('no-fund', u);
    await closeCycle();
    const { badges } = (await u.as('GET', '/badges')).body;
    expect(badges).toContainEqual(
      expect.objectContaining({ badge: 'a_grade', earnedAt: expect.any(String) }),
    );
  });

  it('an account with no quiz answers is an error, not a silent no-op', async () => {
    const u = await newUser(h);
    const failure = await age('no-fund', u).then(
      () => null,
      (e: Error) => String(e.cause ?? e),
    );
    expect(failure).toContain('no quiz answers');
  });
});
