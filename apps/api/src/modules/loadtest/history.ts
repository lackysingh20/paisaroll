import { schema } from '@paisaroll/db';
import {
  addDays,
  addMonths,
  assess,
  attributeCycle,
  COIN_EXPIRY_MONTHS,
  COIN_RULES,
  type CoinEarnReason,
  type Cycle,
  cycleOf,
  dayOfWeek,
  ENGINE_VERSION,
  type LocalDate,
  milestoneRewards,
  milestonesCrossed,
  type Paise,
  type QuizAnswers,
  type SalaryDay,
} from '@paisaroll/engine';
import { count, getTableColumns, type InferInsertModel, sql } from 'drizzle-orm';
import type { PgTable } from 'drizzle-orm/pg-core';
import { addMs, DAY_MS, HOUR_MS, MINUTE_MS } from '../../core/clock';
import { REFERRAL_ALPHABET, REFERRAL_CODE_LENGTH } from '../../core/crypto';
import type { Tx } from '../../core/db';
import type { AppDeps } from '../../core/deps';
import type { FinancialAnswers } from '../assessment';
import { CATEGORIES, rollUpByBucket, type Category } from '../categories';
import { consentVersions } from '../config/config-service';
import { REQUIRED_AT_SIGNUP } from '../consents/consent-service';
import { EMERGENCY_STEPS } from '../goals/policy';
import { planLines } from '../plan/service';
import { istMidnight, istToday } from '../tracker/dates';
import { seedPhone } from './seed';

/**
 * The load test's data (WS9 M2 item 7; testing.md §2.5): synthetic users with months of entries,
 * goals, deposits, check-ins and coins, written in bulk. Everything is made up from `seed`, so the
 * same seed on the same IST day gives the same rows (phone ciphertexts aside: their nonce is random).
 * Users have `seedPhone` numbers, so `seedLoadUsers` finds them again and issues their sessions.
 */
export interface HistoryOptions {
  users: number;
  seed: number;
  /** Puts every user on one salary day (the cycle-close run); mixed when left out. */
  salaryDay?: number;
  /** Closed cycles before the open one; `CYCLES` when left out. */
  cycles?: number;
}

/** Closed cycles before the open one, unless the caller says otherwise. */
const CYCLES = 4;
/** Users written per transaction. */
const BATCH = 50;
/** Spends a month: 1 user in 20 heavy (about 1,000 entries in all), 1 in 4 light, the rest regular. */
const SPENDS = { light: 25, regular: 60, heavy: 250 };
/** Repeated days are more common: most salaries come on the 1st or at the month's end. */
const SALARY_DAYS = [1, 1, 1, 1, 5, 7, 10, 15, 25, 28, 30, 31];
const NOTES = ['lunch', 'auto', 'groceries', 'chai', 'medicines', 'petrol', 'snacks', 'recharge'];
const GOALS = [
  { tile: 'new_phone', name: 'New phone', targetPaise: 3_000_000 },
  { tile: 'trip', name: 'Goa trip', targetPaise: 6_000_000 },
  { tile: 'bike', name: 'Bike', targetPaise: 12_000_000 },
] as const;
/** [category, weight, smallest, largest] in rupees. */
const SPEND_MIX: readonly (readonly [Category, number, number, number])[] = [
  ['food', 30, 40, 900],
  ['eating_out', 18, 80, 1200],
  ['travel', 18, 20, 600],
  ['shopping', 8, 200, 3000],
  ['health', 5, 50, 1500],
  ['fun', 8, 100, 1500],
  ['family', 5, 100, 2500],
  ['other', 8, 20, 800],
];
const MIX_TOTAL = SPEND_MIX.reduce((s, [, w]) => s + w, 0);

type Rng = ReturnType<typeof createRng>;

/** mulberry32: small, fast and the same everywhere. Not for anything secret. */
export function createRng(seed: number, stream: number) {
  let a = (Math.imul(seed, 0x9e3779b1) ^ Math.imul(stream, 0x85ebca6b)) >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
  const int = (from: number, to: number) => from + Math.floor(next() * (to - from + 1));
  const hex = (digits: number) => {
    let s = '';
    while (s.length < digits) s += int(0, 0xffff).toString(16).padStart(4, '0');
    return s.slice(0, digits);
  };
  const tail = (n: number) => n.toString(16).padStart(6, '0');
  let ids = 0;
  return {
    int,
    chance: (p: number) => next() < p,
    pick: <T>(list: readonly T[]): T => list[int(0, list.length - 1)]!,
    /**
     * Version 7 for `at` (as the phone makes them, so rows made together sit together). It ends in
     * the stream and a counter: two streams can overlap, so random digits alone repeat at volume.
     */
    uuid(at: Date) {
      const ms = at.getTime().toString(16).padStart(12, '0');
      const v = (8 + int(0, 3)).toString(16);
      return `${ms.slice(0, 8)}-${ms.slice(8)}-7${hex(3)}-${v}${hex(3)}-${tail(stream)}${tail(++ids)}`;
    },
  };
}

const known = <T>(value: T) => ({ status: 'known' as const, value });

/** Quiz answers for a salary in rupees: a plausible split, nobody's real numbers. */
function answersFor(salary: number, age: number, fundMonths: number): FinancialAnswers {
  const part = (pct: number) => known(salary * pct);
  return {
    age: known(age),
    city: known('Mumbai'),
    salary: known(salary * 100),
    extraIncome: known(0),
    expenses: {
      homeBills: part(28),
      dailyNeeds: part(14),
      family: part(6),
      emis: part(4),
      lifestyle: part(12),
    },
    insurance: {
      selfHealth: known(true),
      familyHealth: { status: 'not_applicable' },
      term: { status: 'not_applicable' },
      premium: known(0),
    },
    emergencyFund: known(Math.round(salary * fundMonths) * 100),
    monthlyInvestments: part(5),
  } as FinancialAnswers;
}

/** The engine runs once per profile, not once per user. */
const PROFILES = [22_000, 30_000, 42_000, 50_000, 65_000, 90_000, 140_000].flatMap((salary) =>
  [0, 0.5, 2].map((months) => {
    const answers = answersFor(salary, 24 + (salary % 13), months);
    return { salary, answers, ...assess(answers as unknown as QuizAnswers, {}) };
  }),
);

const TABLES = {
  users: schema.users,
  consents: schema.consents,
  financialProfiles: schema.financialProfiles,
  assessments: schema.assessments,
  trackerProfiles: schema.trackerProfiles,
  balanceUpdates: schema.balanceUpdates,
  monthlyPlans: schema.monthlyPlans,
  goals: schema.goals,
  goalDeposits: schema.goalDeposits,
  goalMilestones: schema.goalMilestones,
  bills: schema.bills,
  billOccurrences: schema.billOccurrences,
  entries: schema.entries,
  syncEvents: schema.syncEvents,
  noSpendDays: schema.noSpendDays,
  streaks: schema.streaks,
  streakDays: schema.streakDays,
  coinLedger: schema.coinLedger,
  userBadges: schema.userBadges,
  weeklyCheckins: schema.weeklyCheckins,
  monthlySummaries: schema.monthlySummaries,
  insightImpressions: schema.insightImpressions,
} as const;
type Rows = { [K in keyof typeof TABLES]: InferInsertModel<(typeof TABLES)[K]>[] };
type EntryInsert = Rows['entries'][number];

const emptyRows = () => Object.fromEntries(Object.keys(TABLES).map((k) => [k, []])) as never;

const snake = (key: string) => key.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`);

/** One statement and one parameter per table: thousands of rows at a time, defaults kept. */
async function insertAll(tx: Tx, table: PgTable, rows: readonly Record<string, unknown>[]) {
  if (rows.length === 0) return;
  const keys = Object.keys(getTableColumns(table)).filter((k) => k in rows[0]!);
  const columns = sql.raw(keys.map((k) => `"${snake(k)}"`).join(', '));
  const json = JSON.stringify(
    rows.map((r) =>
      Object.fromEntries(
        keys.map((k) => {
          const v = r[k] ?? null;
          return [snake(k), Buffer.isBuffer(v) ? `\\x${v.toString('hex')}` : v];
        }),
      ),
    ),
  );
  await tx.execute(
    sql`insert into ${table} (${columns}) select ${columns} from jsonb_populate_recordset(null::${table}, ${json}::jsonb)`,
  );
}

/** Appends a user's coins, a millisecond apart as the ledger keeps them. */
function coinRows(
  earned: readonly { reason: CoinEarnReason; at: Date; on: LocalDate; key: string; ref?: string }[],
  userId: string,
  rng: Rng,
): Rows['coinLedger'] {
  let last = 0;
  return [...earned]
    .sort((a, b) => a.at.getTime() - b.at.getTime())
    .map((e) => {
      last = Math.max(e.at.getTime(), last + 1);
      return {
        id: rng.uuid(e.at),
        userId,
        type: 'earn',
        reason: e.reason,
        coins: COIN_RULES[e.reason].coins,
        on: e.on,
        expiresOn: addMonths(e.on, COIN_EXPIRY_MONTHS),
        ref: e.ref ?? null,
        awardKey: e.key,
        actor: 'system',
        createdAt: new Date(last),
      };
    });
}

interface Context {
  deps: AppDeps;
  now: Date;
  today: LocalDate;
  consentVersion: Record<string, string>;
  options: HistoryOptions;
  nextSeq: () => number;
}

/** One user's whole history. */
function addUser(rows: Rows, x: Context, i: number) {
  const { deps, now, today } = x;
  const rng = createRng(x.options.seed, i);
  const at = (day: LocalDate, hours: number, minutes = 0) =>
    addMs(istMidnight(day), hours * HOUR_MS + minutes * MINUTE_MS);
  const salaryDay = (x.options.salaryDay ?? rng.pick(SALARY_DAYS)) as SalaryDay;
  const profile = rng.pick(PROFILES);
  const cycles: Cycle[] = [cycleOf(today, salaryDay)];
  while (cycles.length <= (x.options.cycles ?? CYCLES)) {
    cycles.unshift(cycleOf(addDays(cycles[0]!.start, -1), salaryDay));
  }
  const since = cycles[0]!.start;
  const joined = at(since, 9);
  const userId = rng.uuid(joined);

  // ---- account, quiz and plan basis ----
  const phone = seedPhone(i);
  let referralCode = '';
  for (let n = i, k = 0; k < REFERRAL_CODE_LENGTH; k += 1, n = Math.floor(n / 32)) {
    referralCode = REFERRAL_ALPHABET[n % 32]! + referralCode;
  }
  rows.users.push({
    id: userId,
    phoneEnc: deps.phoneCipher.encrypt(phone),
    phoneHmac: deps.phoneHash(phone),
    referralCode,
    status: 'active',
    createdAt: joined,
    updatedAt: joined,
  });
  for (const type of REQUIRED_AT_SIGNUP) {
    rows.consents.push({
      id: rng.uuid(joined),
      userId,
      type,
      status: 'granted',
      documentVersion: x.consentVersion[type]!,
      locale: 'en',
      actor: 'system',
      surface: 'app',
      createdAt: joined,
    });
  }
  const profileId = rng.uuid(joined);
  rows.financialProfiles.push({
    id: profileId,
    userId,
    version: 1,
    answers: profile.answers as unknown as Record<string, unknown>,
    source: 'quiz',
    createdAt: joined,
  });
  const assessmentIds = cycles.map((c, n) => {
    const createdAt = n === 0 ? joined : at(c.start, 0, 10);
    const id = rng.uuid(createdAt);
    rows.assessments.push({
      id,
      userId,
      profileId,
      trigger: n === 0 ? 'quiz_completed' : 'cycle_close',
      identity: profile.result.identity,
      provisional: profile.result.provisional,
      engineVersion: ENGINE_VERSION,
      benchmarkVersion: profile.result.benchmarkVersion,
      result: profile.result as unknown as Record<string, unknown>,
      internal: profile.internal as unknown as Record<string, unknown>,
      createdAt,
    });
    return id;
  });

  // ---- entries ----
  const mine: EntryInsert[] = [];
  const entry = (
    e: Pick<EntryInsert, 'type' | 'amountPaise' | 'entryDate' | 'source'> & Partial<EntryInsert>,
    when: Date,
    receivedAt = when,
  ) => {
    const row: EntryInsert = {
      id: rng.uuid(when),
      userId,
      category: null,
      incomeKind: null,
      note: null,
      occurredAt: when,
      occurredAtCorrected: when,
      receivedAt,
      version: 1,
      deleted: false,
      deletedAt: null,
      goalId: null,
      goalDepositId: null,
      billId: null,
      updatedAt: receivedAt,
      ...e,
    };
    mine.push(row);
    return row;
  };
  const monthly = i % 20 === 0 ? SPENDS.heavy : i % 4 === 1 ? SPENDS.light : SPENDS.regular;
  const logged = new Set<LocalDate>();
  const coins: Parameters<typeof coinRows>[0][number][] = [
    { reason: 'tracker_setup', at: joined, on: since, key: 'tracker_setup' },
  ];
  const noSpendInMonth = new Map<string, number>();
  for (let d = since; d <= today; d = addDays(d, 1)) {
    const average = monthly / 30;
    const n = Math.floor(average * (0.5 + rng.int(0, 100) / 100) + rng.int(0, 99) / 100);
    for (let k = 0; k < n; k += 1) {
      const when = at(d, rng.int(8, 22), rng.int(0, 59));
      const receivedAt = addMs(when, rng.int(1, 20) * 1000);
      const deleted = rng.chance(0.01);
      const gift = rng.chance(0.01);
      let roll = rng.int(0, MIX_TOTAL - 1);
      const [category, , low, high] = SPEND_MIX.find(([, w]) => (roll -= w) < 0)!;
      const amount = Math.round(low + (high - low) * (rng.int(0, 100) / 100) ** 2) * 100;
      const note = rng.chance(0.4) ? rng.pick(NOTES) : null;
      const source = rng.pick(['manual', 'manual', 'manual', 'text', 'voice'] as const);
      if (receivedAt > now) continue;
      entry(
        {
          type: gift ? 'income' : 'expense',
          incomeKind: gift ? 'gift' : null,
          category: gift ? null : category,
          amountPaise: amount,
          entryDate: d,
          source,
          note,
          deleted,
          deletedAt: deleted ? receivedAt : null,
        },
        when,
        receivedAt,
      );
      logged.add(d);
    }
    const month = d.slice(0, 7);
    const marks = noSpendInMonth.get(month) ?? 0;
    if (!logged.has(d) && d < today && marks < 8 && rng.chance(0.4)) {
      const when = at(d, 21);
      noSpendInMonth.set(month, marks + 1);
      rows.noSpendDays.push({
        id: rng.uuid(when),
        userId,
        day: d,
        occurredAtCorrected: when,
        createdAt: when,
      });
      coins.push({ reason: 'no_spend_day', at: when, on: d, key: `no_spend_day:${d}` });
    }
  }
  const spentOn = new Set(
    mine.filter((e) => e.type === 'expense' && !e.deleted).map((e) => e.entryDate),
  );
  const noSpend = rows.noSpendDays.filter((n) => n.userId === userId).map((n) => n.day);
  for (const c of cycles.slice(1)) {
    if (c.start === today) continue; // today's salary is the job's to write
    entry(
      {
        type: 'salary',
        amountPaise: profile.salary * 100,
        entryDate: c.start,
        source: 'system',
      },
      at(c.start, 0, 5),
    );
  }

  // ---- bills, paid as they fall due ----
  for (const [name, amountPaise] of rng.chance(0.7)
    ? ([
        ['Rent', profile.salary * 25],
        ['Broadband', 79_900],
        ['Electricity', 140_000],
      ] as const)
    : []) {
    const billId = rng.uuid(joined);
    const dueDay = rng.int(1, 28);
    const category = name === 'Rent' ? 'rent' : 'bills';
    rows.bills.push({
      id: billId,
      userId,
      name,
      amountPaise,
      dueDay,
      category,
      repeatsMonthly: true,
      remind: true,
      source: 'manual',
      createdAt: joined,
      updatedAt: joined,
    });
    for (let d = since; d < today; d = addDays(d, 1)) {
      if (Number(d.slice(8)) !== dueDay) continue;
      const when = at(d, 20, rng.int(0, 59));
      const paid = entry(
        {
          type: 'expense',
          amountPaise,
          category,
          note: name,
          entryDate: d,
          source: 'bill',
          billId,
        },
        when,
      );
      rows.billOccurrences.push({
        billId,
        dueDate: d,
        status: 'paid',
        settledAt: when,
        entryId: paid.id,
      });
    }
  }

  // ---- goals and deposits ----
  const goals = [
    ...(rng.chance(0.6) ? ['emergency' as const] : []),
    ...GOALS.slice(0, rng.int(0, 3)),
  ].map((g, n) => {
    const createdAt = addMs(joined, (n + 1) * MINUTE_MS);
    const opening =
      g === 'emergency' ? (profile.answers.emergencyFund as { value: number }).value : 0;
    const salary = profile.salary * 100;
    const goal = {
      id: rng.uuid(createdAt),
      userId,
      kind: g === 'emergency' ? ('emergency' as const) : ('custom' as const),
      tile: g === 'emergency' ? ('emergency_fund' as const) : g.tile,
      name: g === 'emergency' ? 'Emergency fund' : g.name,
      targetPaise:
        g === 'emergency'
          ? salary * EMERGENCY_STEPS.find((m) => m * salary > opening)!
          : g.targetPaise,
      openingPaise: opening,
      targetDate: g === 'emergency' ? null : addMonths(today, rng.int(3, 18)),
      status: 'active' as const,
      createdAt,
      updatedAt: createdAt,
    };
    rows.goals.push(goal);
    return goal;
  });
  if (goals[0]) {
    coins.push({ reason: 'first_goal', at: goals[0].createdAt, on: since, key: 'first_goal' });
  }
  for (const [g, goal] of goals.entries()) {
    let saved: number = goal.openingPaise;
    for (let d = addDays(since, 1); d < today; d = addDays(d, rng.int(6, 16))) {
      const amount = Math.round((goal.targetPaise * rng.int(2, 7)) / 10_000) * 100;
      if (saved + amount >= goal.targetPaise) break;
      const when = at(d, 19, g);
      const depositId = rng.uuid(when);
      rows.goalDeposits.push({
        id: depositId,
        goalId: goal.id,
        userId,
        amountPaise: amount,
        depositDate: d,
        idempotencyKey: rng.uuid(when),
        createdAt: when,
      });
      entry(
        {
          type: 'goal_deposit',
          amountPaise: amount,
          entryDate: d,
          source: 'system',
          goalId: goal.id,
          goalDepositId: depositId,
        },
        when,
      );
      const step = [saved, saved + amount, goal.targetPaise] as [Paise, Paise, Paise];
      for (const percent of milestonesCrossed(...step)) {
        rows.goalMilestones.push({ goalId: goal.id, percent, reachedAt: when });
      }
      for (const p of milestoneRewards(...step)) {
        const ref = `${goal.id}:${p}`;
        coins.push({
          reason: 'goal_milestone',
          at: when,
          on: d,
          key: `goal_milestone:${ref}`,
          ref,
        });
      }
      saved += amount;
    }
  }

  // ---- streak, weekly coins and check-ins ----
  const marked = new Set(noSpend);
  let run = 0;
  let best = 0;
  let runStart = since;
  let firstCheckin = true;
  for (let d = since; d < today; d = addDays(d, 1)) {
    const outcome = logged.has(d) ? 'logged' : marked.has(d) ? 'no_spend' : 'missed';
    const closedAt = at(addDays(d, 1), 1);
    rows.streakDays.push({ userId, day: d, outcome, closedAt });
    if (outcome === 'missed') run = 0;
    else {
      if (run === 0) runStart = d;
      run += 1;
      best = Math.max(best, run);
      if (run % 7 === 0) {
        coins.push({
          reason: 'streak_week',
          at: closedAt,
          on: d,
          key: `streak_week:${runStart}:${run}`,
        });
      }
    }
    const from = at(d, 19);
    if (dayOfWeek(d) !== 0 || best < 7 || from > now) continue;
    const week = Array.from({ length: 7 }, (_, k) => addDays(d, k - 6));
    const days = week.map((date) => ({
      date,
      state: spentOn.has(date) || marked.has(date) ? 'logged' : 'none',
    }));
    const done = rng.chance(0.6) ? addMs(from, HOUR_MS) : null;
    rows.weeklyCheckins.push({
      id: rng.uuid(from),
      userId,
      weekEnding: d,
      first: firstCheckin,
      cards: [
        {
          kind: 'your_week',
          daysLogged: days.filter((w) => w.state === 'logged').length,
          streak: run,
          days,
        },
        {
          kind: 'spending',
          spentThisWeekPaise: mine
            .filter(
              (e) => e.type === 'expense' && !e.deleted && week.includes(e.entryDate as never),
            )
            .reduce((s, e) => s + e.amountPaise, 0),
          lifestyleLeftPaise: null,
          lifestylePlannedPaise: null,
        },
      ],
      availableAt: from,
      availableUntil: addMs(from, 7 * DAY_MS),
      completedAt: done,
      createdAt: from,
    });
    firstCheckin = false;
    if (done) {
      coins.push({
        reason: 'weekly_checkin',
        at: done,
        on: d,
        key: `weekly_checkin:${d}`,
        ref: d,
      });
    }
  }
  rows.streaks.push({
    userId,
    current: run,
    best,
    lastClosedDay: addDays(today, -1),
    updatedAt: istMidnight(today),
  });
  if (best >= 7) {
    rows.userBadges.push({ userId, badge: 'streak_7', earnedAt: at(addDays(since, 7), 1) });
  }

  // ---- plans and closed cycles ----
  let rollOpening = 0;
  for (const [n, c] of cycles.entries()) {
    const inCycle = mine.filter(
      (e) => !e.deleted && e.entryDate >= c.start && e.entryDate <= c.end,
    );
    const byCategory = Object.fromEntries(CATEGORIES.map((k) => [k, 0])) as Record<
      Category,
      number
    >;
    const sums = { income: 0, saved: 0, count: 0 };
    for (const e of inCycle) {
      if (e.type === 'expense') {
        byCategory[e.category!] += e.amountPaise;
        sums.count += 1;
      } else if (e.type === 'income') sums.income += e.amountPaise;
      else if (e.type === 'goal_deposit') sums.saved += e.amountPaise;
    }
    const byBucket = rollUpByBucket(
      CATEGORIES.map((category) => ({ category, amount: byCategory[category] })),
      {},
    );
    const spent = Object.values(byCategory).reduce((s, v) => s + v, 0);
    const lines = planLines(profile.result);
    const d5 = attributeCycle({
      essentialsPlanned: lines.essentialsPaise,
      essentialsActual: (spent - byBucket.lifestyle) as Paise,
      lifestylePlanned: lines.lifestylePaise,
      lifestyleActual: byBucket.lifestyle,
      rollOpening: rollOpening as Paise,
      rollContribution: lines.rollContributionPaise,
    });
    const open = n === cycles.length - 1;
    const closedAt = open ? null : at(c.nextSalary, 0, 10);
    rows.monthlyPlans.push({
      id: rng.uuid(at(c.start, 0, 10)),
      userId,
      cycleStart: c.start,
      cycleEnd: c.end,
      status: open ? 'open' : 'closed',
      assessmentId: assessmentIds[n]!,
      ...lines,
      rollOpeningPaise: rollOpening,
      rollSpentPaise: open ? 0 : d5.rollDrawdown,
      rollClosingPaise: open ? null : d5.rollClosing,
      rollExcessPaise: open ? 0 : d5.excess,
      emergencyOpeningPaise: (profile.answers.emergencyFund as { value: number }).value,
      createdAt: n === 0 ? joined : at(c.start, 0, 10),
      closedAt,
    });
    rollOpening = d5.rollClosing;
    const balanceAt = n === 0 ? joined : at(c.start, 10);
    if (n === 0 || (balanceAt <= now && i % 3 !== 0)) {
      rows.balanceUpdates.push({
        id: rng.uuid(balanceAt),
        userId,
        amountPaise: Math.round(profile.salary * (0.9 + rng.int(0, 40) / 100)) * 100,
        source: n === 0 ? 'setup' : 'manual',
        at: balanceAt,
      });
    }
    if (!closedAt) continue;
    const marks = noSpend.filter((day) => day >= c.start && day <= c.end);
    const spendDays = inCycle.filter((e) => e.type === 'expense').map((e) => e.entryDate);
    rows.monthlySummaries.push({
      id: rng.uuid(closedAt),
      userId,
      cycleStart: c.start,
      cycleEnd: c.end,
      spentPaise: spent,
      incomePaise: sums.income,
      savedPaise: sums.saved,
      rollCarriedPaise: d5.rollClosing,
      actuals: { byCategory, byBucket },
      categoryMap: {},
      moneyType: sums.count >= 10 ? 'balanced' : null,
      moneyTypeProof: sums.count >= 10 ? {} : null,
      reportCard: { status: 'building_baseline', cyclesLeft: Math.max(1, 3 - n) },
      daysLogged: new Set([...spendDays, ...marks]).size,
      noSpendDays: marks.length,
      identityBefore: profile.result.identity,
      identityAfter: profile.result.identity,
      theme: 'classic',
      lateEntriesUntil: addDays(c.nextSalary, 6),
      updatedWithLateEntries: false,
      createdAt: closedAt,
      updatedAt: closedAt,
    });
  }
  // Two users in three keep their balance up to date; the rest still count from setup.
  const base = rows.balanceUpdates.at(-1)!;
  rows.trackerProfiles.push({
    userId,
    salaryDay,
    balanceBasePaise: base.amountPaise,
    balanceBaseAt: base.at!,
    trackingSince: since,
    setUpAt: joined,
    updatedAt: base.at!,
  });
  for (let d = addDays(today, -14); d < today; d = addDays(d, 1)) {
    rows.insightImpressions.push({
      userId,
      surface: 'home',
      shownOn: d,
      insight: rng.pick(['days_of_work', 'biggest_day', 'vs_usual', 'no_spend_days'] as const),
    });
  }
  rows.coinLedger.push(...coinRows(coins, userId, rng));

  // ---- sync order, and the phone's events for the last 90 days ----
  mine.sort((a, b) => a.receivedAt!.getTime() - b.receivedAt!.getTime());
  const horizon = addMs(now, -90 * DAY_MS);
  for (const e of mine) {
    const changeSeq = x.nextSeq();
    rows.entries.push({ ...e, changeSeq });
    if (e.source === 'system' || e.source === 'bill' || e.receivedAt! < horizon) continue;
    rows.syncEvents.push({
      eventId: rng.uuid(e.receivedAt!),
      userId,
      op: 'entry.create',
      entityId: e.id,
      status: 'applied',
      entityVersion: 1,
      changeSeq,
      receivedAt: e.receivedAt!,
    });
  }
}

/** Fills an empty database with `users` histories. Refused in prod, and when anyone is in it. */
export async function seedHistory(deps: AppDeps, options: HistoryOptions) {
  if (deps.config.appEnv === 'prod') {
    throw new Error('The load seed is refused when APP_ENV is prod');
  }
  const { users, seed, salaryDay } = options;
  if (!Number.isInteger(users) || users < 1 || !Number.isInteger(seed)) {
    throw new Error('The history seed needs a whole number of users and a whole seed');
  }
  if (
    salaryDay !== undefined &&
    !(Number.isInteger(salaryDay) && salaryDay >= 1 && salaryDay <= 31)
  )
    throw new Error('The salary day must be 1 to 31');
  const [row] = await deps.db.select({ n: count() }).from(schema.users);
  if (row!.n > 0) throw new Error('The history seed needs an empty database');
  let seq = 0;
  const context: Context = {
    deps,
    now: deps.clock.now(),
    today: istToday(deps.clock),
    consentVersion: (await consentVersions(deps.db)) as Record<string, string>,
    options,
    nextSeq: () => (seq += 1),
  };
  await deps.db
    .insert(schema.benchmarkVersions)
    .values({ version: PROFILES[0]!.result.benchmarkVersion, sourceSha256: 'load-seed' })
    .onConflictDoNothing();
  for (let i = 1; i <= options.users; i += BATCH) {
    const rows: Rows = emptyRows();
    for (let j = i; j < i + BATCH && j <= options.users; j += 1) addUser(rows, context, j);
    await deps.db.transaction(async (tx) => {
      for (const key of Object.keys(TABLES) as (keyof Rows)[]) {
        await insertAll(tx, TABLES[key], rows[key]);
      }
    });
  }
  // The api's own rows carry on after the seeded ones.
  await deps.db.execute(sql`select setval('entry_change_seq', ${Math.max(1, seq)})`);
  const out = { users: options.users, entries: seq };
  deps.logger.info({ code: 'load_history_done', ...out }, 'load history done');
  return out;
}
