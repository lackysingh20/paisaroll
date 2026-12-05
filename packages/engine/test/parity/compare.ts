/** Compare an engine assessment with paisaroll.com's result for the same answers. */
import { expect } from 'vitest';
import type { Assessment, QuizAnswers } from '../../src/assessment';
import { IDENTITY_KEYS } from '../../src/assessment';
import { toRupeesRounded as R } from '../../src/money';
import { answers, type SimpleQuiz } from '../helpers';
import type { SiteQuizState, SiteResult } from './site';

const levelOf = (k: string) => IDENTITY_KEYS.indexOf(k as (typeof IDENTITY_KEYS)[number]) + 1;
const BAND: Record<string, string> = {
  below_affordable: 'Below Affordable',
  affordable: 'Affordable',
  comfortable: 'Comfortable',
  premium: 'Premium',
};
const STATUS: Record<string, string> = { not_applicable: 'na' };

/** Our answers for a levelquiz.js state, mirroring its toInput (premium counts only with any cover). */
export function answersOfState(st: SiteQuizState): QuizAnswers {
  const anyYes = st.self === 'yes' || st.fam === 'yes' || st.term === 'yes';
  return answers({
    age: st.age,
    city: st.city && st.city !== 'other' ? st.city : null,
    salary: st.salary,
    extra: st.extra,
    home: st.home,
    daily: st.daily,
    family: st.family,
    emi: st.emi,
    life: st.life,
    self: st.self,
    fam: st.fam,
    term: st.term,
    premium: anyYes ? st.premium : 0,
    ef: st.efU ? null : st.ef,
    inv: st.invU ? null : st.inv,
  });
}

/** The site engine's input object for a compact quiz (engine-level calls, beyond the UI's limits). */
export function siteInputOf(
  q: SimpleQuiz,
  roll: { rollOpening?: number; rollSpend?: number } = {},
) {
  return {
    age: q.age,
    city: q.city,
    salary: q.salary,
    extraIncome: q.extra,
    expenses: { home: q.home, daily: q.daily, family: q.family, emi: q.emi, lifestyle: q.life },
    insurance: { selfHealth: q.self, familyHealth: q.fam, term: q.term, premium: q.premium },
    emergencyFund: q.ef,
    monthlyInvestments: q.inv,
    ...roll,
  };
}

function siteEta(ms: string): number | null {
  const m = /gets you there in about (a month|(\d+) months)/.exec(ms);
  return m ? (m[2] ? Number(m[2]) : 1) : null;
}

export function expectParity(a: Assessment, t: SiteResult, obstacle?: string | null): void {
  const r = a.result;
  expect(r.identity).toBe(t.identity.key);
  expect(r.provisional).toBe(t.provisional);
  const p = r.plan;
  expect({
    mandatory: R(p.essentials),
    emergency: R(p.emergency),
    lifestyle: R(p.lifestyle),
    roll: R(p.roll),
    investment: R(p.investment),
    deficit: R(p.deficit),
    emergencyTarget: R(p.emergencyTarget),
    rollCap: R(p.rollCap),
    emergencyComplete: p.emergencyComplete,
    extraIncome: R(p.extraIncome),
    ...(p.rollClosing === undefined
      ? {}
      : { rollClosing: R(p.rollClosing), rollExcess: R(p.rollExcess!) }),
  }).toEqual(t.plan);
  expect(r.next.next).toBe(t.nextIdentity?.key ?? null);
  expect(
    r.steps.map((s) => ({
      key: s.key,
      amount: s.amount === null ? null : R(s.amount),
      confirm: s.confirm,
    })),
  ).toEqual(
    t.steps.map((s) => ({ key: s.key, amount: s.amount, confirm: s.title.startsWith('Confirm') })),
  );

  // Internal: the unrounded score must be bit-for-bit identical.
  const i = a.internal;
  expect(i.score).toBe(t._internal.score);
  expect(levelOf(i.baseIdentity)).toBe(t._internal.baseLevel);
  expect(i.caps.map((c) => ({ level: levelOf(c.max), key: c.cap }))).toEqual(t._internal.caps);
  expect(r.reasons[0]?.cap ?? null).toBe(t._internal.capKey);
  for (const [k, c] of Object.entries(i.components)) {
    const s = t._internal.components[k]!;
    expect({ k, points: c.points, weight: c.weight, status: STATUS[c.status] ?? c.status }).toEqual(
      {
        k,
        points: s.points,
        weight: s.weight,
        status: s.status,
      },
    );
  }

  const ref = i.reference;
  expect(ref.band ? BAND[ref.band] : null).toBe(t.reference.band);
  expect(ref.anchors?.map(R) ?? null).toEqual(t.reference.anchors);
  expect(ref.essentials === null ? null : R(ref.essentials)).toBe(t.reference.essentials);
  expect(ref.extrapolated).toBe(t.reference.extrapolated);
  expect(r.flags).toEqual(t.reference.flags);

  // Milestone: kind and, for a single binding cap, the ETA in months.
  const ms = t.nextMilestone;
  const kind = !t.nextIdentity
    ? 'stay'
    : ms.startsWith('To move towards')
      ? 'improve'
      : 'clear_caps';
  expect(r.next.kind).toBe(kind);
  const ours = r.next.actions.length === 1 ? (r.next.actions[0]!.etaMonths ?? null) : null;
  expect(ours).toBe(siteEta(ms));

  if (obstacle !== undefined) expect(r.bridge.obstacle).toBe(obstacle);
}
