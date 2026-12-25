import { schema } from '@paisaroll/db';
import { addDays, type LocalDate } from '@paisaroll/engine';
import { asc, eq } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';
import { expect, it } from 'vitest';
import { buildJobDeps } from '../../../src/core/deps';
import type { TestSmsSender } from '../../../src/core/sms';
import { generateCheckins } from '../../../src/modules/checkins';
import { expireCoins } from '../../../src/modules/coins';
import { closeCycles, creditSalaries } from '../../../src/modules/cycle-close';
import {
  dispatchDue,
  scheduleBillReminders,
  scheduleCheckinPushes,
  scheduleCoinExpiryPushes,
  scheduleDailyNudges,
  scheduleFreezePushes,
  scheduleMoneyTypePushes,
  scheduleSalaryDayPushes,
} from '../../../src/modules/notifications';
import { TestPushSender } from '../../../src/modules/notifications/push';
import { closeAllStreaks } from '../../../src/modules/streaks';
import { testJobsConfig } from '../../support/config';
import { DOC_VERSION, useHarness } from '../../support/harness';
import { ev, expense, newUser, push, rs, setUpTracker, takeQuiz, type Member } from './helpers';

/**
 * The beta's first week: 50 members who join on Monday and Tuesday, and every scheduled job until
 * Monday morning, each run twice as a retry would. `Paper` works out each member's coins, streak,
 * closed month and pushes from prd-v1.md (§7.6, §9.5–9.9), engine-spec (§5.3, §11.3, §12) and
 * notifications.md (§1–§4). It shares no code with the api. Choices come from a fixed seed, so every
 * run is the same week.
 */
const h = useHarness();
const MONDAY = '2027-03-01' as LocalDate;
const SUNDAY = '2027-03-07' as LocalDate;
const LAST = '2027-03-08' as LocalDate;
const LIFESTYLE = ['shopping', 'fun'];
const DAILY = ['food', 'travel'];
/** Salary ₹50,000: Lifestyle ₹5,000 and ₹2,500 to the Roll (the parity plan). */
const PLAN = { lifestyle: rs(5_000), roll: rs(2_500) };

/** Lehmer generator: the same week every run. */
function dice(seed: number) {
  let s = seed;
  return (max: number) => (s = (s * 48_271) % 2_147_483_647) % max;
}

type Kind = 'N07' | 'N08' | 'N09' | 'N10' | 'N12' | 'N13' | 'N14' | 'N18' | 'N19';
/** notifications.md §1.2, highest first; bill reminders are class T and never lose. */
const RANK: Kind[] = ['N07', 'N08', 'N09', 'N10', 'N14', 'N12', 'N13', 'N19', 'N18'];
const TRANSACTIONAL: Kind[] = ['N07', 'N08'];
type Switch = 'daily' | 'coinsInvites' | 'salaryDay' | 'checkin';
const SWITCH: Partial<Record<Kind, Switch>> = {
  N09: 'salaryDay',
  N10: 'salaryDay',
  N12: 'daily',
  N13: 'daily',
  N14: 'checkin',
  N18: 'coinsInvites',
  N19: 'coinsInvites',
};
/** Days a push that loses to the cap may wait (§1.2). */
const WAITS: Partial<Record<Kind, number>> = { N14: 1, N19: 2 };

interface Pending {
  kind: Kind;
  /** "2027-03-02 09:00" */
  due: string;
  first: string;
}
interface Plan {
  joins: LocalDate;
  salaryDay: number;
  /** Logs at 11:00, before most reminders, or at 22:00, after all of them. */
  logsAt: '11:00' | '22:00';
  reminderAt: string;
  reminders: boolean;
  off: Switch | null;
  /** Joins with this member's code; `attested` is a phone that passes the device check. */
  invitedBy: number | null;
  attested: boolean;
  billDueDay: number | null;
  goal: 'emergency' | 'trip' | 'small' | null;
  buysFreeze: boolean;
  /** Joins and never comes back. */
  leaves: boolean;
}

/** One member's week on paper. Amounts in paise. */
class Paper {
  coins: string[] = [];
  spends: { on: string; category: string; paise: number }[] = [];
  logged = new Set<string>();
  streak = 0;
  freezes = 0;
  saved = 0;
  savedOn: { on: string; paise: number }[] = [];
  closed: { start: string; spent: number; saved: number; roll: number } | null = null;
  salary: 'credited' | 'skipped' | null = null;
  pending: Pending[] = [];
  sent: string[] = [];
  billPaid = false;
  rewarded = 0;
  readonly plan: Plan;
  constructor(plan: Plan) {
    this.plan = plan;
  }

  earn(on: string, reason: string, coins: number) {
    this.coins.push(`${on} ${reason} ${coins}`);
  }
  get balance() {
    return this.coins.reduce((n, c) => n + Number(c.split(' ')[2]), 0);
  }
  log(day: string) {
    if (this.logged.has(day)) return;
    this.logged.add(day);
    this.streak += 1;
  }
  wants(kind: Kind) {
    if (TRANSACTIONAL.includes(kind)) return true;
    return this.plan.reminders && SWITCH[kind] !== this.plan.off;
  }
  queue(kind: Kind, day: string, time: string) {
    this.pending.push({ kind, due: `${day} ${time}`, first: day });
  }

  /** Salary day (engine-spec §5.3, §11.3 rule 2; PRD §9.9). */
  salaryDate(day: LocalDate, start: LocalDate) {
    const lately = [1, 2, 3, 4, 5].some((n) => this.logged.has(addDays(day, -n)));
    this.salary = lately ? 'credited' : 'skipped';
    const spent = total(this.spends);
    const lifestyle = total(this.spends.filter((s) => LIFESTYLE.includes(s.category)));
    const over = Math.max(0, lifestyle - PLAN.lifestyle);
    this.closed = { start, spent, saved: this.saved, roll: Math.max(0, PLAN.roll - over) };
    if (over === 0 && this.spends.length >= 10) this.earn(day, 'lifestyle_within_plan', 50);
    // Tracking began this week, so the balance was never 8 days old in the month that ended.
    this.earn(day, 'balance_fresh', 20);
    this.queue(lately ? 'N09' : 'N10', day, '09:00');
  }

  /** 01:00 (PRD §9.5): a 7th day in a row pays; a missed day uses a freeze or ends the streak. */
  closeDay(day: LocalDate) {
    if (this.logged.has(day)) {
      if (this.streak === 7) this.earn(day, 'streak_week', 20);
    } else if (this.streak > 0) {
      if (this.freezes > 0) {
        this.freezes -= 1;
        this.queue('N13', addDays(day, 1), '09:00');
      } else this.streak = 0;
    }
  }

  /**
   * The dispatcher at `day time` (§1, §1.2, §4), between 8 am and 10 pm. G11, which eases off after 5
   * ignored reminders, is Proposed and not built, so it is not counted here.
   */
  dispatch(day: LocalDate, time: string) {
    const now = `${day} ${time}`;
    const due = this.pending.filter((p) => p.due <= now);
    this.pending = this.pending.filter((p) => p.due > now);
    due.sort((a, b) => RANK.indexOf(a.kind) - RANK.indexOf(b.kind));
    for (const p of due) {
      if (!this.wants(p.kind)) continue;
      if (p.kind === 'N12' && this.logged.has(day)) continue;
      if (TRANSACTIONAL.includes(p.kind)) {
        if (!this.billPaid) this.sent.push(`${day} ${p.kind}`);
        continue;
      }
      const today = this.sent.filter(
        (s) => s.startsWith(day) && !TRANSACTIONAL.includes(s.slice(11) as Kind),
      ).length;
      if (today < 2) {
        this.sent.push(`${day} ${p.kind}`);
      } else if (day < addDays(p.first as LocalDate, WAITS[p.kind] ?? 0)) {
        this.pending.push({
          ...p,
          due: `${addDays(day, 1)} ${p.kind === 'N14' ? '19:00' : '08:00'}`,
        });
      }
    }
  }
}
const total = (rows: { paise: number }[]) => rows.reduce((n, r) => n + r.paise, 0);

const sender = new TestPushSender('test');
const jobDeps = () => ({
  ...buildJobDeps({
    config: testJobsConfig(),
    db: h.db,
    logger: h.deps.logger,
    clock: h.clock,
    smsSender: h.deps.smsSender as TestSmsSender,
  }),
  push: sender,
});
const at = (day: string, time: string) =>
  h.clock.set(new Date(`${day}T${time}:00+05:30`).toISOString());
const ok = (res: { status: number; body: unknown }) => {
  expect(res.status, JSON.stringify(res.body)).toBeLessThan(300);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return res.body as any;
};

/** Who the 50 are: fixed people for the rules a draw could miss, the rest drawn. */
function guestList(): Plan[] {
  const roll = dice(50);
  const pick = <T>(xs: readonly T[]) => xs[roll(xs.length)]!;
  const drawn = (i: number): Plan => ({
    joins: i < 30 ? MONDAY : addDays(MONDAY, 1),
    salaryDay: pick([3, 4, 5, 6, 7, 8, 20, 28, 31]),
    logsAt: pick(['11:00', '22:00'] as const),
    reminderAt: pick(['08:30', '13:15', '20:00', '21:00', '21:45']),
    reminders: roll(100) < 80,
    off: pick([null, null, null, 'daily', 'coinsInvites', 'salaryDay'] as const),
    invitedBy: null,
    attested: roll(100) < 80,
    billDueDay: pick([null, 2, 3, 4, 6, 8]),
    goal: pick([null, 'emergency', 'trip', 'small'] as const),
    buysFreeze: roll(100) < 40,
    leaves: roll(100) < 12,
  });
  const all = Array.from({ length: 50 }, (_, i) => drawn(i));
  const open = { reminders: true, off: null, leaves: false, attested: true } as const;
  // 0 invites 6 friends on Tuesday: 5 are paid for (the monthly cap). 1 invites one of each kind.
  Object.assign(all[0]!, { ...open, salaryDay: 20, logsAt: '11:00' });
  for (let i = 30; i < 36; i += 1) Object.assign(all[i]!, { invitedBy: 0, attested: true });
  Object.assign(all[1]!, open);
  Object.assign(all[36]!, { invitedBy: 1, attested: true });
  Object.assign(all[37]!, { invitedBy: 1, attested: false });
  // 2 leaves at once and is reminded every day; 3 logs every day.
  Object.assign(all[2]!, { ...open, leaves: true, salaryDay: 28, reminderAt: '21:00' });
  Object.assign(all[3]!, { ...open, salaryDay: 8, logsAt: '11:00' });
  return all;
}

const TIMEOUT = { timeout: 300_000 };
it(
  'a beta week: 50 members’ coins, streaks, months and pushes are what the documents say',
  TIMEOUT,
  async () => {
    const roll = dice(7);
    const papers = guestList().map((p) => new Paper(p));
    const members: Member[] = [];
    const goals: (string | null)[] = [];
    const everyone = () => papers.slice(0, members.length);
    const each = (f: (p: Paper, i: number) => void) => everyone().forEach(f);

    /** Runs a job twice: the second run must find nothing to do for anyone. */
    const twice = async <T>(job: () => Promise<T>) => {
      const first = await job();
      await job();
      return first;
    };

    async function join(i: number, day: LocalDate) {
      const paper = papers[i]!;
      const p = paper.plan;
      const u = await newUser(h, {
        ...(p.invitedBy === null ? {} : { referralCode: members[p.invitedBy]!.code }),
        ...(p.attested ? { attestation: 'pass' } : {}),
      });
      members.push(u);
      ok(await takeQuiz(u));
      ok(await setUpTracker(u, { salaryDay: p.salaryDay }));
      paper.earn(day, 'tracker_setup', 50);
      ok(await u.as('PUT', '/devices/push-token', { expoPushToken: `ExponentPushToken[${i}]` }));
      if (p.reminders)
        ok(
          await u.as('PUT', '/consents/reminders', {
            status: 'granted',
            documentVersion: DOC_VERSION,
          }),
        );
      ok(
        await u.as('PUT', '/notification-prefs', {
          bills: true,
          checkin: p.off !== 'checkin',
          goalsLevels: true,
          daily: p.off !== 'daily',
          dailyTime: p.reminderAt,
          salaryDay: p.off !== 'salaryDay',
          coinsInvites: p.off !== 'coinsInvites',
        }),
      );
      if (p.billDueDay)
        ok(
          await u.as('POST', '/bills', {
            name: 'Broadband',
            amountPaise: rs(900),
            dueDay: p.billDueDay,
          }),
        );
      if (p.goal) {
        const custom = { kind: 'custom', tile: 'trip', name: 'Trip', targetDate: '2027-09-01' };
        const target = rs(p.goal === 'trip' ? 10_000 : 1_500);
        const body =
          p.goal === 'emergency' ? { kind: 'emergency' } : { ...custom, targetPaise: target };
        goals[i] = ok(await u.as('POST', '/goals', body)).id;
        paper.earn(day, 'first_goal', 25);
      }
      if (p.invitedBy !== null) {
        const host = papers[p.invitedBy]!;
        const now = new Date(h.clock.now().getTime() + 5.5 * 3_600_000).toISOString();
        const time = now.slice(11, 16);
        host.queue('N18', day, time);
        if (p.attested && host.rewarded < 5) {
          host.rewarded += 1;
          host.earn(day, 'referral', 100);
          host.queue('N19', day, time);
        }
      }
    }

    /** What a member does on a day they open the app. */
    async function visit(i: number, day: LocalDate) {
      const [u, paper] = [members[i]!, papers[i]!];
      const p = paper.plan;
      if (day !== p.joins && p.leaves) return;
      const everyDay = i === 3;
      const kind = everyDay ? 0 : roll(100);
      if (kind >= 80) return; // the app stays closed
      await u.refresh();
      const events: unknown[] = [];
      if (kind < 62) {
        for (let n = 1 + roll(3); n > 0; n -= 1) {
          const category = (roll(100) < 35 ? LIFESTYLE : DAILY)[roll(2)]!;
          const paise = 5_000 + roll(240_000);
          events.push(ev.create(h, expense(h, paise, { category })));
          paper.spends.push({ on: day, category, paise });
        }
      } else {
        events.push(ev.noSpend(h));
        paper.earn(day, 'no_spend_day', 5);
      }
      paper.log(day);
      const { results } = ok(await push(h, u, events));
      expect(results.map((r: { status: string }) => r.status)).toEqual(events.map(() => 'applied'));

      if (p.buysFreeze && paper.freezes === 0 && day <= '2027-03-03' && paper.balance >= 50) {
        ok(await u.as('POST', '/streak/freezes', undefined, { 'idempotency-key': randomUUID() }));
        paper.earn(day, 'streak_freeze', -50);
        paper.freezes += 1;
      }
      // Up to two deposits: 30% then 80% of the trip, or 30% then 60% of the emergency fund's first step.
      if (goals[i] && paper.savedOn.length < 2 && roll(100) < 50) {
        const nth = paper.savedOn.length;
        const paise =
          p.goal === 'trip' ? rs([3_000, 5_000][nth]!) : p.goal === 'small' ? rs(400) : rs(15_000);
        ok(
          await u.as(
            'POST',
            `/goals/${goals[i]}/deposits`,
            { direction: 'deposit', amountPaise: paise, depositDate: day },
            { 'idempotency-key': randomUUID() },
          ),
        );
        paper.savedOn.push({ on: day, paise });
        paper.saved += paise;
        // Trip: 30% passes 25; 80% passes 50 and 75. Emergency (first step ₹50,000): 30%, then 60%.
        const crossed = p.goal === 'trip' ? [1, 2][nth]! : p.goal === 'emergency' ? 1 : 0;
        for (let n = 0; n < crossed; n += 1) paper.earn(day, 'goal_milestone', 25);
      }
      if (paper.streak === 7) {
        const { checkin } = ok(await u.as('GET', '/checkins/current'));
        ok(await u.as('POST', `/checkins/${checkin.id}/complete`));
        paper.earn(day, 'weekly_checkin', 10);
      }
    }

    const slots = Array.from({ length: 56 }, (_, n) =>
      new Date((8 * 60 + n * 15) * 60_000).toISOString().slice(11, 16),
    );
    const pushesFor = (day: LocalDate, due: (p: Paper) => boolean) =>
      everyone().filter((p) => due(p) && p.plan.joins <= day);

    for (let day = MONDAY; day <= LAST; day = addDays(day, 1)) {
      const date = +day.slice(8);
      if (day !== MONDAY) {
        // ---- the night ----
        const due = pushesFor(day, (p) => p.plan.salaryDay === date);
        due.forEach((p) =>
          p.salaryDate(day, `2027-02-${String(date).padStart(2, '0')}` as LocalDate),
        );
        at(day, '00:05');
        expect({ day, ...(await twice(() => creditSalaries(jobDeps()))) }).toEqual({
          day,
          credited: due.filter((p) => p.salary === 'credited').length,
          skipped: due.filter((p) => p.salary === 'skipped').length,
          notDue: 0,
        });
        at(day, '00:10');
        const { closed, alreadyClosed, notTracked } = await twice(() => closeCycles(jobDeps()));
        expect({ day, closed, alreadyClosed, notTracked }).toEqual({
          day,
          closed: due.length,
          alreadyClosed: 0,
          notTracked: 0,
        });
        await twice(() => scheduleSalaryDayPushes(jobDeps()));
        at(day, '01:00');
        each((p) => p.closeDay(addDays(day, -1)));
        await twice(() => closeAllStreaks(jobDeps()));
        await twice(() => scheduleFreezePushes(jobDeps()));
        const type = await twice(() => scheduleMoneyTypePushes(jobDeps()));
        expect(type.scheduled).toBe(0); // it needs 15 days
        at(day, '02:00');
        expect((await twice(() => expireCoins(jobDeps()))).expired).toBe(0);
        expect((await twice(() => scheduleCoinExpiryPushes(jobDeps()))).scheduled).toBe(0);
      }

      // ---- the day, in quarter hours ----
      for (const time of slots) {
        if (day === LAST && time > '10:00') break;
        at(day, time);
        if (time === '10:00') {
          each((p) => {
            const bill = p.plan.billDueDay;
            if (bill === date + 2) p.queue('N07', day, time);
            if (bill === date) p.queue('N08', day, time);
          });
          await twice(() => scheduleBillReminders(jobDeps()));
        }
        if (day === SUNDAY && time === '19:00') {
          await twice(() => generateCheckins(jobDeps()));
          await twice(() => scheduleCheckinPushes(jobDeps()));
        }
        each((p) => {
          if (p.plan.reminderAt === time && !p.logged.has(day)) p.queue('N12', day, time);
        });
        await twice(() => scheduleDailyNudges(jobDeps()));
        const before = sender.sent.length;
        const owed = everyone().reduce((n, p) => n + p.sent.length, 0);
        each((p) => p.dispatch(day, time));
        await twice(() => dispatchDue(jobDeps()));
        expect([day, time, sender.sent.length - before]).toEqual([
          day,
          time,
          everyone().reduce((n, p) => n + p.sent.length, 0) - owed,
        ]);

        if (time === '11:00' && day !== LAST)
          for (let i = 0; i < members.length; i += 1)
            if (papers[i]!.plan.logsAt === '11:00') await visit(i, day);
        // 10 people at a time: a sign-in takes 31 seconds of the test clock.
        const from = [13, 14, 15].indexOf(+time.slice(0, 2));
        if (from >= 0 && time.endsWith(':00') && day <= addDays(MONDAY, 1)) {
          const group = (day === MONDAY ? 0 : 30) + from * 10;
          for (let i = group; i < group + 10 && papers[i]?.plan.joins === day; i += 1)
            await join(i, day);
        }
      }
      if (day !== LAST) {
        at(day, '22:00');
        for (let i = 0; i < members.length; i += 1)
          if (papers[i]!.plan.logsAt === '22:00' || (day === papers[i]!.plan.joins && i !== 2))
            await visit(i, day);
      }
    }

    // ---- the week, read back ----
    expect(members).toHaveLength(50);
    for (const [i, u] of members.entries()) {
      const paper = papers[i]!;
      const [ledger, pushes, months, streak] = await Promise.all([
        h.db.select().from(schema.coinLedger).where(eq(schema.coinLedger.userId, u.id)),
        h.db
          .select()
          .from(schema.notifications)
          .where(eq(schema.notifications.userId, u.id))
          .orderBy(asc(schema.notifications.sentAt)),
        h.db.select().from(schema.monthlySummaries).where(eq(schema.monthlySummaries.userId, u.id)),
        h.db.select().from(schema.streaks).where(eq(schema.streaks.userId, u.id)),
      ]);
      await u.renew();
      expect({
        i,
        coins: ledger.map((r) => `${r.on} ${r.reason} ${r.coins}`).sort(),
        balance: (await u.as('GET', '/coins')).body.balance,
        streak: streak[0]?.current ?? 0,
        freezes: (await u.as('GET', '/streak')).body.freezesHeld,
        months: months.map((m) => ({
          start: m.cycleStart,
          spent: m.spentPaise,
          saved: m.savedPaise,
          roll: m.rollCarriedPaise,
        })),
        pushes: pushes
          .filter((n) => n.sentAt)
          .map((n) => `${n.sentAt!.toISOString().slice(0, 10)} ${n.kind}`)
          .sort(),
      }).toEqual({
        i,
        coins: [...paper.coins].sort(),
        balance: paper.balance,
        streak: paper.streak,
        freezes: paper.freezes,
        months: paper.closed ? [paper.closed] : [],
        pushes: [...paper.sent].sort(),
      });
    }
    // Nobody hears an amount, and the week had something of everything.
    for (const m of sender.sent) expect(`${m.title} ${m.body}`).not.toMatch(/₹\s*\d|Rs\b|INR/);
    const kinds = new Set(papers.flatMap((p) => p.sent.map((s) => s.slice(11))));
    expect([...kinds].sort()).toEqual(['N07', 'N08', 'N09', 'N10', 'N12', 'N13', 'N18', 'N19']);
  },
);
