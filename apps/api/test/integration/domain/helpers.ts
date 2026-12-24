import { schema } from '@paisaroll/db';
import { randomUUID } from 'node:crypto';
import type { useHarness } from '../../support/harness';

type Harness = ReturnType<typeof useHarness>;

/** Rupees → paise for readable tests. */
export const rs = (rupees: number) => Math.round(rupees * 100);

const known = <T>(value: T) => ({ status: 'known' as const, value });
const unknown = { status: 'unknown' as const };
const na = { status: 'not_applicable' as const };

export interface Quiz {
  age: number | null;
  city: string | null;
  salary: number | null;
  home: number | null;
  daily: number | null;
  family: number | null;
  emi: number | null;
  life: number | null;
  self: 'yes' | 'no' | 'na' | null;
  fam: 'yes' | 'no' | 'na' | null;
  term: 'yes' | 'no' | 'na' | null;
  premium: number | null;
  ef: number | null;
  inv: number | null;
}

/**
 * The master plan §11 parity profile (engine golden test): The Grinder; Essentials ₹23,500,
 * Emergency ₹7,500, Lifestyle ₹5,000, Roll ₹2,500, Investing ₹11,500. Amounts in rupees; null is
 * "Not sure".
 */
export const PARITY: Quiz = {
  age: 25,
  city: 'Mumbai',
  salary: 50_000,
  home: 15_000,
  daily: 6_000,
  family: 2_500,
  emi: 0,
  life: 5_000,
  self: 'yes',
  fam: 'na',
  term: 'na',
  premium: 0,
  ef: 0,
  inv: 0,
};

const amount = (n: number | null) => (n === null ? unknown : known(rs(n)));
const yesNo = (x: Quiz['self']) => (x === null ? unknown : x === 'na' ? na : known(x === 'yes'));

/** The contract's FinancialAnswers. */
export function answers(q: Partial<Quiz> = {}) {
  const x = { ...PARITY, ...q };
  return {
    age: x.age === null ? unknown : known(x.age),
    city: x.city === null ? unknown : known(x.city),
    salary: amount(x.salary),
    extraIncome: known(0),
    expenses: {
      homeBills: amount(x.home),
      dailyNeeds: amount(x.daily),
      family: amount(x.family),
      emis: amount(x.emi),
      lifestyle: amount(x.life),
    },
    insurance: {
      selfHealth: yesNo(x.self),
      familyHealth: yesNo(x.fam),
      term: yesNo(x.term),
      premium: amount(x.premium),
    },
    emergencyFund: amount(x.ef),
    monthlyInvestments: amount(x.inv),
  };
}

let phoneSeq = 0;
/** A fresh valid Indian mobile number per call. */
export function nextPhone() {
  phoneSeq += 1;
  return `+9197${String(phoneSeq).padStart(8, '0')}`;
}

/** testing §2.2 and product rule 1: names no response may carry, at any depth. */
const FORBIDDEN = /score|weight|threshold|rank|plank|points/i;

/** The no-score recorder (testing §2.2, Proposed): fails on any forbidden property name. */
export function assertNoScoreNames(body: unknown, path = '$'): void {
  if (Array.isArray(body)) {
    body.forEach((v, i) => assertNoScoreNames(v, `${path}[${i}]`));
    return;
  }
  if (body === null || typeof body !== 'object') return;
  for (const [k, v] of Object.entries(body)) {
    if (FORBIDDEN.test(k) || k === 'level') throw new Error(`response has "${k}" at ${path}`);
    assertNoScoreNames(v, `${path}.${k}`);
  }
}

/**
 * A signed-in user with helpers that call the api as them. Every response goes through the no-score
 * recorder. `renew()` signs the same number in again
 * on the same install, for tests that move the clock past the token lifetimes. `refresh()` rotates
 * the refresh token instead, as the app does: it works for 30 days, asks for no code, so uses up
 * none of the number's code limits, and doesn't move the clock.
 */
export async function newUser(h: Harness, options: Parameters<Harness['signIn']>[1] = {}) {
  const phone = nextPhone();
  const s = await h.signIn(phone, options);
  let token = s.tokens.accessToken;
  let refreshToken = s.tokens.refreshToken;
  const as = async (
    method: string,
    path: string,
    body?: unknown,
    headers?: Record<string, string>,
  ) => {
    const res = await h.call(method, path, {
      token,
      ...(body === undefined ? {} : { body }),
      ...(headers ? { headers } : {}),
    });
    assertNoScoreNames(res.body);
    return res;
  };
  const renew = async () => {
    ({ accessToken: token, refreshToken } = (
      await h.signIn(phone, { deviceId: s.deviceId })
    ).tokens);
  };
  const refresh = async () => {
    const res = await h.call('POST', '/auth/refresh', {
      body: { refreshToken, deviceId: s.deviceId },
    });
    if (res.status !== 200) throw new Error(`refresh answered ${res.status}`);
    ({ accessToken: token, refreshToken } = res.body);
  };
  return {
    id: s.user.id,
    phone,
    code: s.user.referralCode,
    deviceId: s.deviceId,
    as,
    renew,
    refresh,
  };
}
/** A signed-in user; `phone`, `code` and `refresh` are left out so other test users fit it. */
export type User = Omit<Member, 'phone' | 'code' | 'refresh'>;
/** What `newUser` gives, with everything on it. */
export type Member = Awaited<ReturnType<typeof newUser>>;

export async function takeQuiz(u: User, q: Partial<Quiz> = {}, baseVersion: number | null = null) {
  return u.as('PUT', '/profile/financial', {
    answers: answers(q),
    source: 'quiz',
    baseVersion,
  });
}

export async function setUpTracker(
  u: User,
  body: { salaryDay?: number; balancePaise?: number; salaryPaise?: number } = {},
) {
  return u.as('PUT', '/tracker/profile', {
    salaryDay: 1,
    balancePaise: rs(50_000),
    ...body,
  });
}

/** Writes an entry row directly, for read-side tests that don't go through sync. */
export async function insertEntry(
  h: Harness,
  userId: string,
  e: {
    type?: (typeof schema.entryType.enumValues)[number];
    amountPaise: number;
    category?: (typeof schema.category.enumValues)[number] | null;
    incomeKind?: (typeof schema.incomeKind.enumValues)[number] | null;
    entryDate: string;
    at?: Date;
  },
) {
  const at = e.at ?? h.clock.now();
  const [row] = await h.db
    .insert(schema.entries)
    .values({
      id: randomUUID(),
      userId,
      type: e.type ?? 'expense',
      amountPaise: e.amountPaise,
      category:
        e.category === undefined ? (e.type && e.type !== 'expense' ? null : 'food') : e.category,
      incomeKind: e.incomeKind ?? null,
      entryDate: e.entryDate,
      source: 'manual',
      occurredAt: at,
      occurredAtCorrected: at,
      receivedAt: at,
      updatedAt: at,
    })
    .returning();
  return row!;
}

type Payload = Record<string, unknown>;

/** An expense payload for `entry.create` (amount in paise; dated today in IST unless given). */
export function expense(h: Harness, amountPaise: number, extra: Payload = {}): Payload {
  return {
    type: 'expense',
    amountPaise,
    category: 'food',
    entryDate: istDay(h.clock.now()),
    source: 'manual',
    ...extra,
  };
}

/** The IST calendar date of an instant. */
export function istDay(at: Date): string {
  return new Date(at.getTime() + 5.5 * 3_600_000).toISOString().slice(0, 10);
}

/** Sync events with fresh ids; `occurredAt` defaults to now on the test clock. */
export const ev = {
  create: (h: Harness, payload: Payload, entityId = randomUUID(), at = h.clock.now()) => ({
    eventId: randomUUID(),
    op: 'entry.create',
    entityId,
    occurredAt: at.toISOString(),
    payload,
  }),
  update: (h: Harness, entityId: string, baseVersion: number, payload: Payload) => ({
    eventId: randomUUID(),
    op: 'entry.update',
    entityId,
    baseVersion,
    occurredAt: h.clock.now().toISOString(),
    payload,
  }),
  remove: (h: Harness, entityId: string, baseVersion: number) => ({
    eventId: randomUUID(),
    op: 'entry.delete',
    entityId,
    baseVersion,
    occurredAt: h.clock.now().toISOString(),
  }),
  noSpend: (h: Harness, day = istDay(h.clock.now()), at = h.clock.now()) => ({
    eventId: randomUUID(),
    op: 'day.no_spend',
    entityId: randomUUID(),
    occurredAt: at.toISOString(),
    payload: { day },
  }),
};

/** POST /entries as the user's own install, with the device clock equal to the server clock. */
export function push(
  h: Harness,
  u: User,
  events: unknown[],
  opts: { clientTime?: Date; deviceId?: string } = {},
) {
  return u.as('POST', '/entries', {
    deviceId: opts.deviceId ?? u.deviceId,
    clientTime: (opts.clientTime ?? h.clock.now()).toISOString(),
    outboxOldestAgeSec: 0,
    events,
  });
}
