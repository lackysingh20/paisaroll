import { getCoins } from '@paisaroll/contracts';
import { schema } from '@paisaroll/db';
import type { LocalDate } from '@paisaroll/engine';
import { asc, eq } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';
import { afterAll, expect, it } from 'vitest';
import { adjustCoins, expireCoins } from '../../../src/modules/coins';
import { closeCycles, creditSalaries } from '../../../src/modules/cycle-close';
import { decideReferral } from '../../../src/modules/referrals';
import { closeAllStreaks } from '../../../src/modules/streaks';
import { expectContract, useHarness } from '../../support/harness';
import {
  ev,
  expense,
  istDay,
  newUser,
  push,
  rs,
  setUpTracker,
  takeQuiz,
  type Member,
} from './helpers';

/**
 * One rule for every member at every moment (PRD §9.9; SH §13.7; CL 34): the balance is the sum of
 * the ledger, it never goes below 0, and a reversal only ever takes back an earn. Random but
 * repeatable sequences of everything that moves coins, checked after every step. A failure names
 * its seed and the steps before it.
 */
const h = useHarness();
const SEEDS = [1, 2, 3, 4, 5, 6, 7, 8];
const STEPS = 45;
const DAY = 86_400_000;

/** A repeatable random source (mulberry32). */
function random(seed: number) {
  let a = seed;
  const next = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
  const int = (min: number, max: number) => min + Math.floor(next() * (max - min + 1));
  return { int, pick: <T>(all: readonly T[]) => all[int(0, all.length - 1)]! };
}

type Row = typeof schema.coinLedger.$inferSelect;
const today = () => istDay(h.clock.now()) as LocalDate;
const key = () => ({ 'idempotency-key': randomUUID() });
const ledger = (userId: string) =>
  h.db
    .select()
    .from(schema.coinLedger)
    .where(eq(schema.coinLedger.userId, userId))
    .orderBy(asc(schema.coinLedger.createdAt), asc(schema.coinLedger.id));

/** What is left of each earn, worked out here and not with the engine: spends take the oldest. */
function leftOfEarns(rows: Row[]) {
  const left = new Map<string, { coins: number; expiresOn: string }>();
  for (const r of rows) {
    if (r.type === 'earn') {
      left.set(r.id, { coins: r.coins, expiresOn: r.expiresOn! });
      continue;
    }
    let take = -r.coins;
    const from =
      r.type === 'spend'
        ? [...left.values()].filter((l) => l.expiresOn > r.on)
        : [left.get(r.type === 'reverse' ? r.reversesId! : r.ref!)!];
    for (const lot of from) {
      const n = Math.min(take, lot.coins);
      lot.coins -= n;
      take -= n;
    }
    // Every coin taken was there to take.
    expect(take, `${r.type} ${r.reason} of ${r.coins} on ${r.on}`).toBe(0);
  }
  return [...left.values()];
}

const seen = new Set<string>();

async function check(u: Member) {
  const rows = await ledger(u.id);
  const earns = new Map(rows.filter((r) => r.type === 'earn').map((r) => [r.id, r]));
  let running = 0;
  const made = new Set<string>();
  for (const r of rows) {
    seen.add(`${r.type}:${r.reason}`);
    running += r.coins;
    expect(running, 'the running balance').toBeGreaterThanOrEqual(0);
    if (r.type === 'earn') expect(r.coins).toBeGreaterThan(0);
    else expect(r.coins).toBeLessThan(0);
    // A reversal points at an earn of this member's that was made before it; nothing else points.
    if (r.type === 'reverse') {
      expect(earns.has(r.reversesId!), 'a reversal points to an earn').toBe(true);
      expect(made.has(r.reversesId!), 'the earn came first').toBe(true);
    } else expect(r.reversesId).toBeNull();
    made.add(r.id);
  }
  // Between midnight and the 02:00 job, coins past their date are still in the ledger.
  const waiting = leftOfEarns(rows)
    .filter((l) => l.expiresOn <= today())
    .reduce((s, l) => s + l.coins, 0);
  const res = await u.as('GET', '/coins');
  expectContract(res, getCoins, 200);
  expect(res.body.balance).toBe(running - waiting);
  expect(res.body.balance).toBeGreaterThanOrEqual(0);
  return { waiting, balance: running - waiting };
}

/** A step's answer may be a refusal the contract declares, but never a fault or a bad request. */
function answered(res: { status: number; body?: { error?: { code: string } } }) {
  expect([200, 201, 204, 409, 422]).toContain(res.status);
  if (res.status >= 400) seen.add(`refused:${res.body!.error!.code}`);
}

it.each(SEEDS)(
  `seed %i: ${STEPS} steps, the rule holds after each`,
  { timeout: 120_000 },
  async (seed) => {
    const r = random(seed);
    const u = await newUser(h);
    await takeQuiz(u);
    await setUpTracker(u);
    const goals: string[] = [];
    const held: string[] = [];

    /** Moves to `at`, signs back in, and runs that night's jobs unless `jobs` is false. */
    const moveTo = async (at: Date, jobs = true) => {
      const days = (at.getTime() - h.clock.now().getTime()) / DAY;
      h.clock.set(at.toISOString());
      await (days < 29 ? u.refresh() : u.renew());
      if (!jobs) return;
      await creditSalaries(h.deps);
      await closeCycles(h.deps);
      await closeAllStreaks(h.deps);
      await expireCoins(h.deps);
    };
    const later = (days: number) => new Date(h.clock.now().getTime() + days * DAY);
    /** 00:10 IST on the next 1st, the salary day here. */
    const nextSalaryDay = () => {
      const [y, m] = today().split('-').map(Number) as [number, number];
      return new Date(Date.UTC(y, m, 1) - 5.5 * 3_600_000 + 600_000);
    };
    const adjust = (coins: number) =>
      h.db.transaction((tx) =>
        adjustCoins(tx, h.deps, u.id, {
          coins,
          on: today(),
          actor: 'staff:test',
          idempotencyKey: randomUUID(),
        }),
      );

    const freshBalance = async () =>
      answered(await u.as('PUT', '/tracker/balance', { amountPaise: rs(90_000) }));

    const writes: Record<string, () => Promise<void>> = {
      goal: async () => {
        const res = await u.as('POST', '/goals', {
          kind: 'custom',
          tile: 'trip',
          name: 'Goa trip',
          targetPaise: rs(20_000),
          targetDate: '2030-12-06',
        });
        answered(res);
        if (res.status === 201) goals.push(res.body.id);
      },
      deposit: async () => {
        if (!goals.length) return;
        const path = `/goals/${r.pick(goals)}/deposits`;
        const direction = r.int(0, 5) === 0 ? 'withdrawal' : 'deposit';
        const amountPaise = rs(r.pick([500, 5_000, 5_000, 10_000]));
        answered(await u.as('POST', path, { direction, amountPaise, depositDate: today() }, key()));
      },
      lowerTarget: async () => {
        if (!goals.length) return;
        const targetPaise = rs(r.pick([10_000, 15_000, 20_000]));
        answered(await u.as('PATCH', `/goals/${r.pick(goals)}`, { targetPaise }));
      },
      deleteGoal: async () => {
        if (!goals.length) return;
        const [id] = goals.splice(r.int(0, goals.length - 1), 1);
        answered(await u.as('DELETE', `/goals/${id}`));
      },
      freeze: async () => answered(await u.as('POST', '/streak/freezes', undefined, key())),
      theme: async () => {
        const path = `/themes/${r.pick(['sunset', 'royal_night'])}/purchase`;
        answered(await u.as('POST', path, undefined, key()));
      },
      noSpend: async () => answered(await push(h, u, [ev.noSpend(h)])),
      spend: async () => answered(await push(h, u, [ev.create(h, expense(h, rs(r.int(20, 900))))])),
      freshBalance,
      grant: async () => void (await adjust(r.pick([10, 60, 150]))),
      remove: async () => {
        if ((await adjust(-r.pick([5, 40, 120]))) === null) seen.add('refused:staff removal');
      },
    };
    const names = Object.keys(writes);

    const steps: Record<string, () => Promise<void>> = {
      ...writes,
      twoAtOnce: async () => {
        await Promise.all([writes[r.pick(names)]!(), writes[r.pick(names)]!()]);
      },
      friendJoins: async () => {
        const attestation = r.pick(['pass', 'fail']);
        const friend = await newUser(h, { referralCode: u.code, attestation });
        await takeQuiz(friend);
        await setUpTracker(friend);
        await check(friend);
        const [row] = await h.db
          .select()
          .from(schema.referrals)
          .where(eq(schema.referrals.friendId, friend.id));
        if (row?.status === 'pending_review') held.push(row.id);
      },
      decideFriend: async () => {
        const referralId = held.shift();
        if (!referralId) return;
        const decision = r.pick(['approve', 'reject'] as const);
        await h.db.transaction((tx) =>
          decideReferral(
            tx,
            h.deps,
            { referralId, decision, reason: 'test', staff: 'test' },
            today(),
          ),
        );
      },
      // The slow way to the 250: 3 deposits on their own days, 30 days, then the last with a fresh
      // balance (PRD §7.6 rule 5).
      finishGoal: async () => {
        const made = await u.as('POST', '/goals', {
          kind: 'custom',
          tile: 'trip',
          name: 'Goa trip',
          targetPaise: rs(20_000),
          targetDate: '2030-12-06',
        });
        answered(made);
        if (made.status !== 201) return;
        goals.push(made.body.id);
        for (const wait of [10, 10, 11, 0]) {
          const body = { direction: 'deposit', amountPaise: rs(5_000), depositDate: today() };
          answered(await u.as('POST', `/goals/${made.body.id}/deposits`, body, key()));
          if (wait) await moveTo(later(wait));
          await freshBalance();
        }
      },
      nextDay: () => moveTo(later(1)),
      fewDays: () => moveTo(later(r.int(2, 12))),
      salaryDay: () => moveTo(nextSalaryDay()),
      // Two months with a spend just before each salary day keep the balance up to date (PRD §9.9).
      steadyMonths: async () => {
        for (let i = 0; i < 2; i += 1) {
          const salaryDay = nextSalaryDay();
          const before = new Date(salaryDay.getTime() - 2 * DAY);
          if (before > h.clock.now()) await moveTo(before);
          await freshBalance();
          await writes.spend!();
          await moveTo(salaryDay);
        }
      },
    };
    const kinds = [
      ...Object.keys(steps),
      'deposit',
      'deposit',
      'nextDay',
      'noSpend',
      'freshBalance',
    ];

    const done: string[] = [];
    const step = async (name: string, run: () => Promise<void>) => {
      done.push(`${today()} ${name}`);
      try {
        await run();
        return await check(u);
      } catch (err) {
        throw new Error(`seed ${seed}, after:\n  ${done.join('\n  ')}`, { cause: err });
      }
    };
    for (let i = 0; i < STEPS; i += 1) {
      const name = r.pick(kinds);
      await step(name, steps[name]!);
    }

    // A year on, everything is past its date: gone from the balance at once, from the ledger at 02:00.
    const { balance } = await step('grant', async () => void (await adjust(75)));
    const before = await step('a year on, before the job', () => moveTo(later(370), false));
    expect(before).toEqual({ balance: 0, waiting: balance });
    await step('the expiry job', async () => void (await expireCoins(h.deps)));
    expect((await ledger(u.id)).reduce((s, row) => s + row.coins, 0)).toBe(0);
  },
);

// Every way coins move was met at least once, so the rule was not held by doing nothing.
afterAll(() => {
  expect([...seen].sort()).toEqual(
    expect.arrayContaining([
      'earn:balance_fresh',
      'earn:first_goal',
      'earn:goal_achieved',
      'earn:goal_milestone',
      'earn:no_spend_day',
      'earn:referral',
      'earn:support_adjustment',
      'earn:tracker_setup',
      'expire:expiry',
      'refused:insufficient_coins',
      'refused:staff removal',
      'reverse:reversal',
      'spend:streak_freeze',
      'spend:support_adjustment',
      'spend:wrap_theme',
    ]),
  );
});
