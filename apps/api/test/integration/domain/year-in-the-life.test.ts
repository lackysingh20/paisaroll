import type { MonthlyPlan } from '@paisaroll/contracts';
import { schema } from '@paisaroll/db';
import { addDays, dayOfWeek, type LocalDate } from '@paisaroll/engine';
import { eq } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';
import { expect, it } from 'vitest';
import type { z } from 'zod';
import { buildJobDeps } from '../../../src/core/deps';
import type { TestSmsSender } from '../../../src/core/sms';
import { generateCheckins } from '../../../src/modules/checkins';
import { expireCoins } from '../../../src/modules/coins';
import { closeCycles, creditSalaries } from '../../../src/modules/cycle-close';
import { eraseDueAccounts } from '../../../src/modules/privacy';
import { closeAllStreaks } from '../../../src/modules/streaks';
import { testJobsConfig } from '../../support/config';
import { useHarness } from '../../support/harness';
import { ev, expense, newUser, push, rs, setUpTracker, takeQuiz } from './helpers';

/**
 * One member's 2027 and the start of 2028, through the api and the nightly jobs only: 13 salary cycles with spends, "No
 * spend today", a bill, two goals, two friends, freezes, a theme, a holiday over a salary day, a late
 * entry, a raise, coins that expire, and a request to delete the account.
 *
 * `Book` below works out what every month, coin and level should be. It is written from the PRD
 * (§6.18, §7.6, §8.9, §9.4–9.9) and engine-spec (§4.2, §5.3, §7–8, §12) and shares no code with the
 * api or the engine. Days are drawn from a fixed seed, so every run is the same year.
 */
const h = useHarness();
const SALARY = 60_000;
const RAISE = { on: '2027-11-20', salary: 100_000 };
const FIRST = '2027-01-01' as LocalDate;
/** Far enough that the oldest coins left run out, and a 13th month closes. */
const LAST = '2028-02-10' as LocalDate;
const HOLIDAY = ['2027-06-25', '2027-07-04'] as const;
/** Marked "No spend today"; on 3 March the member remembers a spend of that day. */
const TAP = '2027-02-26';
const LIFESTYLE = ['shopping', 'fun'];
const DAILY = ['food', 'travel'];

/** Lehmer generator: the same days every run. */
function dice(seed: number) {
  let s = seed;
  return (max: number) => (s = (s * 48_271) % 2_147_483_647) % max;
}

type PlanBody = z.infer<typeof MonthlyPlan>;
type Level = 'rookie' | 'grinder' | 'strategist' | 'money_master' | 'high_roller';
interface Coin {
  on: string;
  reason: string;
  coins: number;
  /** A reversal takes from the coins earned for this reward on this day, not from the oldest. */
  undoes?: { on: string; reason: string };
}
interface Month {
  planned: { emergency: number; lifestyle: number; roll: number; investment: number };
  emergencyOpening: number;
  rollOpening: number;
  rollClosing: number | null;
  spent: number;
  saved: number;
  daysLogged: number;
  noSpendDays: number;
  biggestDay: { date: string; spentPaise: number } | null;
  topCategory: string | null;
  levelAfter: Level;
}

const month = (day: string) => day.slice(0, 7);
/** 12 months on; the last day of February when the day doesn't exist. */
const yearOn = (day: string) =>
  `${+day.slice(0, 4) + 1}${day.slice(4) === '-02-29' ? '-02-28' : day.slice(4)}`;

/** The member's year on paper. Amounts in paise. */
class Book {
  spends: { date: string; category: string; paise: number }[] = [];
  deposits: { date: string; paise: number }[] = [];
  noSpend = new Set<string>();
  logged = new Set<string>();
  coins: Coin[] = [];
  months = new Map<string, Month>();
  emergency = 0;
  salary = rs(SALARY);
  plannedSalary = rs(SALARY);
  streak = 0;
  best = 0;
  freezes = 0;
  firstCheckinMade = false;
  checkinWaiting = false;
  balanceSetOn: string = FIRST;
  /** Salary days whose credit was skipped and not yet cleared by saving a balance. */
  outdatedIn = new Set<string>();
  outdated = false;

  earn(on: string, reason: string, coins: number) {
    this.coins.push({ on, reason, coins });
  }

  /** engine-spec §7–8 for this member: 25, own cover, term cover, no family, nothing unknown. */
  level(rollAvailable: number): Level {
    const S = this.salary;
    const M = rs(30_000);
    // engine-spec §16 B-7 (₹60,000 → ₹33,000) and B-4 (₹1,00,000 → ₹37,600).
    const reference = S === rs(60_000) ? rs(33_000) : rs(37_600);
    expect(M).toBeLessThanOrEqual(reference);
    const lifestylePlan = this.plan(S, 0).lifestyle;
    const lifestyle = rs(5_000);
    const roll = lifestyle <= lifestylePlan ? 5 : lifestyle <= rollAvailable ? 3 : 1;
    // Essentials 25, own cover 10 (no family to cover), term 10, investing 0 of 15.
    const points = 25 + 10 + 10 + 25 * Math.min(1, this.emergency / (6 * S)) + 0 + roll;
    const score = (100 * points) / (25 + 10 + 10 + 25 + 15 + 5);
    const order: Level[] = ['rookie', 'grinder', 'strategist', 'money_master', 'high_roller'];
    const band = score > 80 ? 4 : score > 60 ? 3 : score > 40 ? 2 : score > 20 ? 1 : 0;
    const E = this.emergency;
    const cap = E < S ? 1 : E < 3 * S ? 2 : E < 6 * S ? 3 : 4;
    return order[Math.min(band, cap)]!;
  }

  /** engine-spec §4.2. */
  plan(S: number, rollOpening: number) {
    const M = rs(30_000);
    const target = 6 * S;
    const complete = this.emergency >= target;
    const emergency = Math.min((S * 15) / 100, Math.max(0, target - this.emergency), S - M);
    const lifestyle = Math.min(S / 10, S - M - emergency);
    const roll = Math.min(
      (S * (complete ? 10 : 5)) / 100,
      Math.max(0, S - rollOpening),
      S - M - emergency - lifestyle,
    );
    return { emergency, lifestyle, roll, investment: S - M - emergency - lifestyle - roll };
  }

  openMonth(m: string, rollOpening: number) {
    this.plannedSalary = this.salary;
    this.months.set(m, {
      planned: this.plan(this.plannedSalary, rollOpening),
      emergencyOpening: this.emergency,
      rollOpening,
      rollClosing: null,
      spent: 0,
      saved: 0,
      daysLogged: 0,
      noSpendDays: 0,
      biggestDay: null,
      topCategory: null,
      levelAfter: 'rookie',
    });
  }

  /** Salary day: the month before closes, its coins are paid, and the new plan is fixed. */
  salaryDay(day: string) {
    const loggedLately = [1, 2, 3, 4, 5].some((n) =>
      this.logged.has(addDays(day as LocalDate, -n)),
    );
    const m = month(addDays(day as LocalDate, -1));
    const closing = this.months.get(m)!;
    const spends = this.spends.filter((s) => month(s.date) === m);
    const over = Math.max(
      0,
      total(spends.filter((s) => LIFESTYLE.includes(s.category))) - closing.planned.lifestyle,
    );
    closing.rollClosing = Math.max(0, closing.rollOpening + closing.planned.roll - over);
    if (over === 0 && spends.length >= 10) this.earn(day, 'lifestyle_within_plan', 50);
    if (!this.outdatedIn.has(m)) this.earn(day, 'balance_fresh', 20);
    if (!loggedLately) this.outdated = true;
    if (this.outdated) this.outdatedIn.add(month(day));
    this.openMonth(month(day), closing.rollClosing);
    closing.levelAfter = this.level(
      closing.rollClosing + this.months.get(month(day))!.planned.roll,
    );
  }

  /**
   * 01:00: yesterday is over (§12.2 rule 3). A 7th day in a row pays its coins, dated that day; a
   * day without an entry uses a freeze, or ends the streak.
   */
  closeDay(day: string) {
    if (this.logged.has(day)) {
      if (this.streak % 7 === 0) this.earn(day, 'streak_week', 20);
      return;
    }
    if (this.streak === 0) return;
    if (this.freezes > 0) this.freezes -= 1;
    else this.streak = 0;
  }

  log(day: string) {
    if (this.logged.has(day)) return;
    this.logged.add(day);
    this.streak += 1;
    this.best = Math.max(this.best, this.streak);
    if (this.streak === 7 && !this.firstCheckinMade) {
      this.firstCheckinMade = true;
      this.checkinWaiting = true;
    }
  }

  tapNoSpend(day: string) {
    this.log(day);
    this.noSpend.add(day);
    const paid = this.coins.filter(
      (c) => c.reason === 'no_spend_day' && month(c.on) === month(day),
    );
    if (paid.length < 8) this.earn(day, 'no_spend_day', 5);
  }

  /** A spend remembered for a "No spend today" day (§12.3 rule 4): the mark goes, the streak stays. */
  clearNoSpend(day: string, today: string) {
    expect(this.noSpend.delete(day)).toBe(true);
    const undoes = { on: day, reason: 'no_spend_day' };
    this.coins.push({ on: today, reason: 'reversal', coins: -5, undoes });
  }

  /** What is left of each lot: spends take the oldest first; a lot ends 12 months after it was earned. */
  statement(until: string) {
    const lots: (Coin & { left: number; ends: string })[] = [];
    const expired: Coin[] = [];
    const coins = [...this.coins].sort((a, b) => (a.on < b.on ? -1 : a.on > b.on ? 1 : 0));
    let i = 0;
    for (let d = FIRST; d <= until; d = addDays(d, 1)) {
      const ended = lots.filter((l) => l.ends <= d);
      for (const l of ended) {
        if (l.left > 0) expired.push({ on: d, reason: 'expiry', coins: -l.left });
        l.left = 0;
      }
      for (; i < coins.length && coins[i]!.on === d; i += 1) {
        const c = coins[i]!;
        if (c.coins > 0) lots.push({ ...c, left: c.coins, ends: yearOn(d) });
        let owed = Math.max(0, -c.coins);
        const from = c.undoes
          ? lots.filter((l) => l.on === c.undoes!.on && l.reason === c.undoes!.reason)
          : lots;
        for (const l of from) {
          const take = Math.min(l.left, owed);
          l.left -= take;
          owed -= take;
        }
        expect(owed).toBe(0);
      }
    }
    return { balance: lots.reduce((n, l) => n + l.left, 0), rows: [...this.coins, ...expired] };
  }

  /** The month's figures from its entries, late ones included. */
  figures(m: string) {
    const spends = this.spends.filter((s) => month(s.date) === m);
    const by = (key: 'date' | 'category') => {
      const sums = new Map<string, number>();
      for (const s of spends) sums.set(s[key], (sums.get(s[key]) ?? 0) + s.paise);
      return [...sums].sort((a, b) => b[1] - a[1]);
    };
    const taps = [...this.noSpend].filter((d) => month(d) === m);
    const [day, amount] = by('date')[0]!;
    return {
      ...this.months.get(m)!,
      spent: total(spends),
      saved: total(this.deposits.filter((d) => month(d.date) === m)),
      daysLogged: new Set([...spends.map((s) => s.date), ...taps]).size,
      noSpendDays: taps.length,
      biggestDay: { date: day, spentPaise: amount },
      topCategory: by('category')[0]![0],
    };
  }
}
const total = (rows: { paise: number }[]) => rows.reduce((n, r) => n + r.paise, 0);

const jobDeps = () =>
  buildJobDeps({
    config: testJobsConfig(),
    db: h.db,
    logger: h.deps.logger,
    clock: h.clock,
    smsSender: h.deps.smsSender as TestSmsSender,
  });
const at = (day: string, time: string) =>
  h.clock.set(new Date(`${day}T${time}+05:30`).toISOString());

/** 436 days of jobs and requests: about 40 seconds. */
const TIMEOUT = { timeout: 300_000 };
it('a year in the life: every month, coin and level is what the PRD says', TIMEOUT, async () => {
  const roll = dice(2_027);
  const book = new Book();
  let friends = 0;
  at(FIRST, '10:00:00');
  const u = await newUser(h);
  const quiz = { salary: SALARY, home: 20_000, daily: 10_000, family: 0, term: 'yes' } as const;
  expect((await takeQuiz(u, quiz)).body.assessment.identity).toBe(book.level(0));
  expect((await setUpTracker(u, { balancePaise: rs(40_000) })).status).toBe(200);
  book.openMonth('2027-01', 0);
  book.earn(FIRST, 'tracker_setup', 50);

  const post = async (path: string, body?: unknown) => {
    const res = await u.as('POST', path, body, { 'idempotency-key': randomUUID() });
    expect([path, res.status, res.body?.error]).toEqual([path, expect.any(Number), undefined]);
    return res.body;
  };
  const rent = await post('/bills', {
    name: 'Rent',
    amountPaise: rs(20_000),
    dueDay: 5,
    category: 'rent',
  });
  const fund = await post('/goals', { kind: 'emergency' });
  book.earn(FIRST, 'first_goal', 25);
  const trip = await post('/goals', {
    kind: 'custom',
    tile: 'trip',
    name: 'Goa trip',
    targetPaise: rs(20_000),
    targetDate: '2027-07-01',
  });
  const deposit = async (day: string, goal: { id: string }, paise: number) => {
    await post(`/goals/${goal.id}/deposits`, {
      direction: 'deposit',
      amountPaise: paise,
      depositDate: day,
    });
    book.deposits.push({ date: day, paise });
  };

  for (let day = FIRST; day <= LAST; day = addDays(day, 1)) {
    const date = +day.slice(8);
    // ---- the night ----
    if (day !== FIRST) {
      at(day, '00:05:00');
      await creditSalaries(jobDeps());
      at(day, '00:10:00');
      const { closed } = await closeCycles(jobDeps());
      expect([day, closed]).toEqual([day, date === 1 ? 1 + friends : 0]);
      if (date === 1) book.salaryDay(day);
      at(day, '01:00:00');
      await closeAllStreaks(jobDeps());
      book.closeDay(addDays(day, -1));
      at(day, '02:00:00');
      await expireCoins(jobDeps());
    }

    // ---- the day ----
    const planned = [5, 8, 10, 12].includes(date) || day === FIRST || day === LAST || day === TAP;
    const away = day >= HOLIDAY[0] && day <= HOLIDAY[1];
    if (!away && (planned || roll(1_000) >= 130)) {
      if (day !== FIRST) {
        at(day, '11:00:00');
        await u.renew();
      }
      const now = month(day);
      const events: unknown[] = [];
      if (day === TAP || (!planned && roll(100) < 25)) {
        events.push(ev.noSpend(h));
        book.tapNoSpend(day);
      } else {
        const n = 1 + roll(3);
        for (let i = 0; i < n; i += 1) {
          const list = roll(100) < 32 ? LIFESTYLE : DAILY;
          const category = list[roll(2)]!;
          const paise = 5_000 + roll(85_000);
          events.push(ev.create(h, expense(h, paise, { category })));
          book.spends.push({ date: day, category, paise });
        }
        book.log(day);
      }
      if (day === '2027-03-03') {
        // Inside the 7 late days.
        const late = { category: 'food', entryDate: TAP };
        events.push(ev.create(h, expense(h, 43_210, late)));
        book.spends.push({ date: TAP, category: 'food', paise: 43_210 });
        book.clearNoSpend(TAP, day);
      }
      const res = await push(h, u, events);
      expect(res.body.results.map((r: { status: string }) => r.status)).toEqual(
        events.map(() => 'applied'),
      );

      if (date === 5) {
        await post(`/bills/${rent.id}/paid`, {});
        book.spends.push({ date: day, category: 'rent', paise: rs(20_000) });
      }
      if (date === 8) {
        const saved = await u.as('PUT', '/tracker/balance', { amountPaise: rs(30_000) });
        expect(saved.status).toBe(200);
        book.outdated = false;
      }
      if (date === 10 && now <= '2027-04') {
        await deposit(day, trip, rs(5_000));
        // ₹5,000 of ₹20,000 a month: 25%, 50%, 75%, then reached with 4 deposits.
        if (now < '2027-04') book.earn(day, 'goal_milestone', 25);
        else book.earn(day, 'goal_achieved', 250);
      }
      if (date === 12 && now <= '2027-09') {
        await deposit(day, fund, rs(40_000));
        book.emergency += rs(40_000);
        // The first step is ₹60,000: 25% and 50% in January, 75% in February, and never again.
        if (now === '2027-01') book.earn(day, 'goal_milestone', 25);
        if (now <= '2027-02') book.earn(day, 'goal_milestone', 25);
        // The last step, ₹3,60,000, in September.
        if (now === '2027-09') book.earn(day, 'goal_achieved', 250);
      }
      if (day === '2027-02-03' || day === '2027-06-12' || day === '2027-06-20') {
        await post('/streak/freezes');
        book.earn(day, 'streak_freeze', -50);
        book.freezes += 1;
      }
      if (day === '2027-03-08') {
        await post('/themes/sunset/purchase');
        book.earn(day, 'wrap_theme', -50);
      }
      if (day === '2027-03-12' || day === '2027-08-10') {
        const friend = await newUser(h, { referralCode: u.code, attestation: 'pass' });
        await takeQuiz(friend);
        expect((await setUpTracker(friend)).status).toBe(200);
        friends += 1;
        book.earn(day, 'referral', 100);
      }
      if (day === RAISE.on) {
        const res = await u.as('PUT', '/tracker/profile', {
          salaryDay: 1,
          salaryPaise: rs(RAISE.salary),
        });
        expect(res.status).toBe(200);
        book.salary = rs(RAISE.salary);
      }

      const { checkin } = (await u.as('GET', '/checkins/current')).body;
      expect([day, !!checkin && checkin.completedAt === null]).toEqual([day, book.checkinWaiting]);
      if (book.checkinWaiting) {
        await post(`/checkins/${checkin.id}/complete`);
        book.earn(day, 'weekly_checkin', 10);
        book.checkinWaiting = false;
      }

      // Every day the app is opened, the level, coins and streak are the ones on paper.
      const shown = {
        level: (await u.as('GET', '/assessment')).body.identity,
        coins: (await u.as('GET', '/coins')).body.balance,
        streak: (await u.as('GET', '/streak')).body,
      };
      const thisMonth = book.months.get(now)!;
      expect({ day, ...shown }).toMatchObject({
        day,
        level: book.level(thisMonth.rollOpening + thisMonth.planned.roll),
        coins: book.statement(day).balance,
        streak: { current: book.streak, best: book.best, freezesHeld: book.freezes },
      });
    }
    if (dayOfWeek(day) === 0) {
      at(day, '19:00:00');
      await generateCheckins(jobDeps());
      if (book.firstCheckinMade) book.checkinWaiting = true;
    }
  }

  // ---- the year, read back ----
  // February was read again after the late entry; every other month closed with these figures.
  const opened: LocalDate[] = [];
  for (const m of book.months.keys()) opened.push(`${m}-01` as LocalDate);
  const closed = opened.slice(0, -1);
  const { reads } = (await u.as('GET', '/insights/monthly-reads')).body;
  expect(reads.map((r: { cycle: { start: string } }) => r.cycle.start).sort()).toEqual(closed);
  for (const start of closed) {
    const m = month(start);
    const f = book.figures(m);
    const read = (await u.as('GET', `/insights/monthly-read?cycle=${start}`)).body;
    const card = (kind: string) => read.cards.find((c: { kind: string }) => c.kind === kind);
    expect({ m, late: read.updatedWithLateEntries, soFar: read.soFar }).toEqual({
      m,
      late: m === '2027-02',
      soFar: false,
    });
    expect({ m, ...card('headline') }).toMatchObject({
      m,
      savedPaise: f.saved,
      daysLogged: f.daysLogged,
      ...(f.saved > 0 ? {} : { goalName: null }),
    });
    expect({ m, ...card('numbers') }).toMatchObject({
      m,
      spentPaise: f.spent,
      biggestDay: f.biggestDay,
      topCategory: f.topCategory,
      noSpendDays: f.noSpendDays,
      rollCarriedPaise: f.rollClosing,
    });
    const summary = (await u.as('GET', `/insights/summary?cycle=${start}`)).body;
    expect({ m, ...summary }).toMatchObject({
      m,
      spentPaise: f.spent,
      saved: { depositedPaise: f.saved },
    });
  }

  const rows = await h.db
    .select()
    .from(schema.monthlySummaries)
    .where(eq(schema.monthlySummaries.userId, u.id));
  expect(Object.fromEntries(rows.map((r) => [month(r.cycleStart), r.identityAfter]))).toEqual(
    Object.fromEntries(closed.map((d) => [month(d), book.months.get(month(d))!.levelAfter])),
  );

  const { plans } = (await u.as('GET', '/plan/history?limit=100')).body;
  const shownPlans = Object.fromEntries(
    plans
      .filter((p: PlanBody) => closed.includes(p.cycle.start as LocalDate))
      .map((p: PlanBody) => [
        month(p.cycle.start),
        {
          emergency: p.planned.emergencyPaise,
          lifestyle: p.planned.lifestylePaise,
          roll: p.planned.rollPaise,
          investment: p.planned.investmentPaise,
          emergencyOpening: p.emergency.openingPaise,
          rollOpening: p.roll.openingPaise,
          rollClosing: p.roll.closingPaise,
        },
      ]),
  );
  expect(shownPlans).toEqual(
    Object.fromEntries(
      closed.map((d) => {
        const { planned, emergencyOpening, rollOpening, rollClosing } = book.months.get(month(d))!;
        return [month(d), { ...planned, emergencyOpening, rollOpening, rollClosing }];
      }),
    ),
  );

  // The whole coin ledger, row by row, and the year had every kind of row in it.
  const history: Coin[] = [];
  for (let cursor: string | null = ''; cursor !== null;) {
    const page: { entries: Coin[]; nextCursor: string | null } = (
      await u.as('GET', `/coins/history?limit=100${cursor && `&cursor=${cursor}`}`)
    ).body;
    history.push(...page.entries.map(({ on, reason, coins }: Coin) => ({ on, reason, coins })));
    cursor = page.nextCursor;
  }
  const line = (c: Coin) => `${c.on} ${c.reason} ${c.coins}`;
  const paper = book.statement(LAST);
  expect(history.map(line).sort()).toEqual(paper.rows.map(line).sort());
  expect(history.reduce((n, c) => n + c.coins, 0)).toBe(paper.balance);
  expect(new Set(paper.rows.map((c) => c.reason)).size).toBe(14);
  // Some months went over the lifestyle plan, and one had an outdated balance.
  const paid = (reason: string) => paper.rows.filter((c) => c.reason === reason).length;
  expect(closed.length).toBe(13);
  expect(paid('balance_fresh')).toBe(12);
  expect(paid('lifestyle_within_plan')).toBeGreaterThan(0);
  expect(paid('lifestyle_within_plan')).toBeLessThan(13);
  expect(new Set(closed.map((d) => book.months.get(month(d))!.levelAfter))).toEqual(
    new Set(['grinder', 'strategist', 'money_master', 'high_roller']),
  );

  // ---- the goodbye ----
  h.clock.advance(31_000);
  const sent = await u.as('POST', '/auth/otp/send', {
    phone: u.phone,
    purpose: 'delete',
    deviceId: u.deviceId,
    platform: 'android',
  });
  const asked = await u.as('POST', '/privacy/delete', {
    otpRequestId: sent.body.otpRequestId,
    code: h.sender.lastCodeFor(u.phone),
  });
  expect(asked.status).toBe(202);
  const erasedOn: string[] = [];
  for (let n = 1; n <= 31; n += 1) {
    const day = addDays(LAST, n);
    at(day, '00:00:00');
    if ((await eraseDueAccounts(jobDeps())).erased) erasedOn.push(day);
    at(day, '00:05:00');
    await creditSalaries(jobDeps());
    await closeCycles(jobDeps());
    await closeAllStreaks(jobDeps());
    await expireCoins(jobDeps());
  }
  expect(erasedOn).toEqual([addDays(LAST, 30)]);
  for (const t of [schema.entries, schema.monthlySummaries, schema.coinLedger, schema.goals])
    expect(await h.db.select().from(t).where(eq(t.userId, u.id))).toEqual([]);
});
