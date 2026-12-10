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

/**
 * A signed-in user with helpers that call the api as them. `renew()` signs the same number in again
 * on the same install, for tests that move the clock past the token lifetimes.
 */
export async function newUser(h: Harness) {
  const phone = nextPhone();
  const s = await h.signIn(phone);
  let token = s.tokens.accessToken;
  const as = (method: string, path: string, body?: unknown, headers?: Record<string, string>) =>
    h.call(method, path, {
      token,
      ...(body === undefined ? {} : { body }),
      ...(headers ? { headers } : {}),
    });
  const renew = async () => {
    token = (await h.signIn(phone, { deviceId: s.deviceId })).tokens.accessToken;
  };
  return { id: s.user.id, deviceId: s.deviceId, as, renew };
}
export type User = Awaited<ReturnType<typeof newUser>>;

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
